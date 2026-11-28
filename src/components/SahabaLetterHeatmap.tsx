// src/components/SahabaLetterHeatmap.tsx
// خريطة كثافة الحروف ومقارنة المجموعات الحرفية عبر العناقيد السبعة

import React, { useState, useMemo, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  Legend,
  ComposedChart,
  Line,
} from 'recharts';
import { Flame, BarChart3, Activity, Grid, Plus, X, Trash2 } from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { SAHABA_CLUSTERS } from '../data/sahabaClusters';
import { ARABIC_LETTERS, NOORANI_LETTERS_SET } from '../utils/arabic';
import { useTheme } from '../context/ThemeContext';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useSafeStatisticalStandards } from '../context/StatisticalStandardsContext';
import {
  BASELINE_STANDARD_PROFILE,
  getTerminalCategories,
  resolveTerminalCategory,
  analyzeTextWithStandard,
  isAnalyticalSplitActive,
} from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { getHeatmapColorByRatio, getHeatmapStops, GradedHeatmapStop } from '../design/heatmapPalette';

interface SahabaLetterHeatmapProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  onSelectSurah?: (surah: SurahData) => void;
}

const ALL_LETTERS = ARABIC_LETTERS;

const HEATMAP_LETTER_GROUPS: { id: string; label: string; shortLabel: string; letters: string[] }[] = [
  { id: 'all28', label: 'الـ 28 حرفاً', shortLabel: 'الكل (28)', letters: ALL_LETTERS },
  { id: 'top6', label: 'الستة الكبرى (ا ل ن م و ي)', shortLabel: 'الستة الكبرى', letters: ['ا', 'ل', 'ن', 'م', 'و', 'ي'] },
  { id: 'throat', label: 'الحلق (ء ه ع ح غ خ)', shortLabel: 'الحلق', letters: ['ء', 'ه', 'ع', 'ح', 'غ', 'خ'] },
  { id: 'lip', label: 'الشفوية (ب م و ف)', shortLabel: 'الشفوية', letters: ['ب', 'م', 'و', 'ف'] },
  { id: 'qalqala', label: 'القلقلة (ق ط ب ج د)', shortLabel: 'القلقلة', letters: ['ق', 'ط', 'ب', 'ج', 'د'] },
  { id: 'whispered', label: 'الهمس (10 حروف)', shortLabel: 'الهمس', letters: ['ف', 'ح', 'ث', 'ه', 'ش', 'خ', 'ص', 'س', 'ك', 'ت'] },
  { id: 'elevated', label: 'الاستعلاء (7 حروف)', shortLabel: 'الاستعلاء', letters: ['خ', 'ص', 'ض', 'غ', 'ط', 'ق', 'ظ'] },
];

type AlphabetSortOrder =
  | 'hijai'
  | 'abjadi'
  | 'noorani_frequency'
  | 'frequency_desc'
  | 'frequency_asc'
  | 'phonetic';

const MANUSCRIPT_SERIES_PALETTE = [
  '#1A5C5C',
  '#B8935F',
  '#2F6D80',
  '#8C6B37',
  '#4F8D88',
  '#9E5A47',
  '#2B7470',
  '#C5A16A',
  '#566B4F',
  '#7A5C88',
  '#375A56',
  '#A67B38',
  '#487B77',
  '#6B5129',
];

const MAX_LETTERS_PER_ROW = 14;

export const SahabaLetterHeatmap: React.FC<SahabaLetterHeatmapProps> = ({
  surahs,
  letterStats,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const corpusCtx = useSafeQuranCorpus();
  const standardsCtx = useSafeStatisticalStandards();
  const activeProfile = standardsCtx?.activeProfile ?? BASELINE_STANDARD_PROFILE;
  const isBaselineActive = standardsCtx?.isBaselineActive ?? true;
  const isSplitActive = isAnalyticalSplitActive(activeProfile);

  const terminalCategories = useMemo(() => getTerminalCategories(activeProfile), [activeProfile]);

  const propMushaf =
    (surahs[0] as any)?.mushaf ||
    (surahs[1]?.totalAyahs === 285 ? 'madani' : undefined);
  const activeMushaf = propMushaf || corpusCtx?.activeMushaf || 'kufi';

  const effectiveData = useMemo(() => {
    if (!corpusCtx) return { surahs, letterStats };
    const needsSplitEnrichment =
      isSplitActive && surahs.some(s => s.totalAnalyticalUnits === undefined);
    const needsLetterEnrichment =
      !isBaselineActive &&
      (letterStats?.letters?.length ?? 0) !== terminalCategories.length;
    const shouldResolveFromCtx =
      surahs === corpusCtx.surahs || needsSplitEnrichment || needsLetterEnrichment;
    if (!shouldResolveFromCtx) return { surahs, letterStats };
    const dataset =
      activeMushaf === 'madani' ? corpusCtx.madaniDataset : corpusCtx.kufiDataset;
    const resolved = getEffectiveSurahsAndStats(
      dataset.corpus,
      surahs,
      letterStats || dataset.letterStats,
      activeProfile,
      activeMushaf,
      dataset.macroStats
    );
    return { surahs: resolved.surahs, letterStats: resolved.letterStats };
  }, [
    corpusCtx,
    surahs,
    letterStats,
    isSplitActive,
    isBaselineActive,
    terminalCategories.length,
    activeMushaf,
    activeProfile,
  ]);

  const effectiveSurahs = effectiveData.surahs;
  const effectiveLetterStats = effectiveData.letterStats;

  const terminalLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    terminalCategories.forEach(c => map.set(c.symbol, c.label));
    return map;
  }, [terminalCategories]);

  const getCategoryLabel = (sym: string) =>
    effectiveLetterStats?.letterNames?.[sym] || terminalLabelMap.get(sym) || sym;

  const [selectedHeatmapGroup, setSelectedHeatmapGroup] = useState<string>('all28');
  const [customBarLetters, setCustomBarLetters] = useState<string[]>([]);
  const [barLetterInput, setBarLetterInput] = useState<string>('');
  const [barInputFeedback, setBarInputFeedback] = useState<{
    type: 'info' | 'error';
    message: string;
  } | null>(null);
  const [alphabetSortOrder, setAlphabetSortOrder] = useState<AlphabetSortOrder>('hijai');
  const [activeLetter, setActiveLetter] = useState<string>('ق');
  const [metricMode, setMetricMode] = useState<'density' | 'percentage' | 'rawCount'>('density');
  const [viewType, setViewType] = useState<'grid-heatmap' | 'cluster-bars' | 'letter-profile'>('grid-heatmap');
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [sortLetter, setSortLetter] = useState<string | null>(null);

  const orderedAllLetters = useMemo(() => {
    const base =
      effectiveLetterStats?.letters && effectiveLetterStats.letters.length > 0
        ? [...effectiveLetterStats.letters]
        : terminalCategories.length > 0
          ? terminalCategories.map(c => c.symbol)
          : [...ALL_LETTERS];

    if (alphabetSortOrder === 'hijai') return base;
    if (alphabetSortOrder === 'abjadi') {
      const abjadiOrder = [
        'ا', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ي', 'ك', 'ل', 'م', 'ن',
        'س', 'ع', 'ف', 'ص', 'ق', 'ر', 'ش', 'ت', 'ث', 'خ', 'ذ', 'ض', 'ظ', 'غ',
      ];
      return [...base].sort((a, b) => {
        const iA = abjadiOrder.indexOf(a);
        const iB = abjadiOrder.indexOf(b);
        const diff = (iA === -1 ? 99 : iA) - (iB === -1 ? 99 : iB);
        return diff !== 0 ? diff : base.indexOf(a) - base.indexOf(b);
      });
    }
    if (alphabetSortOrder === 'phonetic') {
      const phoneticOrder = [
        'ع', 'ح', 'ه', 'خ', 'غ', 'ق', 'ك', 'ج', 'ش', 'ي', 'ض', 'ص', 'س', 'ز',
        'ط', 'د', 'ت', 'ظ', 'ذ', 'ث', 'ر', 'ل', 'ن', 'ف', 'ب', 'م', 'و', 'ا',
      ];
      return [...base].sort((a, b) => {
        const iA = phoneticOrder.indexOf(a);
        const iB = phoneticOrder.indexOf(b);
        const diff = (iA === -1 ? 99 : iA) - (iB === -1 ? 99 : iB);
        return diff !== 0 ? diff : base.indexOf(a) - base.indexOf(b);
      });
    }
    if (alphabetSortOrder === 'noorani_frequency') {
      const resolvedNooraniSet = new Set<string>();
      NOORANI_LETTERS_SET.forEach(nl => {
        const res = resolveTerminalCategory(nl, activeProfile);
        if (!res.isCycle && res.terminalCategory?.symbol) {
          resolvedNooraniSet.add(res.terminalCategory.symbol);
        }
      });
      const nooraniLetters = base.filter(l => resolvedNooraniSet.has(l));
      const otherLetters = base.filter(l => !resolvedNooraniSet.has(l));
      const sortByFreqDesc = (a: string, b: string) => {
        const cA = effectiveLetterStats.globalStats?.[a]?.totalOccurrences || 0;
        const cB = effectiveLetterStats.globalStats?.[b]?.totalOccurrences || 0;
        const diff = cB - cA;
        if (diff !== 0) return diff;
        return a.localeCompare(b, 'ar');
      };
      nooraniLetters.sort(sortByFreqDesc);
      otherLetters.sort(sortByFreqDesc);
      return [...nooraniLetters, ...otherLetters];
    }
    if (alphabetSortOrder === 'frequency_desc') {
      return [...base].sort((a, b) => {
        const cA = effectiveLetterStats.globalStats?.[a]?.totalOccurrences || 0;
        const cB = effectiveLetterStats.globalStats?.[b]?.totalOccurrences || 0;
        return cB - cA;
      });
    }
    if (alphabetSortOrder === 'frequency_asc') {
      return [...base].sort((a, b) => {
        const cA = effectiveLetterStats.globalStats?.[a]?.totalOccurrences || 0;
        const cB = effectiveLetterStats.globalStats?.[b]?.totalOccurrences || 0;
        return cA - cB;
      });
    }
    return base;
  }, [effectiveLetterStats.letters, effectiveLetterStats.globalStats, terminalCategories, activeProfile, alphabetSortOrder]);

  const resolvedHeatmapGroups = useMemo(() => {
    const validSet = new Set(orderedAllLetters);
    return HEATMAP_LETTER_GROUPS.map(g => {
      if (g.id === 'all28') {
        return {
          ...g,
          label: isBaselineActive ? 'الـ 28 حرفاً' : `جميع فئات المعيار (${orderedAllLetters.length})`,
          shortLabel: `الكل (${orderedAllLetters.length})`,
          letters: orderedAllLetters,
        };
      }
      const mapped = new Set<string>();
      g.letters.forEach(ch => {
        const rule = activeProfile.mappingRules?.[ch];
        if (rule?.action === 'exclude') return;
        const res = resolveTerminalCategory(ch, activeProfile);
        if (!res.isCycle && res.terminalCategory?.symbol && validSet.has(res.terminalCategory.symbol)) {
          mapped.add(res.terminalCategory.symbol);
        } else if (validSet.has(ch)) {
          mapped.add(ch);
        }
      });
      return {
        ...g,
        letters: orderedAllLetters.filter(l => mapped.has(l)),
      };
    });
  }, [orderedAllLetters, activeProfile, isBaselineActive]);

  const effectiveActiveLetter = useMemo(() => {
    if (orderedAllLetters.includes(activeLetter)) return activeLetter;
    const res = resolveTerminalCategory(activeLetter, activeProfile);
    if (res.terminalCategory?.symbol && orderedAllLetters.includes(res.terminalCategory.symbol)) {
      return res.terminalCategory.symbol;
    }
    return orderedAllLetters[0] || 'ا';
  }, [activeLetter, orderedAllLetters, activeProfile]);

  useEffect(() => {
    if (!orderedAllLetters.includes(activeLetter) && effectiveActiveLetter !== activeLetter) {
      setActiveLetter(effectiveActiveLetter);
    }
  }, [orderedAllLetters, activeLetter, effectiveActiveLetter]);

  useEffect(() => {
    if (sortLetter && !orderedAllLetters.includes(sortLetter)) {
      const res = resolveTerminalCategory(sortLetter, activeProfile);
      const nextSym = res.terminalCategory?.symbol;
      setSortLetter(nextSym && orderedAllLetters.includes(nextSym) ? nextSym : null);
    }
  }, [orderedAllLetters, sortLetter, activeProfile]);

  useEffect(() => {
    setCustomBarLetters(prev => {
      if (prev.length === 0) return prev;
      const validSet = new Set(orderedAllLetters);
      const next: string[] = [];
      const seen = new Set<string>();
      prev.forEach(sym => {
        let resolvedSym = sym;
        if (!validSet.has(resolvedSym)) {
          const res = resolveTerminalCategory(sym, activeProfile);
          if (res.terminalCategory?.symbol && validSet.has(res.terminalCategory.symbol)) {
            resolvedSym = res.terminalCategory.symbol;
          }
        }
        if (validSet.has(resolvedSym) && !seen.has(resolvedSym)) {
          seen.add(resolvedSym);
          next.push(resolvedSym);
        }
      });
      return next.length === prev.length && next.every((v, idx) => v === prev[idx]) ? prev : next;
    });
  }, [orderedAllLetters, activeProfile]);

  const activeHeatmapLetters = useMemo(() => {
    if (selectedHeatmapGroup === 'all28') return orderedAllLetters;
    const group = resolvedHeatmapGroups.find(g => g.id === selectedHeatmapGroup);
    if (!group || group.letters.length === 0) return orderedAllLetters;
    return group.letters;
  }, [selectedHeatmapGroup, orderedAllLetters, resolvedHeatmapGroups]);

  // Split letters evenly across two full-width bands when > 14 so neither table dominates visually (top <= bottom)
  const heatmapBands = useMemo(() => {
    if (activeHeatmapLetters.length <= MAX_LETTERS_PER_ROW) {
      return [activeHeatmapLetters];
    }
    const splitIdx = Math.floor(activeHeatmapLetters.length / 2);
    return [
      activeHeatmapLetters.slice(0, splitIdx),
      activeHeatmapLetters.slice(splitIdx),
    ];
  }, [activeHeatmapLetters]);

  const validBarLettersSet = useMemo(() => new Set(orderedAllLetters), [orderedAllLetters]);

  const handleAddBarLetters = (rawValue: string) => {
    const tokenReady = rawValue
      .replace(/[\u064B-\u065F\u0670\u0640]+/g, '')
      .replace(/[\s,،;؛/|.\-_]+/g, ' ')
      .trim();

    if (!tokenReady) {
      setBarInputFeedback({
        type: 'error',
        message: 'أدخل حرفاً عربياً واحداً على الأقل للمقارنة.',
      });
      return;
    }

    const analysis = analyzeTextWithStandard(tokenReady, activeProfile);
    const added: string[] = [];
    const duplicates: string[] = [];
    const unsupported: string[] = [];
    const existingSet = new Set(customBarLetters);

    analysis.units.forEach(unit => {
      const sym = unit.unitChar;
      if (!validBarLettersSet.has(sym)) {
        if (!unsupported.includes(unit.sourceGrapheme || sym)) {
          unsupported.push(unit.sourceGrapheme || sym);
        }
        return;
      }
      if (existingSet.has(sym)) {
        if (!duplicates.includes(sym)) duplicates.push(sym);
        return;
      }
      existingSet.add(sym);
      added.push(sym);
    });

    analysis.excludedGraphemes.forEach(ex => {
      if (ex.grapheme && !/\s/.test(ex.grapheme) && !unsupported.includes(ex.grapheme)) {
        unsupported.push(ex.grapheme);
      }
    });

    const catCountLabel = orderedAllLetters.length;

    if (added.length > 0) {
      setCustomBarLetters(prev => [...prev, ...added]);
      setBarLetterInput('');
      const notes: string[] = [];
      if (duplicates.length > 0) {
        notes.push(`تم تجاهل المكرر (${duplicates.join('، ')})`);
      }
      if (unsupported.length > 0) {
        notes.push(`رموز مستبعدة أو خارج فئات المعيار النشط الـ ${catCountLabel} (${unsupported.join('، ')})`);
      }
      setBarInputFeedback(
        notes.length > 0 ? { type: 'info', message: notes.join(' · ') } : null
      );
      return;
    }

    const errors: string[] = [];
    if (duplicates.length > 0) {
      errors.push(`الفئات (${duplicates.join('، ')}) مضافة بالفعل في المقارنة.`);
    }
    if (unsupported.length > 0) {
      errors.push(`رموز غير صالحة أو مستبعدة في المعيار النشط (${catCountLabel} فئة): (${unsupported.join('، ')}).`);
    }
    setBarInputFeedback({
      type: 'error',
      message: errors.join(' '),
    });
  };

  const handleRemoveBarLetter = (letterToRemove: string) => {
    setCustomBarLetters(prev => prev.filter(l => l !== letterToRemove));
    setBarInputFeedback(null);
  };

  const handleClearBarLetters = () => {
    setCustomBarLetters([]);
    setBarLetterInput('');
    setBarInputFeedback(null);
  };

  const clustersData = useMemo(() => {
    return SAHABA_CLUSTERS.map(cluster => {
      const clusterSurahs = effectiveSurahs.filter(s => cluster.surahNumbers.includes(s.number));
      const totalWords = clusterSurahs.reduce(
        (acc, s) => acc + (isSplitActive ? (s.totalAnalyticalUnits ?? s.totalWords ?? 0) : (s.totalWords || 0)),
        0
      );
      const totalAyahs = clusterSurahs.reduce((acc, s) => acc + (s.totalAyahs || 0), 0);
      const totalCharsFromSurahs = clusterSurahs.reduce(
        (acc, s) => acc + (s.letters?.totalLettersPlain || s.totalChars || 0),
        0
      );

      const letterCounts: Record<string, number> = {};
      const letterDensities: Record<string, number> = {};
      const letterPercentages: Record<string, number> = {};
      let sumLetterOccurrences = 0;

      orderedAllLetters.forEach(l => {
        const count = clusterSurahs.reduce((acc, s) => acc + (s.letters?.plainCounts?.[l] || 0), 0);
        letterCounts[l] = count;
        sumLetterOccurrences += count;
      });

      const totalChars = totalCharsFromSurahs > 0 ? totalCharsFromSurahs : sumLetterOccurrences;

      orderedAllLetters.forEach(l => {
        const count = letterCounts[l] || 0;
        letterDensities[l] = totalWords > 0 ? Number(((count / totalWords) * 100).toFixed(1)) : 0;
        letterPercentages[l] = totalChars > 0 ? Number(((count / totalChars) * 100).toFixed(2)) : 0;
      });

      return {
        ...cluster,
        shortTraditional: cluster.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
          ? 'ثلاث عشرة + ق'
          : cluster.traditionalLabel,
        clusterSurahs,
        totalWords,
        totalAyahs,
        totalChars,
        letterCounts,
        letterDensities,
        letterPercentages,
        wordsPerAyah: totalAyahs > 0 ? Number((totalWords / totalAyahs).toFixed(2)) : 0,
      };
    });
  }, [effectiveSurahs, orderedAllLetters, isSplitActive]);

  const sortedClustersData = useMemo(() => {
    if (!sortLetter) return clustersData;
    return [...clustersData].sort((a, b) => {
      const valA =
        metricMode === 'density'
          ? a.letterDensities[sortLetter] || 0
          : metricMode === 'percentage'
            ? a.letterPercentages[sortLetter] || 0
            : a.letterCounts[sortLetter] || 0;
      const valB =
        metricMode === 'density'
          ? b.letterDensities[sortLetter] || 0
          : metricMode === 'percentage'
            ? b.letterPercentages[sortLetter] || 0
            : b.letterCounts[sortLetter] || 0;
      return valB - valA;
    });
  }, [clustersData, sortLetter, metricMode]);

  const { minVal, maxVal } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;

    clustersData.forEach(c => {
      activeHeatmapLetters.forEach(l => {
        const val =
          metricMode === 'density'
            ? c.letterDensities[l]
            : metricMode === 'percentage'
              ? c.letterPercentages[l]
              : c.letterCounts[l];

        if (val < min) min = val;
        if (val > max) max = val;
      });
    });

    if (min === Infinity) min = 0;
    if (max === -Infinity) max = 1;
    return { minVal: min, maxVal: max };
  }, [clustersData, activeHeatmapLetters, metricMode]);

  const getCellColorStop = (value: number): GradedHeatmapStop => {
    if (maxVal === minVal) return getHeatmapColorByRatio(0.5, isLight);
    const ratio = Math.max(0, Math.min(1, (value - minVal) / (maxVal - minVal)));
    return getHeatmapColorByRatio(ratio, isLight, value === 0);
  };

  const clusterBarChartData = useMemo(() => {
    return clustersData.map(c => {
      const entry: Record<string, any> = {
        name: `C${c.id}`,
        shortLabel: `C${c.id} · ${c.shortTraditional}`,
        fullName: c.name,
        traditional: c.shortTraditional,
        totalWords: c.totalWords,
        clusterId: c.id,
      };
      customBarLetters.forEach(l => {
        entry[`letter_${l}`] =
          metricMode === 'density'
            ? c.letterDensities[l]
            : metricMode === 'percentage'
              ? c.letterPercentages[l]
              : c.letterCounts[l];
      });
      return entry;
    });
  }, [clustersData, customBarLetters, metricMode]);

  const singleLetterChartData = useMemo(() => {
    return clustersData.map(c => ({
      id: c.id,
      name: `C${c.id} · ${c.shortTraditional}`,
      fullName: c.name,
      traditional: c.shortTraditional,
      color: c.color,
      value:
        metricMode === 'density'
          ? c.letterDensities[effectiveActiveLetter] || 0
          : metricMode === 'percentage'
            ? c.letterPercentages[effectiveActiveLetter] || 0
            : c.letterCounts[effectiveActiveLetter] || 0,
      totalWords: c.totalWords,
      wordsPerAyah: c.wordsPerAyah,
      isQafCluster: c.id === 6,
    }));
  }, [clustersData, effectiveActiveLetter, metricMode]);

  const cardClass = isLight
    ? 'bg-[#FBF9F2] border-[#DED8C9]'
    : 'bg-[#172322] border-[#33433F]';
  const wellClass = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9]'
    : 'bg-[#121C1B] border-[#33433F]';

  const axisTickFill = isLight ? '#0F1419' : '#C7CEC9';
  const axisStroke = isLight ? '#53605E' : '#A8BCB9';
  const gridStroke = isLight ? '#E8E2D6' : '#23302D';

  const wordUnitCompact = isSplitActive ? 'وحدة' : 'ك';
  const wordUnitPluralHeader = isSplitActive ? 'الوحدات' : 'الكلمات';
  const metricUnitLabel =
    metricMode === 'density'
      ? isSplitActive
        ? 'لكل 100 وحدة تحليلية'
        : 'لكل 100 كلمة'
      : metricMode === 'percentage'
        ? 'النسبة %'
        : 'التعداد الخام';
  const mushafShortLabel = activeMushaf === 'madani' ? 'ورش' : 'حفص';

  return (
    <div className="space-y-3 w-full min-w-0">
      {/* Unified Controls Header */}
      <div className={`p-3 rounded-[8px] border transition-colors space-y-2.5 ${cardClass}`}>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A] shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  كثافة الحروف عبر العناقيد السبعة
                </h3>
                <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                  · {mushafShortLabel} · {metricUnitLabel} · {orderedAllLetters.length} فئة
                  {!isBaselineActive ? ` (${activeProfile.name})` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Right Controls: View Switcher + Unified Metric Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-mono text-[11px] ${wellClass}`}>
              <button
                type="button"
                onClick={() => setViewType('grid-heatmap')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                  viewType === 'grid-heatmap'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>المصفوفة</span>
              </button>
              <button
                type="button"
                onClick={() => setViewType('cluster-bars')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                  viewType === 'cluster-bars'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>الأعمدة</span>
              </button>
              <button
                type="button"
                onClick={() => setViewType('letter-profile')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                  viewType === 'letter-profile'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>منحنى الحرف</span>
              </button>
            </div>

            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-mono text-[11px] ${wellClass}`}>
              {(
                [
                  {
                    id: 'density',
                    label: isSplitActive ? 'كثافة / 100 وحدة' : 'كثافة / 100 ك',
                    title: isSplitActive ? 'كثافة الحرف لكل 100 وحدة تحليلية' : 'كثافة الحرف لكل 100 كلمة',
                  },
                  { id: 'percentage', label: 'نسبة %', title: 'النسبة المئوية من حروف العنقود' },
                  { id: 'rawCount', label: 'التعداد', title: 'العدد الإجمالي الخام للحرف' },
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetricMode(m.id)}
                  title={m.title}
                  className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                    metricMode === m.id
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

        {/* Sub-Toolbar: Context Filters */}
        <div
          className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${
            isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
          }`}
        >
          {viewType === 'grid-heatmap' && (
            <div className="flex flex-wrap items-center gap-2 w-full justify-between">
              <div className="flex flex-wrap items-center gap-1">
                {resolvedHeatmapGroups.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedHeatmapGroup(g.id)}
                    title={g.label}
                    className={`px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedHeatmapGroup === g.id
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7] font-bold'
                        : isLight
                          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419]'
                          : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7]'
                    }`}
                  >
                    {g.shortLabel}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#53605E] dark:text-[#A8BCB9]">الترتيب:</span>
                <select
                  value={alphabetSortOrder}
                  onChange={e => setAlphabetSortOrder(e.target.value as AlphabetSortOrder)}
                  className={`rounded-[4px] px-2 py-0.5 text-[11px] font-mono border cursor-pointer ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                  }`}
                >
                  <option value="hijai">الهجائي (ا، ب، ت...)</option>
                  <option value="abjadi">الأبجدي (أبجد هوز...)</option>
                  <option value="noorani_frequency">النورانية ثم البقية</option>
                  <option value="frequency_desc">الأكثر تكراراً</option>
                  <option value="frequency_asc">الأقل تكراراً</option>
                  <option value="phonetic">الصوتي (المخارج)</option>
                </select>
              </div>
            </div>
          )}

          {viewType === 'cluster-bars' && (
            <div className="w-full space-y-2">
              <form
                onSubmit={e => {
                  e.preventDefault();
                  handleAddBarLetters(barLetterInput);
                }}
                className="flex flex-col sm:flex-row sm:items-center gap-2 w-full"
              >
                <label
                  htmlFor="custom-bar-letters-input"
                  className="text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic shrink-0"
                >
                  حروف المقارنة المخصصة:
                </label>
                <div className="flex flex-1 items-center gap-1.5 min-w-0">
                  <input
                    id="custom-bar-letters-input"
                    type="text"
                    dir="rtl"
                    value={barLetterInput}
                    onChange={e => {
                      setBarLetterInput(e.target.value);
                      if (barInputFeedback) setBarInputFeedback(null);
                    }}
                    placeholder="اكتب حرفاً أو عدة حروف عربية (مثل: ا ل م أو ق، ص، ن)..."
                    className={`flex-1 min-w-0 rounded-[6px] px-3 py-1.5 text-xs font-sans-arabic border outline-none transition-colors ${
                      isLight
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder:text-[#7B8885] focus:border-[#1A5C5C]'
                        : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder:text-[#8B9B96] focus:border-[#2B7470]'
                    }`}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-[#F4F0E7] text-xs font-sans-arabic font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة</span>
                  </button>
                  {customBarLetters.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearBarLetters}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isLight
                          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419] hover:border-[#B8935F]'
                          : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7] hover:border-[#C5A16A]'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>مسح الكل</span>
                    </button>
                  )}
                </div>
              </form>

              {barInputFeedback && (
                <div
                  role="alert"
                  className={`text-[11px] font-sans-arabic px-2.5 py-1 rounded-[4px] border ${
                    barInputFeedback.type === 'error'
                      ? isLight
                        ? 'bg-[#FDF4F2] border-[#C97B6B] text-[#8E3524]'
                        : 'bg-[#281615] border-[#8E3524] text-[#F1A396]'
                      : isLight
                        ? 'bg-[#F7F2E8] border-[#B8935F]/60 text-[#8C6B37]'
                        : 'bg-[#1D1B14] border-[#C5A16A]/50 text-[#C5A16A]'
                  }`}
                >
                  {barInputFeedback.message}
                </div>
              )}

              {customBarLetters.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9] ml-1">
                    المحددة ({customBarLetters.length}):
                  </span>
                  {customBarLetters.map((letter, idx) => {
                    const color = MANUSCRIPT_SERIES_PALETTE[idx % MANUSCRIPT_SERIES_PALETTE.length];
                    const name = getCategoryLabel(letter);
                    return (
                      <span
                        key={letter}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-xs font-sans-arabic ${
                          isLight
                            ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                            : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <strong className="font-heading text-sm leading-none">{letter}</strong>
                        {name && name !== letter && (
                          <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9]">
                            ({name})
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveBarLetter(letter)}
                          aria-label={`إزالة حرف ${letter}`}
                          title={`إزالة حرف ${letter}`}
                          className={`p-0.5 rounded-[2px] transition-colors cursor-pointer ${
                            isLight
                              ? 'text-[#7B8885] hover:text-[#8E3524] hover:bg-[#EFECE2]'
                              : 'text-[#8B9B96] hover:text-[#F1A396] hover:bg-[#172322]'
                          }`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {viewType === 'letter-profile' && (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2">
                <span className="text-[#53605E] dark:text-[#A8BCB9]">الفئة المختارة:</span>
                <span className="font-heading font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                  «{effectiveActiveLetter}» ({getCategoryLabel(effectiveActiveLetter)})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {orderedAllLetters.map(l => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setActiveLetter(l)}
                    className={`min-w-[24px] h-6 px-1 rounded-[4px] font-heading text-xs font-bold border transition-colors cursor-pointer ${
                      effectiveActiveLetter === l
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7]'
                        : isLight
                          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419]'
                          : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7]'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* VIEW 1: FULL-WIDTH NON-SCROLLING HEATMAP ROWS */}
      {viewType === 'grid-heatmap' && (
        <div className={`w-full rounded-[8px] p-3 border transition-colors space-y-3 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs sm:text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                صفوف تكثيف الفئات ({activeHeatmapLetters.length} {isBaselineActive ? 'حرفاً' : 'فئة'} × 7 عناقيد)
              </h4>
              <span className="text-[#53605E] dark:text-[#A8BCB9]">
                · انقر على رأس الحرف لترتيب العناقيد
              </span>
              {sortLetter && (
                <button
                  type="button"
                  onClick={() => setSortLetter(null)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[10px] font-bold cursor-pointer ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#B8935F] text-[#8C6B37]'
                      : 'bg-[#121C1B] border-[#C5A16A] text-[#C5A16A]'
                  }`}
                >
                  <span>مرتب بحرف {sortLetter}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>

            {/* 7-Stop Legend */}
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="text-[#53605E] dark:text-[#A8BCB9]">أدنى</span>
              <div className="flex items-center gap-0.5">
                {getHeatmapStops(isLight).map(stop => (
                  <div
                    key={stop.level}
                    className="w-4 h-2.5 rounded-[2px] border"
                    style={{ backgroundColor: stop.bg, borderColor: stop.border }}
                    title={`المستوى ${stop.level} (${stop.label})`}
                  />
                ))}
              </div>
              <span className="text-[#53605E] dark:text-[#A8BCB9]">أعلى</span>
            </div>
          </div>

          <div className="space-y-3 w-full">
            {heatmapBands.map((bandLetters, bandIdx) => {
              const startIdx =
                heatmapBands.slice(0, bandIdx).reduce((sum, band) => sum + band.length, 0) + 1;
              const endIdx = startIdx + bandLetters.length - 1;
              return (
                <div
                  key={`band-${bandIdx}`}
                  className={`w-full rounded-[6px] border overflow-hidden ${
                    isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
                  }`}
                >
                  {heatmapBands.length > 1 && (
                    <div
                      className={`px-3 py-1.5 border-b flex items-center justify-between text-[11px] font-mono tabular-nums ${
                        isLight
                          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
                          : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                      }`}
                    >
                      <span className="font-heading font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {bandIdx === 0 ? 'الصف الأول' : 'الصف الثاني'} ({startIdx}–{endIdx})
                      </span>
                      <span>
                        {bandLetters[0]} ← {bandLetters[bandLetters.length - 1]}
                      </span>
                    </div>
                  )}

                  <div className="w-full overflow-x-auto md:overflow-x-visible">
                    <table className="w-full min-w-[660px] md:min-w-0 md:table-fixed text-center border-collapse font-mono tabular-nums">
                      <thead>
                        <tr
                          className={
                            isLight
                              ? 'bg-[#F7F4EA] text-[#0F1419]'
                              : 'bg-[#121C1B] text-[#C5A16A]'
                          }
                        >
                          <th
                            className={`py-2 px-2 text-right w-[124px] lg:w-[134px] text-xs border-l border-b font-sans-arabic ${
                              isLight
                                ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                                : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                            }`}
                          >
                            العنقود
                          </th>
                          <th
                            className={`py-2 px-1 w-[58px] lg:w-[66px] text-[11px] border-l border-b font-sans-arabic ${
                              isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
                            }`}
                            title={isSplitActive ? 'إجمالي الوحدات التحليلية بالعنقود' : 'إجمالي الكلمات الإملائية بالعنقود'}
                          >
                            {wordUnitPluralHeader}
                          </th>
                          {bandLetters.map(letter => {
                            const isColActive = sortLetter === letter || effectiveActiveLetter === letter;
                            const label = getCategoryLabel(letter);
                            return (
                              <th
                                key={letter}
                                onClick={() => {
                                  setSortLetter(sortLetter === letter ? null : letter);
                                  setActiveLetter(letter);
                                }}
                                className={`py-1.5 px-0.5 font-heading font-bold text-sm cursor-pointer transition-colors border-l border-b ${
                                  isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
                                } ${
                                  isColActive
                                    ? isLight
                                      ? 'bg-[#E8F1EF] text-[#1A5C5C] border-b-2 border-b-[#1A5C5C]'
                                      : 'bg-[#183130] text-[#C5A16A] border-b-2 border-b-[#C5A16A]'
                                    : isLight
                                      ? 'text-[#0F1419] hover:bg-[#EFECE2]'
                                      : 'text-[#F4F0E7] hover:bg-[#172322]'
                                }`}
                                title={`ترتيب العناقيد بحرف «${letter}» (${label})`}
                              >
                                <div className="leading-tight text-sm">{letter}</div>
                                <div className="text-[9px] font-sans-arabic font-normal opacity-80 truncate px-0.5">
                                  {label}
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className={`divide-y text-xs ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#23302D]'}`}>
                        {sortedClustersData.map(cluster => {
                          const isRowSelected = selectedClusterId === cluster.id;
                          return (
                            <tr
                              key={cluster.id}
                              className={`transition-colors ${
                                isRowSelected
                                  ? isLight
                                    ? 'bg-[#E8F1EF]/65'
                                    : 'bg-[#183130]/65'
                                  : isLight
                                    ? 'bg-[#FBF9F2] hover:bg-[#F7F4EA]'
                                    : 'bg-[#172322] hover:bg-[#121C1B]'
                              }`}
                            >
                              <td
                                onClick={() =>
                                  setSelectedClusterId(isRowSelected ? null : cluster.id)
                                }
                                className={`py-2 px-2 text-right border-l cursor-pointer ${
                                  isRowSelected
                                    ? isLight
                                      ? 'bg-[#E8F1EF] border-[#DED8C9]'
                                      : 'bg-[#183130] border-[#33433F]'
                                    : isLight
                                      ? 'bg-[#FBF9F2] border-[#E8E2D6]'
                                      : 'bg-[#172322] border-[#23302D]'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2 h-2 rounded-[2px] shrink-0"
                                    style={{ backgroundColor: cluster.color }}
                                    aria-hidden="true"
                                  />
                                  <span className="text-[11px] font-bold font-heading truncate text-[#0F1419] dark:text-[#F4F0E7]">
                                    C{cluster.id}·{cluster.id === 6 ? 'ثلاث عشرة+ق' : cluster.shortTraditional}
                                  </span>
                                </div>
                              </td>

                              <td
                                className={`py-2 px-1 border-l text-[10.5px] text-center font-semibold ${
                                  isLight
                                    ? 'border-[#E8E2D6] text-[#0F1419]'
                                    : 'border-[#23302D] text-[#F4F0E7]'
                                }`}
                              >
                                {cluster.totalWords.toLocaleString('en-US')}
                              </td>

                              {bandLetters.map(letter => {
                                const val =
                                  metricMode === 'density'
                                    ? cluster.letterDensities[letter]
                                    : metricMode === 'percentage'
                                      ? cluster.letterPercentages[letter]
                                      : cluster.letterCounts[letter];
                                const stop = getCellColorStop(val);

                                return (
                                  <td
                                    key={letter}
                                    className={`py-2 px-0.5 border-l transition-opacity cursor-pointer hover:opacity-85 ${
                                      isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
                                    }`}
                                    style={{ backgroundColor: stop.bg }}
                                    onClick={() => setActiveLetter(letter)}
                                    title={`${cluster.name} (${cluster.shortTraditional})\nالفئة: ${letter} (${getCategoryLabel(letter)})\nالعدد: ${cluster.letterCounts[letter]?.toLocaleString('en-US')} · النسبة: ${cluster.letterPercentages[letter]}% · الكثافة: ${cluster.letterDensities[letter]} / 100 ${wordUnitCompact}`}
                                  >
                                    <div
                                      className={`font-mono font-bold leading-none whitespace-nowrap ${
                                        metricMode === 'rawCount' ? 'text-[9.5px] lg:text-[10px]' : 'text-[11px]'
                                      }`}
                                      style={{ color: stop.text }}
                                    >
                                      {metricMode === 'rawCount'
                                        ? val
                                          ? val.toLocaleString('en-US')
                                          : '0'
                                        : val}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: CUSTOM CLUSTER COMPARISON BARS */}
      {viewType === 'cluster-bars' && (
        <div className={`w-full rounded-[8px] p-3.5 border transition-colors space-y-2.5 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold font-heading flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
              <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>مقارنة الحروف المختارة عبر العناقيد ({metricUnitLabel})</span>
            </h4>
            {customBarLetters.length > 0 && (
              <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums">
                {customBarLetters.length} {customBarLetters.length === 1 ? 'حرف' : 'حروف'} قيد المقارنة
              </span>
            )}
          </div>

          {customBarLetters.length === 0 ? (
            <div
              className={`min-h-[260px] w-full rounded-[6px] border border-dashed flex flex-col items-center justify-center text-center px-6 py-10 space-y-2 ${wellClass}`}
            >
              <BarChart3 className="w-7 h-7 text-[#8C6B37] dark:text-[#C5A16A] opacity-80" />
              <div className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                اختر الحروف التي تريد مقارنتها
              </div>
              <p className="text-xs font-sans-arabic text-[#53605E] dark:text-[#A8BCB9] max-w-md leading-relaxed">
                أدخل حرفاً عربياً واحداً أو عدة حروف دفعة واحدة في الحقل أعلاه (مثل: «الم» أو «ق ط ب»)، وسيظهر توزيعها وكثافتها عبر العناقيد السبعة فوراً.
              </p>
            </div>
          ) : (
            <div className="h-[360px] sm:h-[390px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={clusterBarChartData} margin={{ top: 15, right: 14, left: 4, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    stroke={axisStroke}
                    interval={0}
                    tick={{ fill: axisTickFill, fontFamily: 'Amiri, IBM Plex Mono', fontSize: 11, fontWeight: 600 }}
                  />
                  <YAxis
                    stroke={axisStroke}
                    fontSize={10}
                    label={{
                      value: metricUnitLabel,
                      angle: -90,
                      position: 'insideLeft',
                      fill: axisStroke,
                      fontSize: 9,
                    }}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const cData = payload[0]?.payload;
                      return (
                        <div
                          className={`p-2.5 rounded-[8px] border shadow-md text-xs font-mono tabular-nums ${
                            isLight
                              ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                              : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                          }`}
                          dir="rtl"
                        >
                          <div className="font-bold border-b border-[#DED8C9] dark:border-[#33433F] pb-1 mb-1 flex items-center justify-between gap-3">
                            <span className="text-[#1A5C5C] dark:text-[#C5A16A]">
                              {cData.fullName} ({cData.traditional})
                            </span>
                            <span className="font-normal text-[#53605E] dark:text-[#A8BCB9]">
                              {cData.totalWords?.toLocaleString('en-US')} {wordUnitCompact}
                            </span>
                          </div>
                          <div className="space-y-0.5">
                            {payload.map((entry: any) => {
                              const char = entry.name.replace('letter_', '');
                              return (
                                <div key={entry.name} className="flex items-center justify-between gap-4">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span
                                      className="w-2 h-2 rounded-[2px]"
                                      style={{ backgroundColor: entry.color }}
                                    />
                                    <span className="font-heading font-bold">
                                      {char} ({getCategoryLabel(char)})
                                    </span>
                                  </span>
                                  <span className="font-bold">
                                    {metricMode === 'rawCount'
                                      ? Number(entry.value).toLocaleString('en-US')
                                      : entry.value}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    wrapperStyle={{ paddingBottom: '10px' }}
                    formatter={val => {
                      const char = val.replace('letter_', '');
                      return (
                        <span className="font-heading font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          فئة {char} ({getCategoryLabel(char)})
                        </span>
                      );
                    }}
                  />
                  {customBarLetters.map((letter, idx) => (
                    <Bar
                      key={letter}
                      dataKey={`letter_${letter}`}
                      fill={MANUSCRIPT_SERIES_PALETTE[idx % MANUSCRIPT_SERIES_PALETTE.length]}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={
                        customBarLetters.length <= 3
                          ? 34
                          : customBarLetters.length <= 6
                            ? 22
                            : 14
                      }
                      isAnimationActive={false}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: SINGLE LETTER PROFILE */}
      {viewType === 'letter-profile' && (
        <div className={`w-full rounded-[8px] p-3.5 border transition-colors space-y-2.5 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold font-heading flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
              <Activity className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>
                مسار «{effectiveActiveLetter}» ({getCategoryLabel(effectiveActiveLetter)}) عبر العناقيد ({metricUnitLabel})
              </span>
            </h4>
          </div>

          <div className="h-[320px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={singleLetterChartData} margin={{ top: 15, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke={axisStroke}
                  tick={{ fill: axisTickFill, fontFamily: 'Amiri, IBM Plex Mono', fontSize: 11 }}
                  interval={0}
                />
                <YAxis
                  stroke={axisStroke}
                  fontSize={10}
                  label={{
                    value: metricUnitLabel,
                    angle: -90,
                    position: 'insideLeft',
                    fill: axisStroke,
                    fontSize: 9,
                  }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const cData = payload[0]?.payload;
                    return (
                      <div
                        className={`p-2.5 rounded-[8px] border shadow-md text-xs font-mono tabular-nums ${
                          isLight
                            ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                            : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                        }`}
                        dir="rtl"
                      >
                        <div className="font-bold border-b border-[#DED8C9] dark:border-[#33433F] pb-1 mb-1 flex items-center justify-between gap-3">
                          <span className="text-[#1A5C5C] dark:text-[#C5A16A]">
                            {cData.fullName} ({cData.traditional})
                          </span>
                          {cData.isQafCluster && (
                            <span className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                              يشمل ق
                            </span>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex justify-between gap-4">
                            <span>فئة «{effectiveActiveLetter}»:</span>
                            <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{cData.value}</strong>
                          </div>
                          <div className="flex justify-between gap-4 text-[#53605E] dark:text-[#A8BCB9]">
                            <span>{isSplitActive ? 'إجمالي الوحدات التحليلية:' : 'إجمالي الكلمات:'}</span>
                            <span>{cData.totalWords?.toLocaleString('en-US')}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                  {singleLetterChartData.map(entry => (
                    <Cell
                      key={`cell-lp-${entry.id}`}
                      fill={
                        selectedClusterId === entry.id || entry.isQafCluster
                          ? isLight
                            ? '#1A5C5C'
                            : '#2B7470'
                          : isLight
                            ? '#88ADA8'
                            : '#375A56'
                      }
                      stroke={entry.isQafCluster ? (isLight ? '#8C6B37' : '#C5A16A') : undefined}
                      strokeWidth={entry.isQafCluster ? 1.5 : 0}
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke={isLight ? '#8C6B37' : '#C5A16A'}
                  strokeWidth={2}
                  isAnimationActive={false}
                  dot={{
                    r: 3.5,
                    fill: isLight ? '#8C6B37' : '#C5A16A',
                    strokeWidth: 1.5,
                    stroke: isLight ? '#FBF9F2' : '#121C1B',
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Compact 7-Cluster Selector Footer Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5 font-mono tabular-nums">
        {clustersData.map(c => {
          const isSelected = selectedClusterId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedClusterId(isSelected ? null : c.id)}
              className={`p-2 rounded-[6px] border text-right transition-colors cursor-pointer ${
                isSelected
                  ? isLight
                    ? 'bg-[#E8F1EF] border-[#1A5C5C] ring-1 ring-[#1A5C5C]'
                    : 'bg-[#183130] border-[#2B7470] ring-1 ring-[#2B7470]'
                  : isLight
                    ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/50'
                    : 'bg-[#172322] border-[#33433F] hover:border-[#2B7470]/60'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: c.color }}
                  aria-hidden="true"
                />
                <span className="font-bold text-[11px] font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                  C{c.id} · {c.shortTraditional}
                </span>
              </div>
              <div className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                {c.totalWords.toLocaleString('en-US')} {isSplitActive ? 'وحدة' : 'كلمة'}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
