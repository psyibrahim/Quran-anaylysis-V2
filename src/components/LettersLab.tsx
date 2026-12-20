import React, { useState, useMemo } from 'react';
import {
  Flame,
  Table,
  Sparkles,
  Filter,
  TrendingUp,
  TrendingDown,
  Layers,
  Search,
  Hash,
  Percent,
  ListOrdered,
  BookOpen,
  BarChart3,
  LayoutGrid,
  LayoutList,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X
} from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { LetterRankingModal } from './LetterRankingModal';
import { CumulativeLetterDistribution } from './CumulativeLetterDistribution';
import { PhoneticRadarAnalysis } from './PhoneticRadarAnalysis';
import { LetterComparisonBarChart } from './LetterComparisonBarChart';
import { DiacriticsLab } from './DiacriticsLab';
import { ExportMenu } from './export/ExportMenu';
import {
  buildLettersComparatorExportPayload,
  buildLettersCumulativeExportPayload,
  buildLettersExtremesExportPayload,
  buildLettersHeatmapExportPayload,
  type ExportScopeOption,
  type LetterExtremeStatItem,
  type LettersComparatorExportSnapshot,
  type LettersCumulativeExportSnapshot,
} from '../export';
import { formatSurahName, NOORANI_LETTERS_SET, formatStatValue } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { getHeatmapColorByPercentage, getHeatmapColorByRatio, getHeatmapStops } from '../design/heatmapPalette';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { computeRankedCategoriesByStandard } from '../utils/statisticalStandardsIntegration';
import { computeAhzabLetterStats, CategoryHizbStat, AhzabLetterStatsResult } from '../utils/hizbLetterStatsEngine';
import { getHizbMetadata } from '../data/quranHizbBoundaries';

export type AlphabetSortOrder = 
  | 'hijai' 
  | 'abjadi' 
  | 'abjadi_maghrebi' 
  | 'noorani_frequency'
  | 'frequency_desc' 
  | 'frequency_asc' 
  | 'phonetic';

export type LettersViewMode = 'heatmap' | 'comparator' | 'alphabet' | 'phonetics' | 'diacritics' | 'cumulative';

interface LettersLabProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  onSelectSurah: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  view?: LettersViewMode;
}

const LettersLabComponent: React.FC<LettersLabProps> = ({
  surahs,
  letterStats,
  onSelectSurah,
  onOpenInReader,
  view = 'heatmap'
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();
  const terminalCategories = useMemo(() => getTerminalCategories(activeProfile), [activeProfile]);
  const terminalCategoriesCount = terminalCategories.length;

  const activeSubTab = view;
  const [hasVisitedPhonetics, setHasVisitedPhonetics] = useState<boolean>(() => view === 'phonetics');
  React.useEffect(() => {
    if (activeSubTab === 'phonetics') {
      setHasVisitedPhonetics(true);
    }
  }, [activeSubTab]);
  const [alphabetSortOrder, setAlphabetSortOrder] = useState<AlphabetSortOrder>('hijai');
  const [selectedLetter, setSelectedLetter] = useState<string | 'all'>('all');
  const [heatmapFilter, setHeatmapFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [heatmapSortLetter, setHeatmapSortLetter] = useState<string | null>(null);
  const [heatmapMetric, setHeatmapMetric] = useState<'percentage' | 'count'>('percentage');
  const [alphabetSearch, setAlphabetSearch] = useState('');
  const [alphabetMetric, setAlphabetMetric] = useState<'count' | 'percentage'>('count');
  const [alphabetViewMode, setAlphabetViewMode] = useState<'cards' | 'table'>('cards');
  const [alphabetPresenceFilter, setAlphabetPresenceFilter] = useState<'all' | 'present' | 'absent'>('all');
  const { corpus, activeMushaf, activeMeta } = useQuranCorpus();
  const [alphabetQuickLetter, setAlphabetQuickLetter] = useState<string | null>(null);
  const [alphabetTierFilter, setAlphabetTierFilter] = useState<number | null>(null);
  const [showAhzabComparison, setShowAhzabComparison] = useState<boolean>(false);
  const [selectedHizbIndex, setSelectedHizbIndex] = useState<number>(1);
  const [comparatorExportState, setComparatorExportState] = useState<LettersComparatorExportSnapshot | null>(null);
  const [cumulativeExportState, setCumulativeExportState] = useState<LettersCumulativeExportSnapshot | null>(null);

  const [rankingModalLetter, setRankingModalLetter] = useState<string | null>(null);

  // Memoized 60 Ahzab statistical calculations across the entire Quran under activeProfile
  const ahzabLetterStats = useMemo(() => {
    if (activeSubTab !== 'alphabet') {
      return null;
    }
    return computeAhzabLetterStats(corpus, activeProfile, activeMushaf);
  }, [corpus, activeProfile, activeMushaf, activeSubTab]);

  // Derive terminal category symbols directly from activeProfile
  const letters = useMemo(() => {
    return terminalCategories.map(c => c.symbol);
  }, [terminalCategories]);

  // Dynamic ranking of categories by frequency under active standard
  const rankedCategoriesResult = useMemo(() => {
    return computeRankedCategoriesByStandard(activeProfile, letterStats, surahs);
  }, [activeProfile, letterStats, surahs]);

  // Mapping of category names directly from active standard
  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    terminalCategories.forEach(c => {
      map[c.symbol] = c.label;
    });
    return map;
  }, [terminalCategories]);

  // Compute sorted categories according to user-selected alphabet order
  const sortedLetters = useMemo(() => {
    const base = [...letters];
    const orderIndexMap = new Map<string, number>();
    terminalCategories.forEach((c, idx) => {
      orderIndexMap.set(c.symbol, c.orderIndex ?? idx);
    });

    const tieBreaker = (a: string, b: string) => {
      const idxA = orderIndexMap.get(a) ?? 999;
      const idxB = orderIndexMap.get(b) ?? 999;
      if (idxA !== idxB) return idxA - idxB;
      return a.localeCompare(b, 'ar');
    };

    if (alphabetSortOrder === 'hijai') {
      return [...base].sort(tieBreaker);
    }
    if (alphabetSortOrder === 'abjadi') {
      const abjadiOrder = ['ا', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ي', 'ك', 'ل', 'م', 'ن', 'س', 'ع', 'ف', 'ص', 'ق', 'ر', 'ش', 'ت', 'ث', 'خ', 'ذ', 'ض', 'ظ', 'غ'];
      return [...base].sort((a, b) => {
        const iA = abjadiOrder.indexOf(a);
        const iB = abjadiOrder.indexOf(b);
        const diff = (iA === -1 ? 99 : iA) - (iB === -1 ? 99 : iB);
        if (diff !== 0) return diff;
        return tieBreaker(a, b);
      });
    }
    if (alphabetSortOrder === 'abjadi_maghrebi') {
      const maghrebiOrder = ['ا', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ي', 'ك', 'ل', 'م', 'ن', 'ص', 'ع', 'ف', 'ض', 'ق', 'ر', 'س', 'ت', 'ث', 'خ', 'ذ', 'ظ', 'غ', 'ش'];
      return [...base].sort((a, b) => {
        const iA = maghrebiOrder.indexOf(a);
        const iB = maghrebiOrder.indexOf(b);
        const diff = (iA === -1 ? 99 : iA) - (iB === -1 ? 99 : iB);
        if (diff !== 0) return diff;
        return tieBreaker(a, b);
      });
    }
    if (alphabetSortOrder === 'phonetic') {
      const phoneticOrder = ['ع', 'ح', 'ه', 'خ', 'غ', 'ق', 'ك', 'ج', 'ش', 'ي', 'ض', 'ص', 'س', 'ز', 'ط', 'د', 'ت', 'ظ', 'ذ', 'ث', 'ر', 'ل', 'ن', 'ف', 'ب', 'م', 'و', 'ا'];
      return [...base].sort((a, b) => {
        const iA = phoneticOrder.indexOf(a);
        const iB = phoneticOrder.indexOf(b);
        const diff = (iA === -1 ? 99 : iA) - (iB === -1 ? 99 : iB);
        if (diff !== 0) return diff;
        return tieBreaker(a, b);
      });
    }
    if (alphabetSortOrder === 'noorani_frequency') {
      const nooraniLetters = base.filter(l => NOORANI_LETTERS_SET.has(l));
      const otherLetters = base.filter(l => !NOORANI_LETTERS_SET.has(l));

      const sortByFreqDesc = (a: string, b: string) => {
        const cA = letterStats.globalStats?.[a]?.totalOccurrences ?? 0;
        const cB = letterStats.globalStats?.[b]?.totalOccurrences ?? 0;
        if (cA > 0 && cB === 0) return -1;
        if (cB > 0 && cA === 0) return 1;
        const diff = cB - cA;
        if (diff !== 0) return diff;
        return tieBreaker(a, b);
      };

      nooraniLetters.sort(sortByFreqDesc);
      otherLetters.sort(sortByFreqDesc);

      return [...nooraniLetters, ...otherLetters];
    }
    if (alphabetSortOrder === 'frequency_desc') {
      return rankedCategoriesResult.symbolsDescending;
    }
    if (alphabetSortOrder === 'frequency_asc') {
      const desc = [...rankedCategoriesResult.items];
      const nonZeros = desc.filter(i => !i.isZero).reverse();
      const zeros = desc.filter(i => i.isZero);
      return [...nonZeros, ...zeros].map(i => i.symbol);
    }
    return base;
  }, [letters, terminalCategories, rankedCategoriesResult, letterStats.globalStats, alphabetSortOrder]);

  // Filtered and sorted surahs for heatmap
  const heatmapSurahs = useMemo(() => {
    let list = surahs.filter(s => {
      if (heatmapFilter === 'all') return true;
      return s.revelationType === heatmapFilter;
    });

    if (heatmapSortLetter) {
      list = [...list].sort((a, b) => {
        if (heatmapMetric === 'count') {
          const cB = b.letters.plainCounts[heatmapSortLetter] || 0;
          const cA = a.letters.plainCounts[heatmapSortLetter] || 0;
          return cB - cA;
        } else {
          const pB = b.letters.plainPercentages[heatmapSortLetter] || 0;
          const pA = a.letters.plainPercentages[heatmapSortLetter] || 0;
          return pB - pA;
        }
      });
    } else {
      list = [...list].sort((a, b) => a.number - b.number);
    }

    return list;
  }, [surahs, heatmapFilter, heatmapSortLetter, heatmapMetric]);

  // Dynamic calculation of real count and percentage extremes for each letter (only computed when alphabet subtab is active)
  const dynamicLetterStats = useMemo(() => {
    if (activeSubTab !== 'alphabet') {
      return {} as Record<string, any>;
    }

    const map: Record<string, {
      letter: string;
      name: string;
      totalOccurrences: number;
      maxCountSurah: {
        number: number;
        name: string;
        count: number;
        percentage: number;
      };
      minCountSurah: {
        number: number;
        name: string;
        count: number;
        percentage: number;
        tiedCount: number;
      };
      maxPctSurah: {
        number: number;
        name: string;
        count: number;
        percentage: number;
      };
      minPctSurah: {
        number: number;
        name: string;
        count: number;
        percentage: number;
        tiedCount: number;
      };
      surahsWithZero: Array<{
        number: number;
        name: string;
      }>;
    }> = {};

    letters.forEach(letter => {
      const name = categoryNameMap[letter] || letterStats.letterNames[letter] || letter;
      let totalOccurrences = 0;
      const nonZeroSurahs: Array<{ surah: SurahData; count: number; pct: number }> = [];
      const zeroSurahs: Array<{ number: number; name: string }> = [];

      surahs.forEach(s => {
        const count = s.letters.plainCounts[letter] || 0;
        const pct = s.letters.plainPercentages[letter] || 0;
        totalOccurrences += count;
        if (count > 0) {
          nonZeroSurahs.push({ surah: s, count, pct });
        } else {
          zeroSurahs.push({ number: s.number, name: s.name });
        }
      });

      // 1. By Real Count
      const sortedByCountDesc = [...surahs].sort((a, b) => {
        const diff = (b.letters.plainCounts[letter] || 0) - (a.letters.plainCounts[letter] || 0);
        return diff !== 0 ? diff : a.number - b.number;
      });

      const sortedNonZeroCountAsc = [...nonZeroSurahs].sort((a, b) => {
        const diff = a.count - b.count;
        return diff !== 0 ? diff : a.surah.number - b.surah.number;
      });

      const maxCountItem = sortedByCountDesc[0];
      const minCountItem = sortedNonZeroCountAsc[0];
      const minCountVal = minCountItem?.count ?? 0;
      const minCountTied = sortedNonZeroCountAsc.filter(i => i.count === minCountVal).length;

      // 2. By Percentage
      const sortedByPctDesc = [...surahs].sort((a, b) => {
        const diff = (b.letters.plainPercentages[letter] || 0) - (a.letters.plainPercentages[letter] || 0);
        return diff !== 0 ? diff : a.number - b.number;
      });

      const sortedNonZeroPctAsc = [...nonZeroSurahs].sort((a, b) => {
        const diff = a.pct - b.pct;
        return diff !== 0 ? diff : a.surah.number - b.surah.number;
      });

      const maxPctItem = sortedByPctDesc[0];
      const minPctItem = sortedNonZeroPctAsc[0];
      const minPctVal = minPctItem?.pct ?? 0;
      const minPctTied = sortedNonZeroPctAsc.filter(i => i.pct === minPctVal).length;

      map[letter] = {
        letter,
        name,
        totalOccurrences,
        maxCountSurah: {
          number: maxCountItem ? maxCountItem.number : 1,
          name: maxCountItem ? maxCountItem.name : '',
          count: maxCountItem ? (maxCountItem.letters.plainCounts[letter] || 0) : 0,
          percentage: maxCountItem ? (maxCountItem.letters.plainPercentages[letter] || 0) : 0
        },
        minCountSurah: {
          number: minCountItem ? minCountItem.surah.number : 1,
          name: minCountItem ? minCountItem.surah.name : '',
          count: minCountVal,
          percentage: minCountItem ? minCountItem.pct : 0,
          tiedCount: minCountTied
        },
        maxPctSurah: {
          number: maxPctItem ? maxPctItem.number : 1,
          name: maxPctItem ? maxPctItem.name : '',
          count: maxPctItem ? (maxPctItem.letters.plainCounts[letter] || 0) : 0,
          percentage: maxPctItem ? (maxPctItem.letters.plainPercentages[letter] || 0) : 0
        },
        minPctSurah: {
          number: minPctItem ? minPctItem.surah.number : 1,
          name: minPctItem ? minPctItem.surah.name : '',
          count: minPctItem ? minPctItem.count : 0,
          percentage: minPctVal,
          tiedCount: minPctTied
        },
        surahsWithZero: zeroSurahs
      };
    });

    return map;
  }, [surahs, letters, letterStats.letterNames, categoryNameMap, activeSubTab]);

  // Overall letter metrics across Quran for the extrema directory
  const alphabetSummary = useMemo(() => {
    if (activeSubTab !== 'alphabet') return null;

    let presentInAll = 0;
    let hasZeros = 0;
    let peakPctLetter = { letter: '', name: '', surahName: '', pct: 0, hizbNumber: 1 };
    let peakCountLetter = { letter: '', name: '', surahName: '', count: 0, hizbNumber: 1 };
    let grandTotalLetters = 0;
    const tierCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

    const globalPeakCountHizb = ahzabLetterStats?.globalPeakCount || 1095;
    const globalPeakPctHizb = ahzabLetterStats?.globalPeakPct || 25;

    letters.forEach(l => {
      const stat = dynamicLetterStats[l];
      const hStat = ahzabLetterStats?.categoryStats[l];
      if (!stat) return;
      grandTotalLetters += stat.totalOccurrences;
      if (stat.surahsWithZero.length === 0) {
        presentInAll++;
      } else {
        hasZeros++;
      }

      if (hStat) {
        if (hStat.peakPctHizb.percentage > peakPctLetter.pct) {
          peakPctLetter = {
            letter: l,
            name: hStat.name,
            surahName: hStat.peakPctHizb.definition.surahName,
            pct: hStat.peakPctHizb.percentage,
            hizbNumber: hStat.peakPctHizb.hizbNumber
          };
        }
        if (hStat.peakCountHizb.count > peakCountLetter.count) {
          peakCountLetter = {
            letter: l,
            name: hStat.name,
            surahName: hStat.peakCountHizb.definition.surahName,
            count: hStat.peakCountHizb.count,
            hizbNumber: hStat.peakCountHizb.hizbNumber
          };
        }

        const maxVal = alphabetMetric === 'count' ? hStat.peakCountHizb.count : hStat.peakPctHizb.percentage;
        const refVal = alphabetMetric === 'count' ? globalPeakCountHizb : globalPeakPctHizb;
        const stop = alphabetMetric === 'count'
          ? getHeatmapColorByRatio(refVal > 0 ? maxVal / refVal : 0, isLight)
          : getHeatmapColorByPercentage(maxVal, isLight);
        tierCounts[stop.level] = (tierCounts[stop.level] || 0) + 1;
      } else {
        if (stat.maxPctSurah.percentage > peakPctLetter.pct) {
          peakPctLetter = {
            letter: l,
            name: stat.name,
            surahName: stat.maxPctSurah.name,
            pct: stat.maxPctSurah.percentage,
            hizbNumber: 1
          };
        }
        if (stat.maxCountSurah.count > peakCountLetter.count) {
          peakCountLetter = {
            letter: l,
            name: stat.name,
            surahName: stat.maxCountSurah.name,
            count: stat.maxCountSurah.count,
            hizbNumber: 1
          };
        }

        const stop = alphabetMetric === 'count'
          ? getHeatmapColorByRatio(stat.maxCountSurah.count / 4011, isLight)
          : getHeatmapColorByPercentage(stat.maxPctSurah.percentage, isLight);
        tierCounts[stop.level] = (tierCounts[stop.level] || 0) + 1;
      }
    });

    tierCounts[0] = hasZeros;

    return {
      presentInAll,
      hasZeros,
      peakPctLetter,
      peakCountLetter,
      grandTotalLetters,
      tierCounts,
      globalPeakCountHizb,
      globalPeakPctHizb
    };
  }, [activeSubTab, letters, dynamicLetterStats, ahzabLetterStats, alphabetMetric, isLight]);

  // Single source of truth for alphabet extremes filtering (shared by UI count, table, and export)
  const filteredAlphabetLetters = useMemo(() => {
    if (activeSubTab !== 'alphabet') return [];
    const trimmedSearch = alphabetSearch.trim();
    const isInvalidSearch = trimmedSearch ? parseSearchQuery(alphabetSearch).kind === 'invalid' : false;
    const engine = trimmedSearch && !isInvalidSearch ? getSharedSearchEngine() : null;

    return sortedLetters.filter((l) => {
      const name = letterStats.letterNames[l] || l;
      if (trimmedSearch) {
        if (isInvalidSearch) return false;
        if (
          !engine!.isTextMatch(l, alphabetSearch, { mode: 'orthographic', dotlessSearch: false }) &&
          !engine!.isTextMatch(name, alphabetSearch, { mode: 'orthographic', dotlessSearch: false })
        ) {
          return false;
        }
      }
      if (alphabetQuickLetter && l !== alphabetQuickLetter) return false;
      const stat = dynamicLetterStats[l];
      if (!stat) return false;
      if (alphabetPresenceFilter === 'present' && stat.surahsWithZero.length > 0) return false;
      if (alphabetPresenceFilter === 'absent' && stat.surahsWithZero.length === 0) return false;
      if (alphabetTierFilter !== null) {
        if (alphabetTierFilter === 0) {
          if (stat.surahsWithZero.length === 0) return false;
        } else {
          const stop = alphabetMetric === 'count'
            ? getHeatmapColorByRatio(stat.maxCountSurah.count / 4011, isLight)
            : getHeatmapColorByPercentage(stat.maxPctSurah.percentage, isLight);
          if (stop.level !== alphabetTierFilter) return false;
        }
      }
      return true;
    });
  }, [
    activeSubTab,
    sortedLetters,
    letterStats.letterNames,
    alphabetSearch,
    alphabetQuickLetter,
    dynamicLetterStats,
    alphabetPresenceFilter,
    alphabetTierFilter,
    alphabetMetric,
    isLight,
  ]);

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

  const mergedLetterNames = useMemo(() => {
    const names: Record<string, string> = { ...letterStats.letterNames };
    for (const [k, v] of Object.entries(categoryNameMap)) {
      if (typeof v === 'string' && v) names[k] = v;
    }
    return names;
  }, [letterStats.letterNames, categoryNameMap]);

  const hasHeatmapFilters = heatmapFilter !== 'all' || heatmapSortLetter !== null;
  const hasAlphabetFilters =
    alphabetSearch.trim().length > 0 ||
    alphabetQuickLetter !== null ||
    alphabetPresenceFilter !== 'all' ||
    alphabetTierFilter !== null;

  const alphabetSortLabel = useMemo(() => {
    switch (alphabetSortOrder) {
      case 'hijai': return 'هجائي';
      case 'abjadi': return 'أبجدي مشرقي';
      case 'abjadi_maghrebi': return 'أبجدي مغربي';
      case 'noorani_frequency': return 'النورانية ثم التكرار';
      case 'frequency_desc': return 'الأكثر شيوعاً تنازلياً';
      case 'frequency_asc': return 'الأقل شيوعاً تصاعدياً';
      case 'phonetic': return 'صوتي (الخليل بن أحمد)';
      default: return alphabetSortOrder;
    }
  }, [alphabetSortOrder]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    if (activeSubTab === 'diacritics' || activeSubTab === 'phonetics') {
      return [];
    }

    if (activeSubTab === 'alphabet') {
      const buildExtremes = (syms: string[], scope: ExportScopeOption['scope']) => {
        const items: LetterExtremeStatItem[] = syms
          .map((l) => dynamicLetterStats[l])
          .filter(Boolean);
        return buildLettersExtremesExportPayload({
          items,
          letterStats,
          totalAvailableCount: sortedLetters.length,
          scope,
          grandTotalLetters: alphabetSummary?.grandTotalLetters || 0,
          mushaf: exportMushafMeta,
          statisticalStandard: exportStandardMeta,
          alphabetSortOrder: alphabetSortLabel,
          metric: alphabetMetric,
          presenceFilter: scope === 'all' ? 'all' : alphabetPresenceFilter,
          tierFilter: scope === 'all' ? null : alphabetTierFilter,
          searchQuery: scope === 'all' ? undefined : alphabetSearch,
        });
      };

      const list: ExportScopeOption[] = [];
      if (hasAlphabetFilters) {
        list.push({
          scope: 'filtered',
          label: 'الحروف المطابقة للتصفية الحالية',
          count: filteredAlphabetLetters.length,
          totalAvailableCount: sortedLetters.length,
          buildPayload: () => buildExtremes(filteredAlphabetLetters, 'filtered'),
        });
      }
      list.push({
        scope: 'all',
        label: `جميع الفئات (${sortedLetters.length})`,
        count: sortedLetters.length,
        totalAvailableCount: sortedLetters.length,
        buildPayload: () => buildExtremes(sortedLetters, 'all'),
      });
      return list;
    }

    // Heatmap tab (respects active filter, sort letter, and metric)
    if (activeSubTab === 'heatmap') {
      const buildHeatmap = (rows: SurahData[], scope: ExportScopeOption['scope']) =>
        buildLettersHeatmapExportPayload({
          surahs: rows,
          totalAvailableCount: surahs.length,
          scope,
          letters: sortedLetters,
          letterNames: mergedLetterNames,
          metric: heatmapMetric,
          mushaf: exportMushafMeta,
          statisticalStandard: exportStandardMeta,
          revelationFilter: scope === 'all' ? 'all' : heatmapFilter,
          sortLetter: scope === 'all' ? null : heatmapSortLetter,
          alphabetSortOrder: alphabetSortLabel,
          subView: 'heatmap',
        });

      const list: ExportScopeOption[] = [];
      if (hasHeatmapFilters) {
        list.push({
          scope: 'filtered',
          label: 'السور المطابقة للتصفية والفرز',
          count: heatmapSurahs.length,
          totalAvailableCount: surahs.length,
          buildPayload: () => buildHeatmap(heatmapSurahs, 'filtered'),
        });
      }
      list.push({
        scope: 'all',
        label: `جميع السور (${surahs.length})`,
        count: surahs.length,
        totalAvailableCount: surahs.length,
        buildPayload: () => buildHeatmap(surahs, 'all'),
      });
      return list;
    }

    // Comparator tab: export the exact live two-surah comparison chart, differences, cosine similarity & highlights
    if (activeSubTab === 'comparator') {
      if (!comparatorExportState) return [];
      const labelA = formatSurahName(comparatorExportState.surahA.name);
      const labelB = formatSurahName(comparatorExportState.surahB.name);
      return [
        {
          scope: 'all',
          label: `مقارنة ${labelA} مقابل ${labelB} (${comparatorExportState.rows.length} فئة)`,
          count: comparatorExportState.rows.length,
          totalAvailableCount: comparatorExportState.rows.length,
          description: 'يصدّر ملخص السورتين، مقارنة تكرار ونسب وفروق الحروف، تشابه جيب التمام، وأبرز الفروقات والغيابات.',
          buildPayload: () =>
            buildLettersComparatorExportPayload({
              snapshot: comparatorExportState,
              mushaf: exportMushafMeta,
              statisticalStandard: exportStandardMeta,
            }),
        },
      ];
    }

    // Cumulative tab: export the exact live Pareto curve/concentration OR 114-surah accumulation series
    if (activeSubTab === 'cumulative') {
      if (!cumulativeExportState) return [];
      if (cumulativeExportState.chartMode === 'mushaf-accumulation') {
        const hasAccumFilters =
          cumulativeExportState.surahSearchQuery.trim().length > 0 ||
          cumulativeExportState.surahCategoryFilter !== 'all';
        const list: ExportScopeOption[] = [];
        if (hasAccumFilters) {
          list.push({
            scope: 'filtered',
            label: `السور المصفّاة لتراكم حرف «${cumulativeExportState.accumulationLetter}» (${cumulativeExportState.filteredMushafSurahs.length})`,
            count: cumulativeExportState.filteredMushafSurahs.length,
            totalAvailableCount: cumulativeExportState.mushafAccumulationData.length,
            description: 'يحترم البحث وتصفية فئة السور النشطة مع حفظ المجموع التراكمي الكلي.',
            buildPayload: () =>
              buildLettersCumulativeExportPayload({
                snapshot: cumulativeExportState,
                scope: 'filtered',
                mushaf: exportMushafMeta,
                statisticalStandard: exportStandardMeta,
              }),
          });
        }
        list.push({
          scope: 'all',
          label: `تراكم حرف «${cumulativeExportState.accumulationLetter}» عبر ${cumulativeExportState.mushafAccumulationData.length} سورة`,
          count: cumulativeExportState.mushafAccumulationData.length,
          totalAvailableCount: cumulativeExportState.mushafAccumulationData.length,
          description: 'يصدّر ملخص التراكم الكلي وسورة المنتصف (50%) وسلسلة السور الـ 114 كاملة.',
          buildPayload: () =>
            buildLettersCumulativeExportPayload({
              snapshot: cumulativeExportState,
              scope: 'all',
              mushaf: exportMushafMeta,
              statisticalStandard: exportStandardMeta,
            }),
        });
        return list;
      }

      const curveLen = cumulativeExportState.cumulativeAlphabetData.length;
      return [
        {
          scope: 'all',
          label: `منحنى التراكم وباريتو (${curveLen} رتبة · ${cumulativeExportState.activeSurahs.length} ${cumulativeExportState.activeSurahs.length === 1 ? 'سورة' : 'سور'})`,
          count: curveLen,
          totalAvailableCount: curveLen,
          description: 'يصدّر مؤشرات التركز (P50/P80) وسلسلة المنحنى التراكمي الفعلية بنفس الترتيب والمقياس النشطين.',
          buildPayload: () =>
            buildLettersCumulativeExportPayload({
              snapshot: cumulativeExportState,
              scope: 'all',
              mushaf: exportMushafMeta,
              statisticalStandard: exportStandardMeta,
            }),
        },
      ];
    }

    return [];
  }, [
    activeSubTab,
    dynamicLetterStats,
    letterStats,
    sortedLetters,
    alphabetSummary?.grandTotalLetters,
    exportMushafMeta,
    exportStandardMeta,
    alphabetSortLabel,
    alphabetMetric,
    alphabetPresenceFilter,
    alphabetTierFilter,
    alphabetSearch,
    hasAlphabetFilters,
    filteredAlphabetLetters,
    surahs,
    mergedLetterNames,
    heatmapMetric,
    heatmapFilter,
    heatmapSortLetter,
    hasHeatmapFilters,
    heatmapSurahs,
    comparatorExportState,
    cumulativeExportState,
  ]);

  const hasCumulativeAccumFilters = Boolean(
    cumulativeExportState &&
      cumulativeExportState.chartMode === 'mushaf-accumulation' &&
      (cumulativeExportState.surahSearchQuery.trim().length > 0 ||
        cumulativeExportState.surahCategoryFilter !== 'all')
  );

  const exportDefaultScope: ExportScopeOption['scope'] =
    activeSubTab === 'alphabet'
      ? hasAlphabetFilters
        ? 'filtered'
        : 'all'
      : activeSubTab === 'heatmap'
      ? hasHeatmapFilters
        ? 'filtered'
        : 'all'
      : activeSubTab === 'cumulative' && hasCumulativeAccumFilters
      ? 'filtered'
      : 'all';

  const exportButtonLabel =
    activeSubTab === 'alphabet'
      ? `تصدير القيم القصوى (${(hasAlphabetFilters ? filteredAlphabetLetters : sortedLetters).length})`
      : activeSubTab === 'heatmap'
      ? `تصدير المصفوفة (${(hasHeatmapFilters ? heatmapSurahs : surahs).length}×${sortedLetters.length})`
      : activeSubTab === 'comparator'
      ? comparatorExportState
        ? `تصدير المقارنة (${comparatorExportState.rows.length} فئة)`
        : 'تصدير المقارنة'
      : activeSubTab === 'cumulative'
      ? cumulativeExportState?.chartMode === 'mushaf-accumulation'
        ? `تصدير تراكم «${cumulativeExportState.accumulationLetter}»`
        : 'تصدير منحنى التراكم'
      : 'تصدير مصفوفة الحروف';

  const exportFileName =
    activeSubTab === 'alphabet'
      ? `القيم_القصوى_للحروف_${activeMushaf}_${activeProfile.id}`
      : activeSubTab === 'comparator' && comparatorExportState
      ? `مقارنة_حروف_${comparatorExportState.surahA.number}_${comparatorExportState.surahB.number}_${activeMushaf}_${activeProfile.id}`
      : activeSubTab === 'cumulative' && cumulativeExportState
      ? cumulativeExportState.chartMode === 'mushaf-accumulation'
        ? `تراكم_حرف_${cumulativeExportState.accumulationLetter}_${activeMushaf}_${activeProfile.id}`
        : `منحنى_التراكم_وباريتو_${activeMushaf}_${activeProfile.id}`
      : `مصفوفة_الحروف_${activeMushaf}_${activeProfile.id}`;

  // Single-hue sequential teal scale matching scholarly research instrument guidelines
  const getCellColor = (percentage: number, lightMode: boolean) => {
    return getHeatmapColorByPercentage(percentage, lightMode).className;
  };

  return (
    <div className="space-y-3 w-full max-w-full min-w-0">
      
      {/* Tool Header */}
      <div 
        className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 p-3 sm:p-3.5 rounded-[8px] border transition-colors shadow-2xs w-full max-w-full min-w-0"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)'
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div 
            className="w-9 h-9 rounded-[6px] border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--color-primary-soft)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-primary)'
            }}
          >
            {activeSubTab === 'heatmap' && <Flame className="w-4 h-4" />}
            {activeSubTab === 'comparator' && <BarChart3 className="w-4 h-4" />}
            {activeSubTab === 'alphabet' && <Layers className="w-4 h-4" />}
            {activeSubTab === 'phonetics' && <Sparkles className="w-4 h-4" />}
            {activeSubTab === 'diacritics' && <BookOpen className="w-4 h-4" />}
            {activeSubTab === 'cumulative' && <TrendingUp className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold font-heading flex items-center gap-2 min-w-0" style={{ color: 'var(--color-text-primary)' }}>
                <span className="truncate">
                  {activeSubTab === 'heatmap' && `خريطة الحروف — المصفوفة الحرارية (114×${terminalCategoriesCount})`}
                  {activeSubTab === 'comparator' && 'مقارنة تكرار الحروف — مخطط شريطي متداخل بين سورتين'}
                  {activeSubTab === 'alphabet' && `القيم القصوى للحروف — دليل الـ ${terminalCategoriesCount} ${terminalCategoriesCount === 28 ? 'حرفاً' : 'فئة'} وأعلى وأدنى السور`}
                  {activeSubTab === 'phonetics' && 'مخارج وأصوات الحروف — رادار المخارج والصفات ومختبر التجويد السياقي'}
                  {activeSubTab === 'diacritics' && 'حركات التشكيل والضبط — إحصاء الحركات وعلامات الضبط'}
                  {activeSubTab === 'cumulative' && 'التوزيع التراكمي للحروف — منحنى التراكم والكثافة'}
                </span>
              </h2>
            </div>
            <p className="text-[11px] font-mono line-clamp-2 sm:line-clamp-1" style={{ color: 'var(--color-text-secondary)' }}>
              {activeSubTab === 'heatmap' && `تحليل وتوزيع نسب وتكرارات فئات الحروف الـ ${terminalCategoriesCount} عبر الـ 114 سورة`}
              {activeSubTab === 'comparator' && `مقارنة بيانية مباشرة لتباين تكرار ونسب فئات الحروف الـ ${terminalCategoriesCount} بين سورتين عبر مخطط شريطي متداخل مع قياسات المسافة والتشابه`}
              {activeSubTab === 'alphabet' && 'السور ذات القيم القصوى والدنيا لكل حرف وترتيب الحروف الهجائي والصوتي'}
              {activeSubTab === 'phonetics' && 'تحليل المخارج العامة والخاصة والصفات الذاتية المتقابلة مع مختبر الأحداث التجويدية السياقية المستمدة من النص'}
              {activeSubTab === 'diacritics' && 'توزيع الفتح والضم والكسر والسكون والشدات والتنوين في الرسم العثماني'}
              {activeSubTab === 'cumulative' && 'المنحنى البياني التراكمي وتدفق الحروف عبر الترتيب المصحفي'}
            </p>
          </div>
        </div>

        {/* Action Controls Container */}
        {activeSubTab !== 'diacritics' && activeSubTab !== 'phonetics' && (
          <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end shrink-0 flex-wrap min-w-0">
            <ExportMenu
              scopes={exportScopes}
              defaultScope={exportDefaultScope}
              buttonLabel={exportButtonLabel}
              fileName={exportFileName}
            />
          </div>
        )}
      </div>

      {/* Active Statistical Standard Status Banner */}
      {activeProfile.id !== 'preset_baseline_28' && (
        <div 
          className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[8px] border text-xs font-mono w-full max-w-full min-w-0"
          style={{
            backgroundColor: 'rgba(184, 147, 95, 0.12)',
            borderColor: 'rgba(184, 147, 95, 0.35)',
            color: 'var(--color-text-primary)'
          }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B8935F] animate-pulse shrink-0"></span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold font-sans-arabic text-[#B8935F]">
                المعيار الإحصائي النشط: {activeProfile.name}
              </span>
              <span className="opacity-60 hidden sm:inline">|</span>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#A2B1AC]">
                معرف البصمة: <span className="underline decoration-dotted">{activeProfile.hash}</span>
              </span>
              <span className="opacity-60 hidden sm:inline">·</span>
              <span className="text-[11px] text-[#7B8885] dark:text-[#A2B1AC]">
                عدد فئات الحروف: <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{letterStats.letters.length}</span>
              </span>
            </div>
          </div>
          <div className="text-[11px] font-sans-arabic text-[#8C6B37] dark:text-[#E2C391] bg-black/5 dark:bg-white/5 px-2.5 py-1 rounded-[4px] shrink-0">
            تم تحديث تكرارات ونسب المصفوفة ديناميكياً وفق هذا المعيار
          </div>
        </div>
      )}

      {/* SUB TAB 1: 114x28 HEATMAP */}
      {activeSubTab === 'heatmap' && (
        <div className="space-y-3 w-full max-w-full min-w-0">
          
          {/* Heatmap Controls & Legend Container */}
          <div className={`rounded-[8px] p-3 space-y-3 border transition-colors w-full max-w-full min-w-0 ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs' : 'bg-[#172322] border-[#33433F]'
          }`}>
            
            {/* Tier 1: Interactive Filter & Order Controls */}
            <div className="flex flex-wrap items-center gap-2.5 w-full min-w-0">
              
              {/* Revelation Filter */}
              <div className="flex items-center gap-1 shrink-0">
                <span className={`text-[10px] uppercase font-mono font-bold ${isLight ? 'text-[#53605E]' : 'text-emerald-400'}`}>النزول:</span>
                <div className="inline-flex rounded-[6px] p-0.5 bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
                  {[
                    { id: 'all', label: 'الكل (114)' },
                    { id: 'Meccan', label: 'مكية (86)' },
                    { id: 'Medinan', label: 'مدنية (28)' }
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setHeatmapFilter(f.id as any)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all cursor-pointer ${
                        heatmapFilter === f.id
                          ? (isLight ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs font-bold' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold')
                          : (isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-ink-400 hover:text-ink-200')
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Alphabet Sort Order for Heatmap Columns */}
              <div className="flex items-center gap-1.5 min-w-0 max-w-full">
                <span className={`text-[10px] font-mono font-bold shrink-0 ${isLight ? 'text-[#53605E]' : 'text-ink-400'}`}>ترتيب الحروف:</span>
                <select
                  value={alphabetSortOrder}
                  onChange={(e) => setAlphabetSortOrder(e.target.value as AlphabetSortOrder)}
                  className={`rounded-[6px] px-2 py-1 text-[11px] font-mono font-bold border transition-colors focus:outline-none focus:border-[#1A5C5C] cursor-pointer max-w-full truncate ${
                    isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                  }`}
                  title="تغيير نمط ترتيب الأعمدة الأبجدية في الخريطة الحرارية والمختبر"
                >
                  <option value="hijai">الترتيب الهجائي القياسي (أ، ب، ت، ث...)</option>
                  <option value="abjadi">الترتيب الأبجدي المشرقي (أبجد، هوز، حطي...)</option>
                  <option value="abjadi_maghrebi">الترتيب الأبجدي المغربي (أبجد، هوز... صعفض)</option>
                  <option value="noorani_frequency">الحروف النورانية ثم بقية الحروف (حسب التكرار القرآني)</option>
                  <option value="frequency_desc">الأكثر شيوعاً في القرآن (تنازلياً)</option>
                  <option value="frequency_asc">الأقل شيوعاً في القرآن (تصاعدياً)</option>
                  <option value="phonetic">الترتيب الصوتي للمخارج (الخليل بن أحمد)</option>
                </select>
              </div>

              {/* Metric Type Selector: Raw Count vs Percentage */}
              <div className="flex items-center gap-1 shrink-0">
                <span className={`text-[10px] uppercase font-mono font-bold ${isLight ? 'text-[#8C6B37]' : 'text-amber-400'}`}>عرض الأرقام:</span>
                <div className="inline-flex rounded-[6px] p-0.5 bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
                  <button
                    type="button"
                    onClick={() => setHeatmapMetric('count')}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all cursor-pointer ${
                      heatmapMetric === 'count'
                        ? (isLight ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs font-bold' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold')
                        : (isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-ink-400 hover:text-ink-200')
                    }`}
                    title="عرض التعداد الحقيقي الخام للحروف في كل سورة"
                  >
                    <span className="hidden sm:inline">التعداد الحقيقي</span>
                    <span className="sm:hidden">تعداد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeatmapMetric('percentage')}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all cursor-pointer ${
                      heatmapMetric === 'percentage'
                        ? (isLight ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs font-bold' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold')
                        : (isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-ink-400 hover:text-ink-200')
                    }`}
                    title="عرض النسبة المئوية للحرف (%) من إجمالي حروف السورة"
                  >
                    <span>النسبة (%)</span>
                  </button>
                </div>
              </div>

              {/* Active Sort Letter Badge */}
              {heatmapSortLetter && (
                <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-xs font-mono border shrink-0 ${
                  isLight 
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium' 
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}>
                  <span>فرز بحرف: <strong className="font-heading text-sm">{heatmapSortLetter}</strong> ({heatmapMetric === 'count' ? 'تعداد' : 'نسبة'})</span>
                  <button 
                    onClick={() => setHeatmapSortLetter(null)}
                    className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer font-bold text-xs"
                    title="إلغاء فرز الحرف"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Tier 2: Heatmap Legend & Interactive Guide */}
            <div className={`flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t ${
              isLight ? 'border-ink-200/80' : 'border-ink-800/80'
            }`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`text-[10px] uppercase font-mono font-bold shrink-0 ${isLight ? 'text-ink-700' : 'text-emerald-400'}`}>
                  تدرج الكثافة:
                </span>
                <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                  {getHeatmapStops(isLight).map((stop) => (
                    <span
                      key={stop.level}
                      className={`px-1.5 py-0.5 rounded-[4px] border ${stop.className}`}
                    >
                      {stop.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="text-[11px] text-ink-500 dark:text-ink-400 font-sans-arabic flex items-center gap-1">
                <span>💡 انقر على رمز أي حرف لفرز السور، وانقر على اسم السورة لعرض بطاقتها.</span>
              </div>
            </div>

          </div>

          {/* Interactive Heatmap Matrix Grid */}
          <div className={`rounded-[8px] overflow-hidden shadow-xs border transition-colors w-full max-w-full min-w-0 ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
          }`}>
            <div 
              className="w-full max-w-full overflow-x-auto overflow-y-auto max-h-[660px] overscroll-contain select-none"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              <table className="w-full text-center border-collapse" style={{ minWidth: '1060px' }}>
                
                {/* Header Row: 28 Letters */}
                <thead className={`sticky top-0 z-20 border-b shadow transition-colors ${
                  isLight ? 'bg-[#FAF8F2] text-ink-800 border-ink-200' : 'bg-[#101817] text-emerald-400 border-ink-800'
                }`}>
                  <tr>
                    <th className={`p-2 text-right sticky right-0 z-30 min-w-[140px] border-l text-[11px] font-mono font-bold transition-colors shadow-[2px_0_4px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_4px_rgba(0,0,0,0.3)] ${
                      isLight ? 'bg-[#FAF8F2] text-ink-800 border-ink-200' : 'bg-[#101817] text-emerald-400 border-ink-800'
                    }`}>
                      السورة ({heatmapSurahs.length})
                    </th>
                    {sortedLetters.map((letter) => (
                      <th 
                        key={letter}
                        onClick={() => setHeatmapSortLetter(heatmapSortLetter === letter ? null : letter)}
                        className={`p-1.5 min-w-[34px] font-heading font-bold text-sm cursor-pointer transition-all ${
                          heatmapSortLetter === letter 
                            ? (isLight ? 'bg-emerald-200 text-emerald-900 border-b-2 border-emerald-600' : 'bg-emerald-500/30 text-emerald-200 border-b-2 border-emerald-400') 
                            : (isLight ? 'text-ink-700 hover:bg-ink-200' : 'text-ink-300 hover:bg-emerald-500/20')
                        }`}
                        title={`انقر لترتيب السور حسب ${heatmapMetric === 'count' ? 'تعداد' : 'نسبة'} حرف ${letter}`}
                      >
                        <div>{letter}</div>
                        <div className={`text-[8px] font-mono font-normal ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                          {letterStats.letterNames[letter]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                {/* Body Rows: 114 Surahs */}
                <tbody className={`divide-y text-xs transition-colors ${isLight ? 'divide-[#DED8C9] bg-[#FBF9F2]' : 'divide-[#33433F]/80 bg-[#172322]'}`}>
                  {heatmapSurahs.map((surah) => (
                    <tr 
                      key={surah.number}
                      className={`transition-colors group ${isLight ? 'hover:bg-emerald-50/60' : 'hover:bg-ink-800/40'}`}
                    >
                      {/* Sticky Surah Name */}
                      <td 
                        onClick={() => onSelectSurah(surah)}
                        className={`p-1.5 text-right sticky right-0 z-10 border-l cursor-pointer transition-colors shadow-[2px_0_4px_rgba(0,0,0,0.04)] dark:shadow-[2px_0_4px_rgba(0,0,0,0.25)] ${
                          isLight 
                            ? 'bg-[#FBF9F2] group-hover:bg-[#F1ECE0] border-[#DED8C9]' 
                            : 'bg-[#121C1B] group-hover:bg-[#1A2625] border-ink-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-5 text-[10px] font-mono font-semibold ${isLight ? 'text-[#1A5C5C]' : 'text-emerald-400'}`}>{surah.number}</span>
                            <span className={`font-heading font-bold transition-colors text-sm ${
                              isLight ? 'text-ink-900 group-hover:text-emerald-700' : 'text-ink-200 group-hover:text-emerald-300'
                            }`}>
                              {surah.name}
                            </span>
                          </div>
                          <span className={`text-[9px] px-1 py-0.2 rounded font-mono ${
                            surah.isMeccan 
                              ? (isLight ? 'text-amber-800 bg-amber-50 border border-amber-200 font-medium' : 'text-amber-400 bg-amber-950/40 border border-amber-800/50') 
                              : (isLight ? 'text-teal-800 bg-teal-50 border border-teal-200 font-medium' : 'text-teal-400 bg-teal-950/40 border border-teal-800/50')
                          }`}>
                            {surah.isMeccan ? 'مك' : 'مد'}
                          </span>
                        </div>
                      </td>

                      {/* 28 Letter Cells */}
                      {sortedLetters.map((letter) => {
                        const count = surah.letters.plainCounts[letter] || 0;
                        const pct = surah.letters.plainPercentages[letter] || 0;
                        const colorClass = getCellColor(pct, isLight);

                        const formattedCount = formatStatValue(count, { maxDecimals: 2 });
                        const formattedPct = formatStatValue(pct, { maxDecimals: 2 });

                        return (
                          <td 
                            key={letter}
                            className={`p-1 font-mono text-[10px] border transition-colors ${
                              isLight ? 'border-ink-200' : 'border-ink-800/60'
                            } ${colorClass}`}
                            title={`${surah.name} - حرف ${letter} (${letterStats.letterNames[letter]}): ${formattedCount} مرة (${formattedPct}%)`}
                          >
                            {heatmapMetric === 'count' ? formattedCount : formattedPct}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>

              </table>
            </div>

            {/* Matrix Footer Strip */}
            <div className={`px-3 py-2 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2 border-t transition-colors ${
              isLight ? 'bg-ink-50/80 text-ink-600 border-ink-200' : 'bg-ink-950/40 text-ink-400 border-ink-800'
            }`}>
              <div className="flex items-center gap-3">
                <span>المعروض: <strong>{heatmapSurahs.length}</strong> سورة</span>
                <span>الأعمدة: <strong>{sortedLetters.length}</strong> حرفاً</span>
              </div>
              <span className="text-[10px] text-ink-500 font-sans-arabic">
                اسحب أفقياً لاستعراض كامل الـ {terminalCategoriesCount} {terminalCategoriesCount === 28 ? 'حرفاً' : 'فئة'} • اسحب رأسياً لتصفح السور
              </span>
            </div>
          </div>

        </div>
      )}

      {/* SUB TAB: CLUSTERED BAR CHART COMPARATOR */}
      {activeSubTab === 'comparator' && (
        <LetterComparisonBarChart
          surahs={surahs}
          letterStats={letterStats}
          onSelectSurah={onSelectSurah}
          onOpenInReader={onOpenInReader}
          onExportStateChange={setComparatorExportState}
        />
      )}

      {/* SUB TAB 2: 28 LETTERS ALPHABET DIRECTORY & EXTREMES */}
      {activeSubTab === 'alphabet' && (
        <div className="space-y-4 w-full max-w-full min-w-0">
          
          {/* 1. Macro Summary Strip */}
          {alphabetSummary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Card 1: Alphabet Scope */}
              <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs">
                <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
                  نطاق المعجم القرآني
                </div>
                <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                  {terminalCategoriesCount} {terminalCategoriesCount === 28 ? 'حرفاً هجائياً' : 'فئة إحصائية'}
                </div>
                <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  {alphabetSummary.grandTotalLetters.toLocaleString('en-US')} تكرار بالمصحف
                </div>
              </div>

              {/* Card 2: Omnipresent Letters */}
              <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs">
                <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#2B7470] mb-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  حروف حاضرة في كل السور
                </div>
                <div className="text-base font-bold font-mono text-[#1A5C5C] dark:text-[#2B7470]">
                  {alphabetSummary.presentInAll} {terminalCategoriesCount === 28 ? 'حرفاً' : 'فئة'}
                </div>
                <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  موجودة في الـ 114 سورة دون انقطاع
                </div>
              </div>

              {/* Card 3: Letters with Absences */}
              <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs">
                <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
                  حروف ذات غياب جزئي (0)
                </div>
                <div className="text-base font-bold font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                  {alphabetSummary.hasZeros} {terminalCategoriesCount === 28 ? 'حرفاً' : 'فئة'}
                </div>
                <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  تخلو منها بعض السور القصار
                </div>
              </div>

              {/* Card 4: 60 Ahzab Peak Density */}
              <div 
                style={{ 
                  backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A', 
                  borderColor: isLight ? '#B8935F' : '#C5A16A',
                  color: '#F4F0E7'
                }}
                className="p-3 rounded-[8px] border shadow-xs"
              >
                <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-[#C5A16A]" />
                  الذروة القصوى عبر الأحزاب الستين
                </div>
                <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5">
                  <span className="font-heading font-black text-xl text-[#F4F0E7]">
                    فئة {alphabetSummary.peakPctLetter.name}
                  </span>
                  <span className="font-mono text-sm font-extrabold text-[#C5A16A]">
                    ({alphabetSummary.peakPctLetter.pct}%)
                  </span>
                </div>
                <div className="text-[10px] font-heading text-[#F4F0E7]/90 mt-0.5 truncate" title={`الحزب ${alphabetSummary.peakPctLetter.hizbNumber} (${formatSurahName(alphabetSummary.peakPctLetter.surahName)})`}>
                  الحزب {alphabetSummary.peakPctLetter.hizbNumber} ({formatSurahName(alphabetSummary.peakPctLetter.surahName)})
                </div>
              </div>
            </div>
          )}

          {/* 2. Interactive 7-Stop Graded Spectrum Legend */}
          <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]"></span>
                  مفتاح مقياس التدرج السباعي المعتمد (من 0% إلى &gt;16%)
                </h4>
                <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  يعكس اللون كثافة حضور الحرف وقيمته القصوى؛ انقر على أي فئة لتصفية الحروف التي تبلغ ذروتها فيها:
                </p>
              </div>

              {alphabetTierFilter !== null && (
                <button
                  type="button"
                  onClick={() => setAlphabetTierFilter(null)}
                  className="px-2.5 py-1 rounded-[4px] text-xs font-bold border border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#1A5C5C]/30 dark:text-[#85C4BE] cursor-pointer flex items-center gap-1"
                >
                  <X className="w-3 h-3" />
                  إلغاء تصفية الفئة
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {getHeatmapStops(isLight).map((stop) => {
                const countInTier = alphabetSummary?.tierCounts?.[stop.level] ?? 0;
                const isSelected = alphabetTierFilter === stop.level;
                const descriptions = [
                  'غياب تام (أصفار)',
                  'نادر جداً (< 2%)',
                  'منخفض (2-5%)',
                  'معتدل (5-8%)',
                  'مرتفع (8-12%)',
                  'مرتفع جداً (12-16%)',
                  'الذروة القصوى (> 16%)'
                ];

                return (
                  <button
                    key={stop.level}
                    type="button"
                    onClick={() => setAlphabetTierFilter(isSelected ? null : stop.level)}
                    style={{ 
                      backgroundColor: stop.bg, 
                      color: stop.text, 
                      borderColor: isSelected ? (isLight ? '#0F1419' : '#FFFFFF') : stop.border 
                    }}
                    className={`p-2 rounded-[6px] border text-right transition-all cursor-pointer relative flex flex-col justify-between ${
                      isSelected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-md scale-[1.02]' : 'hover:scale-[1.01] shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full mb-1">
                      <span className="font-mono font-black text-xs">
                        {stop.label}
                      </span>
                      <span 
                        className={`text-[10px] font-mono px-1.5 py-0.2 rounded font-bold border ${
                          stop.level >= 4 
                            ? 'bg-black/20 text-white border-white/20' 
                            : 'bg-black/5 text-inherit border-black/10'
                        }`}
                      >
                        {countInTier} {countInTier === 1 ? 'حرف' : 'حروف'}
                      </span>
                    </div>
                    <div className="text-[10px] font-sans font-medium opacity-90 truncate" title={descriptions[stop.level]}>
                      {descriptions[stop.level]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Visual Extrema Comparative Spectrum Strip (المعلم البصري المقارن للقيم القصوى عبر الأحزاب الستين) */}
          <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
              <div>
                <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#2B7470]" />
                  المعلَم البصري المقارن لذروة الـ {terminalCategoriesCount} {terminalCategoriesCount === 28 ? 'حرفاً' : 'فئة'} (طيف الحضور والتباين عبر الأحزاب الستين)
                </h4>
                <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  مسح استقصائي لكامل المصحف (من الفاتحة إلى الناس)؛ يرصد ذروة كل فئة ورقم حزبها، ومؤشر الحضور (60/60) ومعامل التباين (CV):
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                  معيار الرسم: {alphabetMetric === 'count' ? 'الذروة بالتعداد' : 'الذروة بالنسبة المئوية (%)'}
                </span>

                <button
                  type="button"
                  onClick={() => setShowAhzabComparison(!showAhzabComparison)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-xs font-bold transition-all border cursor-pointer ${
                    showAhzabComparison
                      ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C]'
                      : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#79A9A0] border-[#DED8C9] dark:border-[#33433F] hover:bg-[#E8F1EF]'
                  }`}
                  title="استعراض ومقارنة الأحزاب الستين وتوزيع الفئات داخل كل حزب"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{showAhzabComparison ? 'العودة لطيف الذروة' : 'مقارنة الأحزاب الستين (60)'}</span>
                </button>

                {alphabetQuickLetter && (
                  <button
                    type="button"
                    onClick={() => setAlphabetQuickLetter(null)}
                    className="flex items-center gap-1 px-2 py-1 rounded-[5px] text-xs font-medium text-[#8C6B37] dark:text-[#E2C391] border border-[#8C6B37]/30 hover:bg-[#8C6B37]/10 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>إلغاء التحديد</span>
                  </button>
                )}
              </div>
            </div>

            {/* View Mode 1: Main Spectrum Columns Track */}
            {!showAhzabComparison ? (
              <>
                <div className="h-44 sm:h-48 pt-4 pb-2 overflow-x-auto border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div className="flex items-end gap-1.5 sm:gap-2 px-8 sm:px-12 h-full min-w-max">
                    {sortedLetters.map((l) => {
                      const stat = dynamicLetterStats[l];
                      const hStat = ahzabLetterStats?.categoryStats[l];
                      if (!stat && !hStat) return null;

                      const catName = hStat?.name || categoryNameMap[l] || stat?.name || l;
                      const totalOccurrences = hStat?.totalOccurrences ?? stat?.totalOccurrences ?? 0;
                      const peakHizb = alphabetMetric === 'count' ? hStat?.peakCountHizb : hStat?.peakPctHizb;
                      const maxVal = alphabetMetric === 'count' 
                        ? (hStat?.peakCountHizb.count ?? stat?.maxCountSurah.count ?? 0)
                        : (hStat?.peakPctHizb.percentage ?? stat?.maxPctSurah.percentage ?? 0);

                      const globalPeak = alphabetMetric === 'count'
                        ? (alphabetSummary?.globalPeakCountHizb || 1095)
                        : (alphabetSummary?.globalPeakPctHizb || 25);

                      const heightPct = Math.max(18, Math.min(100, Math.round((maxVal / (globalPeak || 1)) * 100)));

                      const stop = alphabetMetric === 'count'
                        ? getHeatmapColorByRatio(globalPeak > 0 ? maxVal / globalPeak : 0, isLight)
                        : getHeatmapColorByPercentage(maxVal, isLight);

                      const isSelected = alphabetQuickLetter === l;
                      const formattedMaxVal = formatStatValue(maxVal, { maxDecimals: 2 });
                      const peakHizbNumber = peakHizb?.hizbNumber ?? 1;
                      const peakSurahName = peakHizb?.definition.surahName ?? stat?.maxCountSurah.name ?? '';

                      const tooltipText = `فئة «${catName}» (${l}):\n` +
                        `• إجمالي تكرار الفئة في المصحف كاملاً: ${formatStatValue(totalOccurrences)} وحدة\n` +
                        `• الذروة في الحزب ${peakHizbNumber} (${formatSurahName(peakSurahName)}) بقيمة ${formattedMaxVal}${alphabetMetric === 'count' ? ' مرة' : '%'}\n` +
                        `• الحضور: ${hStat?.presenceCount ?? 60}/60 حزباً (${hStat?.presencePct ?? 100}%)\n` +
                        `• معامل التباين: CV=${hStat?.cvCount ?? 0} (انحراف معياري: ±${hStat?.stdDevCount ?? 0})\n` +
                        `• المدى التكراري بين الأحزاب: ${hStat?.rangeCount ?? 0}\n` +
                        `• المستوى الحراري: ${stop.level} (${stop.label})`;

                      return (
                        <div
                          key={l}
                          onClick={() => setAlphabetQuickLetter(isSelected ? null : l)}
                          className="flex-1 min-w-[42px] sm:min-w-[48px] max-w-[56px] h-full flex flex-col justify-end items-center cursor-pointer group relative"
                          title={tooltipText}
                        >
                          {/* 1. Header Zone for Numbers with stable, protected vertical and horizontal space */}
                          <div className="h-11 w-full flex flex-col items-center justify-end mb-1.5 z-20 pointer-events-none">
                            {/* Large, prominent Total Quran Occurrences at the top position (موضع 1,011) */}
                            <div className="flex items-center justify-center w-full px-0.5">
                              <span 
                                className={`font-mono transition-all whitespace-nowrap select-none px-2.5 py-0.5 rounded-[5px] ${
                                  isSelected
                                    ? 'text-sm font-black text-[#0F1419] dark:text-[#F4F0E7] bg-[#F4EEDC] dark:bg-[#1E2E2B] shadow-sm border border-[#1A5C5C]/40 dark:border-[#C5A16A]/50 opacity-100 z-30'
                                    : 'text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] opacity-0 group-hover:opacity-100 bg-[#FBF9F2]/95 dark:bg-[#172322]/95 border border-[#DED8C9]/60 dark:border-[#33433F]/60'
                                }`}
                                style={{ direction: 'ltr', unicodeBidi: 'isolate' }}
                                title={`إجمالي تكرار فئة «${catName}» في القرآن الكريم كاملاً: ${formatStatValue(totalOccurrences)} مرة`}
                              >
                                {formatStatValue(totalOccurrences)}
                              </span>
                            </div>

                            {/* 2. Small Hizb peak badge directly above the bar */}
                            <span className="text-[9px] font-mono font-bold opacity-75 group-hover:opacity-100 text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                              ح{peakHizbNumber}
                            </span>
                          </div>

                          {/* 3. Bar Frame Container: takes remaining height so the bar NEVER pushes the top numbers */}
                          <div className="w-full flex-1 flex items-end justify-center min-h-[40px]">
                            <div
                              style={{
                                height: `${heightPct}%`,
                                backgroundColor: stop.bg,
                                borderColor: isSelected ? (isLight ? '#0F1419' : '#FFFFFF') : stop.border
                              }}
                              className={`w-full rounded-t-[4px] border transition-all flex items-end justify-center pb-1 ${
                                isSelected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] z-10' : 'hover:opacity-95'
                              }`}
                            >
                              <span
                                style={{ color: stop.text }}
                                className="text-[10px] font-mono font-black hidden sm:inline"
                              >
                                {stop.level}
                              </span>
                            </div>
                          </div>

                          {/* 4. Bottom Letter Label */}
                          <span className={`font-heading font-bold text-xs mt-1 transition-colors ${
                            isSelected
                              ? 'text-[#1A5C5C] dark:text-[#C5A16A] font-black'
                              : 'text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C]'
                          }`}>
                            {l}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Category Comprehensive 60-Ahzab Inspector */}
                {alphabetQuickLetter && ahzabLetterStats?.categoryStats[alphabetQuickLetter] && (() => {
                  const selectedHStat = ahzabLetterStats.categoryStats[alphabetQuickLetter];
                  const selPeakHizb = alphabetMetric === 'count' ? selectedHStat.peakCountHizb : selectedHStat.peakPctHizb;
                  const selMinHizb = alphabetMetric === 'count' ? selectedHStat.minCountHizb : selectedHStat.minPctHizb;
                  const globalLetterTotal = selectedHStat.totalOccurrences;
                  const globalLetterPct = selectedHStat.percentageOfQuran;

                  return (
                    <div className="p-3 rounded-[6px] border border-[#1A5C5C]/30 dark:border-[#2B7470]/40 bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2.5">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-[4px] bg-[#1A5C5C] text-white flex items-center justify-center font-heading font-black text-lg">
                            {alphabetQuickLetter}
                          </span>
                          <div>
                            <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                              فئة: {selectedHStat.name} ({alphabetQuickLetter})
                            </div>
                            <div className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                              إجمالي القرآن: {formatStatValue(globalLetterTotal)} وحدة ({globalLetterPct}%)
                            </div>
                          </div>
                        </div>

                        <div className="text-left text-xs font-mono font-medium text-[#1A5C5C] dark:text-[#79A9A0]">
                          المعيار النشط: {activeProfile.name} ({terminalCategoriesCount} فئة)
                        </div>
                      </div>

                      {/* 4 Statistical Extrema & Dispersion Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {/* 1. Peak Hizb */}
                        <div className="p-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322]">
                          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-0.5 flex items-center justify-between">
                            <span>ذروة الحزب (الأعلى)</span>
                            <span className="font-mono">حزب {selPeakHizb.hizbNumber}</span>
                          </div>
                          <div className="text-sm font-black font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                            {formatSurahName(selPeakHizb.definition.surahName)}
                          </div>
                          <div className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
                            {formatStatValue(selPeakHizb.count)} مرة ({selPeakHizb.percentage}%)
                          </div>
                          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate" title={selPeakHizb.definition.firstWords}>
                            مطلع: «{selPeakHizb.definition.firstWords}»
                          </div>
                        </div>

                        {/* 2. Min Non-Zero Hizb */}
                        <div className="p-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322]">
                          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#E2C391] mb-0.5 flex items-center justify-between">
                            <span>أدنى حزب (غير صفري)</span>
                            <span className="font-mono">حزب {selMinHizb.hizbNumber}</span>
                          </div>
                          <div className="text-sm font-black font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                            {formatSurahName(selMinHizb.definition.surahName)}
                          </div>
                          <div className="text-xs font-mono font-bold text-[#8C6B37] dark:text-[#E2C391] mt-0.5">
                            {formatStatValue(selMinHizb.count)} مرة ({selMinHizb.percentage}%)
                          </div>
                          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate" title={selMinHizb.definition.firstWords}>
                            مطلع: «{selMinHizb.definition.firstWords}»
                          </div>
                        </div>

                        {/* 3. Presence in 60 Ahzab */}
                        <div className="p-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322]">
                          <div className="text-[10px] font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                            الحضور عبر الأحزاب الستين
                          </div>
                          <div className="text-base font-black font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                            {selectedHStat.presenceCount} / 60 <span className="text-xs font-normal text-[#53605E] dark:text-[#B7C1BC]">({selectedHStat.presencePct}%)</span>
                          </div>
                          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate">
                            {selectedHStat.zeroAhzab.length === 0
                              ? 'حاضر في كافة أجزاء وأحزاب القرآن'
                              : `يغيب عن الأحزاب: [${selectedHStat.zeroAhzab.join('، ')}]`}
                          </div>
                        </div>

                        {/* 4. Variance & Dispersion */}
                        <div className="p-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322]">
                          <div className="text-[10px] font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                            التباين والتشتت الإحصائي
                          </div>
                          <div className="text-xs font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            معامل الاختلاف: CV = {selectedHStat.cvCount}
                          </div>
                          <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                            الانحراف: ±{selectedHStat.stdDevCount} | المتوسط: {selectedHStat.meanCountPerHizb}
                          </div>
                          <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                            المدى التكراري: {selectedHStat.rangeCount} مرة
                          </div>
                        </div>
                      </div>

                      {/* 60 Ahzab Micro-Sparkline Distribution Track */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                          <span>توزيع فئة «{alphabetQuickLetter}» عبر الأحزاب الستين (من الحزب 1 الفاتحة إلى الحزب 60 الأعلى):</span>
                          <span>المتوسط: {selectedHStat.meanCountPerHizb} / حزب</span>
                        </div>

                        <div className="h-14 flex items-end gap-0.5 sm:gap-1 p-1 bg-white dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[4px] overflow-x-auto">
                          {selectedHStat.hizbCounts.map((cnt, hIdx) => {
                            const hNum = hIdx + 1;
                            const hDef = getHizbMetadata(hNum);
                            const hPct = selectedHStat.hizbPercentages[hIdx];
                            const maxHCount = Math.max(1, selectedHStat.peakCountHizb.count);
                            const barHeight = Math.max(8, Math.round((cnt / maxHCount) * 100));

                            return (
                              <div
                                key={hNum}
                                className="flex-1 min-w-[6px] h-full flex flex-col justify-end items-center group/hizb cursor-pointer"
                                title={`الحزب ${hNum} (${formatSurahName(hDef.surahName)}):\n• التكرار: ${cnt} مرة\n• النسبة: ${hPct}%\n• مطلع: «${hDef.firstWords}»`}
                              >
                                <div
                                  style={{
                                    height: `${barHeight}%`,
                                    backgroundColor: cnt === selectedHStat.peakCountHizb.count
                                      ? (isLight ? '#B8935F' : '#C5A16A')
                                      : (cnt > 0 ? (isLight ? '#1A5C5C' : '#2B7470') : (isLight ? '#E2DDD2' : '#263433'))
                                  }}
                                  className="w-full rounded-t-[1px] transition-all group-hover/hizb:scale-110"
                                />
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex justify-between text-[9px] font-mono text-[#7B8885] dark:text-[#A2B1AC] px-1">
                          <span>الحزب 1 (الفاتحة)</span>
                          <span>الحزب 15 (الأنعام)</span>
                          <span>الحزب 30 (الإسراء)</span>
                          <span>الحزب 45 (يس)</span>
                          <span>الحزب 60 (الأعلى)</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </>
            ) : (
              /* View Mode 2: Full 60 Ahzab Comparative Explorer */
              <div className="p-3 rounded-[6px] border border-[#1A5C5C]/30 bg-[#F7F4EA] dark:bg-[#121C1B] space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedHizbIndex(Math.max(1, selectedHizbIndex - 1))}
                      disabled={selectedHizbIndex <= 1}
                      className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322] disabled:opacity-40 cursor-pointer"
                      title="الحزب السابق"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                        استعراض الحزب:
                      </span>
                      <select
                        value={selectedHizbIndex}
                        onChange={(e) => setSelectedHizbIndex(Number(e.target.value))}
                        className="text-xs font-bold font-mono px-2 py-1 rounded border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7]"
                      >
                        {Array.from({ length: 60 }, (_, idx) => {
                          const h = idx + 1;
                          const def = getHizbMetadata(h);
                          return (
                            <option key={h} value={h}>
                              الحزب {h} (الجزء {def.juz}) — {def.surahName}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedHizbIndex(Math.min(60, selectedHizbIndex + 1))}
                      disabled={selectedHizbIndex >= 60}
                      className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#172322] disabled:opacity-40 cursor-pointer"
                      title="الحزب التالي"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>

                  {ahzabLetterStats && ahzabLetterStats.ahzab[selectedHizbIndex - 1] && (
                    <div className="text-xs font-mono text-[#53605E] dark:text-[#B7C1BC]">
                      إجمالي وحدات الحزب {selectedHizbIndex}: <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{formatStatValue(ahzabLetterStats.ahzab[selectedHizbIndex - 1].totalUnits)}</span> وحدة
                    </div>
                  )}
                </div>

                {/* Selected Hizb Breakdown */}
                {ahzabLetterStats && ahzabLetterStats.ahzab[selectedHizbIndex - 1] && (() => {
                  const hizbData = ahzabLetterStats.ahzab[selectedHizbIndex - 1];
                  const sortedCatsInHizb = [...sortedLetters].sort((a, b) => {
                    const cA = hizbData.categoryCounts[a] || 0;
                    const cB = hizbData.categoryCounts[b] || 0;
                    return cB - cA;
                  });

                  return (
                    <div className="space-y-2">
                      <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
                        <span>مطلع الحزب: «{hizbData.definition.firstWords}»</span>
                        <span>السور في هذا الحزب: {hizbData.surahNumbers.map(n => `سورة ${n}`).join('، ')}</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 lg:grid-cols-9 gap-1.5 pt-1">
                        {sortedCatsInHizb.map((sym) => {
                          const cnt = hizbData.categoryCounts[sym] || 0;
                          const pct = hizbData.categoryPercentages[sym] || 0;
                          const catName = categoryNameMap[sym] || sym;
                          const stop = getHeatmapColorByPercentage(pct, isLight);

                          return (
                            <div
                              key={sym}
                              className="p-1.5 rounded-[4px] border text-center flex flex-col justify-between"
                              style={{
                                backgroundColor: stop.bg,
                                borderColor: stop.border,
                                color: stop.text
                              }}
                              title={`فئة «${catName}» (${sym}):\n• التكرار في الحزب ${selectedHizbIndex}: ${cnt} مرة\n• النسبة في الحزب: ${pct}%`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-heading font-black text-sm">
                                  {sym}
                                </span>
                                <span className="text-[9px] font-mono font-bold opacity-80">
                                  م{stop.level}
                                </span>
                              </div>
                              <div className="font-mono font-bold text-[11px] mt-0.5">
                                {formatStatValue(cnt)}
                              </div>
                              <div className="text-[9px] font-mono opacity-90">
                                {pct}%
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* 4. Controls & Filter Bar */}
          <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              
              {/* Search & Presence Filter Chips */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                {/* Search input */}
                <div className="flex flex-col gap-1 w-full sm:w-64">
                  <div className="relative w-full">
                    <Search className={`w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#1A5C5C]' : 'text-[#2B7470]'}`} />
                    <input
                      type="text"
                      value={alphabetSearch}
                      onChange={(e) => setAlphabetSearch(e.target.value)}
                      placeholder="ابحث بالحرف أو اسمه (ن، نون)..."
                      className={`w-full rounded-[6px] pr-8 pl-7 py-1.5 text-xs font-sans outline-none transition-colors border ${
                        isLight 
                          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]' 
                          : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder-[#7D8C87] focus:border-[#2B7470]'
                      }`}
                    />
                    {alphabetSearch && (
                      <button
                        type="button"
                        onClick={() => setAlphabetSearch('')}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                        title="مسح البحث"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {alphabetSearch.trim() && parseSearchQuery(alphabetSearch).kind === 'invalid' && (
                    <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                      {parseSearchQuery(alphabetSearch).error}
                    </p>
                  )}
                </div>

                {/* Presence Segmented Chips */}
                <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <button
                    type="button"
                    onClick={() => setAlphabetPresenceFilter('all')}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-all cursor-pointer ${
                      alphabetPresenceFilter === 'all'
                        ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    الكل ({terminalCategoriesCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlphabetPresenceFilter('present')}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-all cursor-pointer ${
                      alphabetPresenceFilter === 'present'
                        ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title="عرض الحروف الحاضرة في جميع سور القرآن الـ 114"
                  >
                    حاضرة بالكل ({alphabetSummary?.presentInAll ?? 17})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlphabetPresenceFilter('absent')}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-all cursor-pointer ${
                      alphabetPresenceFilter === 'absent'
                        ? 'bg-[#8C6B37] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title="عرض الحروف التي تخلو منها بعض السور القصار"
                  >
                    تغيب عن سور ({alphabetSummary?.hasZeros ?? 11})
                  </button>
                </div>
              </div>

              {/* View Mode & Metric Toggles */}
              <div className="flex flex-wrap items-center gap-2">
                
                {/* Metric Switcher: Real Count vs Percentage */}
                <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <button
                    type="button"
                    onClick={() => setAlphabetMetric('count')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs transition-all cursor-pointer ${
                      alphabetMetric === 'count'
                        ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title="عرض وترتيب السور بحسب التعداد الحقيقي (مرات الظهور الفعلية)"
                  >
                    <Hash className="w-3.5 h-3.5" />
                    <span>التعداد الخام</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlphabetMetric('percentage')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs transition-all cursor-pointer ${
                      alphabetMetric === 'percentage'
                        ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title="عرض وترتيب السور بحسب النسبة المئوية من حروف السورة"
                  >
                    <Percent className="w-3.5 h-3.5" />
                    <span>النسبة المئوية (%)</span>
                  </button>
                </div>

                {/* View Mode Switcher: Cards vs Table */}
                <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <button
                    type="button"
                    onClick={() => setAlphabetViewMode('cards')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs transition-all cursor-pointer ${
                      alphabetViewMode === 'cards'
                        ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title="عرض شبكة البطاقات التحليلية"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>البطاقات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlphabetViewMode('table')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs transition-all cursor-pointer ${
                      alphabetViewMode === 'table'
                        ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                    title="عرض جدول المقارنة الشامل"
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>الجدول</span>
                  </button>
                </div>

              </div>

            </div>

            {/* Sub-row: Alphabet Sort Order */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#53605E] dark:text-[#B7C1BC] whitespace-nowrap">
                  ترتيب الحروف المعروضة:
                </span>
                <select
                  value={alphabetSortOrder}
                  onChange={(e) => setAlphabetSortOrder(e.target.value as AlphabetSortOrder)}
                  className={`rounded-[6px] px-2.5 py-1 text-xs font-semibold border outline-none cursor-pointer transition-colors ${
                    isLight 
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
                  }`}
                >
                  <option value="hijai">الترتيب الهجائي القياسي (أ، ب، ت، ث...)</option>
                  <option value="abjadi">الترتيب الأبجدي المشرقي (أبجد، هوز، حطي...)</option>
                  <option value="abjadi_maghrebi">الترتيب الأبجدي المغربي (أبجد، هوز... صعفض)</option>
                  <option value="noorani_frequency">الحروف النورانية ثم بقية الحروف (حسب التكرار القرآني)</option>
                  <option value="frequency_desc">الأكثر شيوعاً في القرآن (تنازلياً)</option>
                  <option value="frequency_asc">الأقل شيوعاً في القرآن (تصاعدياً)</option>
                  <option value="phonetic">الترتيب الصوتي للمخارج (الخليل بن أحمد)</option>
                </select>
              </div>

              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                عدد الحروف المطابقة حالياً: <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">{filteredAlphabetLetters.length}</strong> من أصل {terminalCategoriesCount}
              </div>
            </div>
          </div>

          {/* 5. Quick Letter Ribbon */}
          <div className="p-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-bold whitespace-nowrap text-[#53605E] dark:text-[#B7C1BC] ml-1">
              تصفية سريعة:
            </span>
            <button
              type="button"
              onClick={() => setAlphabetQuickLetter(null)}
              className={`px-2 py-1 rounded-[6px] text-xs font-medium shrink-0 border transition-colors cursor-pointer ${
                alphabetQuickLetter === null
                  ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C] font-bold'
                  : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
              }`}
            >
              الكل
            </button>
            {sortedLetters.map((l) => {
              const stat = dynamicLetterStats[l];
              const isSelected = alphabetQuickLetter === l;
              
              // Color stop based on max percentage
              const stop = stat ? (alphabetMetric === 'count'
                ? getHeatmapColorByRatio(stat.maxCountSurah.count / 4011, isLight)
                : getHeatmapColorByPercentage(stat.maxPctSurah.percentage, isLight)) : null;

              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => setAlphabetQuickLetter(isSelected ? null : l)}
                  style={stop && !isSelected ? { borderBottomColor: stop.bg, borderBottomWidth: '3px' } : undefined}
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-[6px] font-heading font-bold text-base flex items-center justify-center transition-all shrink-0 active:scale-95 cursor-pointer border ${
                    isSelected
                      ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C] shadow-xs'
                      : isLight
                        ? 'bg-[#F7F4EA] hover:bg-[#E8F1EF] text-[#0F1419] border-[#DED8C9]'
                        : 'bg-[#121C1B] hover:bg-[#1A5C5C]/20 text-[#F4F0E7] border-[#33433F]'
                  }`}
                  title={`تصفية حرف «${l}» (مستوى ذروته: ${stop?.level ?? '-'})`}
                >
                  {l}
                </button>
              );
            })}
          </div>

          {/* 6. Main Presentation: Cards View OR Table View */}
          {alphabetViewMode === 'cards' ? (
            /* Cards View */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {sortedLetters
                .filter(l => {
                  const name = letterStats.letterNames[l] || l;
                  const trimmedSearch = alphabetSearch.trim();
                  const matchesSearch = !trimmedSearch || (
                    parseSearchQuery(alphabetSearch).kind !== 'invalid' &&
                    (getSharedSearchEngine().isTextMatch(l, alphabetSearch, { mode: 'orthographic', dotlessSearch: false }) || getSharedSearchEngine().isTextMatch(name, alphabetSearch, { mode: 'orthographic', dotlessSearch: false }))
                  );
                  if (!matchesSearch) return false;
                  if (alphabetQuickLetter && l !== alphabetQuickLetter) return false;

                  const stat = dynamicLetterStats[l];
                  if (!stat) return false;

                  if (alphabetPresenceFilter === 'present' && stat.surahsWithZero.length > 0) return false;
                  if (alphabetPresenceFilter === 'absent' && stat.surahsWithZero.length === 0) return false;

                  if (alphabetTierFilter !== null) {
                    if (alphabetTierFilter === 0) {
                      if (stat.surahsWithZero.length === 0) return false;
                    } else {
                      const stop = alphabetMetric === 'count'
                        ? getHeatmapColorByRatio(stat.maxCountSurah.count / 4011, isLight)
                        : getHeatmapColorByPercentage(stat.maxPctSurah.percentage, isLight);
                      if (stop.level !== alphabetTierFilter) return false;
                    }
                  }

                  return true;
                })
                .map((letter) => {
                  const stat = dynamicLetterStats[letter];
                  if (!stat) return null;

                  const hasZeros = stat.surahsWithZero.length > 0;
                  const maxSurahName = alphabetMetric === 'count' ? stat.maxCountSurah.name : stat.maxPctSurah.name;
                  const minSurahName = alphabetMetric === 'count' ? stat.minCountSurah.name : stat.minPctSurah.name;
                  const minTiedCount = alphabetMetric === 'count' ? stat.minCountSurah.tiedCount : stat.minPctSurah.tiedCount;
                  
                  // Heatmap stops: dynamic and tied directly to the values
                  const maxStop = alphabetMetric === 'count'
                    ? getHeatmapColorByRatio(stat.maxCountSurah.count / 4011, isLight)
                    : getHeatmapColorByPercentage(stat.maxPctSurah.percentage, isLight);

                  const minStop = alphabetMetric === 'count'
                    ? getHeatmapColorByRatio(stat.minCountSurah.count / 4011, isLight)
                    : getHeatmapColorByPercentage(stat.minPctSurah.percentage, isLight);

                  // Global letter percentage across Quran
                  const letterGlobalPct = letterStats.globalStats?.[letter]?.percentage !== undefined 
                    ? letterStats.globalStats[letter].percentage 
                    : Number((((stat.totalOccurrences) / (alphabetSummary?.grandTotalLetters || 1)) * 100).toFixed(2));

                  const globalFrequencyStop = getHeatmapColorByPercentage(letterGlobalPct, isLight);

                  return (
                    <div 
                      key={letter}
                      className={`rounded-[8px] border transition-all flex flex-col justify-between ${
                        isLight 
                          ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/60 shadow-xs' 
                          : 'bg-[#172322] border-[#33433F] hover:border-[#2B7470]/70 shadow-md'
                      }`}
                    >
                      {/* Card Header: Letter Glyph, Identity & Rank Action */}
                      <div className="flex items-center justify-between p-3.5 pb-2.5 border-b border-[#DED8C9] dark:border-[#33433F]">
                        <div className="flex items-center gap-2.5">
                          {/* Letter Medallion with global frequency styling */}
                          <div 
                            style={{ 
                              backgroundColor: globalFrequencyStop.bg, 
                              color: globalFrequencyStop.text, 
                              borderColor: globalFrequencyStop.border 
                            }}
                            className="w-10 h-10 rounded-[6px] border flex items-center justify-center font-heading font-bold text-2xl shrink-0 shadow-2xs"
                            title={`تكرار الحرف العام بالمصحف: ${formatStatValue(letterGlobalPct, { maxDecimals: 2, withPercent: true })} (مستوى التكرار: ${globalFrequencyStop.level})`}
                          >
                            {letter}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h3 className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                حرف {stat.name}
                              </h3>
                              <span 
                                style={{ backgroundColor: globalFrequencyStop.bg, color: globalFrequencyStop.text }}
                                className="text-[10px] font-mono px-1.5 py-0.2 rounded-[4px] border font-bold"
                              >
                                {formatStatValue(letterGlobalPct, { maxDecimals: 2, withPercent: true })}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                              {stat.totalOccurrences.toLocaleString('en-US')} تكرار بالمصحف
                            </span>
                          </div>
                        </div>

                        {/* Direct ranking button */}
                        <button
                          type="button"
                          onClick={() => setRankingModalLetter(letter)}
                          className="px-2 py-1 rounded-[6px] text-[10px] font-mono transition-all flex items-center gap-1 active:scale-95 shrink-0 border cursor-pointer border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#E8F1EF] text-[#1A5C5C] dark:text-[#C5A16A] hover:border-[#1A5C5C]/40"
                          title={`استعراض ترتيب الـ 114 سورة بحرف «${letter}»`}
                        >
                          <ListOrdered className="w-3 h-3 text-[#1A5C5C] dark:text-[#2B7470]" />
                          <span>ترتيب السور</span>
                        </button>
                      </div>

                      {/* Card Body: Extremes Comparison & Zero-occurrence Status */}
                      <div className="p-3.5 space-y-3">
                        
                        {/* Extremes: Max & Min with FULL Chromatic Data Encoding */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          
                          {/* Highest Surah Box: Chromatically Styled with maxStop */}
                          <div 
                            style={{ 
                              backgroundColor: maxStop.bg, 
                              color: maxStop.text, 
                              borderColor: maxStop.border 
                            }}
                            className="p-2.5 rounded-[6px] border flex flex-col justify-between shadow-2xs"
                          >
                            <div>
                              <div className="flex items-center justify-between text-[10px] font-bold opacity-90 mb-1">
                                <span className="flex items-center gap-1 font-sans">
                                  <TrendingUp className="w-3 h-3" />
                                  الأعلى {alphabetMetric === 'count' ? 'تعداداً' : 'نسبةً'}
                                </span>
                                <span 
                                  className={`text-[9px] font-mono px-1 py-0.2 rounded font-bold border ${
                                    maxStop.level >= 4 ? 'bg-black/20 border-white/20' : 'bg-black/5 border-black/10'
                                  }`}
                                >
                                  {maxStop.label}
                                </span>
                              </div>
                              <div className="font-heading font-black text-sm truncate" title={maxSurahName}>
                                {formatSurahName(maxSurahName)}
                              </div>
                            </div>
                            <div className="mt-2 pt-1.5 border-t border-current/20">
                              <div className="font-mono font-black text-sm">
                                {alphabetMetric === 'count' 
                                  ? `${formatStatValue(stat.maxCountSurah.count, { maxDecimals: 2 })} مرة`
                                  : formatStatValue(stat.maxPctSurah.percentage, { maxDecimals: 2, withPercent: true })}
                              </div>
                              <div className="text-[10px] font-mono opacity-85">
                                {alphabetMetric === 'count' 
                                  ? `(${formatStatValue(stat.maxCountSurah.percentage, { maxDecimals: 2, withPercent: true })} من حروفها)`
                                  : `(${formatStatValue(stat.maxPctSurah.count, { maxDecimals: 2 })} مرة)`}
                              </div>
                            </div>
                          </div>

                          {/* Lowest Surah (Non-Zero) Box: Softly Tinted with minStop */}
                          <div 
                            style={{ 
                              backgroundColor: isLight ? minStop.bg : '#152827', 
                              borderColor: minStop.border 
                            }}
                            className="p-2.5 rounded-[6px] border flex flex-col justify-between text-[#0F1419] dark:text-[#F4F0E7]"
                          >
                            <div>
                              <div className="flex items-center justify-between text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
                                <span className="flex items-center gap-1">
                                  <TrendingDown className="w-3 h-3 text-[#53605E] dark:text-[#B7C1BC]" />
                                  الأدنى (&gt; 0)
                                </span>
                                {minTiedCount > 1 && (
                                  <span className="text-[9px] font-mono text-[#53605E] dark:text-[#B7C1BC]" title={`يوجد ${minTiedCount} سور تشترك في نفس هذه القيمة الدنيا`}>
                                    +{minTiedCount - 1} متعادلة
                                  </span>
                                )}
                              </div>
                              <div className="font-heading font-bold text-xs truncate" title={minSurahName}>
                                {formatSurahName(minSurahName)}
                              </div>
                            </div>
                            <div className="mt-2 pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                              <div className="font-mono font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                                {alphabetMetric === 'count' 
                                  ? `${formatStatValue(stat.minCountSurah.count, { maxDecimals: 2 })} مرة`
                                  : formatStatValue(stat.minPctSurah.percentage, { maxDecimals: 2, withPercent: true })}
                              </div>
                              <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                                {alphabetMetric === 'count' 
                                  ? `(${formatStatValue(stat.minCountSurah.percentage, { maxDecimals: 2, withPercent: true })})`
                                  : `(${formatStatValue(stat.minPctSurah.count, { maxDecimals: 2 })} مرة)`}
                              </div>
                            </div>
                          </div>

                        </div>

                        {/* Spectrum Progress Track Gauge */}
                        <div className="pt-1">
                          <div className="flex items-center justify-between text-[9px] font-mono text-[#53605E] dark:text-[#B7C1BC] mb-1">
                            <span>المدى النسبي: {formatStatValue(stat.minPctSurah.percentage, { maxDecimals: 2, withPercent: true })}</span>
                            <span className="font-bold text-[#1A5C5C] dark:text-[#85C4BE]">الذروة: {formatStatValue(stat.maxPctSurah.percentage, { maxDecimals: 2, withPercent: true })}</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#EAE5D8] dark:bg-[#121C1B] overflow-hidden flex">
                            <div
                              style={{ 
                                width: `${Math.min(100, Math.max(0, stat.maxPctSurah.percentage))}%`,
                                backgroundColor: maxStop.bg 
                              }}
                              className="h-full rounded-full transition-all"
                            />
                          </div>
                        </div>

                        {/* Zero Presence Status (السور الخالية من الحرف) */}
                        <div className="pt-2 border-t border-[#DED8C9] dark:border-[#33433F] text-[11px]">
                          {hasZeros ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[#53605E] dark:text-[#B7C1BC]">
                                <span className="font-medium text-[10px]">
                                  السور الخالية من الحرف (0٪):
                                </span>
                                <span className="font-mono font-bold text-[10px] text-[#8C6B37] dark:text-[#C5A16A]">
                                  {stat.surahsWithZero.length} سورة
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto pr-0.5 scrollbar-thin">
                                {stat.surahsWithZero.map(s => (
                                  <span 
                                    key={s.number}
                                    style={{ 
                                      backgroundColor: isLight ? '#F7F4EA' : '#131F1E',
                                      borderColor: isLight ? '#DED8C9' : '#1E2E2C' 
                                    }}
                                    className="text-[9px] px-1.5 py-0.5 rounded-[3px] font-heading border text-[#53605E] dark:text-[#B7C1BC]"
                                    title={`${s.name} (${s.number}): خالية تماماً من حرف «${letter}»`}
                                  >
                                    {s.name}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[11px] text-[#1A5C5C] dark:text-[#2B7470] font-medium py-1">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>حاضر في كافة سور القرآن (114 سورة)</span>
                            </div>
                          )}
                        </div>

                      </div>

                      {/* Card Footer: Comprehensive 114 Ranking Trigger */}
                      <div className="p-3.5 pt-0">
                        <button
                          type="button"
                          onClick={() => setRankingModalLetter(letter)}
                          className="w-full py-1.5 px-3 rounded-[6px] text-xs font-mono transition-all flex items-center justify-center gap-1.5 active:scale-98 border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#E8F1EF] text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#85C4BE] cursor-pointer"
                        >
                          <ListOrdered className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#2B7470]" />
                          <span>ترتيب وتحليل الـ 114 سورة كاملة</span>
                          <ChevronLeft className="w-3 h-3 text-[#53605E] dark:text-[#B7C1BC]" />
                        </button>
                      </div>

                    </div>
                  );
                })}
            </div>
          ) : (
            /* Table View with Rich Chromatic Encoding */
            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse min-w-[850px] text-xs">
                  <thead>
                    <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-bold">
                      <th className="px-3 py-2.5 text-center w-12">#</th>
                      <th className="px-3 py-2.5">الحرف واسمه</th>
                      <th className="px-3 py-2.5 text-center">تكرار المصحف</th>
                      <th className="px-3 py-2.5 text-center">حصة المصحف</th>
                      <th className="px-3 py-2.5 text-center">
                        السورة الأعلى ({alphabetMetric === 'count' ? 'تعداداً' : 'نسبةً'})
                      </th>
                      <th className="px-3 py-2.5 text-center">
                        السورة الأدنى (&gt; 0)
                      </th>
                      <th className="px-3 py-2.5 text-center">السور الخالية (0)</th>
                      <th className="px-3 py-2.5 text-center w-28">التحليل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED8C9] dark:divide-[#33433F] font-mono">
                    {filteredAlphabetLetters.map((letter, idx) => {
                        const stat = dynamicLetterStats[letter];
                        if (!stat) return null;

                        const hasZeros = stat.surahsWithZero.length > 0;
                        const maxSurahName = alphabetMetric === 'count' ? stat.maxCountSurah.name : stat.maxPctSurah.name;
                        const minSurahName = alphabetMetric === 'count' ? stat.minCountSurah.name : stat.minPctSurah.name;
                        const minTiedCount = alphabetMetric === 'count' ? stat.minCountSurah.tiedCount : stat.minPctSurah.tiedCount;
                        
                        // Exact Heatmap Stops for Table Cells
                        const maxStop = alphabetMetric === 'count'
                          ? getHeatmapColorByRatio(stat.maxCountSurah.count / 4011, isLight)
                          : getHeatmapColorByPercentage(stat.maxPctSurah.percentage, isLight);

                        const minStop = alphabetMetric === 'count'
                          ? getHeatmapColorByRatio(stat.minCountSurah.count / 4011, isLight)
                          : getHeatmapColorByPercentage(stat.minPctSurah.percentage, isLight);

                        const letterGlobalPct = letterStats.globalStats?.[letter]?.percentage !== undefined 
                          ? letterStats.globalStats[letter].percentage 
                          : Number((((stat.totalOccurrences) / (alphabetSummary?.grandTotalLetters || 1)) * 100).toFixed(2));

                        const globalFrequencyStop = getHeatmapColorByPercentage(letterGlobalPct, isLight);

                        return (
                          <tr 
                            key={letter}
                            className={`transition-colors ${
                              isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                            }`}
                          >
                            <td className="px-3 py-2.5 text-center text-[#53605E] dark:text-[#B7C1BC]">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <span 
                                  style={{ 
                                    backgroundColor: globalFrequencyStop.bg, 
                                    color: globalFrequencyStop.text, 
                                    borderColor: globalFrequencyStop.border 
                                  }}
                                  className="w-7 h-7 rounded-[4px] border flex items-center justify-center font-heading font-bold text-base"
                                >
                                  {letter}
                                </span>
                                <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                  حرف {stat.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              {stat.totalOccurrences.toLocaleString('en-US')}
                            </td>
                            <td className="px-3 py-2.5 text-center text-[#53605E] dark:text-[#B7C1BC]">
                              {formatStatValue(letterGlobalPct, { maxDecimals: 2, withPercent: true })}
                            </td>

                            {/* Highest Surah Cell: Chromatically Styled with maxStop */}
                            <td 
                              style={{ 
                                backgroundColor: maxStop.bg, 
                                color: maxStop.text, 
                                borderColor: maxStop.border 
                              }}
                              className="px-3 py-2.5 text-center border-x font-bold"
                            >
                              <div className="flex items-center justify-center gap-2">
                                <span className="font-heading font-black text-sm">
                                  {formatSurahName(maxSurahName)}
                                </span>
                                <span className="font-mono font-black">
                                  {alphabetMetric === 'count' 
                                    ? `${formatStatValue(stat.maxCountSurah.count, { maxDecimals: 2 })} (${formatStatValue(stat.maxCountSurah.percentage, { maxDecimals: 2, withPercent: true })})`
                                    : formatStatValue(stat.maxPctSurah.percentage, { maxDecimals: 2, withPercent: true })}
                                </span>
                                <span 
                                  className={`text-[9px] font-mono px-1 py-0.2 rounded font-bold border ${
                                    maxStop.level >= 4 ? 'bg-black/20 border-white/20' : 'bg-black/5 border-black/10'
                                  }`}
                                >
                                  {maxStop.label}
                                </span>
                              </div>
                            </td>

                            {/* Lowest Surah Cell: Softly Tinted with minStop */}
                            <td 
                              style={{ 
                                backgroundColor: isLight ? minStop.bg : '#152827',
                                borderColor: minStop.border
                              }}
                              className="px-3 py-2.5 text-center border-x text-[#0F1419] dark:text-[#F4F0E7]"
                            >
                              <div className="flex items-center justify-center gap-1">
                                <span className="font-heading font-semibold text-xs">
                                  {formatSurahName(minSurahName)}
                                </span>
                                <span>
                                  ({alphabetMetric === 'count' 
                                    ? `${formatStatValue(stat.minCountSurah.count, { maxDecimals: 2 })}`
                                    : formatStatValue(stat.minPctSurah.percentage, { maxDecimals: 2, withPercent: true })})
                                </span>
                                {minTiedCount > 1 && (
                                  <span className="text-[10px] text-[#53605E] dark:text-[#B7C1BC]" title={`يوجد ${minTiedCount} سور متعادلة`}>
                                    +{minTiedCount - 1}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Absent Surahs Column */}
                            <td className="px-3 py-2.5 text-center">
                              {hasZeros ? (
                                <span 
                                  style={{ 
                                    backgroundColor: isLight ? '#F7F4EA' : '#131F1E',
                                    borderColor: isLight ? '#DED8C9' : '#1E2E2C'
                                  }}
                                  className="text-[#8C6B37] dark:text-[#C5A16A] font-bold px-2 py-0.5 rounded-[4px] border"
                                  title={stat.surahsWithZero.map(s => s.name).join('، ')}
                                >
                                  {stat.surahsWithZero.length} سورة (0٪)
                                </span>
                              ) : (
                                <span className="text-[#1A5C5C] dark:text-[#2B7470] font-medium flex items-center justify-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  بالكل (114)
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => setRankingModalLetter(letter)}
                                className="px-2.5 py-1 rounded-[4px] text-xs font-semibold transition-colors border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#E8F1EF] text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer"
                                title={`استعراض ترتيب الـ 114 سورة بحرف ${letter}`}
                              >
                                ترتيب السور
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      )}

      {/* SUB TAB 3: DIACRITICS & TASHKEEL LAYER */}
      {activeSubTab === 'diacritics' && (
        <DiacriticsLab
          surahs={surahs}
          onSelectSurah={onSelectSurah}
          onOpenInReader={onOpenInReader}
        />
      )}

      {/* SUB TAB: PHONETIC & TAJWEED RADAR ANALYSIS */}
      {(hasVisitedPhonetics || activeSubTab === 'phonetics') && (
        <div style={{ display: activeSubTab === 'phonetics' ? 'block' : 'none' }}>
          <PhoneticRadarAnalysis
            surahs={surahs}
            letterStats={letterStats}
            riwayah={activeMushaf === 'kufi' ? 'hafs' : activeMushaf === 'madani' ? 'warsh' : 'unspecified'}
            isActive={activeSubTab === 'phonetics'}
            onSelectSurah={(num) => {
              const target = surahs.find(s => s.number === num);
              if (target) onSelectSurah(target);
            }}
            onOpenInReader={onOpenInReader}
          />
        </div>
      )}

      {/* SUB TAB 4: RECHARTS CUMULATIVE LETTER DISTRIBUTION */}
      {activeSubTab === 'cumulative' && (
        <CumulativeLetterDistribution
          surahs={surahs}
          letterStats={letterStats}
          onSelectSurah={onSelectSurah}
          onExportStateChange={setCumulativeExportState}
        />
      )}

      {/* LETTER RANKING MODAL */}
      {rankingModalLetter && (
        <LetterRankingModal
          letter={rankingModalLetter}
          onClose={() => setRankingModalLetter(null)}
          surahs={surahs}
          letters={sortedLetters}
          letterNames={{ ...letterStats.letterNames, ...categoryNameMap }}
          onSelectSurah={onSelectSurah}
          onOpenInReader={onOpenInReader}
          onSelectLetter={(l) => setRankingModalLetter(l)}
          initialMetric={alphabetMetric}
        />
      )}

    </div>
  );
};

export const LettersLab = React.memo(LettersLabComponent);

