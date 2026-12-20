// src/components/SahabaClustersView.tsx
// غرفة العناقيد السبعة الكبرى (تحزيب الصحابة المأثور واستقلال الفاتحة ووضع سورة ق)

import React, { useState, useMemo, useRef, useCallback } from 'react';
import {
  Layers,
  Sparkles,
  BookOpen,
  BarChart3,
  Table as TableIcon,
  ChevronRight,
  Flame,
  Activity,
  Search,
  GitCompare,
  X
} from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { SAHABA_CLUSTERS, AL_FATIHAH_META, computeClusterStats } from '../data/sahabaClusters';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getTerminalCategories, isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { ClusteringMethodologyExplainer } from './ClusteringMethodologyExplainer';
import { SahabaClustersCharts } from './SahabaClustersCharts';
import { SahabaLetterHeatmap } from './SahabaLetterHeatmap';
import {
  SahabaClusterWordsAnalysis,
  computeSahabaClustersAnalysis,
  buildSurahsTokenizationMap,
  resolveEffectiveLexicalOptions,
  type ClusterLexicalAnalysisResult,
} from './SahabaClusterWordsAnalysis';
import {
  DEFAULT_LEXICAL_OPTIONS,
  type LexicalFilterOptions,
  type LexicalNormalizationLevel,
} from '../utils/lexicalFilters';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { LabDrawer, ResearchLabNavItem } from './ui/ResearchLabShell';
import { getHeatmapColorByRatio, getHeatmapStops } from '../design/heatmapPalette';
import { ExportMenu } from './export/ExportMenu';
import {
  buildSahabaClustersExportPayload,
  type ExportScopeOption,
} from '../export';

interface SahabaClustersViewProps {
  surahs: SurahData[];
  similarityMatrix?: number[][];
  letterStats?: LetterStatsData;
  onSelectSurah: (surah: SurahData) => void;
  onCompare?: (surah1: number, surah2: number) => void;
}

type ClustersNavId =
  | 'overview'
  | 'rhythm-volume'
  | 'homogeneity-clr'
  | 'heatmap'
  | 'lexical'
  | 'table';

type SpectrumMetric = 'rhythm' | 'wordsPct' | 'cohesion' | 'surahCount';

export const SahabaClustersView: React.FC<SahabaClustersViewProps> = ({
  surahs,
  similarityMatrix,
  letterStats: propsLetterStats,
  onSelectSurah,
  onCompare
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { corpus, letterStats: ctxLetterStats, macroStats: ctxMacroStats, activeMushaf, activeMeta } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const letterStats = useMemo(() => {
    if (propsLetterStats) return propsLetterStats;
    return getEffectiveSurahsAndStats(corpus, surahs, ctxLetterStats, activeProfile, activeMushaf, ctxMacroStats).letterStats;
  }, [propsLetterStats, corpus, surahs, ctxLetterStats, activeProfile, activeMushaf, ctxMacroStats]);

  const [activeView, setActiveView] = useState<ClustersNavId>('overview');
  const [spectrumMetric, setSpectrumMetric] = useState<SpectrumMetric>('rhythm');
  const [focusedClusterId, setFocusedClusterId] = useState<number | null>(null);
  const [isMethodologyDrawerOpen, setIsMethodologyDrawerOpen] = useState<boolean>(false);
  const [inspectedClusterId, setInspectedClusterId] = useState<number | null>(null);
  const [drawerSurahQuery, setDrawerSurahQuery] = useState<string>('');
  const lexicalExportStateRef = useRef<{
    results: ClusterLexicalAnalysisResult[];
    options: LexicalFilterOptions;
    normLevel: LexicalNormalizationLevel;
  } | null>(null);

  const handleLexicalExportStateChange = useCallback(
    (state: {
      results: ClusterLexicalAnalysisResult[];
      options: LexicalFilterOptions;
      normLevel: LexicalNormalizationLevel;
    }) => {
      lexicalExportStateRef.current = state;
    },
    []
  );

  const categoryCount = useMemo(() => getTerminalCategories(activeProfile).length, [activeProfile]);

  const fatihahSurah = useMemo(() => {
    return surahs.find(s => s.number === 1) || surahs[0];
  }, [surahs]);

  const clustersStats = useMemo(() => {
    return SAHABA_CLUSTERS.map(cDef =>
      computeClusterStats(cDef, surahs, similarityMatrix, activeMushaf, activeProfile)
    );
  }, [surahs, similarityMatrix, activeMushaf, activeProfile]);

  const useAnalyticalWords = isAnalyticalSplitActive(activeProfile);
  const getSurahWords = (s: SurahData) =>
    useAnalyticalWords ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;
  const getSurahAvgAyahWords = (s: SurahData) =>
    useAnalyticalWords && s.totalAyahs > 0
      ? Number(((s.totalAnalyticalUnits ?? s.totalWords) / s.totalAyahs).toFixed(2))
      : s.avgAyahLengthWords;

  const totalQuranWords = useMemo(
    () => surahs.reduce((sum, s) => sum + getSurahWords(s), 0),
    [surahs, useAnalyticalWords]
  );
  const totalQuranAyahs = useMemo(
    () => surahs.reduce((sum, s) => sum + s.totalAyahs, 0),
    [surahs]
  );

  // Dynamic executive snapshot values
  const snapshotMetrics = useMemo(() => {
    const c1 = clustersStats[0];
    const c6 = clustersStats[5];
    const c7 = clustersStats[6];
    const c1Avg = c1?.avgAyahWords ?? 0;
    const c7Avg = c7?.avgAyahWords ?? 0;
    const dropPct = c1Avg > 0 ? Math.round(((c1Avg - c7Avg) / c1Avg) * 100) : 0;
    const c7Surahs = c7?.totalSurahs ?? 0;
    return {
      c1Avg,
      c7Avg,
      dropPct,
      c6Surahs: c6?.totalSurahs ?? 0,
      c7Surahs,
      c7SurahsPct: surahs.length > 0 ? Number(((c7Surahs / surahs.length) * 100).toFixed(1)) : 0,
      c7WordsPct: c7?.percentageOfQuranWords ?? 0,
    };
  }, [clustersStats, surahs.length]);

  // Graded spectrum values for the 7 clusters
  const spectrumData = useMemo(() => {
    const rawValues = clustersStats.map(stat => {
      switch (spectrumMetric) {
        case 'rhythm':
          return stat.avgAyahWords;
        case 'wordsPct':
          return stat.percentageOfQuranWords;
        case 'cohesion':
          return stat.intraClusterCohesion;
        case 'surahCount':
          return stat.totalSurahs;
      }
    });
    const minVal = Math.min(...rawValues);
    const maxVal = Math.max(...rawValues);
    const span = maxVal - minVal;

    return clustersStats.map((stat, idx) => {
      const val = rawValues[idx];
      const ratio = span > 0 ? (val - minVal) / span : 0.5;
      const heightPct = maxVal > 0 ? Math.max(20, Math.round((val / maxVal) * 100)) : 50;
      const stop = getHeatmapColorByRatio(ratio, isLight);
      return {
        stat,
        val,
        heightPct,
        stop,
      };
    });
  }, [clustersStats, spectrumMetric, isLight]);

  const inspectedCluster = useMemo(() => {
    if (inspectedClusterId === null) return null;
    if (inspectedClusterId === 0) return 'all';
    return clustersStats.find(c => c.clusterDef.id === inspectedClusterId) || null;
  }, [inspectedClusterId, clustersStats]);

  const drawerSearchParsed = useMemo(
    () => parseSearchQuery(drawerSurahQuery),
    [drawerSurahQuery]
  );

  const filteredDrawerSurahs = useMemo(() => {
    const baseList =
      inspectedCluster === 'all'
        ? surahs
        : inspectedCluster
          ? inspectedCluster.surahs
          : [];
    if (!drawerSurahQuery.trim()) return baseList;
    if (drawerSearchParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    return baseList.filter(s =>
      engine.isTextMatch(s.name, drawerSurahQuery, { mode: 'orthographic', dotlessSearch: false }) ||
      drawerSearchParsed.terms.some(t => s.englishName.toLowerCase().includes(t.toLowerCase()) || s.number.toString() === t)
    );
  }, [inspectedCluster, surahs, drawerSurahQuery, drawerSearchParsed]);

  const navItems: ResearchLabNavItem[] = [
    { id: 'overview', label: 'ملخص العناقيد', icon: <Layers className="w-3.5 h-3.5" />, count: '7+1' },
    { id: 'rhythm-volume', label: 'الإيقاع والحجم', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'homogeneity-clr', label: 'التجانس وCLR', icon: <Activity className="w-3.5 h-3.5" />, count: '5D' },
    { id: 'heatmap', label: 'كثافة الحروف', icon: <Flame className="w-3.5 h-3.5" />, count: String(categoryCount) },
    { id: 'lexical', label: 'التنوع المعجمي', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'table', label: 'الجدول البانورامي', icon: <TableIcon className="w-3.5 h-3.5" /> },
  ];

  const openClusterInspector = (clusterId: number) => {
    setDrawerSurahQuery('');
    setInspectedClusterId(clusterId);
  };

  const formatSpectrumValue = (val: number) => {
    if (spectrumMetric === 'rhythm') return `${val}`;
    if (spectrumMetric === 'surahCount') return `${val}`;
    return `${val}%`;
  };

  const spectrumUnitLabel =
    spectrumMetric === 'rhythm'
      ? 'متوسط الكلمات / آية'
      : spectrumMetric === 'wordsPct'
        ? 'الحصة من كلمات المصحف'
        : spectrumMetric === 'cohesion'
          ? 'التجانس الحرفي (1 - √JSD)'
          : 'عدد السور في العنقود';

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

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const buildForScope = (scope: 'all' | 'selected') => () => {
      const syncedState = activeView === 'lexical' ? lexicalExportStateRef.current : null;
      let lexicalResults: ClusterLexicalAnalysisResult[];
      let lexicalOptions: LexicalFilterOptions;
      let effectiveNormLevel: LexicalNormalizationLevel;

      if (syncedState && syncedState.results.length > 0) {
        lexicalResults = syncedState.results;
        lexicalOptions = syncedState.options;
        effectiveNormLevel = syncedState.normLevel;
      } else {
        lexicalOptions = resolveEffectiveLexicalOptions(DEFAULT_LEXICAL_OPTIONS, activeProfile);
        effectiveNormLevel = 'L3';
        const surahsTokenMap = buildSurahsTokenizationMap(corpus, activeProfile);
        lexicalResults = computeSahabaClustersAnalysis({
          surahs,
          surahsTokenMap,
          effectiveLexicalOptions: lexicalOptions,
          activeProfile,
          effectiveNormLevel,
        });
      }

      return buildSahabaClustersExportPayload({
        clustersStats,
        fatihahSurah,
        allSurahs: surahs,
        letterStats,
        lexicalResults,
        lexicalOptions,
        effectiveNormLevel,
        activeView,
        focusedClusterId,
        useAnalyticalWords,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
        scope,
      });
    };

    const scopes: ExportScopeOption[] = [];
    if (focusedClusterId !== null) {
      const focused = clustersStats.find(c => c.clusterDef.id === focusedClusterId);
      if (focused) {
        scopes.push({
          scope: 'selected',
          label: `${focused.clusterDef.name} فقط`,
          count: focused.totalSurahs,
          totalAvailableCount: surahs.length,
          description: 'يصدّر بيانات العنقود المحدد فقط شاملة السور وكثافة الحروف والتنوع المعجمي.',
          buildPayload: buildForScope('selected'),
        });
      }
    }

    scopes.push({
      scope: 'all',
      label: `كامل العناقيد السبعة والفاتحة (${surahs.length} سورة)`,
      count: surahs.length,
      totalAvailableCount: surahs.length,
      description: 'يفصل ملخص العناقيد، وخريطة الـ 114 سورة، وكثافة الحروف، والتنوع المعجمي (HD-D/MTLD)، والكلمات العليا في جداول مستقلة.',
      buildPayload: buildForScope('all'),
    });

    return scopes;
  }, [
    activeView,
    activeProfile,
    corpus,
    surahs,
    clustersStats,
    fatihahSurah,
    letterStats,
    focusedClusterId,
    useAnalyticalWords,
    exportMushafMeta,
    exportStandardMeta,
  ]);

  return (
    <div className="space-y-3 w-full max-w-full min-w-0">
      {/* Compact Room Header (Letter Extremes visual discipline) */}
      <header
        className={`rounded-[8px] border px-3.5 py-2.5 transition-colors ${
          isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 w-full">
          <div className="flex-1 min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-1 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[1px] shrink-0" />
              <h1
                className={`font-cat-large-h3-resp font-bold font-heading tracking-tight truncate ${
                  isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                }`}
              >
                عناقيد السور السبعة — تحزيب الصحابة المأثور (فَمِي بِشَوْقٍ)
              </h1>
            </div>

            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums ${
                isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
              }`}
            >
              <span>{activeMushaf === 'madani' ? 'مصحف المدينة (ورش)' : 'مصحف الكوفي (حفص)'}</span>
              <span className="text-[#B8935F]" aria-hidden="true">·</span>
              <span>7 أحزاب + الفاتحة مستقلة</span>
              <span className="text-[#B8935F]" aria-hidden="true">·</span>
              <span>{surahs.length} سورة</span>
              <span className="text-[#B8935F]" aria-hidden="true">·</span>
              <span>{totalQuranAyahs.toLocaleString('en-US')} آية</span>
              <span className="text-[#B8935F]" aria-hidden="true">·</span>
              <span>{totalQuranWords.toLocaleString('en-US')} كلمة</span>
              {!isBaselineActive && (
                <>
                  <span className="text-[#B8935F]" aria-hidden="true">·</span>
                  <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                    {activeProfile.name} ({categoryCount} فئة)
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 justify-start lg:justify-end">
            <button
              type="button"
              onClick={() => openClusterInspector(0)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                inspectedClusterId === 0
                  ? isLight
                    ? 'bg-[#E8F1EF] border-[#1A5C5C]/40 text-[#1A5C5C] font-bold'
                    : 'bg-[#183130] border-[#2B7470]/60 text-[#79A9A0] font-bold'
                  : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/40 hover:bg-[#F1ECE0]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60 hover:bg-[#192826]'
              }`}
              title={`استعراض والبحث في السور الـ ${surahs.length} بحسب العنقود`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>السور ({surahs.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMethodologyDrawerOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isMethodologyDrawerOpen
                  ? isLight
                    ? 'bg-[#E8F1EF] border-[#1A5C5C]/40 text-[#1A5C5C] font-bold'
                    : 'bg-[#183130] border-[#2B7470]/60 text-[#79A9A0] font-bold'
                  : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/40 hover:bg-[#F1ECE0]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60 hover:bg-[#192826]'
              }`}
              title="فتح الشرح العلمي المفصل والضوابط المنهجية"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>المنهجية</span>
            </button>

            <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Compact Horizontal View Switcher (< lg) */}
      <div className="lg:hidden">
        <div
          className={`p-1 rounded-[8px] border flex items-center gap-1 overflow-x-auto no-scrollbar ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}
          role="tablist"
          aria-label="أدوات العناقيد السبعة"
        >
          {navItems.map((item) => {
            const isActive = item.id === activeView;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveView(item.id as ClustersNavId)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? isLight
                      ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                      : 'bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : isLight
                      ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2]'
                      : 'text-[#A8BCB9] hover:text-[#F4F0E7] hover:bg-[#172322]'
                }`}
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">({item.count})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Narrow Sticky Sidebar + Expanded Desktop Stage */}
      <div className="flex flex-col lg:flex-row items-start gap-3.5 w-full min-w-0">
        <aside
          className={`hidden lg:flex flex-col w-44 xl:w-48 shrink-0 sticky top-3 rounded-[8px] border p-2 space-y-1 ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}
          aria-label="أدوات غرفة العناقيد"
        >
          <div
            className={`px-2 py-1 text-[11px] font-mono font-bold border-b mb-0.5 ${
              isLight ? 'text-[#53605E] border-[#DED8C9]' : 'text-[#8B9B96] border-[#33433F]'
            }`}
          >
            محاور التحليل
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = item.id === activeView;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id as ClustersNavId)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-[6px] text-xs font-sans-arabic text-right transition-colors cursor-pointer ${
                    isActive
                      ? isLight
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                        : 'bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : isLight
                        ? 'text-[#0F1419] hover:bg-[#EFECE2]'
                        : 'text-[#C7CEC9] hover:bg-[#172322] hover:text-[#F4F0E7]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {item.icon && <span className="shrink-0">{item.icon}</span>}
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono text-[10px] tabular-nums shrink-0 ${
                        isActive ? 'text-[#F4F0E7]/90' : isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Viewport Stage */}
        <main className="flex-1 min-w-0 w-full">
          {/* VIEW 1 (DEFAULT): GRADED SPECTRUM + CONCISE 7 CLUSTERS + AL-FATIHAH */}
          {activeView === 'overview' && (
            <div className="space-y-3">
              {/* Row 1: 4-Card Macro Summary Strip (Letter Extremes style with Dark Teal Highlight Card) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div
                  className={`p-2.5 sm:p-3 rounded-[8px] border ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                  }`}
                >
                  <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-0.5">
                    التنظيم العام
                  </div>
                  <div className="font-cat-large-body-lg-resp font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                    7 عناقيد + الفاتحة
                  </div>
                  <div className="text-[10px] font-mono text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                    {surahs.length} سورة · تغطية كاملة
                  </div>
                </div>

                <div
                  className={`p-2.5 sm:p-3 rounded-[8px] border ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                  }`}
                >
                  <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-0.5">
                    انحدار طول الآية
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                    {snapshotMetrics.c1Avg} ← {snapshotMetrics.c7Avg} ك/آ
                  </div>
                  <div className="text-[10px] font-mono text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                    تدرج تنازلي (-{snapshotMetrics.dropPct}%)
                  </div>
                </div>

                <div
                  className={`p-2.5 sm:p-3 rounded-[8px] border ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                  }`}
                >
                  <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-0.5">
                    العنقود السادس (ق)
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                    {snapshotMetrics.c6Surahs} سورة
                  </div>
                  <div className="text-[10px] font-mono text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                    الصافات (37) ← ق (50)
                  </div>
                </div>

                {/* Highlight Card matching Letter Extremes Card 4 */}
                <div
                  style={{
                    backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
                    borderColor: isLight ? '#B8935F' : '#C5A16A',
                    color: '#F4F0E7',
                  }}
                  className="p-2.5 sm:p-3 rounded-[8px] border"
                >
                  <div className="text-[10px] font-bold text-[#F4F0E7]/85 mb-0.5">
                    حزب المفصل (C7)
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-[#F4F0E7] flex items-baseline gap-1.5">
                    <span>{snapshotMetrics.c7Surahs} سورة</span>
                    <span className="text-xs font-extrabold text-[#C5A16A]">
                      ({snapshotMetrics.c7SurahsPct}%)
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-[#F4F0E7]/90 mt-0.5 tabular-nums">
                    {snapshotMetrics.c7WordsPct}% من كلمات المصحف
                  </div>
                </div>
              </div>

              {/* Row 2: Compact Standalone Al-Fatihah Bar */}
              {fatihahSurah && (
                <div
                  className={`rounded-[8px] px-3.5 py-2.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                    isLight
                      ? 'bg-[#F7F2E8] border-[#B8935F]/50'
                      : 'bg-[#121C1B] border-[#C5A16A]/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                    <span className="font-mono text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                      #1
                    </span>
                    <h2 className="font-bold font-cat-large-body-lg-resp font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatSurahName(fatihahSurah.name)} · أم القرآن (مستقلة عن الأحزاب السبعة)
                    </h2>
                    <span className="hidden md:inline text-[#B8935F]" aria-hidden="true">·</span>
                    <div
                      className={`text-[11px] font-mono tabular-nums ${
                        isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
                      }`}
                    >
                      {fatihahSurah.totalAyahs} آيات · {getSurahWords(fatihahSurah)} كلمة · {fatihahSurah.totalChars} حرفاً · {getSurahAvgAyahWords(fatihahSurah)} ك/آ
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSurah(fatihahSurah)}
                    className={`px-3 py-1 rounded-[6px] text-xs font-mono font-bold transition-colors inline-flex items-center gap-1 cursor-pointer shrink-0 border whitespace-nowrap ${
                      isLight
                        ? 'bg-[#FBF9F2] hover:bg-[#EFECE2] text-[#8C6B37] border-[#B8935F]/60'
                        : 'bg-[#172322] hover:bg-[#1D2D2B] text-[#C5A16A] border-[#C5A16A]/45'
                    }`}
                  >
                    <span>فحص الفاتحة</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Row 3: Interactive 7-Cluster Graded Spectrum Track (Inspired by Letter Extremes) */}
              <div
                className={`rounded-[8px] p-3 sm:p-3.5 border space-y-2.5 ${
                  isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      المعلَم الطيفي للعناقيد السبعة
                    </h3>
                    <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                      — {spectrumUnitLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div
                      className={`inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-[6px] border ${
                        isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                      }`}
                    >
                      {(
                        [
                          { id: 'rhythm', label: 'متوسط الآية' },
                          { id: 'wordsPct', label: 'حصة الكلمات %' },
                          { id: 'cohesion', label: 'التجانس %' },
                          { id: 'surahCount', label: 'عدد السور' },
                        ] as { id: SpectrumMetric; label: string }[]
                      ).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSpectrumMetric(tab.id)}
                          className={`px-2 py-1 rounded-[4px] text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                            spectrumMetric === tab.id
                              ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                              : isLight
                                ? 'text-[#53605E] hover:text-[#0F1419]'
                                : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {focusedClusterId !== null && (
                      <button
                        type="button"
                        onClick={() => setFocusedClusterId(null)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-mono border border-[#B8935F]/45 text-[#8C6B37] dark:text-[#C5A16A] hover:bg-[#B8935F]/10 cursor-pointer whitespace-nowrap"
                      >
                        <X className="w-3 h-3" />
                        <span>إلغاء التمييز</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Spectrum Track Columns */}
                <div className="overflow-x-auto pb-1">
                  <div className="grid grid-cols-7 gap-2 min-w-[540px] h-36 items-end pt-4 px-1">
                    {spectrumData.map(({ stat, val, heightPct, stop }) => {
                      const cDef = stat.clusterDef;
                      const isSelected = focusedClusterId === cDef.id;
                      return (
                        <button
                          key={cDef.id}
                          type="button"
                          onClick={() => setFocusedClusterId(isSelected ? null : cDef.id)}
                          className="h-full flex flex-col justify-end items-center gap-1 group cursor-pointer text-center focus-visible:outline-none"
                          title={`${cDef.name} (${cDef.traditionalLabel}) · ${cDef.countRule}\nانقر لتمييز البطاقة أو فحص السور`}
                        >
                          <span
                            className={`text-[11px] font-mono font-bold tabular-nums transition-colors ${
                              isSelected
                                ? 'text-[#1A5C5C] dark:text-[#C5A16A]'
                                : isLight
                                  ? 'text-[#0F1419]'
                                  : 'text-[#F4F0E7]'
                            }`}
                          >
                            {formatSpectrumValue(val)}
                          </span>

                          <div className="w-full flex-1 flex items-end justify-center min-h-[32px]">
                            <div
                              style={{
                                height: `${heightPct}%`,
                                backgroundColor: stop.bg,
                                borderColor: isSelected
                                  ? isLight
                                    ? '#0F1419'
                                    : '#F4F0E7'
                                  : stop.border,
                              }}
                              className={`w-full max-w-[68px] rounded-t-[4px] border transition-all flex items-end justify-center pb-1 ${
                                isSelected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A]' : 'group-hover:opacity-90'
                              }`}
                            >
                              <span
                                style={{ color: stop.text }}
                                className="text-[10px] font-mono font-bold tabular-nums"
                              >
                                C{cDef.id}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-center gap-1 w-full truncate">
                            <span
                              className="w-1.5 h-1.5 rounded-[1px] shrink-0"
                              style={{ backgroundColor: cDef.color }}
                              aria-hidden="true"
                            />
                            <span
                              className={`text-[11px] font-heading font-bold truncate ${
                                isSelected
                                  ? 'text-[#1A5C5C] dark:text-[#C5A16A]'
                                  : isLight
                                    ? 'text-[#53605E]'
                                    : 'text-[#B7C1BC]'
                              }`}
                            >
                              {cDef.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
                                ? 'ثلاث عشرة + ق'
                                : cDef.traditionalLabel}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Compact 7-Stop Legend Footer */}
                <div
                  className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono ${
                    isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#23302D] text-[#A8BCB9]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span>تدرج المقياس:</span>
                    <span className="text-[#7B8885]">أدنى</span>
                    <div className="flex items-center gap-0.5">
                      {getHeatmapStops(isLight).slice(1).map(s => (
                        <span
                          key={s.level}
                          className="w-3.5 h-2.5 rounded-[2px] border inline-block"
                          style={{ backgroundColor: s.bg, borderColor: s.border }}
                        />
                      ))}
                    </div>
                    <span className="text-[#7B8885]">أعلى</span>
                  </div>
                  <span>انقر على أي عمود لتمييز عنقوده أدناه</span>
                </div>
              </div>

              {/* Row 4: Concise 7-Cluster Summary Grid (4 cols on xl, fits cleanly without bloat) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {clustersStats.map((stat) => {
                  const cDef = stat.clusterDef;
                  const isFocused = focusedClusterId === cDef.id;
                  return (
                    <div
                      key={cDef.id}
                      onClick={() => setFocusedClusterId(isFocused ? null : cDef.id)}
                      title={cDef.description}
                      className={`rounded-[8px] p-3 border flex flex-col justify-between gap-2.5 transition-colors cursor-pointer ${
                        isFocused
                          ? isLight
                            ? 'bg-[#F7F2E8] border-[#1A5C5C] ring-1 ring-[#1A5C5C]'
                            : 'bg-[#162C29] border-[#C5A16A] ring-1 ring-[#C5A16A]'
                          : isLight
                            ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/50'
                            : 'bg-[#172322] border-[#33433F] hover:border-[#2B7470]/60'
                      }`}
                    >
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-[2px] shrink-0"
                              style={{ backgroundColor: cDef.color }}
                              aria-hidden="true"
                            />
                            <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                              {cDef.name} · {cDef.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ') ? 'ثلاث عشرة + ق' : cDef.traditionalLabel}
                            </h3>
                          </div>
                          <div
                            className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                              isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
                            }`}
                          >
                            سور {cDef.startSurah}–{cDef.endSurah} · {stat.totalSurahs} سورة ({stat.meccanCount} مك / {stat.medinanCount} مد)
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openClusterInspector(cDef.id);
                          }}
                          className={`px-2 py-1 rounded-[6px] text-[11px] font-mono font-bold border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                            isLight
                              ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#E8F1EF]'
                              : 'bg-[#121C1B] border-[#33433F] text-[#79A9A0] hover:bg-[#183130]'
                          }`}
                        >
                          السور ({stat.totalSurahs})
                        </button>
                      </div>

                      {/* Crisp 3-Metric Tabular Strip */}
                      <div
                        className={`grid grid-cols-3 gap-1.5 py-1.5 px-2 rounded-[6px] border text-center font-mono tabular-nums ${
                          isLight ? 'bg-[#F7F4EA] border-[#E8E2D6]' : 'bg-[#121C1B] border-[#23302D]'
                        }`}
                      >
                        <div>
                          <span className={`text-[10px] block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            الآيات
                          </span>
                          <strong className="text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                            {stat.totalAyahs.toLocaleString('en-US')}
                          </strong>
                        </div>

                        <div>
                          <span className={`text-[10px] block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            الكلمات
                          </span>
                          <strong className="text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                            {stat.percentageOfQuranWords}%
                          </strong>
                        </div>

                        <div>
                          <span className={`text-[10px] block ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            ك/آ · تجانس
                          </span>
                          <strong className="text-xs text-[#1A5C5C] dark:text-[#79A9A0]">
                            {stat.avgAyahWords} · {stat.intraClusterCohesion}%
                          </strong>
                        </div>
                      </div>

                      {/* 1-Line CLR Footer */}
                      <div
                        className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums pt-1 border-t ${
                          isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#23302D] text-[#A8BCB9]'
                        }`}
                      >
                        <span className="truncate font-heading">
                          CLR الأبعد: #{stat.clrProfile.furthestSurahNumber}{' '}
                          {formatSurahName(stat.clrProfile.furthestSurahName)}
                        </span>
                        <span className="shrink-0">
                          {!stat.clrProfile.isOutlierTestEligible
                            ? 'وصفي (n<10)'
                            : `M=${stat.clrProfile.maxModifiedZ?.toFixed(2)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 2: RHYTHM, MAKKI/MADANI & VOLUME */}
          {activeView === 'rhythm-volume' && (
            <SahabaClustersCharts
              section="rhythm-volume"
              surahs={surahs}
              similarityMatrix={similarityMatrix}
              onSelectSurah={onSelectSurah}
            />
          )}

          {/* VIEW 3: MULTI-DIMENSIONAL HOMOGENEITY & CLR */}
          {activeView === 'homogeneity-clr' && (
            <SahabaClustersCharts
              section="homogeneity-clr"
              surahs={surahs}
              similarityMatrix={similarityMatrix}
              onSelectSurah={onSelectSurah}
            />
          )}

          {/* VIEW 4: LETTER DENSITY HEATMAP */}
          {activeView === 'heatmap' && (
            <SahabaLetterHeatmap
              surahs={surahs}
              letterStats={letterStats}
              onSelectSurah={onSelectSurah}
            />
          )}

          {/* VIEW 5: LEXICAL DIVERSITY (HD-D / MTLD / TOP WORDS) */}
          {activeView === 'lexical' && (
            <SahabaClusterWordsAnalysis
              surahs={surahs}
              onSelectSurah={onSelectSurah}
              onLexicalExportStateChange={handleLexicalExportStateChange}
            />
          )}

          {/* VIEW 6: PANORAMIC COMPARISON TABLE */}
          {activeView === 'table' && (
            <div
              className={`rounded-[8px] border overflow-hidden transition-colors ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
              }`}
            >
              <div
                className={`px-4 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  isLight ? 'border-[#E8E2D6]' : 'border-[#33433F]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <TableIcon className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                  <h2 className="font-bold text-sm font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                    الجدول البانورامي للأحزاب السبعة والفاتحة
                  </h2>
                </div>
                <span className={`text-[11px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  انقر على أي صف لاستعراض سور العنقود · {activeMushaf === 'madani' ? 'ورش' : 'حفص'}
                  {!isBaselineActive ? ` · ${activeProfile.name} (${categoryCount} فئة)` : ''}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono text-right border-collapse tabular-nums min-w-[820px]">
                  <thead>
                    <tr
                      className={`border-b font-bold ${
                        isLight
                          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                          : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A]'
                      }`}
                    >
                      <th className="py-2.5 px-3">العنقود</th>
                      <th className="py-2.5 px-3">المسمى الأثري</th>
                      <th className="py-2.5 px-3">نطاق السور</th>
                      <th className="py-2.5 px-3 text-center">العدد</th>
                      <th className="py-2.5 px-3 text-center">مكي / مدني</th>
                      <th className="py-2.5 px-3 text-center">الآيات</th>
                      <th className="py-2.5 px-3 text-center">الكلمات</th>
                      <th className="py-2.5 px-3 text-center">متوسط الآية</th>
                      <th className="py-2.5 px-3 text-center">الحروف (1-√JSD)</th>
                      <th className="py-2.5 px-3">الأبعد (CLR)</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#23302D]'}`}>
                    {fatihahSurah && (
                      <tr
                        onClick={() => onSelectSurah(fatihahSurah)}
                        className={`cursor-pointer transition-colors ${
                          isLight
                            ? 'bg-[#F7F2E8] hover:bg-[#EFECE2] text-[#8C6B37]'
                            : 'bg-[#1E1A12] hover:bg-[#2A2416] text-[#C5A16A]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-bold">الفاتحة</td>
                        <td className="py-2.5 px-3 font-heading">أم القرآن</td>
                        <td className="py-2.5 px-3 font-heading">سورة الفاتحة (1)</td>
                        <td className="py-2.5 px-3 text-center">1</td>
                        <td className="py-2.5 px-3 text-center">مكية</td>
                        <td className="py-2.5 px-3 text-center">{fatihahSurah.totalAyahs}</td>
                        <td className="py-2.5 px-3 text-center">{getSurahWords(fatihahSurah)}</td>
                        <td className="py-2.5 px-3 text-center font-bold">{getSurahAvgAyahWords(fatihahSurah)} ك</td>
                        <td className="py-2.5 px-3 text-center text-[11px]">—</td>
                        <td className="py-2.5 px-3 text-[11px]">مستقلة</td>
                      </tr>
                    )}

                    {clustersStats.map((stat) => {
                      const cDef = stat.clusterDef;
                      const rhythmStop = getHeatmapColorByRatio(
                        Math.min(1, Math.max(0, (stat.avgAyahWords - 4) / 20)),
                        isLight
                      );
                      return (
                        <tr
                          key={cDef.id}
                          onClick={() => openClusterInspector(cDef.id)}
                          className={`cursor-pointer transition-colors ${
                            isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="w-2 h-2 rounded-[2px] shrink-0"
                                style={{ backgroundColor: cDef.color }}
                                aria-hidden="true"
                              />
                              <span>{cDef.name}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                            {cDef.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ') ? 'ثلاث عشرة (ملحقة بـ ق)' : cDef.traditionalLabel}
                          </td>
                          <td className={`py-2.5 px-3 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            {cDef.countRule}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold">{stat.totalSurahs}</td>
                          <td className={`py-2.5 px-3 text-center ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            {stat.meccanCount} / {stat.medinanCount}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {stat.totalAyahs.toLocaleString('en-US')} ({stat.percentageOfQuranAyahs}%)
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {stat.totalWords.toLocaleString('en-US')} ({stat.percentageOfQuranWords}%)
                          </td>
                          <td
                            className="py-2.5 px-3 text-center font-bold border-x"
                            style={{
                              backgroundColor: rhythmStop.bg,
                              color: rhythmStop.text,
                              borderColor: rhythmStop.border,
                            }}
                          >
                            {stat.avgAyahWords} ك
                          </td>
                          <td
                            className="py-2.5 px-3 text-center font-bold text-[#1A5C5C] dark:text-[#79A9A0]"
                            title={`الوسيط: ${stat.homogeneityDimensions.letters_jsd.median.toFixed(2)}% | IQR: ${stat.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%`}
                          >
                            {stat.intraClusterCohesion}%
                          </td>
                          <td className="py-2.5 px-3 text-[11px] font-heading">
                            #{stat.clrProfile.furthestSurahNumber} {formatSurahName(stat.clrProfile.furthestSurahName)}{' '}
                            <span className="font-mono text-[10px] opacity-80">
                              ({!stat.clrProfile.isOutlierTestEligible
                                ? 'n<10'
                                : `M=${stat.clrProfile.maxModifiedZ?.toFixed(2)}`})
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ON-DEMAND DRAWER 1: METHODOLOGY & GUARDRAILS */}
      <LabDrawer
        isOpen={isMethodologyDrawerOpen}
        onClose={() => setIsMethodologyDrawerOpen(false)}
        title="المنهجية العلمية وضوابط تحزيب الصحابة"
        subtitle="الإطار الإحصائي المعتمد للتجانس (1-√JSD, CLR n≥10) والتنوع المعجمي (HD-D, MTLD) وتأصيل سورة ق"
        icon={<BookOpen className="w-4 h-4" />}
        widthClassName="w-full sm:w-[600px] md:w-[700px] max-w-full"
      >
        <ClusteringMethodologyExplainer defaultExpanded={true} />
      </LabDrawer>

      {/* ON-DEMAND DRAWER 2: CLUSTER SURAHS INSPECTOR & GLOBAL SURAH SEARCH */}
      <LabDrawer
        isOpen={inspectedClusterId !== null}
        onClose={() => setInspectedClusterId(null)}
        title={
          inspectedCluster === 'all'
            ? `استعراض وبحث السور (${surahs.length} سورة)`
            : inspectedCluster
              ? `${inspectedCluster.clusterDef.name}: ${inspectedCluster.clusterDef.traditionalLabel}`
              : 'تفصيل سور العنقود'
        }
        subtitle={
          inspectedCluster === 'all'
            ? 'ابحث باسم السورة أو رقمها للانتقال مباشرة إلى بصمتها أو المقارنة'
            : inspectedCluster
              ? `${inspectedCluster.clusterDef.subtitle} · ${inspectedCluster.totalSurahs} سور · ${inspectedCluster.totalWords.toLocaleString('en-US')} كلمة`
              : undefined
        }
        icon={<Layers className="w-4 h-4" />}
      >
        {inspectedCluster && (
          <div className="space-y-3.5">
            {/* Quick Cluster Switcher Tabs inside Drawer */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openClusterInspector(0)}
                className={`px-2 py-1 rounded-[6px] text-[11px] font-mono border cursor-pointer ${
                  inspectedClusterId === 0
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white border-[#1A5C5C] font-bold'
                    : isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                }`}
              >
                الكل ({surahs.length})
              </button>
              {clustersStats.map((st) => (
                <button
                  key={st.clusterDef.id}
                  type="button"
                  onClick={() => openClusterInspector(st.clusterDef.id)}
                  className={`px-2 py-1 rounded-[6px] text-[11px] font-mono border cursor-pointer ${
                    inspectedClusterId === st.clusterDef.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white border-[#1A5C5C] font-bold'
                      : isLight
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
                        : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                  }`}
                >
                  C{st.clusterDef.id} ({st.totalSurahs})
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="space-y-1">
              <div className="relative">
                <Search className={`w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#7B8885]' : 'text-[#8B9B96]'}`} />
                <input
                  type="text"
                  value={drawerSurahQuery}
                  onChange={(e) => setDrawerSurahQuery(e.target.value)}
                  placeholder="ابحث باسم السورة أو رقمها..."
                  className={`w-full pr-9 pl-3 py-2 rounded-[6px] border text-xs outline-none ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
                  }`}
                />
              </div>
              {drawerSurahQuery.trim() && drawerSearchParsed.kind === 'invalid' && (
                <p role="alert" className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                  {drawerSearchParsed.error}
                </p>
              )}
            </div>

            {/* Cluster Description, Dominant Letters & CLR summary for single cluster */}
            {inspectedCluster !== 'all' && (
              <div
                className={`p-3 rounded-[6px] border text-xs font-mono space-y-2 ${
                  isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                }`}
              >
                <p className={`text-xs font-sans-arabic leading-relaxed ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                  {inspectedCluster.clusterDef.description}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#DED8C9]/70 dark:border-[#23302D] tabular-nums">
                  <span>تجانس الحروف (1-√JSD): <strong>{inspectedCluster.intraClusterCohesion}%</strong></span>
                  <span>IQR: {inspectedCluster.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                  <span className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>الأحرف الأبرز:</span>
                  {inspectedCluster.dominantLetters.slice(0, 4).map(l => (
                    <span
                      key={l.letter}
                      className={`px-1.5 py-0.5 rounded-[4px] border ${
                        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                      }`}
                    >
                      {l.letter} ({l.percentage}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Surahs List */}
            {drawerSurahQuery.trim() && drawerSearchParsed.kind === 'invalid' ? (
              <div className="py-8 text-center text-xs font-sans-arabic text-amber-700 dark:text-amber-300">
                {drawerSearchParsed.error || 'صيغة البحث غير صالحة.'}
              </div>
            ) : filteredDrawerSurahs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7B8885]">
                لا توجد نتائج مطابقة للبحث.
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredDrawerSurahs.map((s) => {
                  const isSpecialQaf = s.number === 50;
                  return (
                    <div
                      key={s.number}
                      className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 transition-colors ${
                        isSpecialQaf
                          ? isLight
                            ? 'bg-[#F7F2E8] border-[#B8935F]'
                            : 'bg-[#262118] border-[#C5A16A]/60'
                          : isLight
                            ? 'bg-[#F7F4EA] border-[#DED8C9] hover:border-[#1A5C5C]/40'
                            : 'bg-[#121C1B] border-[#33433F] hover:border-[#2B7470]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#7B8885] tabular-nums">#{s.number}</span>
                          <span className="font-heading font-bold text-sm truncate">{formatSurahName(s.name)}</span>
                          <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                            {s.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                          {isSpecialQaf && (
                            <span className="text-[10px] font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                              (سورة ق)
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#8B9B96]'}`}>
                          {s.totalAyahs} آية · {getSurahWords(s).toLocaleString('en-US')} كلمة · {getSurahAvgAyahWords(s)} ك/آية
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onCompare && s.number !== 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedClusterId(null);
                              onCompare(1, s.number);
                            }}
                            title="مقارنة مع الفاتحة"
                            className={`p-1.5 rounded-[6px] border text-xs cursor-pointer transition-colors ${
                              isLight
                                ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#53605E] hover:text-[#1A5C5C]'
                                : 'bg-[#172322] border-[#33433F] text-[#A8BCB9] hover:text-[#79A9A0]'
                            }`}
                          >
                            <GitCompare className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedClusterId(null);
                            onSelectSurah(s);
                          }}
                          className="px-2.5 py-1 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-[#F4F0E7] text-xs font-mono font-bold cursor-pointer transition-colors"
                        >
                          تحليل
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </LabDrawer>
    </div>
  );
};
