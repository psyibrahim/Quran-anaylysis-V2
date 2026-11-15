// src/components/SahabaClusterWordsAnalysis.tsx
// التنوع المعجمي وبصمة الكلمات عبر العناقيد السبعة (HD-D, MTLD, Entropy, Hapax_V, L3/L5)

import React, { useState, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts';
import { Sparkles, ChevronRight, Info, SlidersHorizontal } from 'lucide-react';
import { LabDrawer } from './ui/ResearchLabShell';
import { SurahData, QuranSurahCorpus, QuranAyah } from '../types';
import { SAHABA_CLUSTERS } from '../data/sahabaClusters';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { tokenizeStatisticalUnitsDetailed } from '../utils/statisticalStandardsEngine';
import {
  LexicalFilterOptions,
  LexicalNormalizationLevel,
  DEFAULT_LEXICAL_OPTIONS,
  stripWordPrefixes,
  normalizeOrthography,
  isWordExcluded,
  cleanArabicWord,
  computeHDD,
  computeMTLD,
  computeLexicalEntropyAndHapax,
  MergedVariantInfo,
  WordFrequencyItem,
} from '../utils/lexicalFilters';
import { toCanonicalLexicalLemma } from '../utils/arabic';
import { LexicalFilterControlPanel } from './LexicalFilterControlPanel';
import { WordVersesModal } from './WordVersesModal';

interface SahabaClusterWordsAnalysisProps {
  surahs: SurahData[];
  onSelectSurah?: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
}

export interface ClusterTopWord extends WordFrequencyItem {
  clusterId: number;
  percentageInCluster: number;
  surahOccurrenceCount: number;
  surahsList: number[];
}

export const SahabaClusterWordsAnalysis: React.FC<SahabaClusterWordsAnalysisProps> = ({
  surahs,
  onOpenInReader,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { corpus, activeMushaf } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const wordRules = activeProfile.wordRules;
  const isCliticsActive = wordRules.tokenizationStrategy === 'morphological_clitics';
  const isLemmatizationAllowed = wordRules.lemmatizationEnabled !== false;

  const [selectedClusterId, setSelectedClusterId] = useState<number>(1);
  const [viewFormat, setViewFormat] = useState<'grid' | 'drilldown' | 'comparison'>('grid');
  const [normalizationLevel, setNormalizationLevel] = useState<LexicalNormalizationLevel>('L3');
  const effectiveNormLevel: LexicalNormalizationLevel = isLemmatizationAllowed ? normalizationLevel : 'L3';
  const [isFiltersDrawerOpen, setIsFiltersDrawerOpen] = useState<boolean>(false);
  const [showGuardNote, setShowGuardNote] = useState<boolean>(false);

  const [lexicalOptions, setLexicalOptions] = useState<LexicalFilterOptions>(DEFAULT_LEXICAL_OPTIONS);

  const effectiveLexicalOptions = useMemo<LexicalFilterOptions>(() => ({
    ...lexicalOptions,
    normalizeTaaMarbuta:
      lexicalOptions.normalizeTaaMarbuta || wordRules.normalizeTaaMarbutaToHaaInLexical,
  }), [lexicalOptions, wordRules.normalizeTaaMarbutaToHaaInLexical]);

  const activeFilterCount = useMemo(() => {
    let count = effectiveNormLevel === 'L5' ? 1 : 0;
    const keys = Object.keys(DEFAULT_LEXICAL_OPTIONS) as (keyof LexicalFilterOptions)[];
    for (const k of keys) {
      if (effectiveLexicalOptions[k] !== DEFAULT_LEXICAL_OPTIONS[k]) count++;
    }
    return count;
  }, [effectiveLexicalOptions, effectiveNormLevel]);

  const [selectedWordForModal, setSelectedWordForModal] = useState<{
    word: string;
    wordItem?: WordFrequencyItem;
    surahNumber: number;
    surahName: string;
    totalSurahAyahs: number;
    corpusSurah?: QuranSurahCorpus;
  } | null>(null);

  const surahsRawTokens = useMemo(() => {
    const cleanTokenByWordRules = (tok: string): string => {
      if (wordRules.stripDiacriticsInLexical) {
        let cleaned = cleanArabicWord(tok);
        if (!wordRules.preserveStandaloneHamzaInLexical) {
          cleaned = cleaned.replace(/ء/g, '');
        }
        return cleaned;
      }
      // Preserve vocalization diacritics when stripDiacriticsInLexical is false
      let text = tok
        .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
        .replace(/[\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u0640\u06E5\u06E6]/g, '')
        .replace(/[ۥۦ]/g, '')
        .replace(/ے/g, 'ي');
      if (wordRules.normalizeAlifsInLexical) {
        text = text.replace(/\u0671/g, 'ا');
      }
      if (!wordRules.preserveStandaloneHamzaInLexical) {
        text = text.replace(/ء/g, '');
      }
      text = text.replace(/[^\u0621-\u064A\u0671\u064B-\u065F\u0670]/g, '').trim();
      return /[\u0621-\u064A\u0671]/.test(text) ? text : '';
    };

    const map = new Map<number, string[]>();
    corpus.forEach(cSurah => {
      const tokens: string[] = [];
      if (cSurah.ayahs) {
        cSurah.ayahs.forEach(ayah => {
          const text = ayah.textUthmani || ayah.textSimple || '';
          if (isCliticsActive) {
            const units = tokenizeStatisticalUnitsDetailed(text, activeProfile);
            units.forEach(unit => {
              if (unit.isDetachedPrefix) return;
              const cleaned = cleanTokenByWordRules(unit.text);
              if (cleaned.length > 0) tokens.push(cleaned);
            });
          } else {
            const rawTokens = text.split(/\s+/);
            rawTokens.forEach(tok => {
              const cleaned = cleanTokenByWordRules(tok);
              if (cleaned.length > 0) tokens.push(cleaned);
            });
          }
        });
      }
      map.set(cSurah.number, tokens);
    });
    return map;
  }, [corpus, activeProfile, isCliticsActive, wordRules.stripDiacriticsInLexical, wordRules.normalizeAlifsInLexical, wordRules.preserveStandaloneHamzaInLexical]);

  const clustersAnalysisData = useMemo(() => {
    return SAHABA_CLUSTERS.map(cDef => {
      const clusterSurahs = surahs.filter(s => cDef.surahNumbers.includes(s.number));
      const shortTraditional = cDef.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
        ? 'ثلاث عشرة + ق'
        : cDef.traditionalLabel;

      let totalOriginalTokens = 0;
      let totalFilteredTokens = 0;
      let excludedTokensCount = 0;

      const filteredWordMap = new Map<
        string,
        { count: number; surahsSet: Set<number>; variants: Record<string, number> }
      >();
      const activeFreqMap = new Map<string, number>();

      const originalWordSet = new Set<string>();
      const clusterActiveTokens: string[] = [];

      let mtldWeightedSum = 0;
      let mtldWeightedTokens = 0;
      let mtldEligibleSurahsCount = 0;
      let hddEligibleSurahsCount = 0;

      clusterSurahs.forEach(s => {
        const rawTokens = surahsRawTokens.get(s.number) || [];
        totalOriginalTokens += rawTokens.length;

        const surahActiveTokens: string[] = [];

        rawTokens.forEach(originalWord => {
          const baseWord =
            effectiveNormLevel === 'L5' ? toCanonicalLexicalLemma(originalWord) : originalWord;
          originalWordSet.add(baseWord);

          let processed = stripWordPrefixes(baseWord, effectiveLexicalOptions);
          processed = normalizeOrthography(processed, effectiveLexicalOptions);

          if (isWordExcluded(processed, effectiveLexicalOptions)) {
            excludedTokensCount++;
            return;
          }

          totalFilteredTokens++;
          surahActiveTokens.push(processed);
          clusterActiveTokens.push(processed);
          activeFreqMap.set(processed, (activeFreqMap.get(processed) || 0) + 1);

          const existing = filteredWordMap.get(processed);
          if (existing) {
            existing.count += 1;
            existing.surahsSet.add(s.number);
            existing.variants[originalWord] = (existing.variants[originalWord] || 0) + 1;
          } else {
            filteredWordMap.set(processed, {
              count: 1,
              surahsSet: new Set([s.number]),
              variants: { [originalWord]: 1 },
            });
          }
        });

        if (surahActiveTokens.length >= 42) {
          hddEligibleSurahsCount += 1;
        }
        const surahMtld = computeMTLD(surahActiveTokens, 0.72);
        if (surahMtld.isEligible && surahMtld.mtld !== null) {
          mtldEligibleSurahsCount += 1;
          mtldWeightedSum += surahActiveTokens.length * surahMtld.mtld;
          mtldWeightedTokens += surahActiveTokens.length;
        }
      });

      const uniqueOriginalWords = originalWordSet.size;
      const rawTTR =
        totalOriginalTokens > 0
          ? Number(((uniqueOriginalWords / totalOriginalTokens) * 100).toFixed(2))
          : 0;

      const uniqueFilteredWords = filteredWordMap.size;
      const filteredTTR =
        totalFilteredTokens > 0
          ? Number(((uniqueFilteredWords / totalFilteredTokens) * 100).toFixed(2))
          : 0;

      const activeTTR = effectiveLexicalOptions.ttrCalculationMode === 'filtered' ? filteredTTR : rawTTR;
      const displayTotalTokens =
        effectiveLexicalOptions.ttrCalculationMode === 'filtered' ? totalFilteredTokens : totalOriginalTokens;

      const hdd42Raw = computeHDD(activeFreqMap, totalFilteredTokens, 42);
      const hdd42 = hdd42Raw !== null ? Number(hdd42Raw.toFixed(2)) : null;

      const mtldConcatRes = computeMTLD(clusterActiveTokens, 0.72);
      const mtldConcat =
        mtldConcatRes.isEligible && mtldConcatRes.mtld !== null
          ? Number(mtldConcatRes.mtld.toFixed(2))
          : null;

      const mtldSurahWeighted =
        mtldWeightedTokens > 0 ? Number((mtldWeightedSum / mtldWeightedTokens).toFixed(2)) : null;

      const entropyHapax = computeLexicalEntropyAndHapax(activeFreqMap, totalFilteredTokens);

      const allFilteredEntries: ClusterTopWord[] = Array.from(filteredWordMap.entries()).map(
        ([word, data]) => {
          const variantList: MergedVariantInfo[] = Object.entries(data.variants)
            .map(([variant, count]) => ({ variant, count }))
            .sort((a, b) => b.count - a.count);

          const pct =
            displayTotalTokens > 0
              ? Number(((data.count / displayTotalTokens) * 100).toFixed(2))
              : 0;

          return {
            word,
            count: data.count,
            percentage: pct,
            clusterId: cDef.id,
            percentageInCluster: pct,
            surahOccurrenceCount: data.surahsSet.size,
            surahsList: Array.from(data.surahsSet),
            mergedVariants: variantList.length > 1 ? variantList : undefined,
          };
        }
      );

      if (effectiveLexicalOptions.sortBy === 'alphabetical') {
        allFilteredEntries.sort((a, b) => a.word.localeCompare(b.word, 'ar'));
      } else {
        allFilteredEntries.sort((a, b) => {
          if (b.count !== a.count) return b.count - a.count;
          return a.word.localeCompare(b.word, 'ar');
        });
      }

      const topWords = allFilteredEntries.slice(0, effectiveLexicalOptions.topWordsCount);

      return {
        clusterDef: cDef,
        shortTraditional,
        clusterSurahs,
        totalSurahs: clusterSurahs.length,
        totalOriginalTokens,
        totalFilteredTokens,
        displayTotalTokens,
        excludedTokensCount,
        uniqueOriginalWords,
        uniqueFilteredWords,
        rawTTR,
        filteredTTR,
        activeTTR,
        hdd42,
        hddEligibleSurahsCount,
        mtldConcat,
        mtldSurahWeighted,
        mtldEligibleSurahsCount,
        entropyBits: Number(entropyHapax.entropyBits.toFixed(3)),
        hapaxCount: entropyHapax.hapaxCount,
        hapaxOverTypesPct: Number(entropyHapax.hapaxOverTypesPct.toFixed(2)),
        hapaxOverTokensPct: Number(entropyHapax.hapaxOverTokensPct.toFixed(2)),
        topWords,
        totalAvailableUniqueWords: allFilteredEntries.length,
      };
    });
  }, [surahs, surahsRawTokens, effectiveLexicalOptions, effectiveNormLevel]);

  const activeClusterData = useMemo(() => {
    return (
      clustersAnalysisData.find(c => c.clusterDef.id === selectedClusterId) ||
      clustersAnalysisData[0]
    );
  }, [clustersAnalysisData, selectedClusterId]);

  const chartData = useMemo(() => {
    return activeClusterData.topWords.map(w => ({
      word: w.word,
      count: w.count,
      percentage: w.percentage,
      surahCount: w.surahOccurrenceCount,
      color: activeClusterData.clusterDef.color,
      mergedVariants: w.mergedVariants,
    }));
  }, [activeClusterData]);

  const comparisonData = useMemo(() => {
    return clustersAnalysisData.map(c => ({
      clusterName: c.clusterDef.name,
      traditionalLabel: c.shortTraditional,
      color: c.clusterDef.color,
      id: c.clusterDef.id,
      totalSurahs: c.totalSurahs,
      totalTokens: c.displayTotalTokens,
      uniqueWords: c.uniqueFilteredWords,
      hdd42: c.hdd42,
      mtldConcat: c.mtldConcat,
      mtldSurahWeighted: c.mtldSurahWeighted,
      mtldEligibleSurahsCount: c.mtldEligibleSurahsCount,
      entropyBits: c.entropyBits,
      hapaxOverTypesPct: c.hapaxOverTypesPct,
      ttr: c.activeTTR,
      topWords: c.topWords,
    }));
  }, [clustersAnalysisData]);

  const handleWordClick = (wordObj: ClusterTopWord) => {
    const cluster =
      clustersAnalysisData.find(c => c.clusterDef.id === wordObj.clusterId) || activeClusterData;

    const clusterAyahs: QuranAyah[] = [];
    let totalClusterAyahs = 0;

    cluster.clusterSurahs.forEach(s => {
      const cSurah = corpus.find(c => c.number === s.number);
      if (cSurah && cSurah.ayahs) {
        totalClusterAyahs += cSurah.ayahs.length;
        cSurah.ayahs.forEach(ayah => {
          clusterAyahs.push({
            ...ayah,
            surahNumber: s.number,
            surahName: s.name,
          });
        });
      }
    });

    const compositeCorpusSurah: QuranSurahCorpus = {
      number: cluster.clusterDef.id,
      name: `${cluster.clusterDef.name} (${cluster.shortTraditional})`,
      englishName: cluster.clusterDef.name,
      englishNameTranslation: cluster.shortTraditional,
      revelationType: 'Meccan',
      isMeccan: true,
      totalAyahs: totalClusterAyahs,
      hasIndependentBasmalah: false,
      ayahs: clusterAyahs,
    };

    setSelectedWordForModal({
      word: wordObj.word,
      wordItem: wordObj,
      surahNumber: cluster.clusterDef.id,
      surahName: `${cluster.clusterDef.name} (${cluster.shortTraditional})`,
      totalSurahAyahs: totalClusterAyahs,
      corpusSurah: compositeCorpusSurah,
    });
  };

  const tooltipStyle = {
    backgroundColor: isLight ? '#FBF9F2' : '#121C1B',
    borderColor: isLight ? '#DED8C9' : '#33433F',
    color: isLight ? '#0F1419' : '#F4F0E7',
    borderRadius: '8px',
    boxShadow: isLight ? '0 4px 12px rgba(0, 0, 0, 0.06)' : '0 4px 12px rgba(0, 0, 0, 0.45)',
    fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
    fontSize: 'var(--font-small-base)',
    direction: 'rtl' as const,
  };

  const cardClass = isLight
    ? 'bg-[#FBF9F2] border-[#DED8C9]'
    : 'bg-[#172322] border-[#33433F]';
  const wellClass = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9]'
    : 'bg-[#121C1B] border-[#33433F]';

  const axisTickFill = isLight ? '#0F1419' : '#C7CEC9';
  const axisStroke = isLight ? '#53605E' : '#A8BCB9';
  const gridStroke = isLight ? '#E8E2D6' : '#23302D';

  return (
    <div className="space-y-3">
      {/* Compact Unified Toolbar */}
      <div className={`p-3 rounded-[8px] border transition-colors space-y-2 ${cardClass}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                التنوع المعجمي وبصمة الكلمات ({activeMushaf === 'madani' ? 'ورش' : 'حفص'} · {effectiveNormLevel})
              </h3>
              <p className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                HD-D (m=42) · MTLD (θ=0.72) · H · Hapax_V · {isCliticsActive ? 'فصل اللواصق الصرفي' : 'تجزئة الفراغ'}
                {!isBaselineActive ? ` · ${activeProfile.name}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-start lg:self-auto">
            {/* L3 / L5 Switch */}
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-sans-arabic text-[11px] ${wellClass}`}>
              <button
                type="button"
                onClick={() => setNormalizationLevel('L3')}
                title="الرسم القياسي السطحي دون دمج الأدوات أو حذف السوابق"
                className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveNormLevel === 'L3'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                L3 قياسي
              </button>
              <button
                type="button"
                disabled={!isLemmatizationAllowed}
                onClick={() => isLemmatizationAllowed && setNormalizationLevel('L5')}
                title={
                  isLemmatizationAllowed
                    ? 'توحيد معجمي محدود للفظ الجلالة وأسماء الإشارة والضمائر وحروف الربط'
                    : 'التجذير/التوحيد المعجمي (L5) معطّل في قواعد الكلمات للمعيار النشط'
                }
                className={`px-2 py-1 rounded-[4px] transition-colors whitespace-nowrap ${
                  !isLemmatizationAllowed
                    ? 'opacity-45 cursor-not-allowed text-[#7B8885]'
                    : effectiveNormLevel === 'L5'
                      ? 'bg-[#8C6B37] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] font-bold cursor-pointer'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer'
                }`}
              >
                L5 محدود
              </button>
            </div>

            {/* View Switch */}
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-mono text-[11px] ${wellClass}`}>
              {(
                [
                  { id: 'grid', label: '7 لوحات' },
                  { id: 'drilldown', label: 'تحليل العنقود' },
                  { id: 'comparison', label: 'جدول مقارن' },
                ] as const
              ).map(v => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewFormat(v.id)}
                  className={`px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                    viewFormat === v.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {/* Filters Drawer Button */}
            <button
              type="button"
              onClick={() => setIsFiltersDrawerOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-[11px] font-mono cursor-pointer whitespace-nowrap transition-colors ${
                isLight
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/50'
                  : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>فلاتر المفردات</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 rounded-[4px] font-mono text-[10px] font-bold tabular-nums bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7]">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* On-demand L3/L5 Note Toggle */}
            <button
              type="button"
              onClick={() => setShowGuardNote(prev => !prev)}
              title="ملاحظة مقارنة L3 مقابل L5"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border text-[11px] font-mono cursor-pointer whitespace-nowrap transition-colors ${
                showGuardNote
                  ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7] font-bold'
                  : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7]'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>L3/L5</span>
            </button>
          </div>
        </div>

        {showGuardNote && (
          <div className={`px-3 py-2 rounded-[6px] border text-[11px] font-mono leading-relaxed ${wellClass} text-[#53605E] dark:text-[#A8BCB9]`}>
            الوضع الافتراضي <strong className="text-[#0F1419] dark:text-[#F4F0E7]">L3</strong> يحافظ على الرسم القياسي دون دمج السوابق (و، ف، ب، ل)؛ عند التبديل الصريح إلى <strong className="text-[#8C6B37] dark:text-[#C5A16A]">L5</strong> يتقدم العنقود الرابع على السابع في HD-D عبر المصحفين.
          </div>
        )}
      </div>

      {/* Filters Drawer */}
      <LabDrawer
        isOpen={isFiltersDrawerOpen}
        onClose={() => setIsFiltersDrawerOpen(false)}
        title="ضوابط الفلترة والتوحيد المعجمي"
        subtitle="استبعاد الأدوات والضمائر، وتجريد السوابق، وعدد الألفاظ المعروضة لكل عنقود"
        icon={<SlidersHorizontal className="w-4 h-4" />}
      >
        <LexicalFilterControlPanel
          options={lexicalOptions}
          onChange={setLexicalOptions}
          activeSurahsCount={surahs.length}
        />
      </LabDrawer>

      {/* ========================================================================= */}
      {/* MODE 1: 7-CLUSTER COMPACT GRID (4 cols on xl) */}
      {/* ========================================================================= */}
      {viewFormat === 'grid' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {clustersAnalysisData.map(c => {
            const def = c.clusterDef;
            const isSelected = selectedClusterId === def.id;

            return (
              <div
                key={def.id}
                className={`rounded-[8px] p-3 border transition-colors flex flex-col justify-between gap-2.5 ${cardClass} ${
                  isSelected
                    ? isLight
                      ? 'ring-1 ring-[#1A5C5C] border-[#1A5C5C]'
                      : 'ring-1 ring-[#C5A16A] border-[#C5A16A]'
                    : ''
                }`}
              >
                <div className="space-y-2">
                  {/* Card Header */}
                  <div
                    className={`flex items-start justify-between gap-2 border-b pb-2 ${
                      isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: def.color }}
                          aria-hidden="true"
                        />
                        <h4 className="font-bold text-xs sm:text-sm font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          C{def.id} · {c.shortTraditional}
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9] block mt-0.5">
                        {c.displayTotalTokens.toLocaleString('en-US')} توكن · {c.uniqueFilteredWords.toLocaleString('en-US')} نوع
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClusterId(def.id);
                        setViewFormat('drilldown');
                      }}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer inline-flex items-center gap-0.5 shrink-0 ${
                        isLight
                          ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] text-[#1A5C5C] border-[#DED8C9]'
                          : 'bg-[#121C1B] hover:bg-[#192826] text-[#79A9A0] border-[#33433F]'
                      }`}
                    >
                      <span>تفصيل</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>

                  {/* 4-Metric Lexical Ribbon */}
                  <div className={`grid grid-cols-2 gap-1.5 p-2 rounded-[6px] border text-[10px] font-mono tabular-nums ${wellClass}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">HD-D₄₂</span>
                      <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">
                        {c.hdd42 !== null ? `${c.hdd42}%` : '—'}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">MTLD</span>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                        {c.mtldConcat !== null ? c.mtldConcat : '—'}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">H (بت)</span>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{c.entropyBits}</strong>
                    </div>
                    <div
                      className="flex items-center justify-between"
                      title={`Hapax_V = ${c.hapaxCount} / ${c.uniqueFilteredWords} · TTR = ${c.activeTTR}%`}
                    >
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">Hapax_V</span>
                      <strong className="text-[#8C6B37] dark:text-[#C5A16A]">{c.hapaxOverTypesPct}%</strong>
                    </div>
                    <div
                      className={`col-span-2 pt-1 border-t flex items-center justify-between text-[9.5px] ${
                        isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#23302D] text-[#A8BCB9]'
                      }`}
                    >
                      <span>
                        سور MTLD: {c.mtldEligibleSurahsCount}/{c.totalSurahs}
                        {c.mtldSurahWeighted !== null ? ` (${c.mtldSurahWeighted})` : ''}
                      </span>
                      <span>TTR: {c.activeTTR}%</span>
                    </div>
                  </div>

                  {/* Top Words Compact List */}
                  <div className="space-y-1">
                    {c.topWords.length === 0 ? (
                      <div className="p-3 text-center text-xs font-mono text-[#53605E] dark:text-[#A8BCB9]">
                        لا توجد كلمات مطابقة.
                      </div>
                    ) : (
                      c.topWords.map((wordObj, idx) => {
                        const maxCount = c.topWords[0]?.count || 1;
                        const barWidth = `${Math.max(8, Math.round((wordObj.count / maxCount) * 100))}%`;

                        return (
                          <button
                            key={wordObj.word}
                            type="button"
                            onClick={() => handleWordClick(wordObj)}
                            title="انقر لعرض الآيات المطابقة"
                            className={`w-full relative overflow-hidden rounded-[4px] px-2 py-1 flex items-center justify-between text-xs font-mono tabular-nums transition-colors cursor-pointer text-right border ${
                              isLight
                                ? 'bg-[#F7F4EA]/60 hover:bg-[#EFECE2] border-[#E8E2D6]'
                                : 'bg-[#121C1B]/80 hover:bg-[#192826] border-[#23302D]'
                            }`}
                          >
                            <div
                              className="absolute top-0 right-0 bottom-0 opacity-12 pointer-events-none"
                              style={{
                                width: barWidth,
                                backgroundColor: isLight ? '#1A5C5C' : '#2B7470',
                              }}
                            />
                            <div className="relative z-10 flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] w-4 text-[#53605E] dark:text-[#A8BCB9]">
                                {idx + 1}.
                              </span>
                              <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
                                {wordObj.word}
                              </span>
                              {wordObj.mergedVariants && wordObj.mergedVariants.length > 1 && (
                                <span
                                  className="text-[9px] px-1 rounded-[2px] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#79A9A0]"
                                  title={`مدمج من ${wordObj.mergedVariants.length} صيغ`}
                                >
                                  +{wordObj.mergedVariants.length - 1}
                                </span>
                              )}
                            </div>

                            <div className="relative z-10 flex items-center gap-2 text-[10.5px] shrink-0">
                              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                                {wordObj.count.toLocaleString('en-US')}
                              </strong>
                              <span className="text-[#53605E] dark:text-[#A8BCB9] w-10 text-left">
                                {wordObj.percentage}%
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div
                  className={`pt-1.5 border-t flex items-center justify-between text-[10px] font-mono tabular-nums ${
                    isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#23302D] text-[#A8BCB9]'
                  }`}
                >
                  <span>
                    الأبرز:{' '}
                    <strong className="font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      {c.topWords[0]?.word || '—'}
                    </strong>
                  </span>
                  <span>
                    تغطي {c.topWords.reduce((s, w) => s + w.percentage, 0).toFixed(1)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: DRILLDOWN HORIZONTAL SPLIT (Chart 7 cols + Words Grid 5 cols) */}
      {/* ========================================================================= */}
      {viewFormat === 'drilldown' && (
        <div className={`p-3.5 rounded-[8px] border transition-colors space-y-3 ${cardClass}`}>
          {/* Cluster Selector & Metrics Header */}
          <div
            className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b pb-3 ${
              isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                  style={{ backgroundColor: activeClusterData.clusterDef.color }}
                  aria-hidden="true"
                />
                <h4 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                  {activeClusterData.clusterDef.name} ({activeClusterData.shortTraditional})
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9] mt-1">
                <span>{activeClusterData.displayTotalTokens.toLocaleString('en-US')} توكن</span>
                <span className="text-[#B8935F]">·</span>
                <span>{activeClusterData.uniqueFilteredWords.toLocaleString('en-US')} نوع</span>
                <span className="text-[#B8935F]">·</span>
                <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                  HD-D₄₂: {activeClusterData.hdd42 !== null ? `${activeClusterData.hdd42}%` : '—'}
                </span>
                <span className="text-[#B8935F]">·</span>
                <span>MTLD: {activeClusterData.mtldConcat ?? '—'}</span>
                <span className="text-[#B8935F]">·</span>
                <span>H: {activeClusterData.entropyBits}</span>
                <span className="text-[#B8935F]">·</span>
                <span className="text-[#8C6B37] dark:text-[#C5A16A]">
                  Hapax_V: {activeClusterData.hapaxOverTypesPct}%
                </span>
              </div>
            </div>

            <div className={`grid grid-cols-7 gap-1 p-1 rounded-[6px] border shrink-0 ${wellClass}`}>
              {clustersAnalysisData.map(c => {
                const isSelected = selectedClusterId === c.clusterDef.id;
                return (
                  <button
                    key={c.clusterDef.id}
                    type="button"
                    onClick={() => setSelectedClusterId(c.clusterDef.id)}
                    className={`px-2 py-1 rounded-[4px] text-[11px] font-mono tabular-nums whitespace-nowrap transition-colors cursor-pointer text-center ${
                      isSelected
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                        : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title={`${c.clusterDef.name} (${c.shortTraditional})`}
                  >
                    C{c.clusterDef.id}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horizontal 12-col Split: Bar Chart + Interactive Word Cards */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
            <div className="xl:col-span-7 h-72 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="word"
                    stroke={axisStroke}
                    tick={{
                      fill: axisTickFill,
                      fontFamily: 'Amiri',
                      fontWeight: 'bold',
                      fontSize: 13,
                    }}
                  />
                  <YAxis stroke={axisStroke} fontSize={10} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any, _name: any, item: any) => {
                      const p = item.payload;
                      const variantsStr = p.mergedVariants
                        ? ` (مدمج: ${p.mergedVariants.map((v: any) => v.variant).join('، ')})`
                        : '';
                      return [
                        `${Number(val).toLocaleString('en-US')} تكرار (${p.percentage}%) في ${p.surahCount} سورة${variantsStr}`,
                        `${p.word}`,
                      ];
                    }}
                    labelFormatter={label => `المفردة: ${label}`}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell
                        key={`cell-word-${index}`}
                        fill={
                          index === 0
                            ? isLight
                              ? '#8C6B37'
                              : '#C5A16A'
                            : isLight
                              ? '#1A5C5C'
                              : '#2B7470'
                        }
                        className="cursor-pointer hover:opacity-85"
                        onClick={() => {
                          const targetWordObj = activeClusterData.topWords[index];
                          if (targetWordObj) handleWordClick(targetWordObj);
                        }}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="xl:col-span-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-1.5 font-mono tabular-nums">
              {activeClusterData.topWords.map((w, idx) => (
                <button
                  key={w.word}
                  type="button"
                  onClick={() => handleWordClick(w)}
                  title="انقر لعرض الآيات المطابقة"
                  className={`p-2 rounded-[6px] border text-right cursor-pointer transition-colors ${
                    isLight
                      ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9]'
                      : 'bg-[#121C1B] hover:bg-[#192826] border-[#33433F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
                      {w.word}
                    </span>
                    <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9]">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] mt-1">
                    <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">
                      {w.count.toLocaleString('en-US')}
                    </strong>
                    <span className="text-[#53605E] dark:text-[#A8BCB9]">{w.percentage}%</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 3: COMPARISON TABLE */}
      {/* ========================================================================= */}
      {viewFormat === 'comparison' && (
        <div className={`rounded-[8px] overflow-x-auto border transition-colors ${cardClass}`}>
          <table className="w-full text-right text-xs font-mono tabular-nums min-w-[820px] border-collapse">
            <thead>
              <tr
                className={`border-b ${
                  isLight
                    ? 'bg-[#F7F4EA] text-[#0F1419] border-[#DED8C9]'
                    : 'bg-[#121C1B] text-[#C5A16A] border-[#33433F]'
                }`}
              >
                <th className="py-2.5 px-3 font-bold">العنقود</th>
                <th className="py-2.5 px-3 font-bold">المسمى</th>
                <th className="py-2.5 px-3 font-bold text-center">التوكنات</th>
                <th className="py-2.5 px-3 font-bold text-center">الأنواع</th>
                <th className="py-2.5 px-3 font-bold text-center text-[#1A5C5C] dark:text-[#79A9A0]">
                  HD-D₄₂ %
                </th>
                <th className="py-2.5 px-3 font-bold text-center">MTLD تجميعي</th>
                <th className="py-2.5 px-3 font-bold text-center">MTLD سور مؤهلة</th>
                <th className="py-2.5 px-3 font-bold text-center">H (بت)</th>
                <th className="py-2.5 px-3 font-bold text-center">Hapax_V %</th>
                <th className="py-2.5 px-3 font-bold text-center">TTR %</th>
                <th className="py-2.5 px-3 font-bold">أبرز 3 كلمات</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#23302D]'}`}>
              {comparisonData.map(c => (
                <tr
                  key={c.id}
                  className={`transition-colors ${
                    isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                  }`}
                >
                  <td className="py-2 px-3 font-bold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClusterId(c.id);
                        setViewFormat('drilldown');
                      }}
                      className="inline-flex items-center gap-1.5 hover:underline cursor-pointer text-[#0F1419] dark:text-[#F4F0E7]"
                    >
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: c.color }}
                        aria-hidden="true"
                      />
                      <span>{c.clusterName}</span>
                    </button>
                  </td>
                  <td className="py-2 px-3 font-heading text-[#53605E] dark:text-[#A8BCB9] whitespace-nowrap">
                    {c.traditionalLabel}
                  </td>
                  <td className="py-2 px-3 text-center text-[#0F1419] dark:text-[#F4F0E7]">
                    {c.totalTokens.toLocaleString('en-US')}
                  </td>
                  <td className="py-2 px-3 text-center text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                    {c.uniqueWords.toLocaleString('en-US')}
                  </td>
                  <td className="py-2 px-3 text-center text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                    {c.hdd42 !== null ? `${c.hdd42}%` : '—'}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {c.mtldConcat ?? '—'}
                  </td>
                  <td className="py-2 px-3 text-center text-[#53605E] dark:text-[#A8BCB9]">
                    {c.mtldSurahWeighted !== null
                      ? `${c.mtldSurahWeighted} (${c.mtldEligibleSurahsCount}/${c.totalSurahs})`
                      : `— (0/${c.totalSurahs})`}
                  </td>
                  <td className="py-2 px-3 text-center text-[#0F1419] dark:text-[#F4F0E7]">
                    {c.entropyBits}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    {c.hapaxOverTypesPct}%
                  </td>
                  <td className="py-2 px-3 text-center text-[#53605E] dark:text-[#A8BCB9]">
                    {c.ttr}%
                  </td>
                  <td className="py-2 px-3 font-heading">
                    <div className="flex flex-wrap gap-1">
                      {c.topWords.slice(0, 3).map(w => (
                        <button
                          key={w.word}
                          type="button"
                          onClick={() => handleWordClick(w)}
                          title="انقر لعرض الآيات"
                          className={`px-1.5 py-0.5 rounded-[4px] border text-[11px] font-heading transition-colors cursor-pointer whitespace-nowrap ${
                            isLight
                              ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] text-[#0F1419] border-[#DED8C9]'
                              : 'bg-[#121C1B] hover:bg-[#192826] text-[#F4F0E7] border-[#33433F]'
                          }`}
                        >
                          {w.word} ({w.count.toLocaleString('en-US')})
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Word Verses Modal */}
      {selectedWordForModal && (
        <WordVersesModal
          isOpen={!!selectedWordForModal}
          onClose={() => setSelectedWordForModal(null)}
          word={selectedWordForModal.word}
          surahName={selectedWordForModal.surahName}
          surahNumber={selectedWordForModal.surahNumber}
          totalSurahAyahs={selectedWordForModal.totalSurahAyahs}
          wordItem={selectedWordForModal.wordItem}
          corpusSurah={selectedWordForModal.corpusSurah}
          lexicalOptions={lexicalOptions}
          onOpenInReader={onOpenInReader}
        />
      )}
    </div>
  );
};
