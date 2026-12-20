import React, { useState, useMemo } from 'react';
import { 
  TrendingUp, 
  BookOpen, 
  SlidersHorizontal, 
  Info, 
  ExternalLink, 
  Layers, 
  Hash, 
  GitCompare,
  ArrowRight,
  CheckCircle2,
  Filter,
  X
} from 'lucide-react';
import { WordComparisonReport, QuranSurahCorpus, ExcludedWordInstance } from '../types';
import { useTheme } from '../context/ThemeContext';
import { 
  computeHizbFrequencyProfile, 
  WordHizbProfile, 
  HizbDataPoint, 
  HizbComparisonSummary 
} from '../utils/hizbFrequencyCalculator';
import { formatSurahName } from '../utils/arabic';
import { Modal } from './overlay/Modal';
import { ExportMenu } from './export/ExportMenu';
import {
  buildLexicalHizbSimulatorExportPayload,
  type ExportMushafMeta,
  type ExportScopeOption,
  type ExportStandardMeta,
} from '../export';
import type { SearchMode } from '../search';

interface LexicalHizbSimulatorProps {
  report: WordComparisonReport;
  corpus?: QuranSurahCorpus[];
  wordColorMap: Record<string, {
    key: string;
    badge: string;
    highlight: string;
    dot: string;
    border: string;
    hex: string;
    darkHex: string;
    text: string;
  }>;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  searchMode?: SearchMode;
  excludedVariants?: string[];
  excludedInstances?: Record<string, ExcludedWordInstance>;
}

export const LexicalHizbSimulator: React.FC<LexicalHizbSimulatorProps> = ({
  report,
  corpus,
  wordColorMap,
  onOpenInReader,
  mushaf,
  statisticalStandard,
  searchMode,
  excludedVariants,
  excludedInstances,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // Compute the 60 Ahzab profiles from current active report results
  const summary: HizbComparisonSummary = useMemo(() => {
    return computeHizbFrequencyProfile(report.matchingAyahs, report.words, corpus);
  }, [report.matchingAyahs, report.words, corpus]);

  // Synchronized hover across all stacked line charts
  const [hoveredHizb, setHoveredHizb] = useState<number | null>(null);

  // Selected Hizb for deep inspection modal/drawer
  const [inspectingHizb, setInspectingHizb] = useState<number | null>(null);
  const [inspectingSlotIdx, setInspectingSlotIdx] = useState<number>(0);

  // Calculate nice Y-axis ticks for the unified vertical scale of Ahzab charts
  const yAxisTicks = useMemo(() => {
    const maxVal = summary.unifiedYMax;
    if (maxVal <= 2) return [0, 1, 2];
    if (maxVal <= 5) return [0, 2, 4, Math.max(5, maxVal)];
    if (maxVal <= 10) return [0, 3, 6, 10];
    if (maxVal <= 20) return [0, 5, 10, 15, 20];
    const step = Math.ceil(maxVal / 4);
    return [0, step, step * 2, step * 3, Math.max(maxVal, step * 4)];
  }, [summary.unifiedYMax]);

  const yCeiling = yAxisTicks[yAxisTicks.length - 1];

  // SVG dimensions for 60 Ahzab charts
  const svgWidth = 1000;
  const svgHeight = 170;
  const margin = { top: 20, right: 40, bottom: 35, left: 50 };
  const innerWidth = svgWidth - margin.left - margin.right;
  const innerHeight = svgHeight - margin.top - margin.bottom;

  // Coordinate functions (RTL: Hizb 1 on Right, Hizb 60 on Left)
  const getX = (hizbNum: number) => {
    const ratio = (hizbNum - 1) / 59;
    return margin.right + (1 - ratio) * innerWidth;
  };

  const getY = (count: number) => {
    const ratio = Math.min(1, Math.max(0, count / yCeiling));
    return margin.top + innerHeight - ratio * innerHeight;
  };

  // Inspecting Hizb data for modal
  const activeInspectionData = useMemo(() => {
    if (!inspectingHizb) return null;
    const profile = summary.wordProfiles[inspectingSlotIdx] || summary.wordProfiles[0];
    if (!profile) return null;
    const point = profile.points[inspectingHizb - 1];
    return {
      profile,
      point,
      allProfilesForHizb: summary.wordProfiles.map(p => ({
        word: p.word,
        point: p.points[inspectingHizb - 1]
      }))
    };
  }, [inspectingHizb, inspectingSlotIdx, summary]);

  const hizbExportScopes = useMemo<ExportScopeOption[]>(() => [
    {
      scope: 'all',
      label: 'كامل توزيع الأحزاب الستين',
      count: 60,
      totalAvailableCount: 60,
      description: `يشمل جميع الألفاظ (${summary.wordProfiles.length}) وتوزيع الأحزاب الـ60 والمقارنات الثنائية وتفصيل السور والصيغ.`,
      buildPayload: () =>
        buildLexicalHizbSimulatorExportPayload({
          report,
          summary,
          yCeiling,
          scope: 'all',
          mushaf,
          statisticalStandard,
          searchMode,
          excludedVariants,
          excludedInstances,
        }),
    },
  ], [
    report,
    summary,
    yCeiling,
    mushaf,
    statisticalStandard,
    searchMode,
    excludedVariants,
    excludedInstances,
  ]);

  return (
    <div className="space-y-6" dir="rtl">
      
      {/* 1. Header & Methodology Banner */}
      <div className={`p-4 sm:p-5 rounded-[10px] border shadow-xs transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20">
                <TrendingUp className="w-4 h-4" />
              </span>
              <h3 className="font-bold font-heading text-lg text-[#0F1419] dark:text-[#F4F0E7]">
                محاكي التردد المعجمي عبر الأحزاب الستين
              </h3>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A]">
                مقياس موحد: [0 - {yCeiling}]
              </span>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              منحنيات التردد الفعلي للكلمات المدخلة مرتبة رأسياً عبر أحزاب القرآن الـ 60 بمقياس رأسي موحد تماماً، لمقارنة الفروقات الحقيقية وتوزيع الألفاظ بين المكي والمدني.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#A8BCB9]">
              <span>الرواية النشطة:</span>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                {report.scope === 'all' ? 'المتن كاملاً' : report.scope === 'meccan' ? 'المكي فقط' : 'المدني فقط'}
              </strong>
            </div>
            <ExportMenu
              scopes={hizbExportScopes}
              defaultScope="all"
              buttonLabel="تصدير توزيع الأحزاب (60)"
              fileName={`lexical_hizb_simulator_60_${mushaf?.id ?? 'hafs'}`}
              disabled={summary.wordProfiles.length === 0}
              variant="secondary"
              size="sm"
            />
          </div>
        </div>

        {/* Comparative Insight Banner */}
        {summary.pairwiseComparisons.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {summary.pairwiseComparisons.map((pair, idx) => {
              const slotAIdx = summary.activeWords.indexOf(pair.wordA);
              const slotBIdx = summary.activeWords.indexOf(pair.wordB, Math.max(0, slotAIdx + 1));
              const themeA = (slotAIdx >= 0 ? wordColorMap[`slot:${slotAIdx}`] : undefined) || wordColorMap[pair.wordA];
              const themeB = (slotBIdx >= 0 ? wordColorMap[`slot:${slotBIdx}`] : undefined) || wordColorMap[pair.wordB];
              return (
                <div 
                  key={idx}
                  className={`p-3 rounded-[8px] border flex flex-col justify-between gap-2 ${
                    isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#101817] border-[#33433F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-bold flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5 text-[#B8935F]" />
                      <span>المقارنة:</span>
                      <span className={themeA?.text || 'font-bold'}>«{pair.wordA}»</span>
                      <span className="text-[#7B8885]">مقابل</span>
                      <span className={themeB?.text || 'font-bold'}>«{pair.wordB}»</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#1A5C5C]/10 dark:bg-[#C5A16A]/10 text-[#1A5C5C] dark:text-[#C5A16A] font-bold">
                      فارق: {Math.abs(pair.diff)} تكرار
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-[#53605E] dark:text-[#A8BCB9] flex-wrap">
                    <span>
                      تفوّق «{pair.wordA}»: <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">{pair.aDominantAhzab}</strong> حزب
                    </span>
                    <span>•</span>
                    <span>
                      تفوّق «{pair.wordB}»: <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">{pair.bDominantAhzab}</strong> حزب
                    </span>
                    <span>•</span>
                    <span>
                      التزامن في نفس الحزب: <strong className="font-mono text-[#1A5C5C] dark:text-[#C5A16A]">{pair.cooccurringAhzab}</strong> حزب
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Vertically Stacked Line Charts with Strictly Unified Y-Scale */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs text-[#53605E] dark:text-[#A8BCB9]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المحور الأفقي:</span>
            <span>الأحزاب القرآنية من 1 (اليمين) إلى 60 (اليسار) بالتسلسل القرآني المصحفي</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span>انقر على أي نقطة لعرض تفاصيل الحزب وشواهده</span>
          </div>
        </div>

        {summary.wordProfiles.map((prof, slotIdx) => {
          const colorTheme = wordColorMap[`slot:${slotIdx}`] || wordColorMap[prof.word];
          const strokeColor = isLight ? (colorTheme?.hex || '#1A5C5C') : (colorTheme?.darkHex || '#C5A16A');
          const isDup = summary.wordProfiles.filter(p => p.word === prof.word).length > 1;
          const label = isDup ? `${prof.word} (ك${slotIdx + 1})` : prof.word;

          // Generate polyline path
          const pathPoints = prof.points.map((pt) => `${getX(pt.hizbNumber)},${getY(pt.totalCount)}`).join(' ');

          // Active hovered point for this word
          const hoveredPoint = hoveredHizb ? prof.points[hoveredHizb - 1] : null;

          return (
            <div
              key={`${slotIdx}-${prof.word}`}
              className={`p-3.5 sm:p-4 rounded-[10px] border shadow-xs transition-colors ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
              }`}
            >
              {/* Chart Top Legend */}
              <div className="flex items-center justify-between gap-3 mb-2 px-1">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                  <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    توزيع «{label}» عبر الأحزاب
                  </span>
                  <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                    ({prof.totalOccurrences} موضع)
                  </span>
                </div>

                {hoveredPoint && (
                  <div className="flex items-center gap-2 text-xs font-mono animate-in fade-in duration-150">
                    <span className="px-2 py-0.5 rounded bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2A3E3B] text-[#0F1419] dark:text-[#F4F0E7]">
                      الحزب {hoveredPoint.hizbNumber} (جزء {hoveredPoint.juzNumber}): 
                      <strong className="mr-1 text-[#1A5C5C] dark:text-[#C5A16A]">{hoveredPoint.totalCount} تكرار</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Chart SVG Canvas */}
              <div className="w-full overflow-x-auto pb-1" dir="ltr">
                <div className="min-w-[680px]">
                  <svg 
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`} 
                    className="w-full h-auto select-none overflow-visible"
                    onMouseLeave={() => setHoveredHizb(null)}
                  >
                    {/* Background Grid Lines (Horizontal Y-Ticks) */}
                    <g className="grid-y opacity-30">
                      {yAxisTicks.map((tickVal) => {
                        const y = getY(tickVal);
                        return (
                          <line 
                            key={tickVal} 
                            x1={margin.right} 
                            y1={y} 
                            x2={margin.right + innerWidth} 
                            y2={y} 
                            stroke={isLight ? '#DED8C9' : '#33433F'} 
                            strokeDasharray={tickVal === 0 ? 'none' : '3 3'}
                            strokeWidth={tickVal === 0 ? '1.5' : '1'}
                          />
                        );
                      })}
                    </g>

                    {/* Vertical Grid Lines (Quarter intervals across 60 Ahzab) */}
                    <g className="grid-x opacity-20">
                      {Array.from({ length: 60 }, (_, i) => i + 1).map((hizbNum) => {
                        if (hizbNum % 5 !== 1 && hizbNum !== 60) return null;
                        const x = getX(hizbNum);
                        return (
                          <line 
                            key={hizbNum}
                            x1={x}
                            y1={margin.top}
                            x2={x}
                            y2={margin.top + innerHeight}
                            stroke={isLight ? '#8B9B96' : '#53605E'}
                            strokeDasharray={hizbNum % 10 === 1 ? 'none' : '2 4'}
                            strokeOpacity={hizbNum % 10 === 1 ? 0.8 : 0.3}
                          />
                        );
                      })}
                    </g>

                    {/* Y-Axis Labels */}
                    <g className="y-labels text-[10px] font-mono select-none" fill={isLight ? '#7B8885' : '#8B9B96'} textAnchor="start">
                      {yAxisTicks.map((tickVal) => {
                        const y = getY(tickVal);
                        return (
                          <text key={tickVal} x={margin.right + innerWidth + 6} y={y + 3}>
                            {tickVal}
                          </text>
                        );
                      })}
                    </g>

                    {/* X-Axis Labels */}
                    <g className="x-labels text-[10px] font-mono select-none" fill={isLight ? '#53605E' : '#A8BCB9'} textAnchor="middle">
                      {[1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(hizbNum => {
                        const x = getX(hizbNum);
                        return (
                          <text key={hizbNum} x={x} y={margin.top + innerHeight + 16}>
                            {hizbNum}
                          </text>
                        );
                      })}
                      <text x={getX(1)} y={margin.top + innerHeight + 28} fill={isLight ? '#1A5C5C' : '#C5A16A'} fontWeight="bold" textAnchor="end">
                        الحزب 1 (البداية)
                      </text>
                      <text x={getX(60)} y={margin.top + innerHeight + 28} fill={isLight ? '#1A5C5C' : '#C5A16A'} fontWeight="bold" textAnchor="start">
                        الحزب 60 (الختام)
                      </text>
                    </g>

                    {/* Synchronized Vertical Guide Bar */}
                    {hoveredHizb && (
                      <line 
                        x1={getX(hoveredHizb)}
                        y1={margin.top}
                        x2={getX(hoveredHizb)}
                        y2={margin.top + innerHeight}
                        stroke={strokeColor}
                        strokeWidth="1.5"
                        strokeDasharray="4 2"
                        opacity={0.8}
                      />
                    )}

                    {/* Shaded Area Under Line */}
                    <polygon 
                      points={`${getX(1)},${getY(0)} ${pathPoints} ${getX(60)},${getY(0)}`}
                      fill={strokeColor}
                      fillOpacity={isLight ? 0.08 : 0.15}
                    />

                    {/* Frequency Polyline Path */}
                    <polyline 
                      points={pathPoints}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />

                    {/* Data Points */}
                    {prof.points.map((pt) => {
                      const cx = getX(pt.hizbNumber);
                      const cy = getY(pt.totalCount);
                      const isHovered = hoveredHizb === pt.hizbNumber;
                      const hasCount = pt.totalCount > 0;

                      return (
                        <g 
                          key={pt.hizbNumber}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredHizb(pt.hizbNumber)}
                          onClick={() => {
                            setInspectingHizb(pt.hizbNumber);
                            setInspectingSlotIdx(slotIdx);
                          }}
                        >
                          <rect 
                            x={cx - 8}
                            y={margin.top}
                            width={16}
                            height={innerHeight}
                            fill="transparent"
                          />

                          {(hasCount || isHovered) && (
                            <circle 
                              cx={cx}
                              cy={cy}
                              r={isHovered ? 5.5 : hasCount ? 3.5 : 2}
                              fill={hasCount ? strokeColor : (isLight ? '#FAF8F2' : '#121C1B')}
                              stroke={strokeColor}
                              strokeWidth={isHovered ? 2 : 1}
                              className="transition-all duration-100"
                            />
                          )}

                          {isHovered && hasCount && (
                            <text 
                              x={cx}
                              y={Math.max(margin.top + 10, cy - 8)}
                              textAnchor="middle"
                              className="text-[11px] font-mono font-bold"
                              fill={strokeColor}
                            >
                              {pt.totalCount}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Supporting KPI Statistical Cards per Word */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {summary.wordProfiles.map((prof, slotIdx) => {
          const colorTheme = wordColorMap[`slot:${slotIdx}`] || wordColorMap[prof.word];
          const isDup = summary.wordProfiles.filter(p => p.word === prof.word).length > 1;
          const label = isDup ? `${prof.word} (ك${slotIdx + 1})` : prof.word;
          return (
            <div
              key={`${slotIdx}-${prof.word}`}
              className={`p-3.5 sm:p-4 rounded-[10px] border shadow-xs transition-all ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60 pb-2.5 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                  <h4 className="font-bold font-heading text-base text-[#0F1419] dark:text-[#F4F0E7]">
                    {label}
                  </h4>
                </div>
                <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border ${
                  colorTheme?.badge || 'bg-[#1A5C5C]/10 text-[#1A5C5C]'
                }`}>
                  {prof.totalOccurrences} تكرار
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-[#53605E] dark:text-[#A8BCB9]">
                  <span>التغطية عبر الأحزاب:</span>
                  <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                    {prof.ahzabPresentCount} / 60 ({((prof.ahzabPresentCount / 60) * 100).toFixed(0)}٪)
                  </strong>
                </div>

                <div className="flex items-center justify-between text-[#53605E] dark:text-[#A8BCB9]">
                  <span>أعلى حزب تردداً:</span>
                  <strong className="font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
                    الحزب {prof.peakHizb.hizbNumber} ({prof.peakHizb.count} مرات)
                  </strong>
                </div>

                <div className="flex items-center justify-between text-[#53605E] dark:text-[#A8BCB9]">
                  <span>متوسط التردد لكل حزب:</span>
                  <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                    {prof.avgPerHizb.toFixed(2)}
                  </strong>
                </div>

                {/* Meccan vs Medinan Distribution */}
                <div className="pt-2 border-t border-[#DED8C9]/40 dark:border-[#33433F]/40 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-[#8C6B37] dark:text-[#C5A16A]">
                    <span>🕋 مكي:</span>
                    <strong className="font-mono">{prof.meccanTotal}</strong>
                  </span>
                  <span className="flex items-center gap-1 text-[#1A5C5C] dark:text-[#79A9A0]">
                    <span>🕌 مدني:</span>
                    <strong className="font-mono">{prof.medinanTotal}</strong>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Interactive Hizb Details Modal */}
      {activeInspectionData && (
        <Modal
          isOpen={Boolean(inspectingHizb)}
          onClose={() => setInspectingHizb(null)}
          ariaLabel={`تفصيل التردد في الحزب ${activeInspectionData.point.hizbNumber} (الجزء ${activeInspectionData.point.juzNumber})`}
          maxWidth="3xl"
        >
          {/* Unified Header */}
          <div className="px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0" dir="rtl">
            <div className="min-w-0">
              <h3 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                تفصيل التردد في الحزب {activeInspectionData.point.hizbNumber} (الجزء {activeInspectionData.point.juzNumber})
              </h3>
              <p className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                {formatSurahName(activeInspectionData.point.definition.surahName)} [الآية {activeInspectionData.point.definition.startAyah}]
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectingHizb(null)}
              className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer shrink-0"
              aria-label="إغلاق"
              title="إغلاق (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4 text-right overflow-y-auto flex-1 min-h-0" dir="rtl">
            {/* Hizb Header Banner */}
            <div className={`p-3.5 rounded-[8px] border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#101817] border-[#33433F]'
            }`}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    مطلع الحزب: «{activeInspectionData.point.definition.firstWords}»
                  </span>
                </div>
                <div className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-0.5 font-mono">
                  يبدأ عند {formatSurahName(activeInspectionData.point.definition.surahName)} [الآية {activeInspectionData.point.definition.startAyah}]
                </div>
              </div>

              {/* Word Switcher Tabs inside this Hizb */}
              <div className="flex items-center gap-1 shrink-0 p-1 rounded-[6px] bg-[#EFECE2] dark:bg-[#0E1B1A]">
                {summary.activeWords.map((w, idx) => {
                  const isCurrent = idx === inspectingSlotIdx;
                  const isDup = summary.activeWords.filter(x => x === w).length > 1;
                  return (
                    <button
                      key={`${idx}-${w}`}
                      type="button"
                      onClick={() => setInspectingSlotIdx(idx)}
                      className={`px-2.5 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#1A5C5C] text-white shadow-xs'
                          : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9]'
                      }`}
                    >
                      {isDup ? `${w} (ك${idx + 1})` : w}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Stats for this Word in this Hizb */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className={`p-2.5 rounded-[6px] border ${isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                <div className="text-[#53605E] dark:text-[#A8BCB9]">إجمالي الورود بالحزب</div>
                <div className="text-base font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
                  {activeInspectionData.point.totalCount}
                </div>
              </div>

              <div className={`p-2.5 rounded-[6px] border ${isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                <div className="text-[#8C6B37] dark:text-[#C5A16A]">من سور مكية</div>
                <div className="text-base font-bold font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                  {activeInspectionData.point.meccanCount}
                </div>
              </div>

              <div className={`p-2.5 rounded-[6px] border ${isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                <div className="text-[#1A5C5C] dark:text-[#79A9A0]">من سور مدنية</div>
                <div className="text-base font-bold font-mono text-[#1A5C5C] dark:text-[#79A9A0]">
                  {activeInspectionData.point.medinanCount}
                </div>
              </div>
            </div>

            {/* Contributing Surahs Breakdown */}
            {activeInspectionData.point.surahBreakdown.length > 0 ? (
              <div className="space-y-3">
                <div className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  السور والآيات التي ساهمت في التردد داخل هذا الحزب:
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {activeInspectionData.point.surahBreakdown.map((surahItem) => (
                    <div 
                      key={surahItem.surahNumber}
                      className={`p-3 rounded-[8px] border text-xs space-y-2 ${
                        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-[#DED8C9]/40 dark:border-[#33433F]/40 pb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                            {formatSurahName(surahItem.surahName)}
                          </span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                            surahItem.isMeccan 
                              ? 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A]' 
                              : 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#79A9A0]'
                          }`}>
                            {surahItem.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {surahItem.count} مواضع
                        </span>
                      </div>

                      {/* Matching Verses in this Surah */}
                      <div className="space-y-1.5">
                        {surahItem.verses.map((v, vIdx) => (
                          <div 
                            key={vIdx}
                            className={`p-2 rounded-[5px] text-[11px] leading-relaxed flex items-start justify-between gap-2 ${
                              isLight ? 'bg-[#F7F4EA]' : 'bg-[#101817]'
                            }`}
                          >
                            <div className="flex-1">
                              <span className="font-mono font-bold text-[#B8935F] ml-1.5">
                                [آية {v.verseNumber}]:
                              </span>
                              <span className="font-serif-arabic text-sm text-[#0F1419] dark:text-[#E0E7E6]">
                                {v.textUthmani}
                              </span>
                            </div>

                            {onOpenInReader && (
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectingHizb(null);
                                  onOpenInReader(surahItem.surahNumber, v.verseNumber);
                                }}
                                className="p-1 rounded hover:bg-[#EFECE2] dark:hover:bg-[#1A2E2C] text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer shrink-0"
                                title="فتح في قارئ المصحف"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-[#7B8885] dark:text-[#8B9B96] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[8px]">
                لم ترد لفظة «{activeInspectionData.profile.word}» في الحزب {inspectingHizb}.
              </div>
            )}
          </div>

          {/* Unified Footer */}
          <div className="px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-end shrink-0" dir="rtl">
            <button
              type="button"
              onClick={() => setInspectingHizb(null)}
              className="px-4 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#1E2B2A] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] transition-colors cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </Modal>
      )}

    </div>
  );
};
