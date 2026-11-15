// src/components/SahabaClustersView.tsx
// الواجهة التفاعلية المتطورة لعناقيد تحزيب الصحابة السبعة واستقلال الفاتحة ووضع سورة ق في العنقود قبل الأخير

import React, { useState, useMemo } from 'react';
import {
  Layers,
  Sparkles,
  Info,
  BarChart3,
  Grid,
  Table as TableIcon,
  ChevronRight,
  Flame
} from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { SAHABA_CLUSTERS, AL_FATIHAH_META, computeClusterStats } from '../data/sahabaClusters';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { ClusteringMethodologyExplainer } from './ClusteringMethodologyExplainer';
import { SahabaClustersCharts } from './SahabaClustersCharts';
import { SahabaLetterHeatmap } from './SahabaLetterHeatmap';
import { SahabaClusterWordsAnalysis } from './SahabaClusterWordsAnalysis';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';

interface SahabaClustersViewProps {
  surahs: SurahData[];
  similarityMatrix?: number[][];
  letterStats?: LetterStatsData;
  onSelectSurah: (surah: SurahData) => void;
  onCompare?: (surah1: number, surah2: number) => void;
}

export const SahabaClustersView: React.FC<SahabaClustersViewProps> = ({
  surahs,
  similarityMatrix,
  letterStats: propsLetterStats,
  onSelectSurah,
  onCompare
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { letterStats: ctxLetterStats, activeMushaf } = useQuranCorpus();
  const letterStats = propsLetterStats || ctxLetterStats;

  const [viewMode, setViewMode] = useState<'charts' | 'heatmap' | 'words' | 'cards' | 'table'>('charts');
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Fatihah Surah Data
  const fatihahSurah = useMemo(() => {
    return surahs.find(s => s.number === 1) || surahs[0];
  }, [surahs]);

  // Compute stats for all 7 clusters
  const clustersStats = useMemo(() => {
    return SAHABA_CLUSTERS.map(cDef => computeClusterStats(cDef, surahs, similarityMatrix, activeMushaf));
  }, [surahs, similarityMatrix, activeMushaf]);

  // Total summary across the 7 clusters
  const totalQuranWords = useMemo(() => surahs.reduce((sum, s) => sum + s.totalWords, 0) || 77797, [surahs]);
  const totalQuranAyahs = useMemo(() => surahs.reduce((sum, s) => sum + s.totalAyahs, 0) || 6236, [surahs]);

  // Filtered surahs when user searches
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const parsed = parseSearchQuery(searchQuery);
    if (parsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    return surahs.filter(s =>
      engine.isTextMatch(s.name, searchQuery, { mode: 'orthographic' }) ||
      parsed.terms.some(t => s.englishName.toLowerCase().includes(t.toLowerCase()) || s.number.toString() === t)
    );
  }, [surahs, searchQuery]);

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      
      {/* Top Banner: Concept & Rule Header */}
      <div className={`rounded-[8px] p-4 sm:p-5 shadow-xs space-y-3 border transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className={`flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-3 ${
          isLight ? 'border-[#E8E2D6]' : 'border-[#33433F]'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-[8px] border flex items-center justify-center shrink-0 ${
              isLight ? 'bg-[#1A5C5C]/10 border-[#1A5C5C]/30 text-[#1A5C5C]' : 'bg-[#1A5C5C]/25 border-[#1A5C5C]/40 text-[#2B7470]'
            }`}>
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-lg font-bold flex items-center gap-2 font-heading ${
                isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'
              }`}>
                <span>العناقيد السبعة الكبرى (تحزيب الصحابة المأثور)</span>
                <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                  isLight ? 'bg-[#F7F2E8] text-[#8C6B37] border-[#DED8C9]' : 'bg-[#2A2416] text-[#C5A16A] border-[#3D331D]'
                }`}>
                  7 أحزاب قرآنية
                </span>
              </h3>
              <p className={`text-xs font-mono mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                توزيع السور الـ 114 وفق هدي الصحابة في تجزئة المصحف (فَمِي بِشَوْقٍ)، مع خصوصية استقلال الفاتحة وضم (ق) للعنقود السادس
              </p>
            </div>
          </div>
        </div>

        {/* Five View Modes Navigation Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className={`font-bold flex items-center gap-1.5 ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]" />
              <span>طريقة العرض والتحليل:</span>
            </span>
            <span className={`hidden md:inline text-[11px] ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              {viewMode === 'charts' && 'تحليل المؤشرات الإحصائية ومسارات الانحدار الإيقاعي وتوزيع الآيات والكلمات عبر الأحزاب السبعة'}
              {viewMode === 'heatmap' && 'خريطة حرارية لتوزيع نسب الحروف الهجائية عبر العناقيد ومقارنة الكثافة الصوتية'}
              {viewMode === 'words' && 'تحليل التنوع المعجمي عبر HD-D (m=42) وMTLD (θ=0.72) وقائمة الكلمات الأكثر تكراراً بكل عنقود'}
              {viewMode === 'cards' && 'بطاقات تحليلية شاملة لكل عنقود تتضمن السور التابعة ومؤشراتها النصية والإيقاعية'}
              {viewMode === 'table' && 'جدول مقارن شامل لمؤشرات العناقيد السبعة متضمناً التجانس الحرفي (1-√JSD) والمدى الربيعي والسورة الأبعد'}
            </span>
          </div>

          <div 
            role="tablist"
            aria-label="طرق عرض العناقيد السبعة"
            className={`p-1 rounded-[8px] border flex items-center gap-1 overflow-x-auto scrollbar-thin ${
              isLight ? 'bg-[#F1ECE0] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}
          >
            {[
              { id: 'charts', label: 'لوحة الرسوم', icon: BarChart3 },
              { id: 'heatmap', label: 'خريطة الكثافة', icon: Flame },
              { id: 'words', label: 'التنوع المعجمي والكلمات', icon: Sparkles },
              { id: 'cards', label: 'بطاقات العناقيد', icon: Grid },
              { id: 'table', label: 'الجدول المقارن', icon: TableIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setViewMode(tab.id as typeof viewMode)}
                  className={`flex-1 min-w-[120px] sm:min-w-0 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[6px] text-xs font-heading font-medium transition-all duration-150 cursor-pointer select-none ${
                    isActive
                      ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs font-bold dark:bg-[#2B7470]'
                      : isLight
                        ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-[#E8E2D4]'
                        : 'text-[#B7C1BC] hover:text-[#F4F0E7] hover:bg-[#1A2624]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#F4F0E7]' : 'text-[#8C6B37] dark:text-[#C5A16A]'}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Essential Methodology Note */}
        <div className={`p-3 rounded-lg border text-xs leading-relaxed flex items-start gap-2.5 ${
          isLight ? 'bg-[#F7F2E8] border-[#DED8C9] text-[#8C6B37]' : 'bg-[#2A2416] border-[#3D331D] text-[#C5A16A]'
        }`}>
          <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold font-heading text-[#8C6B37] dark:text-[#C5A16A]">الضوابط المنهجية للعناقيد الحالية:</span>
            <div className={`text-[11px] font-sans space-y-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              <div>1. <strong className={isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}>سورة الفاتحة:</strong> مستقلة تماماً كفاتحة وأم للكتاب، ولا تنتمي للعناقيد السبعة.</div>
              <div>2. <strong className={isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}>سورة (ق):</strong> أُدرجت هنا في <span className="underline font-bold">العنقود السادس (قبل الأخير)</span>، وتضم مجموعته 14 سورة (من الصافات إلى ق).</div>
              <div>3. <strong className={isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}>العنقود السابع (المفصل):</strong> ينطلق من سورة الذاريات (51) وحتى سورة الناس (114) ويضم 64 سورة.</div>
            </div>
          </div>
        </div>
      </div>

      {/* Standalone Honored Card: AL-FATIHAH */}
      <div className={`rounded-[8px] p-4 transition-all duration-200 border shadow-xs ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 font-bold font-mono text-sm shrink-0">
              1
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className={`font-bold text-base font-heading ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>
                  {fatihahSurah.name} ({fatihahSurah.englishName})
                </h4>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold ${
                  isLight ? 'bg-[#F7F2E8] text-[#8C6B37] border-[#DED8C9]' : 'bg-[#2A2416] text-[#C5A16A] border-[#3D331D]'
                }`}>
                  أم القرآن • مستقلة عن الأحزاب السبعة
                </span>
              </div>
              <p className={`text-[11px] font-mono mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                {AL_FATIHAH_META.note}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right font-mono text-xs hidden sm:block">
              <span className={isLight ? 'text-[#53605E]' : 'text-ink-400'}>{fatihahSurah.totalAyahs} آيات • {fatihahSurah.totalWords} كلمة • {fatihahSurah.totalChars} حرفاً</span>
            </div>
            <button
              onClick={() => onSelectSurah(fatihahSurah)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'bg-amber-600/15 hover:bg-amber-600/25 text-amber-900 border border-amber-600/30'
                  : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
              }`}
            >
              <span>فحص الفاتحة</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* RECHARTS STATISTICAL DASHBOARD VIEW */}
      {viewMode === 'charts' && (
        <SahabaClustersCharts
          surahs={surahs}
          similarityMatrix={similarityMatrix}
          onSelectSurah={onSelectSurah}
        />
      )}

      {/* HEATMAP VIEW MODE */}
      {viewMode === 'heatmap' && (
        <SahabaLetterHeatmap
          surahs={surahs}
          letterStats={letterStats}
          onSelectSurah={onSelectSurah}
        />
      )}

      {/* TOP WORDS STATISTICAL TOOL VIEW */}
      {viewMode === 'words' && (
        <SahabaClusterWordsAnalysis
          surahs={surahs}
          onSelectSurah={onSelectSurah}
        />
      )}

      {/* CARDS VIEW MODE */}
      {viewMode === 'cards' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {clustersStats.map(stat => {
              const cDef = stat.clusterDef;
              const isSelected = selectedClusterId === cDef.id;

              return (
                <div
                  key={cDef.id}
                  className={`rounded-[8px] p-4 space-y-3.5 shadow-xs transition-all duration-200 border-t-4 border relative flex flex-col justify-between ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                  } ${
                    isSelected ? (isLight ? 'ring-2 ring-[#1A5C5C]/40' : 'ring-2 ring-[#2B7470]/40') : ''
                  }`}
                  style={{ borderTopColor: cDef.color }}
                >
                  {/* Card Header */}
                  <div>
                    <div className={`flex items-start justify-between gap-2 border-b pb-2.5 ${
                      isLight ? 'border-[#E8E2D6]' : 'border-[#33433F]'
                    }`}>
                      <div className="flex items-center gap-2.5">
                        <span 
                          className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                          style={{ backgroundColor: cDef.color }}
                        ></span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className={`font-bold text-sm font-heading ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>
                              {cDef.name}: {cDef.traditionalLabel}
                            </h4>
                            <span className={`text-[10px] font-mono px-2 py-0.2 rounded border font-semibold ${
                              isLight ? 'bg-[#F7F2E8] text-[#8C6B37] border-[#DED8C9]' : 'bg-[#2A2416] text-[#C5A16A] border-[#3D331D]'
                            }`}>
                              {stat.totalSurahs} سور
                            </span>
                          </div>
                          <span className={`text-[11px] font-mono block ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                            {cDef.subtitle}
                          </span>
                        </div>
                      </div>

                      <div className={`text-left font-mono text-[11px] ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                        <span className={`font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>{stat.meccanCount}</span> مكية / <span className={`font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>{stat.medinanCount}</span> مدنية
                      </div>
                    </div>

                    {/* Description & Thematic Focus */}
                    <p className={`text-xs leading-relaxed mt-2.5 font-sans ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                      {cDef.description}
                    </p>
                  </div>

                  {/* Quantitative Metrics Ribbon */}
                  <div className={`grid grid-cols-3 gap-2 py-2 px-2.5 rounded-lg border text-center font-mono ${
                    isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                  }`}>
                    <div>
                      <span className={`text-[10px] block ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>إجمالي الآيات</span>
                      <span className={`text-sm font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>
                        {stat.totalAyahs.toLocaleString()}
                      </span>
                      <span className={`text-[9px] block font-sans ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
                        ({stat.percentageOfQuranAyahs}%)
                      </span>
                    </div>

                    <div>
                      <span className={`text-[10px] block ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>إجمالي الكلمات</span>
                      <span className={`text-sm font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>
                        {stat.totalWords.toLocaleString()}
                      </span>
                      <span className={`text-[9px] block font-sans ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
                        ({stat.percentageOfQuranWords}%)
                      </span>
                    </div>

                    <div>
                      <span className={`text-[10px] block ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>متوسط طول الآية</span>
                      <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#2B7470]">
                        {stat.avgAyahWords} كلمة
                      </span>
                      <span className={`text-[9px] block font-sans ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
                        ({stat.avgAyahChars} حرف)
                      </span>
                    </div>
                  </div>

                  {/* Surahs List Chips */}
                  <div className="space-y-1.5">
                    <div className={`flex items-center justify-between text-[11px] font-mono px-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                      <span>سور العنقود ({cDef.countRule}):</span>
                      <span className="text-[10px] text-[#1A5C5C] dark:text-[#2B7470]">انقر على السورة لتحليلها</span>
                    </div>

                    <div className={`flex flex-wrap gap-1 max-h-36 overflow-y-auto p-1.5 rounded-lg border scrollbar-thin ${
                      isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                    }`}>
                      {stat.surahs.map(s => {
                        const isSpecialQaf = s.number === 50;
                        return (
                          <button
                            key={s.number}
                            onClick={() => onSelectSurah(s)}
                            className={`px-2 py-1 rounded text-xs font-heading transition-all flex items-center gap-1.5 cursor-pointer border ${
                              isSpecialQaf
                                ? (isLight ? 'bg-[#F7F2E8] border-[#B8935F] text-[#8C6B37] font-bold shadow-xs' : 'bg-[#2A2416] border-[#C5A16A] text-[#C5A16A] font-bold shadow-xs')
                                : (isLight ? 'bg-[#FBF9F2] hover:bg-[#F0EDE1] border-[#DED8C9] hover:border-[#1A5C5C] text-[#0F1419]' : 'bg-[#172322] hover:bg-[#163330] border-[#33433F] hover:border-[#2B7470] text-[#C5A16A]')
                            }`}
                            title={`${formatSurahName(s.name)} - الآيات: ${s.totalAyahs} (${s.isMeccan ? 'مكية' : 'مدنية'})`}
                          >
                            <span className={`font-mono text-[9px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>#{s.number}</span>
                            <span>{formatSurahName(s.name)}</span>
                            <span className={`text-[9px] font-mono ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>({s.totalAyahs})</span>
                            {isSpecialQaf && (
                              <span className="text-[8px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] px-1 rounded font-mono">سورة ق</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Intra-Cluster Homogeneity (1-√JSD), CLR Furthest & Top Letters footer */}
                  <div className={`space-y-1.5 text-[11px] font-mono border-t pt-2 ${
                    isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#33433F] text-[#B7C1BC]'
                  }`}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5" title={`الوسيط: ${stat.homogeneityDimensions.letters_jsd.median.toFixed(2)}% | IQR: ${stat.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%`}>
                        <span>تجانس الحروف (1-√JSD):</span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">{stat.intraClusterCohesion}%</span>
                        <span className="text-[10px] opacity-80">(IQR: {stat.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%)</span>
                      </div>

                      <div className="flex items-center gap-1 text-[10px]">
                        <span className={isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}>الأبرز:</span>
                        {stat.dominantLetters.slice(0, 3).map(l => (
                          <span key={l.letter} className={`px-1 py-0.2 rounded border ${
                            isLight ? 'bg-[#F0EDE1] border-[#DED8C9] text-[#0F1419]' : 'bg-[#163330] border-[#33433F] text-[#C5A16A]'
                          }`}>
                            {l.letter} ({l.percentage}%)
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10px] opacity-90">
                      <span className="font-heading">
                        الأبعد عن مركز CLR: #{stat.clrProfile.furthestSurahNumber} {formatSurahName(stat.clrProfile.furthestSurahName)} (d={stat.clrProfile.maxDistance.toFixed(3)})
                      </span>
                      <span className={!stat.clrProfile.isOutlierTestEligible ? (isLight ? 'text-[#8C6B37]' : 'text-amber-400') : ''}>
                        {!stat.clrProfile.isOutlierTestEligible ? 'غير مؤهل (n<10)' : `M_max=${stat.clrProfile.maxModifiedZ?.toFixed(2)}`}
                      </span>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TABLE VIEW MODE: Comprehensive Rhythm & Gradient Comparison */}
      {viewMode === 'table' && (
        <div className={`rounded-[8px] p-4 overflow-x-auto shadow-xs border transition-colors ${
          isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
        }`}>
          <div className="mb-3">
            <h4 className={`font-bold text-sm font-heading flex items-center gap-2 ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>
              <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#2B7470]" />
              <span>الجدول البانورامي المقارن للأحزاب السبعة (تدرج الإيقاع والآيات)</span>
            </h4>
            <p className={`text-xs font-mono mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
              لاحظ التدرج الرياضي الصارم في انخفاض متوسط طول الآية من 23.8 كلمة في العنقود الأول حتى 4.9 كلمات في المفصل!
            </p>
          </div>

          <table className="w-full text-xs font-mono text-right border-collapse">
            <thead>
              <tr className={`border-b text-xs font-bold ${
                isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#C5A16A]'
              }`}>
                <th className="py-2.5 px-3 font-bold">العنقود</th>
                <th className="py-2.5 px-3 font-bold">المسمى الأثري</th>
                <th className="py-2.5 px-3 font-bold">نطاق السور</th>
                <th className="py-2.5 px-3 font-bold text-center">العدد</th>
                <th className="py-2.5 px-3 font-bold text-center">مكي / مدني</th>
                <th className="py-2.5 px-3 font-bold text-center">إجمالي الآيات</th>
                <th className="py-2.5 px-3 font-bold text-center">إجمالي الكلمات</th>
                <th className="py-2.5 px-3 font-bold text-center text-[#1A5C5C] dark:text-[#2B7470]">متوسط طول الآية</th>
                <th className="py-2.5 px-3 font-bold text-center text-emerald-700 dark:text-emerald-400">الحروف (1-√JSD)</th>
                <th className="py-2.5 px-3 font-bold">السورة الأبعد (CLR)</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#1C423E]'}`}>
              {/* Al-Fatihah Row */}
              <tr className={isLight ? 'bg-[#F7F2E8] hover:bg-[#F5EEDB] text-[#8C6B37] font-medium' : 'bg-[#2A2416] hover:bg-[#3D331D] text-[#C5A16A] font-medium'}>
                <td className="py-2 px-3 font-bold">الفاتحة</td>
                <td className="py-2 px-3">أم القرآن</td>
                <td className="py-2 px-3 font-heading">سورة الفاتحة (1)</td>
                <td className="py-2 px-3 text-center">1</td>
                <td className="py-2 px-3 text-center">مكية</td>
                <td className="py-2 px-3 text-center">{fatihahSurah.totalAyahs}</td>
                <td className="py-2 px-3 text-center">{fatihahSurah.totalWords}</td>
                <td className="py-2 px-3 text-center font-bold">{fatihahSurah.avgAyahLengthWords} كلمة</td>
                <td className="py-2 px-3 text-center text-[10px]">— (سورة مفردة)</td>
                <td className="py-2 px-3 text-[10px]">— (مستقلة)</td>
              </tr>

              {clustersStats.map((stat) => {
                const cDef = stat.clusterDef;
                return (
                  <tr key={cDef.id} className={isLight ? 'hover:bg-[#F7F4EA] transition-colors' : 'hover:bg-[#163330] transition-colors'}>
                    <td className={`py-2.5 px-3 font-bold flex items-center gap-2 ${isLight ? 'text-[#0F1419]' : 'text-[#C5A16A]'}`}>
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cDef.color }}></span>
                      <span>{cDef.name}</span>
                    </td>
                    <td className="py-2.5 px-3 font-heading">{cDef.traditionalLabel}</td>
                    <td className={`py-2.5 px-3 ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>{cDef.countRule}</td>
                    <td className="py-2.5 px-3 text-center font-bold">{stat.totalSurahs}</td>
                    <td className={`py-2.5 px-3 text-center ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                      {stat.meccanCount} مكي / {stat.medinanCount} مدني
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {stat.totalAyahs.toLocaleString()} ({stat.percentageOfQuranAyahs}%)
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {stat.totalWords.toLocaleString()} ({stat.percentageOfQuranWords}%)
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-[#1A5C5C] dark:text-[#2B7470]">
                      {stat.avgAyahWords} كلمة
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-emerald-700 dark:text-emerald-400" title={`الوسيط: ${stat.homogeneityDimensions.letters_jsd.median.toFixed(2)}% | IQR: ${stat.homogeneityDimensions.letters_jsd.iqr.toFixed(2)}%`}>
                      {stat.intraClusterCohesion}%
                    </td>
                    <td className="py-2.5 px-3 text-[11px] font-heading">
                      #{stat.clrProfile.furthestSurahNumber} {formatSurahName(stat.clrProfile.furthestSurahName)}{' '}
                      <span className="font-mono text-[10px] opacity-80">
                        ({!stat.clrProfile.isOutlierTestEligible ? 'غير مؤهل: n<10' : `M=${stat.clrProfile.maxModifiedZ?.toFixed(2)}`})
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Scientific Explainer Methodology for Sahaba 7-Clusters */}
      <ClusteringMethodologyExplainer className="mt-4" />

    </div>
  );
};
