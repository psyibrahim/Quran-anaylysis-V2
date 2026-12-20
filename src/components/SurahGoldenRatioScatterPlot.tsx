import React, { useState, useMemo, useCallback } from 'react';
import { 
  Sparkles, 
  Search, 
  RotateCcw, 
  ZoomIn, 
  ZoomOut, 
  Layers, 
  ArrowLeftRight, 
  AlertCircle, 
  ExternalLink, 
  Scale, 
  TrendingUp,
  Focus,
  Eye,
  EyeOff
} from 'lucide-react';
import { SurahData } from '../types';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { 
  SCATTER_METRICS, 
  METRIC_CATEGORIES, 
  ScatterMetricId, 
  getSurahMetricValue, 
  calculatePearsonCorrelation, 
  calculateSpearmanCorrelation, 
  calculateLinearRegression, 
  getCorrelationInterpretation, 
  CANONICAL_REVELATION_ORDER,
  DynamicScatterReferenceContext
} from '../utils/scatterMetrics';
import { 
  calculateQuranGoldenRatioStats, 
  QuranGoldenRatioGlobalStats 
} from '../utils/goldenRatioStats';
import { PHI, PHI_INV } from '../utils/goldenRatio';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';
import { ExportMenu } from './export/ExportMenu';
import {
  buildScatterPlotExportPayload,
  type ExportScopeOption,
} from '../export';

interface SurahGoldenRatioScatterPlotProps {
  surahs: SurahData[];
  selectedSurahNumber: number;
  onSelectSurah: (surahNumber: number) => void;
  onOpenDetailModal?: (surahNumber: number) => void;
  isDark: boolean;
}

interface PointData {
  surah: SurahData;
  surahNumber: number;
  surahName: string;
  englishName: string;
  isMeccan: boolean;
  revelationType: 'Meccan' | 'Medinan';
  revelationOrder: number;
  xRaw: number;
  yRaw: number;
  xFormatted: string;
  yFormatted: string;
}

export const SurahGoldenRatioScatterPlot: React.FC<SurahGoldenRatioScatterPlotProps> = ({
  surahs,
  selectedSurahNumber,
  onSelectSurah,
  onOpenDetailModal,
  isDark
}) => {
  const isLight = !isDark;
  const corpusCtx = useSafeQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const useAnalyticalUnits = isAnalyticalSplitActive(activeProfile);

  // Global corpus statistics
  const globalStats: QuranGoldenRatioGlobalStats = useMemo(() => {
    return calculateQuranGoldenRatioStats(surahs, useAnalyticalUnits);
  }, [surahs, useAnalyticalUnits]);

  const globalMeanWords = globalStats.meanWordsPerSurah || 0;
  const globalMedianWords = globalStats.medianWordsPerSurah || 0;

  const dynamicRefCtx: DynamicScatterReferenceContext = useMemo(() => {
    const totalSurahs = surahs.length;
    const totalAyahs = surahs.reduce((sum, s) => sum + s.totalAyahs, 0);
    const totalWords = surahs.reduce(
      (sum, s) => sum + (useAnalyticalUnits ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords),
      0
    );
    const totalChars = surahs.reduce((sum, s) => sum + s.totalChars, 0);
    const meccanCount = surahs.filter(s => s.isMeccan ?? (s.revelationType === 'Meccan')).length;
    return {
      meanAyahs: totalSurahs > 0 ? totalAyahs / totalSurahs : 0,
      meanWordsPerAyah: totalAyahs > 0 ? totalWords / totalAyahs : 0,
      meanWordLength: totalWords > 0 ? totalChars / totalWords : 0,
      meccanCount,
      totalSurahs,
      totalWords,
      totalAyahs,
      useAnalyticalUnits
    };
  }, [surahs, useAnalyticalUnits]);

  // Selected axes state
  const [xAxisId, setXAxisId] = useState<ScatterMetricId>('totalWords');
  const [yAxisId, setYAxisId] = useState<ScatterMetricId>('ratioToMean');

  // Exploration controls state
  const [revelationFilter, setRevelationFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [presetFilter, setPresetFilter] = useState<'all' | 'towal' | 'hawameem' | 'mufassal' | 'phi-tier' | 'phi-inv-tier'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showReferenceLines, setShowReferenceLines] = useState<boolean>(true);
  const [showRegressionLine, setShowRegressionLine] = useState<boolean>(true);
  const [enableJitter, setEnableJitter] = useState<boolean>(false);
  const [hoveredSurahNumber, setHoveredSurahNumber] = useState<number | null>(null);

  // Zoom state: zoomLevel (1, 1.5, 2, 3), and focusTarget ('all' | 'selected' | 'cluster')
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [zoomFocus, setZoomFocus] = useState<'center' | 'selected' | 'cluster'>('center');

  // SVG Geometry (Optimized 16:9 scholarly aspect)
  const svgWidth = 860;
  const svgHeight = 460;
  const margin = { top: 32, right: 35, bottom: 55, left: 65 };
  const plotWidth = svgWidth - margin.left - margin.right;
  const plotHeight = svgHeight - margin.top - margin.bottom;

  // Metric definitions
  const xDef = SCATTER_METRICS[xAxisId] || SCATTER_METRICS.totalWords;
  const yDef = SCATTER_METRICS[yAxisId] || SCATTER_METRICS.ratioToMean;
  const isIdentity = xAxisId === yAxisId;

  // Swap axes handler
  const handleSwapAxes = useCallback(() => {
    setXAxisId(yAxisId);
    setYAxisId(xAxisId);
    setZoomLevel(1);
    setZoomFocus('center');
  }, [xAxisId, yAxisId]);

  // Compute points for all 114 surahs
  const allPoints: PointData[] = useMemo(() => {
    return surahs.map((s) => {
      const xVal = getSurahMetricValue(s, xAxisId, { meanWords: globalMeanWords, medianWords: globalMedianWords, useAnalyticalUnits });
      const yVal = getSurahMetricValue(s, yAxisId, { meanWords: globalMeanWords, medianWords: globalMedianWords, useAnalyticalUnits });
      const revOrder = CANONICAL_REVELATION_ORDER[s.number] || s.revelationOrder || s.number;

      return {
        surah: s,
        surahNumber: s.number,
        surahName: s.name,
        englishName: s.englishName,
        isMeccan: s.isMeccan ?? (s.revelationType === 'Meccan'),
        revelationType: s.revelationType,
        revelationOrder: revOrder,
        xRaw: xVal,
        yRaw: yVal,
        xFormatted: xDef.formatValue(xVal),
        yFormatted: yDef.formatValue(yVal)
      };
    });
  }, [surahs, xAxisId, yAxisId, xDef, yDef, globalMeanWords, globalMedianWords, useAnalyticalUnits]);

  // Preset filter helper sets
  const TOWAL_SURAHS = useMemo(() => new Set([2, 3, 4, 5, 6, 7, 9]), []);
  const HAWAMEEM_SURAHS = useMemo(() => new Set([40, 41, 42, 43, 44, 45, 46]), []);

  const searchParsed = useMemo(() => parseSearchQuery(searchQuery), [searchQuery]);

  // Filtered points
  const filteredPoints: PointData[] = useMemo(() => {
    if (searchQuery.trim() && searchParsed.kind === 'invalid') return [];
    return allPoints.filter((pt) => {
      if (revelationFilter !== 'all' && pt.revelationType !== revelationFilter) {
        return false;
      }
      if (presetFilter === 'towal' && !TOWAL_SURAHS.has(pt.surahNumber)) {
        return false;
      }
      if (presetFilter === 'hawameem' && !HAWAMEEM_SURAHS.has(pt.surahNumber)) {
        return false;
      }
      if (presetFilter === 'mufassal' && pt.surahNumber < 50) {
        return false;
      }
      if (presetFilter === 'phi-tier') {
        if (globalMeanWords <= 0) return false;
        const ptWords = useAnalyticalUnits ? (pt.surah.totalAnalyticalUnits ?? pt.surah.totalWords) : pt.surah.totalWords;
        const ratio = ptWords / globalMeanWords;
        if (Math.abs(ratio - PHI) / PHI > 0.25) return false;
      }
      if (presetFilter === 'phi-inv-tier') {
        if (globalMeanWords <= 0) return false;
        const ptWords = useAnalyticalUnits ? (pt.surah.totalAnalyticalUnits ?? pt.surah.totalWords) : pt.surah.totalWords;
        const ratio = ptWords / globalMeanWords;
        if (Math.abs(ratio - PHI_INV) / PHI_INV > 0.25) return false;
      }
      if (searchQuery.trim() !== '') {
        const matchName = getSharedSearchEngine().isTextMatch(pt.surahName, searchQuery, { mode: 'orthographic', dotlessSearch: false });
        const matchEng = searchParsed.terms.some(t => pt.englishName.toLowerCase().includes(t.toLowerCase()));
        const matchNum = searchParsed.terms.some(t => pt.surahNumber.toString() === t);
        if (!matchName && !matchEng && !matchNum) return false;
      }
      return true;
    });
  }, [allPoints, revelationFilter, presetFilter, searchQuery, searchParsed, TOWAL_SURAHS, HAWAMEEM_SURAHS, globalMeanWords, useAnalyticalUnits]);

  // Active selected Surah Point
  const selectedPoint = useMemo(() => {
    return allPoints.find(p => p.surahNumber === selectedSurahNumber) || allPoints[0];
  }, [allPoints, selectedSurahNumber]);

  // Currently hovered point
  const hoveredPoint = useMemo(() => {
    if (hoveredSurahNumber === null) return null;
    return allPoints.find(p => p.surahNumber === hoveredSurahNumber) || null;
  }, [allPoints, hoveredSurahNumber]);

  // Statistical calculations
  const xValues = useMemo(() => filteredPoints.map(p => p.xRaw), [filteredPoints]);
  const yValues = useMemo(() => filteredPoints.map(p => p.yRaw), [filteredPoints]);

  const pearsonR = useMemo(() => calculatePearsonCorrelation(xValues, yValues), [xValues, yValues]);
  const spearmanRho = useMemo(() => calculateSpearmanCorrelation(xValues, yValues), [xValues, yValues]);
  const regression = useMemo(() => calculateLinearRegression(xValues, yValues), [xValues, yValues]);
  const correlationInterpretation = useMemo(() => getCorrelationInterpretation(pearsonR), [pearsonR]);

  // ==========================================
  // Robust Domain & Smart Zoom Bounds Engine
  // ==========================================
  const { xMin, xMax, yMin, yMax } = useMemo(() => {
    if (filteredPoints.length === 0) {
      return { xMin: 0, xMax: 100, yMin: 0, yMax: 100 };
    }

    const fullMinX = Math.min(...filteredPoints.map(p => p.xRaw));
    const fullMaxX = Math.max(...filteredPoints.map(p => p.xRaw));
    const fullMinY = Math.min(...filteredPoints.map(p => p.yRaw));
    const fullMaxY = Math.max(...filteredPoints.map(p => p.yRaw));

    const xSpan = fullMaxX - fullMinX || 1;
    const ySpan = fullMaxY - fullMinY || 1;

    // Normal baseline bounds with subtle padding
    const baseMinX = fullMinX >= 0 && fullMinX < xSpan * 0.08 ? 0 : fullMinX - xSpan * 0.04;
    const baseMaxX = fullMaxX + xSpan * 0.04;
    const baseMinY = fullMinY >= 0 && fullMinY < ySpan * 0.08 ? 0 : fullMinY - ySpan * 0.04;
    const baseMaxY = fullMaxY + ySpan * 0.04;

    if (zoomLevel <= 1) {
      return { xMin: baseMinX, xMax: baseMaxX, yMin: baseMinY, yMax: baseMaxY };
    }

    // Smart focal point for zoom to prevent zooming into empty deserts
    let anchorX = (baseMinX + baseMaxX) / 2;
    let anchorY = (baseMinY + baseMaxY) / 2;

    if (zoomFocus === 'selected' && selectedPoint) {
      anchorX = selectedPoint.xRaw;
      anchorY = selectedPoint.yRaw;
    } else if (zoomFocus === 'cluster') {
      // Focus on median density of the Quran (short & medium surahs)
      const sortedX = [...filteredPoints].map(p => p.xRaw).sort((a, b) => a - b);
      const sortedY = [...filteredPoints].map(p => p.yRaw).sort((a, b) => a - b);
      anchorX = sortedX[Math.floor(sortedX.length * 0.4)] || anchorX;
      anchorY = sortedY[Math.floor(sortedY.length * 0.4)] || anchorY;
    }

    const windowWidth = (baseMaxX - baseMinX) / zoomLevel;
    const windowHeight = (baseMaxY - baseMinY) / zoomLevel;

    // Calculate zoomed range clamped inside reasonable limits
    let zMinX = anchorX - windowWidth / 2;
    let zMaxX = anchorX + windowWidth / 2;
    let zMinY = anchorY - windowHeight / 2;
    let zMaxY = anchorY + windowHeight / 2;

    // If minimum was 0 or positive, don't let zoom drift too far into negative
    if (baseMinX >= 0 && zMinX < 0) {
      zMaxX += Math.abs(zMinX);
      zMinX = 0;
    }
    if (baseMinY >= 0 && zMinY < 0) {
      zMaxY += Math.abs(zMinY);
      zMinY = 0;
    }

    return { xMin: zMinX, xMax: zMaxX, yMin: zMinY, yMax: zMaxY };
  }, [filteredPoints, zoomLevel, zoomFocus, selectedPoint]);

  // Scale mapping functions
  const scaleX = useCallback((val: number): number => {
    const range = xMax - xMin || 1;
    return margin.left + ((val - xMin) / range) * plotWidth;
  }, [xMin, xMax, plotWidth, margin.left]);

  const scaleY = useCallback((val: number): number => {
    const range = yMax - yMin || 1;
    return margin.top + plotHeight - ((val - yMin) / range) * plotHeight;
  }, [yMin, yMax, plotHeight, margin.top]);

  // Reference lines
  const xRefLines = useMemo(() => {
    if (!showReferenceLines || !xDef.getReferenceLines) return [];
    return xDef.getReferenceLines(globalMeanWords, globalMedianWords, dynamicRefCtx);
  }, [showReferenceLines, xDef, globalMeanWords, globalMedianWords, dynamicRefCtx]);

  const yRefLines = useMemo(() => {
    if (!showReferenceLines || !yDef.getReferenceLines) return [];
    return yDef.getReferenceLines(globalMeanWords, globalMedianWords, dynamicRefCtx);
  }, [showReferenceLines, yDef, globalMeanWords, globalMedianWords, dynamicRefCtx]);

  // Axis Ticks generator
  const xTicks = useMemo(() => {
    const ticksCount = 5;
    const ticks: number[] = [];
    const span = xMax - xMin;
    for (let i = 0; i <= ticksCount; i++) {
      ticks.push(xMin + (span * i) / ticksCount);
    }
    return ticks;
  }, [xMin, xMax]);

  const yTicks = useMemo(() => {
    const ticksCount = 4;
    const ticks: number[] = [];
    const span = yMax - yMin;
    for (let i = 0; i <= ticksCount; i++) {
      ticks.push(yMin + (span * i) / ticksCount);
    }
    return ticks;
  }, [yMin, yMax]);

  // Count points currently inside view window
  const visiblePointsCount = useMemo(() => {
    return filteredPoints.filter(p => p.xRaw >= xMin && p.xRaw <= xMax && p.yRaw >= yMin && p.yRaw <= yMax).length;
  }, [filteredPoints, xMin, xMax, yMin, yMax]);

  const hasActiveFilters =
    revelationFilter !== 'all' ||
    presetFilter !== 'all' ||
    searchQuery.trim() !== '';

  const exportMushafMeta = useMemo(() => {
    if (!corpusCtx) return undefined;
    return {
      id: corpusCtx.activeMushaf,
      name:
        corpusCtx.activeMeta?.name ||
        (corpusCtx.activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: corpusCtx.activeMeta?.riwayah,
    };
  }, [corpusCtx]);

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const buildPayloadForScope = useCallback(
    (scope: 'filtered' | 'all') => {
      const targetPoints = scope === 'all' ? allPoints : filteredPoints;
      const targetX = targetPoints.map((p) => p.xRaw);
      const targetY = targetPoints.map((p) => p.yRaw);
      const targetPearson = scope === 'all' ? calculatePearsonCorrelation(targetX, targetY) : pearsonR;
      const targetSpearman = scope === 'all' ? calculateSpearmanCorrelation(targetX, targetY) : spearmanRho;
      const targetReg = scope === 'all' ? calculateLinearRegression(targetX, targetY) : regression;
      const targetInterp = scope === 'all' ? getCorrelationInterpretation(targetPearson) : correlationInterpretation;
      return buildScatterPlotExportPayload({
        points: targetPoints,
        totalAvailableCount: allPoints.length,
        scope,
        xDef,
        yDef,
        globalMeanWords,
        globalMedianWords,
        useAnalyticalUnits,
        dynamicRefCtx,
        pearsonR: targetPearson,
        spearmanRho: targetSpearman,
        regression: targetReg,
        correlationStrengthAr: targetInterp.strengthAr,
        correlationDirectionAr: targetInterp.directionAr,
        showReferenceLines,
        showRegressionLine,
        enableJitter,
        zoomLevel,
        zoomFocus,
        xMin,
        xMax,
        yMin,
        yMax,
        revelationFilter: scope === 'all' ? 'all' : revelationFilter,
        presetFilter: scope === 'all' ? 'all' : presetFilter,
        searchQuery: scope === 'all' ? undefined : searchQuery,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
      });
    },
    [
      allPoints,
      filteredPoints,
      pearsonR,
      spearmanRho,
      regression,
      correlationInterpretation,
      xDef,
      yDef,
      globalMeanWords,
      globalMedianWords,
      useAnalyticalUnits,
      dynamicRefCtx,
      showReferenceLines,
      showRegressionLine,
      enableJitter,
      zoomLevel,
      zoomFocus,
      xMin,
      xMax,
      yMin,
      yMax,
      revelationFilter,
      presetFilter,
      searchQuery,
      exportMushafMeta,
      exportStandardMeta,
    ]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const list: ExportScopeOption[] = [];
    if (hasActiveFilters) {
      list.push({
        scope: 'filtered',
        label: 'السور المطابقة للتصفية النشطة',
        count: filteredPoints.length,
        totalAvailableCount: allPoints.length,
        disabled: filteredPoints.length === 0,
        description: 'يشمل جميع النقاط المطابقة للفلاتر حتى خارج نافذة التكبير.',
        buildPayload: () => buildPayloadForScope('filtered'),
      });
    }
    list.push({
      scope: 'all',
      label: 'جميع سور المصحف',
      count: allPoints.length,
      totalAvailableCount: allPoints.length,
      description: 'يشمل جميع النقاط وخطوط المرجع ومعادلات الانحدار لكامل السور.',
      buildPayload: () => buildPayloadForScope('all'),
    });
    return list;
  }, [hasActiveFilters, filteredPoints.length, allPoints.length, buildPayloadForScope]);

  // Reset all filters & view
  const handleResetAll = useCallback(() => {
    setXAxisId('totalWords');
    setYAxisId('ratioToMean');
    setRevelationFilter('all');
    setPresetFilter('all');
    setSearchQuery('');
    setZoomLevel(1);
    setZoomFocus('center');
    setEnableJitter(false);
  }, []);

  return (
    <div className="w-full space-y-4 select-none font-sans-arabic" dir="rtl">
      {/* 1. Header & Axis Selection Panel (Streamlined, uncluttered) */}
      <div className={`p-4 rounded-[8px] border transition-all ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
      }`}>
        {/* Title and Top Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold flex items-center gap-2 font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                <Sparkles className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A]" />
                <span>مختبر المخطط المبعثر والاستكشاف الكمي</span>
              </h2>
              <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${
                isLight 
                  ? 'bg-[#1A5C5C]/10 text-[#1A5C5C] border-[#1A5C5C]/20' 
                  : 'bg-[#183130] text-[#79A9A0] border-[#2B7470]/30'
              }`}>
                {filteredPoints.length} من {surahs.length} سورة
              </span>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              دراسة إحصائية للعلاقات الرياضية والتناسبات بين متغيرات السور القرآنية على محوري X و Y.
            </p>
          </div>

          {/* Quick Search */}
          <div className="flex flex-col gap-1 min-w-[200px]">
            <div className="relative w-full">
              <input
                type="text"
                placeholder="ابحث باسم السورة أو رقمها..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none transition-all ${
                  isLight 
                    ? 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]' 
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder-[#7D8C87] focus:border-[#2B7470]'
                }`}
              />
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#7B8885] dark:text-[#7D8C87]" />
            </div>
            {searchQuery.trim() && searchParsed.kind === 'invalid' && (
              <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                {searchParsed.error}
              </p>
            )}
          </div>
        </div>

        {/* Dual Axis Selectors (Clean inline cards) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
          {/* X Axis Selector */}
          <div className={`p-2.5 rounded-[6px] border ${
            isLight ? 'bg-[#FFFFFF] border-[#DED8C9]' : 'bg-[#121C1B] border-[#263532]'
          }`}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#4FB7B2] flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-[#1A5C5C]/15 dark:bg-[#1A5C5C]/30 text-[#1A5C5C] dark:text-[#4FB7B2] font-mono text-[10px] flex items-center justify-center font-bold">X</span>
                <span>المحور الأفقي: {xDef.nameAr}</span>
              </span>
              <span className="text-[10px] font-mono font-semibold text-[#8C6B37] dark:text-[#C5A16A]">
                [{xDef.unit}]
              </span>
            </div>

            <select
              value={xAxisId}
              onChange={(e) => setXAxisId(e.target.value as ScatterMetricId)}
              aria-label="اختر متغير المحور الأفقي X"
              className={`w-full px-2.5 py-1.5 rounded text-xs font-semibold border outline-none cursor-pointer transition-colors ${
                isLight 
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                  : 'bg-[#172322] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
              }`}
            >
              {METRIC_CATEGORIES.map((cat) => (
                <optgroup key={`x-cat-${cat.key}`} label={cat.labelAr}>
                  {Object.values(SCATTER_METRICS)
                    .filter(m => m.category === cat.key)
                    .map(m => (
                      <option key={`x-${m.id}`} value={m.id}>
                        {m.nameAr} ({m.symbol}) — [{m.unit}]
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Y Axis Selector */}
          <div className={`p-2.5 rounded-[6px] border ${
            isLight ? 'bg-[#FFFFFF] border-[#DED8C9]' : 'bg-[#121C1B] border-[#263532]'
          }`}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-[#B8935F]/20 dark:bg-[#B8935F]/30 text-[#8C6B37] dark:text-[#C5A16A] font-mono text-[10px] flex items-center justify-center font-bold">Y</span>
                  <span>المحور الرأسي: {yDef.nameAr}</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSwapAxes}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 border transition-all cursor-pointer ${
                    isLight 
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#1A5C5C] hover:text-white' 
                      : 'bg-[#172322] border-[#33433F] text-[#4FB7B2] hover:bg-[#2B7470] hover:text-white'
                  }`}
                  title="تبديل المتغيرين بين المحورين X و Y"
                >
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                  <span>تبديل</span>
                </button>
                <span className="text-[10px] font-mono font-semibold text-[#8C6B37] dark:text-[#C5A16A]">
                  [{yDef.unit}]
                </span>
              </div>
            </div>

            <select
              value={yAxisId}
              onChange={(e) => setYAxisId(e.target.value as ScatterMetricId)}
              aria-label="اختر متغير المحور الرأسي Y"
              className={`w-full px-2.5 py-1.5 rounded text-xs font-semibold border outline-none cursor-pointer transition-colors ${
                isLight 
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                  : 'bg-[#172322] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
              }`}
            >
              {METRIC_CATEGORIES.map((cat) => (
                <optgroup key={`y-cat-${cat.key}`} label={cat.labelAr}>
                  {Object.values(SCATTER_METRICS)
                    .filter(m => m.category === cat.key)
                    .map(m => (
                      <option key={`y-${m.id}`} value={m.id}>
                        {m.nameAr} ({m.symbol}) — [{m.unit}]
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>

        {/* Identity Alert */}
        {isIdentity && (
          <div className="mt-2.5 p-2 rounded text-xs flex items-center gap-2 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/40">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              <strong>تطابق المحورين (y = x):</strong> كلا المحورين يقيسان نفس المتغير، وهو ما ينتج خطاً قطرياً تاماً (r = 1.000). اختر متغيرين مختلفين للتحليل.
            </span>
          </div>
        )}

        {/* Filter Controls Row (Compact) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mt-3 pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Revelation Filter Pills */}
            <div className={`flex items-center p-0.5 rounded border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <button
                type="button"
                onClick={() => setRevelationFilter('all')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                  revelationFilter === 'all'
                    ? 'bg-[#1A5C5C] text-white'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setRevelationFilter('Meccan')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                  revelationFilter === 'Meccan'
                    ? (isLight ? 'bg-[#1A5C5C] text-white' : 'bg-[#2B7470] text-white')
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                مكية (86)
              </button>
              <button
                type="button"
                onClick={() => setRevelationFilter('Medinan')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                  revelationFilter === 'Medinan'
                    ? (isLight ? 'bg-[#2D5D7B] text-white' : 'bg-[#4B88A2] text-white')
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                مدنية (28)
              </button>
            </div>

            {/* Presets */}
            <select
              value={presetFilter}
              onChange={(e) => setPresetFilter(e.target.value as any)}
              aria-label="تصفية حسب مجموعات السور"
              className={`px-2 py-1 rounded text-[11px] font-semibold border outline-none cursor-pointer ${
                isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
              }`}
            >
              <option value="all">كافة مجموعات السور</option>
              <option value="towal">السبع الطوال</option>
              <option value="hawameem">الحواميم السبع</option>
              <option value="mufassal">المفصل (ق - الناس)</option>
              <option value="phi-tier">نطاق φ (≈ 1.618×)</option>
              <option value="phi-inv-tier">نطاق 1/φ (≈ 0.618×)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Reference Lines */}
            <button
              type="button"
              onClick={() => setShowReferenceLines(!showReferenceLines)}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border cursor-pointer transition-colors ${
                showReferenceLines
                  ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#4FB7B2] border-[#1A5C5C]/30'
                  : 'bg-transparent border-[#DED8C9] dark:border-[#33433F] text-[#7B8885]'
              }`}
              title="إظهار أو إخفاء المعالم والخطوط المرجعية"
            >
              {showReferenceLines ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>المعالم المرجعية</span>
            </button>

            {/* Regression Line */}
            <button
              type="button"
              onClick={() => setShowRegressionLine(!showRegressionLine)}
              className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border cursor-pointer transition-colors ${
                showRegressionLine
                  ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#4FB7B2] border-[#1A5C5C]/30'
                  : 'bg-transparent border-[#DED8C9] dark:border-[#33433F] text-[#7B8885]'
              }`}
              title="إظهار أو إخفاء خط الانحدار الخطي OLS"
            >
              <TrendingUp className="w-3 h-3" />
              <span>خط الانحدار</span>
            </button>

            {/* Visual Repulsion */}
            <button
              type="button"
              onClick={() => setEnableJitter(!enableJitter)}
              className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                enableJitter
                  ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/40'
                  : 'bg-transparent border-[#DED8C9] dark:border-[#33433F] text-[#7B8885]'
              }`}
              title="فض التراكب البصري المؤقت للنقاط المتطابقة في الإحداثيات"
            >
              <span>فض التراكب</span>
            </button>

            {/* Unified Export Menu */}
            <ExportMenu
              scopes={exportScopes}
              defaultScope={hasActiveFilters && filteredPoints.length > 0 ? 'filtered' : 'all'}
              buttonLabel="تصدير النتائج"
              fileName={`scatter_${xDef.id}_vs_${yDef.id}`}
              disabled={allPoints.length === 0}
              variant="secondary"
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* 2. Statistical Analysis Ribbon (Compact, highly legible) */}
      <div className={`px-4 py-2.5 rounded-[8px] border flex flex-wrap items-center justify-between gap-3 text-xs ${
        isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        <div className="flex flex-wrap items-center gap-4">
          {/* Pearson r */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#53605E] dark:text-[#B7C1BC] font-medium">معامل بيرسون (r):</span>
            <span className={`font-mono font-bold text-sm ${
              pearsonR !== null && Math.abs(pearsonR) >= 0.70
                ? 'text-[#1A5C5C] dark:text-[#4FB7B2]'
                : 'text-[#8C6B37] dark:text-[#C5A16A]'
            }`}>
              {pearsonR !== null ? (pearsonR > 0 ? `+${pearsonR}` : pearsonR) : '—'}
            </span>
            <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
              ({correlationInterpretation.strengthAr} • {correlationInterpretation.directionAr})
            </span>
          </div>

          <span className="opacity-30">•</span>

          {/* Spearman rho */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#53605E] dark:text-[#B7C1BC] font-medium">سبيرمان (ρ):</span>
            <span className="font-mono font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
              {spearmanRho !== null ? (spearmanRho > 0 ? `+${spearmanRho}` : spearmanRho) : '—'}
            </span>
          </div>

          <span className="opacity-30">•</span>

          {/* Regression Equation & R^2 */}
          <div className="flex items-center gap-1.5 font-mono" dir="ltr">
            <span className="text-[#53605E] dark:text-[#B7C1BC] font-sans">معادلة الانحدار:</span>
            <span className="font-bold text-[#1A5C5C] dark:text-[#4FB7B2]">
              {regression ? regression.equation : 'N/A'}
            </span>
            <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
              (R² = {regression ? regression.rSquared : 0})
            </span>
          </div>
        </div>

        {/* Active observations in window */}
        <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
          المعروض: <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">{visiblePointsCount}</strong> من أصل {filteredPoints.length} سورة
        </div>
      </div>

      {/* 3. Main Scatter Plot Canvas */}
      <div className={`p-4 rounded-[8px] border relative transition-all ${
        isLight ? 'bg-[#FFFFFF] border-[#DED8C9] shadow-xs' : 'bg-[#172322] border-[#33433F]'
      }`}>
        {/* Canvas Toolbar (Legend + Smart Zoom Controls) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 mb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
          {/* Visual Legend */}
          <div className="flex items-center gap-3.5 text-xs font-medium">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1A5C5C] dark:bg-[#4FB7B2] inline-block"></span>
              <span className="text-[#0F1419] dark:text-[#F4F0E7]">سورة مكية</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2D5D7B] dark:bg-[#60A5FA] inline-block"></span>
              <span className="text-[#0F1419] dark:text-[#F4F0E7]">سورة مدنية</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#B8935F] dark:bg-[#C5A16A] border-2 border-white dark:border-[#172322] inline-block shadow-xs"></span>
              <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">السورة المحددة</span>
            </span>
            {showRegressionLine && regression && (
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-[#8C6B37] dark:bg-[#C5A16A] border-dashed inline-block"></span>
                <span className="text-[#8C6B37] dark:text-[#C5A16A] font-mono text-[11px]">خط الانحدار</span>
              </span>
            )}
          </div>

          {/* Smart Zoom & Focus Controls */}
          <div className="flex items-center gap-1.5 text-xs">
            {/* Zoom In button */}
            <button
              type="button"
              onClick={() => {
                setZoomLevel(prev => Math.min(prev + 0.5, 3.5));
                if (zoomFocus === 'center') setZoomFocus('cluster');
              }}
              disabled={zoomLevel >= 3.5}
              className={`p-1 rounded border transition-colors cursor-pointer disabled:opacity-30 ${
                isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#1A5C5C] hover:text-white' : 'bg-[#121C1B] border-[#33433F] text-[#4FB7B2] hover:bg-[#2B7470] hover:text-white'
              }`}
              title="تكبير المخطط (Zoom In)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            {/* Zoom Out button */}
            <button
              type="button"
              onClick={() => {
                setZoomLevel(prev => {
                  const nxt = Math.max(prev - 0.5, 1);
                  if (nxt === 1) setZoomFocus('center');
                  return nxt;
                });
              }}
              disabled={zoomLevel <= 1}
              className={`p-1 rounded border transition-colors cursor-pointer disabled:opacity-30 ${
                isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#1A5C5C] hover:text-white' : 'bg-[#121C1B] border-[#33433F] text-[#4FB7B2] hover:bg-[#2B7470] hover:text-white'
              }`}
              title="تصغير المخطط (Zoom Out)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            {/* Focus on Selected Surah */}
            <button
              type="button"
              onClick={() => {
                setZoomFocus('selected');
                setZoomLevel(2);
              }}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
                zoomLevel > 1 && zoomFocus === 'selected'
                  ? 'bg-[#B8935F] text-white border-[#B8935F]'
                  : isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#8C6B37]' : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A]'
              }`}
              title="تكبير موجه يركز على موضع السورة المحددة حالياً"
            >
              <Focus className="w-3 h-3" />
              <span>تركيز السورة</span>
            </button>

            {/* Focus on Dense Cluster */}
            <button
              type="button"
              onClick={() => {
                setZoomFocus('cluster');
                setZoomLevel(2);
              }}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
                zoomLevel > 1 && zoomFocus === 'cluster'
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                  : isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C]' : 'bg-[#121C1B] border-[#33433F] text-[#4FB7B2]'
              }`}
              title="تكبير يركز على الكتلة الكثيفة لمعظم سور القرآن (السور القصيرة والمتوسطة)"
            >
              <Layers className="w-3 h-3" />
              <span>تركيز التجمع</span>
            </button>

            {/* Reset Zoom */}
            {zoomLevel > 1 && (
              <button
                type="button"
                onClick={() => {
                  setZoomLevel(1);
                  setZoomFocus('center');
                }}
                className="px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#4FB7B2] border border-[#1A5C5C]/30 cursor-pointer"
                title="إعادة ضبط العرض إلى 100% لكامل السور"
              >
                <RotateCcw className="w-3 h-3" />
                <span>إعادة ضبط</span>
              </button>
            )}
          </div>
        </div>

        {/* SVG Drawing Canvas */}
        <div className="w-full overflow-x-auto relative" dir="ltr">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto min-h-[400px] max-h-[540px] overflow-visible"
          >
            <defs>
              {/* Critical: SVG Plot Area ClipPath to completely eliminate point/line leaking during zoom */}
              <clipPath id="plot-viewport-clip">
                <rect
                  x={margin.left}
                  y={margin.top}
                  width={plotWidth}
                  height={plotHeight}
                  rx={4}
                />
              </clipPath>

              {/* Point Shadow Filter */}
              <filter id="point-shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="1" stdDeviation="1" floodOpacity="0.18" />
              </filter>
            </defs>

            {/* Canvas Background Surface */}
            <rect
              x={margin.left}
              y={margin.top}
              width={plotWidth}
              height={plotHeight}
              fill={isLight ? '#FBF9F2' : '#14201F'}
              rx={4}
            />

            {/* Grid Lines - X Axis */}
            {xTicks.map((tickVal, idx) => {
              const xPos = scaleX(tickVal);
              if (xPos < margin.left || xPos > margin.left + plotWidth) return null;
              return (
                <g key={`x-grid-${idx}`}>
                  <line
                    x1={xPos}
                    y1={margin.top}
                    x2={xPos}
                    y2={margin.top + plotHeight}
                    stroke={isLight ? '#E8E2D6' : '#23302D'}
                    strokeDasharray="2 3"
                    strokeWidth={1}
                  />
                  <text
                    x={xPos}
                    y={margin.top + plotHeight + 16}
                    textAnchor="middle"
                    fill={isLight ? '#53605E' : '#A8BCB9'}
                    fontSize={10}
                    fontFamily="monospace"
                  >
                    {xDef.precision === 0 ? Math.round(tickVal).toLocaleString() : tickVal.toFixed(xDef.precision)}
                  </text>
                </g>
              );
            })}

            {/* Grid Lines - Y Axis */}
            {yTicks.map((tickVal, idx) => {
              const yPos = scaleY(tickVal);
              if (yPos < margin.top || yPos > margin.top + plotHeight) return null;
              return (
                <g key={`y-grid-${idx}`}>
                  <line
                    x1={margin.left}
                    y1={yPos}
                    x2={margin.left + plotWidth}
                    y2={yPos}
                    stroke={isLight ? '#E8E2D6' : '#23302D'}
                    strokeDasharray="2 3"
                    strokeWidth={1}
                  />
                  <text
                    x={margin.left - 8}
                    y={yPos + 3.5}
                    textAnchor="end"
                    fill={isLight ? '#53605E' : '#A8BCB9'}
                    fontSize={10}
                    fontFamily="monospace"
                  >
                    {yDef.precision === 0 ? Math.round(tickVal).toLocaleString() : tickVal.toFixed(yDef.precision)}
                  </text>
                </g>
              );
            })}

            {/* CLIPPED PLOT CONTENT (Reference lines, regression line, points) */}
            <g clipPath="url(#plot-viewport-clip)">
              {/* Reference Lines - X */}
              {xRefLines.map((ref, idx) => {
                const xPos = scaleX(ref.value);
                return (
                  <g key={`x-ref-${idx}`}>
                    <line
                      x1={xPos}
                      y1={margin.top}
                      x2={xPos}
                      y2={margin.top + plotHeight}
                      stroke={isLight ? '#1A5C5C' : '#4FB7B2'}
                      strokeDasharray="3 3"
                      strokeWidth={1.2}
                      opacity={0.65}
                    />
                    <text
                      x={xPos + 4}
                      y={margin.top + 14 + (idx % 2) * 14}
                      textAnchor="start"
                      fill={isLight ? '#1A5C5C' : '#4FB7B2'}
                      fontSize={9}
                      fontWeight="bold"
                      fontFamily="system-ui"
                      opacity={0.85}
                    >
                      {ref.label}
                    </text>
                  </g>
                );
              })}

              {/* Reference Lines - Y */}
              {yRefLines.map((ref, idx) => {
                const yPos = scaleY(ref.value);
                return (
                  <g key={`y-ref-${idx}`}>
                    <line
                      x1={margin.left}
                      y1={yPos}
                      x2={margin.left + plotWidth}
                      y2={yPos}
                      stroke={isLight ? '#8C6B37' : '#C5A16A'}
                      strokeDasharray="3 3"
                      strokeWidth={1.2}
                      opacity={0.65}
                    />
                    <text
                      x={margin.left + plotWidth - 6}
                      y={yPos - 4}
                      textAnchor="end"
                      fill={isLight ? '#8C6B37' : '#C5A16A'}
                      fontSize={9}
                      fontWeight="bold"
                      fontFamily="system-ui"
                      opacity={0.85}
                    >
                      {ref.label}
                    </text>
                  </g>
                );
              })}

              {/* Linear Regression Line (OLS) */}
              {showRegressionLine && regression && (
                (() => {
                  const px1 = scaleX(xMin);
                  const py1 = scaleY(regression.predict(xMin));
                  const px2 = scaleX(xMax);
                  const py2 = scaleY(regression.predict(xMax));

                  return (
                    <line
                      x1={px1}
                      y1={py1}
                      x2={px2}
                      y2={py2}
                      stroke={isLight ? '#8C6B37' : '#C5A16A'}
                      strokeWidth={1.75}
                      strokeDasharray="5 3"
                      opacity={0.8}
                    />
                  );
                })()
              )}

              {/* Identity Line y = x if identical axes */}
              {isIdentity && (
                <line
                  x1={scaleX(xMin)}
                  y1={scaleY(xMin)}
                  x2={scaleX(xMax)}
                  y2={scaleY(xMax)}
                  stroke="#7B8885"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                  opacity={0.7}
                />
              )}

              {/* Scatter Points (With visual repulsion if active) */}
              {filteredPoints.map((pt) => {
                let cx = scaleX(pt.xRaw);
                let cy = scaleY(pt.yRaw);

                if (enableJitter) {
                  const angle = (pt.surahNumber * 137.5 * Math.PI) / 180;
                  cx += Math.cos(angle) * 3;
                  cy += Math.sin(angle) * 3;
                }

                const isSelected = pt.surahNumber === selectedSurahNumber;
                const isHovered = pt.surahNumber === hoveredSurahNumber;

                // Color conformance with Heritage Palette
                const pointFill = isSelected 
                  ? (isLight ? '#B8935F' : '#C5A16A')
                  : pt.isMeccan 
                    ? (isLight ? '#1A5C5C' : '#4FB7B2')
                    : (isLight ? '#2D5D7B' : '#60A5FA');

                const radius = isSelected ? 6.5 : isHovered ? 6 : 4.5;

                return (
                  <g 
                    key={`point-${pt.surahNumber}`}
                    className="cursor-pointer"
                    onClick={() => onSelectSurah(pt.surahNumber)}
                    onMouseEnter={() => setHoveredSurahNumber(pt.surahNumber)}
                    onMouseLeave={() => setHoveredSurahNumber(null)}
                  >
                    {/* Invisible Generous Tap Target for Mobile */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={15}
                      fill="transparent"
                    />

                    {/* Outer Selected Ring (Clean static halo, NO pulsating distractions) */}
                    {isSelected && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={radius + 4}
                        fill="none"
                        stroke={isLight ? '#B8935F' : '#C5A16A'}
                        strokeWidth={2}
                        opacity={0.85}
                      />
                    )}

                    {/* Main Dot */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius}
                      fill={pointFill}
                      stroke={isSelected ? '#FFFFFF' : (isLight ? '#FFFFFF' : '#101817')}
                      strokeWidth={isSelected ? 2 : 1.25}
                      filter="url(#point-shadow)"
                    />
                  </g>
                );
              })}
            </g>

            {/* Plot Border */}
            <rect
              x={margin.left}
              y={margin.top}
              width={plotWidth}
              height={plotHeight}
              fill="none"
              stroke={isLight ? '#DED8C9' : '#33433F'}
              strokeWidth={1.25}
              rx={4}
            />

            {/* X-Axis Title */}
            <text
              x={margin.left + plotWidth / 2}
              y={margin.top + plotHeight + 42}
              textAnchor="middle"
              fill={isLight ? '#1A5C5C' : '#4FB7B2'}
              fontSize={11}
              fontWeight="bold"
              fontFamily="system-ui"
            >
              {xDef.nameAr} ({xDef.symbol}) — [{xDef.unit}]
            </text>

            {/* Y-Axis Title */}
            <text
              x={-(margin.top + plotHeight / 2)}
              y={margin.left - 45}
              transform="rotate(-90)"
              textAnchor="middle"
              fill={isLight ? '#8C6B37' : '#C5A16A'}
              fontSize={11}
              fontWeight="bold"
              fontFamily="system-ui"
            >
              {yDef.nameAr} ({yDef.symbol}) — [{yDef.unit}]
            </text>
          </svg>

          {/* Clean Academic Tooltip */}
          {(hoveredPoint || null) && (
            (() => {
              const pt = hoveredPoint!;
              const cx = scaleX(pt.xRaw);
              const cy = scaleY(pt.yRaw);
              const isSelected = pt.surahNumber === selectedSurahNumber;

              return (
                <div 
                  className={`absolute z-30 p-3 rounded-[6px] shadow-lg border text-right transition-all pointer-events-none select-none max-w-xs ${
                    isLight 
                      ? 'bg-white/95 backdrop-blur-md border-[#DED8C9] text-[#0F1419]' 
                      : 'bg-[#172322]/95 backdrop-blur-md border-[#33433F] text-[#F4F0E7]'
                  }`}
                  style={{
                    left: `${Math.min(Math.max(cx - 90, 10), svgWidth - 220)}px`,
                    top: `${cy > 200 ? cy - 130 : cy + 18}px`
                  }}
                  dir="rtl"
                >
                  <div className="flex items-center justify-between gap-2 pb-1 mb-1.5 border-b border-[#DED8C9] dark:border-[#33433F]">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-5 h-5 rounded font-mono font-bold text-xs flex items-center justify-center ${
                        isLight ? 'bg-[#1A5C5C]/15 text-[#1A5C5C]' : 'bg-[#183130] text-[#79A9A0]'
                      }`}>
                        {pt.surahNumber}
                      </span>
                      <span className="font-bold font-heading text-sm">
                        {formatSurahName(pt.surahName)}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#53605E] dark:text-[#B7C1BC]">
                      {pt.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} (#{pt.revelationOrder})
                    </span>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">{xDef.nameAr}:</span>
                      <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#4FB7B2]">
                        {pt.xFormatted}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">{yDef.nameAr}:</span>
                      <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        {pt.yFormatted}
                      </span>
                    </div>

                    {regression && (
                      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
                        <span className="text-[#7B8885] dark:text-[#7D8C87]">انحراف الانحدار:</span>
                        <span className="font-mono font-semibold" dir="ltr">
                          {(pt.yRaw - regression.predict(pt.xRaw)) >= 0 
                            ? `+${(pt.yRaw - regression.predict(pt.xRaw)).toFixed(2)}` 
                            : (pt.yRaw - regression.predict(pt.xRaw)).toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>

                  {isSelected && (
                    <div className="mt-1.5 text-center text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] bg-[#F7F2E8] dark:bg-[#262118] py-0.5 rounded border border-[#B8935F]/30">
                      ★ السورة المحددة حالياً
                    </div>
                  )}
                </div>
              );
            })()
          )}

          {filteredPoints.length === 0 && (
            <div
              dir="rtl"
              className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-auto"
            >
              <div
                className={`max-w-md w-full rounded-[8px] border p-4 text-center space-y-2 shadow-sm ${
                  searchQuery.trim() && searchParsed.kind === 'invalid'
                    ? isLight
                      ? 'bg-[#FBF9F2]/95 border-amber-300 text-amber-800'
                      : 'bg-[#172322]/95 border-amber-800 text-amber-300'
                    : isLight
                      ? 'bg-[#FBF9F2]/95 border-[#DED8C9] text-[#0F1419]'
                      : 'bg-[#172322]/95 border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                {searchQuery.trim() && searchParsed.kind === 'invalid' ? (
                  <p className="text-xs font-bold leading-relaxed">
                    {searchParsed.error || 'صيغة البحث غير صالحة.'}
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-bold">لا توجد نتائج مطابقة</p>
                    {(searchQuery.trim() || revelationFilter !== 'all' || presetFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={handleResetAll}
                        className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
                      >
                        إعادة ضبط التصفية
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Selected Surah Spotlight Footer (Harmonious with SurahExplorer & Lab) */}
      <div className={`p-3.5 rounded-[8px] border transition-all ${
        isLight 
          ? 'bg-[#FBF9F2] border-[#DED8C9]' 
          : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white flex items-center justify-center font-bold font-mono text-sm shadow-xs">
              {selectedPoint.surahNumber}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-[#8C6B37] dark:text-[#C5A16A] font-medium">السورة المحددة:</span>
                <h3 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  {formatSurahName(selectedPoint.surahName)}
                </h3>
                <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  ({selectedPoint.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • نزول #{selectedPoint.revelationOrder})
                </span>
              </div>

              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1 flex flex-wrap items-center gap-3">
                <span>{xDef.nameAr}: <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">{selectedPoint.xFormatted}</strong></span>
                <span className="opacity-40">•</span>
                <span>{yDef.nameAr}: <strong className="font-mono text-[#8C6B37] dark:text-[#C5A16A]">{selectedPoint.yFormatted}</strong></span>
                <span className="opacity-40">•</span>
                <span>الآيات: <strong className="font-mono">{selectedPoint.surah.totalAyahs}</strong></span>
                <span className="opacity-40">•</span>
                <span>الكلمات: <strong className="font-mono">{selectedPoint.surah.totalWords.toLocaleString()}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Intra-Surah Golden Section Info */}
            <div className={`px-2.5 py-1.5 rounded border text-xs text-right ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#263532]'
            }`}>
              <div className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">القطع الذهبي للآيات:</div>
              <div className="font-semibold text-[#8C6B37] dark:text-[#C5A16A]">
                الآية ﴿{Math.max(1, Math.min(selectedPoint.surah.totalAyahs, Math.round(selectedPoint.surah.totalAyahs * PHI_INV)))}﴾ من {selectedPoint.surah.totalAyahs}
              </div>
            </div>

            {/* Jump to Full Detail Modal */}
            {onOpenDetailModal && (
              <button
                type="button"
                onClick={() => onOpenDetailModal(selectedPoint.surahNumber)}
                className={`px-3 py-2 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs border ${
                  isLight 
                    ? 'bg-[#1A5C5C] hover:bg-[#134747] text-white border-[#1A5C5C]' 
                    : 'bg-[#2B7470] hover:bg-[#358A85] text-white border-[#2B7470]'
                }`}
                title="عرض التحليل المفصل الشامل لهذه السورة"
              >
                <span>التحليل المفصل</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SurahGoldenRatioScatterPlot;
