import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Layers,
  Info
} from 'lucide-react';
import { SurahData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { getEffectiveSurahsAndStats, getEffectiveSimilarityMatrix } from '../utils/statisticalStandardsIntegration';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { SurahSimilarityExplorer } from './SurahSimilarityExplorer';
import { SahabaClustersView } from './SahabaClustersView';
import { D3SimilarityHeatmap } from './D3SimilarityHeatmap';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';

export type SimilarityViewMode = 'matrix' | 'closest' | 'clusters-list';

interface SimilarityClustersProps {
  surahs: SurahData[];
  similarityMatrix: number[][];
  onSelectSurah: (surah: SurahData) => void;
  onCompare: (surahA: number, surahB: number) => void;
  view?: SimilarityViewMode;
}

const SimilarityClustersComponent: React.FC<SimilarityClustersProps> = ({
  surahs,
  similarityMatrix,
  onSelectSurah,
  onCompare,
  view = 'matrix'
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const { 
    corpus, 
    letterStats: baseLetterStats, 
    macroStats: baseMacroStats,
    activeMushaf, 
    similarityMatrix: baseSimilarityMatrix,
    surahs: corpusSurahs
  } = useQuranCorpus();

  // Resolve effective surahs and stats dynamically using getEffectiveSurahsAndStats
  const { surahs: effectiveSurahs } = useMemo(() => {
    const rawSurahs = surahs || corpusSurahs;
    return getEffectiveSurahsAndStats(corpus, rawSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats);
  }, [corpus, surahs, corpusSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats]);

  // Terminal categories for dynamic labels, vector dimensions, and tooltips
  const terminalCategories = useMemo(() => {
    return getTerminalCategories(activeProfile);
  }, [activeProfile]);

  const categoryCount = terminalCategories.length;
  const categorySymbols = useMemo(() => terminalCategories.map(c => c.symbol), [terminalCategories]);
  const categoryNames = useMemo(() => Object.fromEntries(terminalCategories.map(c => [c.id, c.name])), [terminalCategories]);

  // Dynamically compute/resolve effective similarity matrix based on activeProfile
  const effectiveMatrix = useMemo(() => {
    return getEffectiveSimilarityMatrix(
      effectiveSurahs,
      similarityMatrix || baseSimilarityMatrix,
      activeProfile,
      activeMushaf
    );
  }, [effectiveSurahs, similarityMatrix, baseSimilarityMatrix, activeProfile, activeMushaf]);

  const activeSubTab = view;
  const [selectedSurahId, setSelectedSurahId] = useState<number>(1);

  const currentSurah = useMemo(() => {
    return effectiveSurahs.find(s => s.number === selectedSurahId) || effectiveSurahs[0];
  }, [effectiveSurahs, selectedSurahId]);

  return (
    <div className="space-y-4">
      {/* Tool Header (for closest and clusters-list tabs; matrix has its own unified header) */}
      {activeSubTab !== 'matrix' && (
        <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-[8px] border transition-colors ${
          isLight ? 'bg-white border-ink-200 shadow-xs' : 'sci-bg sci-border'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              isLight ? 'bg-emerald-50 border-emerald-200 text-[#1A5C5C]' : 'bg-ink-800 border-emerald-500/30 text-emerald-400'
            }`}>
              {activeSubTab === 'closest' && <Sparkles className="w-4 h-4" />}
              {activeSubTab === 'clusters-list' && <Layers className="w-4 h-4" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-base font-bold font-heading flex items-center gap-2 ${
                  isLight ? 'text-ink-900' : 'text-ink-100'
                }`}>
                  <span>
                    {activeSubTab === 'closest' && 'مستكشف السور الأكثر تقارباً في توزيع نسب الحروف'}
                    {activeSubTab === 'clusters-list' && 'عناقيد السور المتشابهة — التحزيب النبوي السباعي'}
                  </span>
                </h2>
              </div>
              <p className={`text-[11px] font-mono ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                {activeSubTab === 'closest' && 'تحليل السور الأكثر تقارباً في التوزيع النسبي للحروف بكل سورة مختارة'}
                {activeSubTab === 'clusters-list' && 'تجميع السور في عناقيد متجانسة إحصائياً ومقارنتها بالتحزيب النبوي'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ToolGuideButton 
              toolId={activeSubTab === 'closest' ? 'similarity-closest' : 'similarity-clusters'} 
              label="دليل الأداة" 
              size="md" 
              variant="outline" 
              tooltipText={activeSubTab === 'closest' ? 'دليل مستكشف أقرب السور' : 'دليل عناقيد السور وتحزيب الصحابة'}
            />
          </div>
        </div>
      )}

      {/* Methodological notice when non-baseline statistical standard is active */}
      {!isBaselineActive && (
        <div className="p-3 rounded-[6px] border border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold flex items-center gap-2">
              <span>تكامل إحصائي نشط: معيار ({activeProfile.name})</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-emerald-600/20 text-emerald-800 dark:text-emerald-300">مُحدَّث تلقائياً</span>
            </div>
            <div className="text-[11px] leading-relaxed opacity-90">
              يتم حساب مصفوفة تشابه السور (114×114) ودرجات التقارب وتماسك العناقيد الإحصائية ديناميكياً وفق أوزان وتصنيفات المعيار الإحصائي المعتمد حالياً ({activeProfile.name}) عبر فئاته الـ ({categoryCount}) المحددة.
            </div>
          </div>
        </div>
      )}

      {/* SUB TAB 1: 114x114 SIMILARITY MATRIX UNIFIED TOOL */}
      {activeSubTab === 'matrix' && (
        <D3SimilarityHeatmap
          surahs={effectiveSurahs}
          similarityMatrix={effectiveMatrix}
          onCompare={onCompare}
          onSelectSurah={onSelectSurah}
          categoryCount={categoryCount}
          categorySymbols={categorySymbols}
          categoryNames={categoryNames}
        />
      )}

      {/* SUB TAB 2: CLOSEST SURAHS FINDER */}
      {activeSubTab === 'closest' && (
        <div className="sci-bg sci-border rounded-[8px] p-4 shadow-sm space-y-4 transition-colors duration-200">
          
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-ink-800/80 pb-3">
            <div>
              <h3 className="text-sm font-bold text-ink-100 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>مستكشف السور المتقاربة في توزيع الحروف</span>
              </h3>
              <p className="text-[11px] text-ink-400 font-mono">
                اختر أي سورة لعرض السور الـ 5 الأكثر تقارباً معها في التوزيع النسبي لفئات {activeProfile?.name?.split('—')[0]?.trim()} ({categoryCount} فئة)
              </p>
            </div>

            <div className="w-full sm:w-64">
              <select
                value={selectedSurahId}
                onChange={(e) => setSelectedSurahId(Number(e.target.value))}
                className="w-full bg-[#0B1716] border border-ink-700/80 rounded-md px-2.5 py-1.5 text-ink-100 font-heading text-sm font-bold focus:outline-none focus:border-emerald-500"
              >
                {effectiveSurahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.name} ({s.totalAyahs} آية)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Current Surah Focus */}
          <div className={`p-3 rounded-lg border flex flex-col sm:flex-row items-center justify-between gap-3 ${
            isLight ? 'bg-ink-50 border-ink-300' : 'bg-[#0B1716] border-emerald-500/40'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold font-mono text-base border ${
                isLight ? 'bg-emerald-100 text-emerald-950 border-emerald-300' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
              }`}>
                {currentSurah.number}
              </div>
              <div>
                <h4 className={`font-heading font-bold text-lg ${isLight ? 'text-ink-950' : 'text-ink-100'}`}>{currentSurah.name}</h4>
                <div className={`text-[11px] font-mono mt-0.5 ${isLight ? 'text-ink-800 font-bold' : 'text-ink-400'}`}>
                  {currentSurah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • {currentSurah.totalAyahs} آية • {currentSurah.totalWords} كلمة • {currentSurah.totalChars} حرف
                </div>
              </div>
            </div>

            <button
              onClick={() => onSelectSurah(currentSurah)}
              className={`px-3 py-1.5 rounded-md text-xs font-mono font-bold transition-all cursor-pointer border ${
                isLight 
                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-300' 
                  : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
              }`}
            >
              عرض البصمة الكاملة
            </button>
          </div>

          {/* Dynamic Multi-Criteria Similarity Explorer */}
          <SurahSimilarityExplorer
            baseSurah={currentSurah}
            allSurahs={effectiveSurahs}
            similarityMatrix={effectiveMatrix}
            onSelectSurah={onSelectSurah}
            onCompareWith={(targetNum) => onCompare(currentSurah.number, targetNum)}
          />

        </div>
      )}

      {/* SUB TAB 3: SAHABA 7-CLUSTERS */}
      {activeSubTab === 'clusters-list' && (
        <SahabaClustersView
          surahs={effectiveSurahs}
          similarityMatrix={effectiveMatrix}
          onSelectSurah={onSelectSurah}
          onCompare={onCompare}
        />
      )}

    </div>
  );
};

export const SimilarityClusters = React.memo(SimilarityClustersComponent);
