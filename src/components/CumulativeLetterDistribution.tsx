import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  Layers,
  Activity,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Compass,
  BookOpen,
  Info,
  Sparkles,
  X,
  HelpCircle,
  Filter
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend,
  ReferenceDot 
} from 'recharts';
import { SurahData, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { ARABIC_LETTERS, ABJAD_HAWWAZ_LETTERS, formatSurahName, formatStatValue, getCleanSurahName } from '../utils/arabic';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { ChartMidpointMarker } from './ChartMidpointMarker';
import { ResearchCard } from './ui/ResearchCard';
import { SegmentedControl, SegmentOption } from './ui/SegmentedControl';
import { SearchField } from './ui/SearchField';
import type { LettersCumulativeExportSnapshot } from '../export/phase11Adapters';

// Tooltip synchronizer components that propagate active chart touch & mouse positions to the state
const MushafTooltipSync = React.memo(({ active, payload, label, onSync }: any) => {
  useEffect(() => {
    if (active && onSync) {
      if (payload && payload.length > 0 && typeof payload[0]?.payload?.number === 'number') {
        onSync(payload[0].payload.number);
      } else if (label !== undefined && label !== null) {
        const num = Number(label);
        if (!isNaN(num) && num >= 1 && num <= 114) {
          onSync(num);
        }
      }
    }
  }, [active, payload, label, onSync]);
  return null;
});

const ParetoTooltipSync = React.memo(({ active, payload, onSync }: any) => {
  useEffect(() => {
    if (active && onSync && payload && payload.length > 0) {
      const rank = payload[0]?.payload?.rank;
      if (typeof rank === 'number' && rank >= 1) {
        onSync(rank - 1);
      }
    }
  }, [active, payload, onSync]);
  return null;
});

// Classical manuscript academic color ramp for compared surahs
const SURAH_PALETTE = [
  { hex: '#1A5C5C', darkHex: '#2B7470', label: 'الزمردي التراثي' },
  { hex: '#B8935F', darkHex: '#C5A16A', label: 'التذهيب الوقور' },
  { hex: '#3A6B68', darkHex: '#4F8D88', label: 'الزبرجد الهادئ' },
  { hex: '#8C6B37', darkHex: '#D3B17B', label: 'العسلي المخطوط' },
  { hex: '#53605E', darkHex: '#79A9A0', label: 'الحبري الرصين' }
];

// Frequency-descending order across the Quran (most common letters first)
const QURAN_LETTER_FREQ_ORDER = [
  'ا', 'ل', 'ن', 'م', 'و', 'ي', 'ه', 'ر', 'ب', 'ت',
  'ع', 'ف', 'ق', 'س', 'ك', 'د', 'ح', 'ذ', 'ج', 'خ',
  'ص', 'ش', 'ض', 'ز', 'ط', 'ث', 'ظ', 'غ'
];

interface CumulativeLetterDistributionProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  onSelectSurah?: (surah: SurahData) => void;
  onExportStateChange?: (snapshot: LettersCumulativeExportSnapshot) => void;
}

export const CumulativeLetterDistribution: React.FC<CumulativeLetterDistributionProps> = ({
  surahs,
  letterStats,
  onSelectSurah,
  onExportStateChange
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();

  // Active alphabet dynamically derived from letterStats / activeProfile standard
  const activeLetters = useMemo(() => {
    if (letterStats?.letters && letterStats.letters.length > 0) {
      return letterStats.letters;
    }
    if (activeProfile) {
      const terminalCats = getTerminalCategories(activeProfile);
      if (terminalCats.length > 0) {
        return terminalCats.map(c => c.symbol);
      }
    }
    return ARABIC_LETTERS;
  }, [letterStats, activeProfile]);

  const totalLettersCount = activeLetters.length;

  // Dynamic Abjad Hawwaz sequence respecting active letters
  const abjadSequence = useMemo(() => {
    const result: string[] = [];
    ABJAD_HAWWAZ_LETTERS.forEach(l => {
      if (activeLetters.includes(l)) {
        result.push(l);
      }
    });
    activeLetters.forEach(l => {
      if (!result.includes(l)) {
        result.push(l);
      }
    });
    return result;
  }, [activeLetters]);

  // Master Room Mode: 'surahs-curve' (28-letter cumulative density) vs 'mushaf-accumulation' (1 to 114 accumulation)
  const [chartMode, setChartMode] = useState<'surahs-curve' | 'mushaf-accumulation'>('surahs-curve');

  // Selected Surahs for comparison (single surah or up to 5)
  const [selectedSurahIds, setSelectedSurahIds] = useState<number[]>([1]);

  // Metric mode: Percentage vs Count
  const [metricMode, setMetricMode] = useState<'percentage' | 'count'>('percentage');

  // Letter ordering: 'surah-freq' (Pareto per surah) | 'quran-freq' (Quran-wide freq) | 'abjad' (Abjad Hawwaz) | 'alphabet' (Hija'i)
  const [orderMode, setOrderMode] = useState<'surah-freq' | 'quran-freq' | 'abjad' | 'alphabet'>('surah-freq');

  // Show / hide academic explainer accordion
  const [showExplainer, setShowExplainer] = useState<boolean>(false);

  // Chosen letter for 1-114 mushaf accumulation chart
  const [accumulationLetter, setAccumulationLetter] = useState<string>('ق');

  // Inspected surah in 114 accumulation mode (1 to 114)
  const [inspectedSurahNumber, setInspectedSurahNumber] = useState<number>(1);

  // Inspected rank index in 28 letters cumulative curve mode (0 to 27)
  const [inspectedRankIndex, setInspectedRankIndex] = useState<number>(0);

  // Search query & category filter for 114 Surahs list
  const [surahSearchQuery, setSurahSearchQuery] = useState<string>('');
  const [surahCategoryFilter, setSurahCategoryFilter] = useState<'all' | 'top' | 'zero' | 'meccan' | 'medinan'>('all');

  // Keep accumulation letter valid within active standard
  useEffect(() => {
    if (!activeLetters.includes(accumulationLetter)) {
      setAccumulationLetter(activeLetters[0] || 'ا');
    }
  }, [activeLetters, accumulationLetter]);

  // Clamp inspectedRankIndex whenever totalLettersCount changes
  useEffect(() => {
    setInspectedRankIndex(prev => Math.min(prev, Math.max(0, totalLettersCount - 1)));
  }, [totalLettersCount]);

  // Primary active surah
  const primarySurah = useMemo(() => {
    return surahs.find(s => s.number === selectedSurahIds[0]) || surahs[0];
  }, [selectedSurahIds, surahs]);

  // Selected surah objects
  const activeSurahs = useMemo(() => {
    return selectedSurahIds.map(id => surahs.find(s => s.number === id) || surahs[0]);
  }, [selectedSurahIds, surahs]);

  // Change single primary surah
  const handleChangePrimarySurah = (surahId: number) => {
    setSelectedSurahIds([surahId]);
  };

  // Add a surah to comparison (up to 5)
  const handleAddSurah = (surahId: number) => {
    if (!selectedSurahIds.includes(surahId) && selectedSurahIds.length < 5) {
      setSelectedSurahIds(prev => [...prev, surahId]);
    }
  };

  // Remove a surah from comparison
  const handleRemoveSurah = (surahId: number) => {
    if (selectedSurahIds.length > 1) {
      setSelectedSurahIds(prev => prev.filter(id => id !== surahId));
    }
  };

  // Ranked list of Quran letters by total occurrences
  const quranLetterFreqRanked = useMemo(() => {
    let totalAll = 0;
    activeLetters.forEach(l => {
      totalAll += letterStats?.globalStats?.[l]?.totalOccurrences || 0;
    });

    const list = activeLetters.map(l => {
      const count = letterStats?.globalStats?.[l]?.totalOccurrences || 0;
      const pct = totalAll > 0 ? Number(((count / totalAll) * 100).toFixed(2)) : 0;
      return {
        letter: l,
        name: letterStats?.letterNames?.[l] || l,
        count,
        pct,
      };
    });

    list.sort((a, b) => b.count - a.count || a.letter.localeCompare(b.letter, 'ar'));
    return { list, totalAll };
  }, [letterStats, activeLetters]);

  // Chart 1 Data: Cumulative distribution across dynamic letters / ranks
  const cumulativeAlphabetData = useMemo(() => {
    const surahTotalCounts: Record<number, number> = {};
    activeSurahs.forEach(s => {
      let sum = 0;
      activeLetters.forEach(l => {
        sum += s.letters?.plainCounts?.[l] || 0;
      });
      surahTotalCounts[s.number] = sum > 0 ? sum : (s.letters?.totalLettersPlain || s.totalChars || 1);
    });

    if (orderMode === 'surah-freq') {
      const surahRankedLetters: Record<number, Array<{ char: string; count: number; pct: number }>> = {};
      const runningCounts: Record<number, number> = {};

      activeSurahs.forEach(s => {
        runningCounts[s.number] = 0;
        const total = surahTotalCounts[s.number];
        const sorted = activeLetters.map(l => {
          const count = s.letters?.plainCounts?.[l] || 0;
          const pct = total > 0 ? Number(((count / total) * 100).toFixed(2)) : 0;
          return { char: l, count, pct };
        }).sort((a, b) => b.count - a.count || a.char.localeCompare(b.char, 'ar'));
        surahRankedLetters[s.number] = sorted;
      });

      const isMulti = activeSurahs.length > 1;

      return Array.from({ length: totalLettersCount }, (_, idx) => {
        const rank = idx + 1;
        const singleSurahLetter = surahRankedLetters[primarySurah.number]?.[idx]?.char || '';

        const entry: Record<string, any> = {
          rank,
          rankLabel: `${rank}`,
          letter: isMulti ? `ر${rank}` : singleSurahLetter,
          letterName: isMulti ? `الرتبة #${rank}` : `الرتبة #${rank}: «${singleSurahLetter}»`
        };

        activeSurahs.forEach(s => {
          const item = surahRankedLetters[s.number]?.[idx] || { char: '', count: 0, pct: 0 };
          const surahTotal = surahTotalCounts[s.number];

          runningCounts[s.number] += item.count;
          const currentCount = runningCounts[s.number];

          let cumulativeVal: number;
          if (metricMode === 'count') {
            cumulativeVal = currentCount;
          } else {
            if (idx === totalLettersCount - 1 || currentCount >= surahTotal) {
              cumulativeVal = 100;
            } else {
              cumulativeVal = Math.min(100, Number(((currentCount / surahTotal) * 100).toFixed(2)));
            }
          }

          const cumPctVal = (idx === totalLettersCount - 1 || currentCount >= surahTotal)
            ? 100 
            : Math.min(100, Number(((currentCount / surahTotal) * 100).toFixed(2)));

          entry[s.name] = cumulativeVal;
          entry[`${s.name}_letter`] = item.char;
          entry[`${s.name}_single`] = metricMode === 'count' ? item.count : item.pct;
          entry[`${s.name}_count`] = item.count;
          entry[`${s.name}_pct`] = item.pct;
          entry[`${s.name}_cum_count`] = currentCount;
          entry[`${s.name}_cum_pct`] = cumPctVal;
          entry[`${s.name}_rank`] = rank;
        });

        return entry;
      });
    }

    let sequence: string[];
    if (orderMode === 'abjad') {
      sequence = abjadSequence;
    } else if (orderMode === 'quran-freq') {
      sequence = quranLetterFreqRanked.list.map(item => item.letter);
    } else {
      sequence = activeLetters;
    }

    const runningCounts: Record<number, number> = {};
    activeSurahs.forEach(s => {
      runningCounts[s.number] = 0;
    });

    return sequence.map((letter, idx) => {
      const rank = idx + 1;
      const entry: Record<string, any> = {
        rank,
        rankLabel: `${rank}`,
        letter,
        letterName: `${rank}. «${letter}»`
      };

      activeSurahs.forEach(s => {
        const count = s.letters?.plainCounts?.[letter] || 0;
        const surahTotal = surahTotalCounts[s.number];
        const pct = surahTotal > 0 ? Number(((count / surahTotal) * 100).toFixed(2)) : 0;

        runningCounts[s.number] += count;
        const currentCount = runningCounts[s.number];

        let cumulativeVal: number;
        if (metricMode === 'count') {
          cumulativeVal = currentCount;
        } else {
          if (idx === sequence.length - 1 || currentCount >= surahTotal) {
            cumulativeVal = 100;
          } else {
            cumulativeVal = Math.min(100, Number(((currentCount / surahTotal) * 100).toFixed(2)));
          }
        }

        const cumPctVal = (idx === sequence.length - 1 || currentCount >= surahTotal)
          ? 100 
          : Math.min(100, Number(((currentCount / surahTotal) * 100).toFixed(2)));

        entry[s.name] = cumulativeVal;
        entry[`${s.name}_letter`] = letter;
        entry[`${s.name}_single`] = metricMode === 'count' ? count : pct;
        entry[`${s.name}_count`] = count;
        entry[`${s.name}_pct`] = pct;
        entry[`${s.name}_cum_count`] = currentCount;
        entry[`${s.name}_cum_pct`] = cumPctVal;
        entry[`${s.name}_rank`] = rank;
      });

      return entry;
    });
  }, [primarySurah, activeSurahs, orderMode, metricMode, quranLetterFreqRanked, activeLetters, totalLettersCount, abjadSequence]);

  // Current inspected letter/rank item
  const currentRankIndex = Math.min(
    Math.max(0, inspectedRankIndex), 
    Math.max(0, (cumulativeAlphabetData.length || 1) - 1)
  );
  const currentParetoItem = cumulativeAlphabetData[currentRankIndex] || cumulativeAlphabetData[0];

  const { paretoTitle, paretoSubtitle } = useMemo(() => {
    if (!currentParetoItem) return { paretoTitle: '', paretoSubtitle: '' };
    if (orderMode === 'surah-freq') {
      if (activeSurahs.length === 1) {
        const char = currentParetoItem[`${activeSurahs[0]?.name}_letter`] || currentParetoItem.letter;
        return {
          paretoTitle: `الرتبة #${currentParetoItem.rank}: الحرف «${char}»`,
          paretoSubtitle: formatSurahName(activeSurahs[0]?.name)
        };
      } else {
        return {
          paretoTitle: `الرتبة #${currentParetoItem.rank} حسب التواتر الذاتي`,
          paretoSubtitle: `مقارنة الحرف رقم #${currentParetoItem.rank} الأكثر وروداً في كل سورة`
        };
      }
    } else if (orderMode === 'abjad') {
      return {
        paretoTitle: `الحرف «${currentParetoItem.letter}»`,
        paretoSubtitle: `الرتبة #${currentParetoItem.rank} في تسلسل أبجد هوز التاريخي`
      };
    } else if (orderMode === 'quran-freq') {
      return {
        paretoTitle: `الحرف «${currentParetoItem.letter}»`,
        paretoSubtitle: `الرتبة #${currentParetoItem.rank} في التواتر القرآني العام`
      };
    } else {
      return {
        paretoTitle: `الحرف «${currentParetoItem.letter}»`,
        paretoSubtitle: `الرتبة #${currentParetoItem.rank} في الترتيب الهجائي الألفبائي`
      };
    }
  }, [currentParetoItem, orderMode, activeSurahs]);

  // Chart 2 Data: Accumulation of a specific letter across 114 Surahs
  const mushafAccumulationData = useMemo(() => {
    let runningCount = 0;
    return surahs.map(s => {
      const countInSurah = s.letters?.plainCounts?.[accumulationLetter] || 0;
      const pctInSurah = s.letters?.plainPercentages?.[accumulationLetter] || 0;
      runningCount += countInSurah;
      return {
        number: s.number,
        surahName: `${s.number}. ${s.name}`,
        rawName: s.name,
        type: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
        countInSurah,
        pctInSurah,
        cumulativeTotal: runningCount
      };
    });
  }, [surahs, accumulationLetter]);

  // Overall statistics for the chosen accumulation letter across the Quran
  const accumulationLetterSummary = useMemo(() => {
    let totalCount = 0;
    let surahsWithLetter = 0;
    let maxSurahName = '';
    let maxCount = 0;

    surahs.forEach(s => {
      const c = s.letters?.plainCounts?.[accumulationLetter] || 0;
      if (c > 0) {
        totalCount += c;
        surahsWithLetter++;
        if (c > maxCount) {
          maxCount = c;
          maxSurahName = s.name;
        }
      }
    });

    return { totalCount, surahsWithLetter, maxSurahName, maxCount };
  }, [surahs, accumulationLetter]);

  // Current inspected surah details for 114 accumulation mode
  const inspectedSurahData = useMemo(() => {
    return mushafAccumulationData.find(d => d.number === inspectedSurahNumber) || mushafAccumulationData[0];
  }, [mushafAccumulationData, inspectedSurahNumber]);

  // Percentage of total Quran occurrences accumulated up to inspected surah
  const inspectedProgressPct = useMemo(() => {
    if (!inspectedSurahData || !accumulationLetterSummary.totalCount) return '0';
    return ((inspectedSurahData.cumulativeTotal / accumulationLetterSummary.totalCount) * 100).toFixed(1);
  }, [inspectedSurahData, accumulationLetterSummary]);

  // Midpoint surah (where 50% of this letter's total in the Quran is reached)
  const midpointSurah = useMemo(() => {
    const half = (accumulationLetterSummary.totalCount || 0) / 2;
    return mushafAccumulationData.find(d => d.cumulativeTotal >= half) || mushafAccumulationData[0];
  }, [mushafAccumulationData, accumulationLetterSummary]);

  // Surahs with zero occurrences of this letter
  const zeroCountSurahs = useMemo(() => {
    return mushafAccumulationData.filter(d => d.countInSurah === 0);
  }, [mushafAccumulationData]);

  // Top surah by occurrence of this letter
  const topSurah = useMemo(() => {
    return [...mushafAccumulationData].sort((a, b) => b.countInSurah - a.countInSurah)[0];
  }, [mushafAccumulationData]);

  const surahSearchParsed = useMemo(() => parseSearchQuery(surahSearchQuery), [surahSearchQuery]);

  // Filtered list of surahs for the 114 interactive list
  const filteredMushafSurahs = useMemo(() => {
    if (surahSearchQuery.trim() && surahSearchParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    return mushafAccumulationData.filter(item => {
      if (surahSearchQuery.trim()) {
        const matchName = engine.isTextMatch(item.rawName, surahSearchQuery, { mode: 'orthographic', dotlessSearch: false });
        const matchNum = surahSearchParsed.terms.some(t => String(item.number) === t);
        if (!matchName && !matchNum) return false;
      }
      if (surahCategoryFilter === 'top') return item.countInSurah > 0;
      if (surahCategoryFilter === 'zero') return item.countInSurah === 0;
      if (surahCategoryFilter === 'meccan') return item.type === 'مكية';
      if (surahCategoryFilter === 'medinan') return item.type === 'مدنية';
      return true;
    });
  }, [mushafAccumulationData, surahSearchQuery, surahSearchParsed, surahCategoryFilter]);

  // Letter Concentration Statistics (P50 & P80)
  const concentrationStats = useMemo(() => {
    return activeSurahs.map(s => {
      const surahTotal = activeLetters.reduce((acc, l) => acc + (s.letters?.plainCounts?.[l] || 0), 0) 
        || s.letters?.totalLettersPlain 
        || s.totalChars 
        || 1;

      const letterEntries = activeLetters.map(l => ({
        char: l,
        count: s.letters?.plainCounts?.[l] || 0,
        pct: ((s.letters?.plainCounts?.[l] || 0) / surahTotal) * 100
      })).sort((a, b) => b.count - a.count || a.char.localeCompare(b.char, 'ar'));

      let accum = 0;
      let p50Letters = 0;
      const p50Chars: string[] = [];
      let p80Letters = 0;
      const p80Chars: string[] = [];
      const distinctLetters = letterEntries.filter(e => e.count > 0);

      for (let i = 0; i < letterEntries.length; i++) {
        const item = letterEntries[i];
        accum += item.pct;
        if (p50Letters === 0) {
          p50Chars.push(item.char);
          if (accum >= 50) {
            p50Letters = i + 1;
          }
        }
        if (p80Letters === 0) {
          p80Chars.push(item.char);
          if (accum >= 80) {
            p80Letters = i + 1;
          }
        }
      }

      return {
        surah: s,
        p50Letters: p50Letters || 4,
        p50Chars,
        p80Letters: p80Letters || 10,
        p80Chars,
        distinctCount: distinctLetters.length
      };
    });
  }, [activeSurahs, activeLetters]);

  // Emit exact live cumulative/Pareto/accumulation snapshot for unified ExportMenu
  useEffect(() => {
    if (!onExportStateChange) return;
    onExportStateChange({
      chartMode,
      metricMode,
      orderMode,
      activeSurahs: activeSurahs.map(s => ({
        number: s.number,
        name: s.name,
        revelationType: s.revelationType,
        totalChars: s.totalChars,
      })),
      activeLetters,
      cumulativeAlphabetData,
      concentrationStats: concentrationStats.map(st => {
        const totalLetters =
          activeLetters.reduce((acc, l) => acc + (st.surah.letters?.plainCounts?.[l] || 0), 0) ||
          st.surah.letters?.totalLettersPlain ||
          st.surah.totalChars ||
          0;
        return {
          surahNumber: st.surah.number,
          surahName: st.surah.name,
          totalLetters,
          distinctCount: st.distinctCount,
          p50Letters: st.p50Letters,
          p50Chars: st.p50Chars,
          p80Letters: st.p80Letters,
          p80Chars: st.p80Chars,
        };
      }),
      accumulationLetter,
      accumulationLetterName: letterStats?.letterNames?.[accumulationLetter] || accumulationLetter,
      accumulationLetterSummary,
      midpointSurah: midpointSurah
        ? {
            number: midpointSurah.number,
            rawName: midpointSurah.rawName,
            cumulativeTotal: midpointSurah.cumulativeTotal,
          }
        : null,
      mushafAccumulationData: mushafAccumulationData.map(d => ({
        number: d.number,
        rawName: d.rawName,
        type: d.type,
        countInSurah: d.countInSurah,
        pctInSurah: d.pctInSurah,
        cumulativeTotal: d.cumulativeTotal,
      })),
      filteredMushafSurahs: filteredMushafSurahs.map(d => ({
        number: d.number,
        rawName: d.rawName,
        type: d.type,
        countInSurah: d.countInSurah,
        pctInSurah: d.pctInSurah,
        cumulativeTotal: d.cumulativeTotal,
      })),
      surahSearchQuery,
      surahCategoryFilter,
      inspectedSurahNumber,
      inspectedRankIndex,
    });
  }, [
    onExportStateChange,
    chartMode,
    metricMode,
    orderMode,
    activeSurahs,
    activeLetters,
    cumulativeAlphabetData,
    concentrationStats,
    accumulationLetter,
    letterStats,
    accumulationLetterSummary,
    midpointSurah,
    mushafAccumulationData,
    filteredMushafSurahs,
    surahSearchQuery,
    surahCategoryFilter,
    inspectedSurahNumber,
    inspectedRankIndex,
  ]);

  // Sync callbacks
  const handleSyncSurah = useCallback((num: number) => {
    setInspectedSurahNumber(prev => (prev === num ? prev : num));
  }, []);

  const handleSyncRank = useCallback((rankIndex: number) => {
    setInspectedRankIndex(prev => (prev === rankIndex ? prev : rankIndex));
  }, []);

  // AreaChart interaction handlers
  const handleAreaChartHover = useCallback((state: any) => {
    if (!state) return;
    const idx = state.activeTooltipIndex ?? state.activeIndex;
    if (typeof idx === 'number' && mushafAccumulationData[idx]) {
      const num = mushafAccumulationData[idx].number;
      setInspectedSurahNumber(prev => (prev === num ? prev : num));
      return;
    }
    if (state.activeLabel !== undefined && state.activeLabel !== null) {
      const num = Number(state.activeLabel);
      if (!isNaN(num) && num >= 1 && num <= 114) {
        setInspectedSurahNumber(prev => (prev === num ? prev : num));
        return;
      }
    }
    const pNum = state.activePayload?.[0]?.payload?.number;
    if (typeof pNum === 'number' && pNum >= 1 && pNum <= 114) {
      setInspectedSurahNumber(prev => (prev === pNum ? prev : pNum));
    }
  }, [mushafAccumulationData]);

  // LineChart interaction handlers
  const handleLineChartHover = useCallback((state: any) => {
    if (!state) return;
    const idx = state.activeTooltipIndex ?? state.activeIndex;
    if (typeof idx === 'number' && idx >= 0 && idx < cumulativeAlphabetData.length) {
      setInspectedRankIndex(prev => (prev === idx ? prev : idx));
      return;
    }
    const payloadRank = state.activePayload?.[0]?.payload?.rank;
    if (typeof payloadRank === 'number' && payloadRank >= 1 && payloadRank <= cumulativeAlphabetData.length) {
      const target = payloadRank - 1;
      setInspectedRankIndex(prev => (prev === target ? prev : target));
    }
  }, [cumulativeAlphabetData.length]);

  // Mode Options for Segmented Control
  const modeOptions: SegmentOption<'surahs-curve' | 'mushaf-accumulation'>[] = [
    { value: 'surahs-curve', label: `منحنى الحروف (${totalLettersCount} فئة) (باريتو والتركز)`, icon: <Activity className="w-3.5 h-3.5" /> },
    { value: 'mushaf-accumulation', label: 'التراكم التصاعدي (1 - 114 سورة)', icon: <Layers className="w-3.5 h-3.5" /> },
  ];

  // Order Options for Segmented Control
  const orderOptions: SegmentOption<'surah-freq' | 'quran-freq' | 'abjad' | 'alphabet'>[] = [
    { value: 'surah-freq', label: 'رتبة التواتر الذاتية (باريتو)' },
    { value: 'quran-freq', label: 'التواتر القرآني العام' },
    { value: 'abjad', label: 'أبجد هوز' },
    { value: 'alphabet', label: 'الهجائي (أ - ي)' },
  ];

  // Metric Options for Segmented Control
  const metricOptions: SegmentOption<'percentage' | 'count'>[] = [
    { value: 'percentage', label: 'النسبة التراكمية (%)' },
    { value: 'count', label: 'العدد التراكمي الخام' },
  ];

  return (
    <div className="space-y-4" dir="rtl">
      
      {/* 1. ACADEMIC ROOM HEADER & MASTER CONTROLS */}
      <ResearchCard padding="md" className="space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
              <h2 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
                <span>التوزيع التراكمي للحروف — منحنى التراكم والكثافة</span>
              </h2>
            </div>
            <p className="text-xs font-sans text-[#53605E] dark:text-[#B7C1BC] pr-3.5 leading-relaxed">
              تحليل المنحنيات التراكمية لكثافة الحروف ومقارنة ظاهرة التركز الصوتي (قاعدة باريتو 80/20) عبر سور القرآن الكريم
            </p>
          </div>

          {/* Master Mode Switcher */}
          <div className="w-full xl:w-auto min-w-0 shrink-0">
            <SegmentedControl
              options={modeOptions}
              value={chartMode}
              onChange={(v) => setChartMode(v)}
              size="md"
              className="w-full xl:w-auto grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-row gap-1.5"
              buttonClassName="w-full justify-center text-center py-2 px-3 text-sm min-h-[40px]"
            />
          </div>
        </div>

        {/* Dynamic Parameter Settings based on Mode */}
        {chartMode === 'surahs-curve' ? (
          <div className="space-y-3.5">
            {/* Top Config Row: Order and Metric */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
              {/* Order Mode */}
              <div className="flex flex-col lg:flex-row lg:items-center gap-1.5 lg:gap-2 w-full xl:w-auto min-w-0">
                <span className="text-[11px] font-sans font-medium text-[#7B8885] dark:text-[#7D8C87] shrink-0">
                  ترتيب المحور الأفقي (س):
                </span>
                <SegmentedControl
                  options={orderOptions}
                  value={orderMode}
                  onChange={(v) => setOrderMode(v)}
                  size="sm"
                  className="w-full lg:w-auto grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-row gap-1"
                  buttonClassName="w-full justify-center text-center py-1.5 px-2.5 text-xs min-h-[34px]"
                />
              </div>

              {/* Metric Mode */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full xl:w-auto min-w-0">
                <span className="text-[11px] font-sans font-medium text-[#7B8885] dark:text-[#7D8C87] shrink-0">
                  المقياس الرأسي (ص):
                </span>
                <SegmentedControl
                  options={metricOptions}
                  value={metricMode}
                  onChange={(v) => setMetricMode(v)}
                  size="sm"
                  className="w-full sm:w-auto grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-row gap-1"
                  buttonClassName="w-full justify-center text-center py-1.5 px-2.5 text-xs min-h-[34px]"
                />
              </div>
            </div>

            {/* Surah Selection & Comparative Controls */}
            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/40 dark:bg-[#142825]/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 w-full">
                {selectedSurahIds.length === 1 ? (
                  /* Single Surah Mode */
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span 
                        className="w-2.5 h-2.5 rounded-full shrink-0" 
                        style={{ backgroundColor: isLight ? SURAH_PALETTE[0].hex : SURAH_PALETTE[0].darkHex }} 
                      />
                      <span className="text-xs font-sans font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                        السورة المختارة:
                      </span>
                    </div>

                    <select
                      id="cumulative-primary-surah-select"
                      value={selectedSurahIds[0]}
                      onChange={(e) => handleChangePrimarySurah(Number(e.target.value))}
                      className="text-xs font-sans font-medium px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] cursor-pointer w-full sm:w-auto max-w-full sm:max-w-[240px] truncate"
                    >
                      {surahs.map(s => (
                        <option key={s.number} value={s.number}>
                          {s.number}. {s.name} ({s.totalAyahs} آية)
                        </option>
                      ))}
                    </select>

                    <span className="text-[#DED8C9] dark:text-[#33433F] hidden sm:inline">|</span>

                    {/* Add comparison dropdown */}
                    <select
                      id="cumulative-add-compare-select"
                      onChange={(e) => {
                        if (e.target.value) {
                          handleAddSurah(Number(e.target.value));
                          e.target.value = '';
                        }
                      }}
                      defaultValue=""
                      className="text-xs font-sans px-3 py-1.5 rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] focus:outline-none cursor-pointer w-full sm:w-auto max-w-full sm:max-w-[210px] truncate"
                    >
                      <option value="" disabled>+ إضافة سورة للمقارنة...</option>
                      {surahs.filter(s => !selectedSurahIds.includes(s.number)).map(s => (
                        <option key={s.number} value={s.number}>
                          {s.number}. {s.name} ({s.totalAyahs} آية)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  /* Multi-Surah Comparison Chips */
                  <div className="flex flex-wrap items-center gap-2 w-full min-w-0">
                    <span className="text-xs font-sans font-semibold text-[#0F1419] dark:text-[#F4F0E7] shrink-0">
                      السور المقارنة ({activeSurahs.length}/5):
                    </span>
                    {activeSurahs.map((surah, sIdx) => {
                      const color = SURAH_PALETTE[sIdx % SURAH_PALETTE.length];
                      return (
                        <div
                          key={surah.number}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans text-[#0F1419] dark:text-[#F4F0E7] max-w-full"
                        >
                          <span 
                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                            style={{ backgroundColor: isLight ? color.hex : color.darkHex }}
                          />
                          <span className="font-medium truncate">{formatSurahName(surah.name)}</span>
                          <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] font-mono tabular-nums shrink-0">({surah.totalAyahs})</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSurah(surah.number)}
                            className="p-0.5 text-[#7B8885] hover:text-[#BE123C] dark:hover:text-[#F43F5E] cursor-pointer transition-colors shrink-0"
                            title="إزالة هذه السورة"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    {activeSurahs.length < 5 && (
                      <select
                        onChange={(e) => {
                          if (e.target.value) {
                            handleAddSurah(Number(e.target.value));
                            e.target.value = '';
                          }
                        }}
                        defaultValue=""
                        className="text-xs font-sans px-2.5 py-1 rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C] focus:outline-none cursor-pointer w-full sm:w-auto max-w-full"
                      >
                        <option value="" disabled>+ إضافة ({activeSurahs.length}/5)...</option>
                        {surahs.filter(s => !selectedSurahIds.includes(s.number)).map(s => (
                          <option key={s.number} value={s.number}>
                            {s.number}. {s.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>

              {/* Reset to Single if comparing */}
              {selectedSurahIds.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedSurahIds([selectedSurahIds[0]])}
                  className="text-xs text-[#8C6B37] dark:text-[#C5A16A] hover:underline cursor-pointer font-sans self-end md:self-center shrink-0"
                >
                  العودة لسورة منفردة
                </button>
              )}
            </div>

            {/* Contextual Academic Note */}
            <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-start gap-2.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
              <Sparkles className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-[#0F1419] dark:text-[#F4F0E7] block">
                  {orderMode === 'surah-freq' 
                    ? (activeSurahs.length > 1 
                        ? 'منحنى باريتو المقارن للرتب الذاتية (المقارنة المعيارية الدقيقة للتركز):' 
                        : `منحنى التراكم الذاتي لـ ${formatSurahName(primarySurah.name)} (رتب الحروف الأكثر وروداً):`)
                    : orderMode === 'quran-freq'
                      ? 'منحنى التراكم وفق خط الأساس للتواتر القرآني العام (ا، ل، ن، م...):'
                      : orderMode === 'abjad'
                        ? 'منحنى التراكم وفق الترتيب الأبجدي التاريخي (أبجد هوز...):'
                        : 'منحنى التراكم وفق الترتيب الهجائي الألفبائي المعتاد (أ - ي):'
                  }
                </span>
                <p className="text-[11px] leading-relaxed">
                  {orderMode === 'surah-freq'
                    ? (activeSurahs.length > 1
                        ? `يتراكم كل منحنى تصاعدياً بحسب رتبة الحرف الأكثر تواتراً في كل سورة (الرتبة 1 للأكثر، ثم 2، حتى ${totalLettersCount}). يتيح هذا النمط قياس سرعة تركز الحروف ومعدل بلوغ 50% و80% بين السور بموضوعية إحصائية.`
                        : `تترتب حروف ${formatSurahName(primarySurah.name)} من الأكثر تكراراً إلى الأقل، لتتبع سرعة تركز الأصوات ومعامل باريتو بدقة.`
                      )
                    : 'المحور الأفقي هنا يتبع تسلسلاً حرفياً موحداً ثابتاً لجميع السور، مما يوضح الفوارق والتمايز الصوتي قياساً إلى خط الأساس المعياري.'
                  }
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* Mode 2: 114 Surahs Accumulation Controls */
          <div className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-sans font-medium text-[#7B8885] dark:text-[#7D8C87]">
                اختر الحرف لتتبع مسار تراكم وروده الصريح من الفاتحة (1) حتى الناس (114):
              </span>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="text-xs font-sans text-[#1A5C5C] dark:text-[#79A9A0]">
                  الحرف النشط: <strong className="font-heading text-base font-bold">«{accumulationLetter}»</strong>
                </span>
                <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  المجموع: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{accumulationLetterSummary.totalCount.toLocaleString('en-US')}</strong> حرف
                </span>
              </div>
            </div>

            {/* Dynamic Letters Grid - Clean Calligraphic Tiles */}
            <div className="grid grid-cols-7 sm:grid-cols-14 md:flex md:flex-wrap gap-1.5">
              {activeLetters.map(l => {
                const isSelected = accumulationLetter === l;
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setAccumulationLetter(l)}
                    className={`h-9 md:w-9 rounded-[6px] font-heading font-bold text-base flex items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
                    }`}
                    title={`تحديد حرف «${l}»`}
                  >
                    {l}
                  </button>
                );
              })}
            </div>

            {/* 4 Quick Letter Highlights Chips */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] block">إجمالي الورود بالمصحف:</span>
                <span className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  {accumulationLetterSummary.totalCount.toLocaleString('en-US')}
                </span>
                <span className="text-[10px] text-[#7B8885] mr-1">حرف</span>
              </div>

              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] block">حضور السور:</span>
                <span className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {accumulationLetterSummary.surahsWithLetter}
                </span>
                <span className="text-[10px] text-[#7B8885] mr-1">من أصل 114 سورة</span>
              </div>

              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] block">أعلى سورة كثافة:</span>
                <span className="text-sm font-bold font-sans text-[#8C6B37] dark:text-[#C5A16A] truncate block">
                  {formatSurahName(accumulationLetterSummary.maxSurahName)}
                </span>
                <span className="text-[10px] font-mono tabular-nums text-[#7B8885]">({accumulationLetterSummary.maxCount.toLocaleString('en-US')} مرة)</span>
              </div>

              <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] block">السور الخالية:</span>
                <span className="text-sm font-bold font-mono tabular-nums text-[#BE123C] dark:text-[#F43F5E]">
                  {zeroCountSurahs.length}
                </span>
                <span className="text-[10px] text-[#7B8885] mr-1">سورة (0٪)</span>
              </div>
            </div>
          </div>
        )}
      </ResearchCard>

      {/* 2. PRIMARY RECHARTS VISUALIZATION STAGE */}
      <ResearchCard padding="md" className="space-y-3">
        {/* Stage Header Info */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-center gap-2 text-xs font-sans">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              {chartMode === 'surahs-curve'
                ? (orderMode === 'surah-freq' 
                    ? (activeSurahs.length === 1 
                        ? `منحنى باريتو التراكمي لـ ${formatSurahName(primarySurah.name)} (رتب الحروف على المحور الأفقي)`
                        : `منحنى باريتو المقارن (${activeSurahs.map(s => formatSurahName(s.name)).join(' ضد ')})`)
                    : orderMode === 'abjad'
                      ? 'منحنى التراكم بتسلسل أبجد هوّز'
                      : orderMode === 'quran-freq' 
                        ? 'منحنى التراكم بتسلسل التواتر القرآني العام' 
                        : 'منحنى التراكم بالترتيب الهجائي (أ - ي)')
                : `تراكم ورود حرف «${accumulationLetter}» تصاعدياً عبر المصحف (1 - 114)`}
            </span>
          </div>

          <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#7D8C87]">
            {chartMode === 'surahs-curve' 
              ? `المحور الأفقي: الحرف/الرتبة • الرأسي: ${metricMode === 'percentage' ? 'النسبة التراكمية %' : 'التعداد التراكمي'}`
              : 'المحور الأفقي: تسلسل السور (1 - 114) • الرأسي: التراكم التراكمي'}
          </span>
        </div>

        {/* Chart Viewport: Surahs Curve */}
        {chartMode === 'surahs-curve' ? (
          <div className="space-y-4">
            <div 
              className="h-[360px] sm:h-[420px] w-full min-w-0 relative touch-pan-y" 
              dir="ltr"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart 
                  data={cumulativeAlphabetData} 
                  margin={{ top: 12, right: 16, left: -10, bottom: 20 }}
                  onMouseMove={handleLineChartHover}
                  onTouchStart={handleLineChartHover}
                  onTouchMove={handleLineChartHover}
                  onClick={handleLineChartHover}
                >
                  <CartesianGrid 
                    stroke={isLight ? '#E8E2D6' : '#23302D'} 
                    strokeDasharray="3 3" 
                  />
                  <XAxis 
                    dataKey="letter" 
                    tick={{ 
                      fill: isLight ? '#0F1419' : '#F4F0E7', 
                      fontSize: orderMode === 'surah-freq' && activeSurahs.length > 1 ? 11 : 13, 
                      fontFamily: orderMode === 'surah-freq' && activeSurahs.length > 1 ? 'IBM Plex Mono, monospace' : 'Amiri, serif', 
                      fontWeight: 'bold' 
                    }} 
                    interval={0}
                    stroke={isLight ? '#DED8C9' : '#33433F'}
                  />
                  <YAxis 
                    domain={[0, metricMode === 'percentage' ? 100 : 'auto']}
                    ticks={metricMode === 'percentage' ? [0, 20, 40, 60, 80, 100] : undefined}
                    tickFormatter={(val) => metricMode === 'percentage' ? `${Math.round(val)}%` : val.toLocaleString()}
                    unit={metricMode === 'percentage' ? '%' : ''}
                    stroke={isLight ? '#DED8C9' : '#33433F'} 
                    tick={{ fill: isLight ? '#53605E' : '#B7C1BC', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                  />
                  <Tooltip 
                    cursor={{ stroke: isLight ? '#1A5C5C' : '#2B7470', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                    content={<ParetoTooltipSync onSync={handleSyncRank} />}
                  />
                  <Legend 
                    verticalAlign="top" 
                    height={36} 
                    wrapperStyle={{ fontFamily: 'IBM Plex Sans Arabic, sans-serif', fontSize: 'var(--font-small-base)' }} 
                  />

                  {activeSurahs.map((surah, sIdx) => {
                    const color = SURAH_PALETTE[sIdx % SURAH_PALETTE.length];
                    const strokeColor = isLight ? color.hex : color.darkHex;
                    return (
                      <Line
                        key={surah.number}
                        type="monotone"
                        name={surah.name}
                        dataKey={surah.name}
                        stroke={strokeColor}
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: strokeColor }}
                        activeDot={{ r: 6 }}
                      />
                    );
                  })}

                  {/* Highlight indicator on the current inspected rank/letter */}
                  {currentParetoItem && activeSurahs.map((surah, sIdx) => {
                    const color = SURAH_PALETTE[sIdx % SURAH_PALETTE.length];
                    const strokeColor = isLight ? color.hex : color.darkHex;
                    const val = currentParetoItem[surah.name];
                    if (val === undefined || val === null) return null;
                    return (
                      <ReferenceDot 
                        key={`ref-dot-${surah.number}`}
                        x={currentParetoItem.letter}
                        y={val}
                        r={5.5}
                        fill={strokeColor}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    );
                  })}

                  {/* 50% Midpoint marker */}
                  {cumulativeAlphabetData.length > 0 && (
                    <ChartMidpointMarker 
                      y={metricMode === 'percentage' 
                        ? 50 
                        : Math.round(Math.max(...activeSurahs.map(s => s.totalChars ?? s.letters?.totalLettersPlain ?? 100), 100) / 2)
                      }
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Docked Telemetry & Rank Inspector Card (Below Chart, Non-Obstructive) */}
            {currentParetoItem && (
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/50 dark:bg-[#142825]/50 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                {/* Current inspected rank info */}
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0 w-full">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-mono font-bold text-xs shrink-0">
                      #{currentParetoItem.rank}
                    </span>
                    <strong className="text-sm font-bold font-sans text-[#0F1419] dark:text-[#F4F0E7]">
                      {paretoTitle}
                    </strong>
                    <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      ({paretoSubtitle})
                    </span>
                  </div>

                  <div className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] hidden lg:block" />

                  {/* Surah Values Breakdown */}
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full lg:w-auto">
                    {activeSurahs.map((surah, idx) => {
                      const color = SURAH_PALETTE[idx % SURAH_PALETTE.length];
                      const count = currentParetoItem[`${surah.name}_count`] || 0;
                      const singlePct = currentParetoItem[`${surah.name}_pct`] || 0;
                      const cumCount = currentParetoItem[`${surah.name}_cum_count`];
                      const cumPct = currentParetoItem[`${surah.name}_cum_pct`];
                      const surahLetter = currentParetoItem[`${surah.name}_letter`];
                      const letterDisplay = surahLetter || (count === 0 ? '—' : '');

                      return (
                        <div key={surah.number} className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] p-1.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9]/60 dark:border-[#33433F]/60 max-w-full">
                          <span 
                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                            style={{ backgroundColor: isLight ? color.hex : color.darkHex }}
                          />
                          <span className="font-sans font-medium text-[#0F1419] dark:text-[#F4F0E7]">{formatSurahName(surah.name)}:</span>
                          {orderMode === 'surah-freq' && (
                            <span className="font-heading font-bold text-sm px-1.5 py-0.5 rounded-[4px] bg-[#1A5C5C]/15 dark:bg-[#C5A16A]/20 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30 dark:border-[#C5A16A]/30">
                              «{letterDisplay}»
                            </span>
                          )}
                          <span className="tabular-nums font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                            {count.toLocaleString('en-US')} ({singlePct}%)
                          </span>
                          <span className="text-[#7B8885]">| تراكم:</span>
                          <span className="tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                            {metricMode === 'percentage' ? `${cumPct}%` : `${cumCount?.toLocaleString('en-US')} حرف`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Stepper Buttons for Rank Navigation */}
                <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full md:w-auto shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#DED8C9] dark:border-[#33433F]">
                  <button
                    type="button"
                    onClick={() => setInspectedRankIndex(prev => Math.max(0, prev - 1))}
                    disabled={currentRankIndex <= 0}
                    className="px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans text-[#0F1419] dark:text-[#F4F0E7] disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    title="الرتبة السابقة"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>السابق</span>
                  </button>

                  <span className="text-[11px] font-mono tabular-nums text-[#7B8885] px-1">
                    {currentRankIndex + 1} / {totalLettersCount}
                  </span>

                  <button
                    type="button"
                    onClick={() => setInspectedRankIndex(prev => Math.min(totalLettersCount - 1, prev + 1))}
                    disabled={currentRankIndex >= totalLettersCount - 1}
                    className="px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans text-[#0F1419] dark:text-[#F4F0E7] disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    title="الرتبة التالية"
                  >
                    <span>التالي</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Mode 2 Viewport: 114 Surahs Accumulation (Asymmetric Split Layout) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* AreaChart Container (8 Cols) */}
            <div className="lg:col-span-8 w-full min-w-0 space-y-3">
              <div 
                className="h-[280px] sm:h-[350px] lg:h-[380px] w-full min-w-0 relative touch-pan-y" 
                dir="ltr"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart 
                    data={mushafAccumulationData} 
                    margin={{ top: 12, right: 16, left: -10, bottom: 20 }}
                    onMouseMove={handleAreaChartHover}
                    onTouchStart={handleAreaChartHover}
                    onTouchMove={handleAreaChartHover}
                    onClick={handleAreaChartHover}
                  >
                    <defs>
                      <linearGradient id="heritageTealGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={isLight ? '#1A5C5C' : '#2B7470'} stopOpacity={0.3}/>
                        <stop offset="95%" stopColor={isLight ? '#1A5C5C' : '#2B7470'} stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid 
                      stroke={isLight ? '#E8E2D6' : '#23302D'} 
                      strokeDasharray="3 3" 
                    />
                    <XAxis 
                      dataKey="number" 
                      stroke={isLight ? '#DED8C9' : '#33433F'} 
                      tick={{ fill: isLight ? '#53605E' : '#B7C1BC', fontSize: 10, fontFamily: 'IBM Plex Mono, monospace' }}
                      tickFormatter={(val) => `${val}`}
                    />
                    <YAxis 
                      stroke={isLight ? '#DED8C9' : '#33433F'} 
                      tick={{ fill: isLight ? '#53605E' : '#B7C1BC', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                    />
                    <Tooltip 
                      cursor={{ stroke: isLight ? '#1A5C5C' : '#2B7470', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                      content={<MushafTooltipSync onSync={handleSyncSurah} />}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="cumulativeTotal" 
                      name={`تراكم حرف «${accumulationLetter}»`} 
                      stroke={isLight ? '#1A5C5C' : '#2B7470'} 
                      strokeWidth={2.5}
                      fillOpacity={1} 
                      fill="url(#heritageTealGrad)" 
                    />
                    {inspectedSurahData && (
                      <ReferenceDot 
                        x={inspectedSurahData.number} 
                        y={inspectedSurahData.cumulativeTotal} 
                        r={5.5} 
                        fill={isLight ? '#1A5C5C' : '#2B7470'} 
                        stroke="#FFFFFF" 
                        strokeWidth={2} 
                      />
                    )}
                    <ChartMidpointMarker 
                      y={Math.round((mushafAccumulationData[mushafAccumulationData.length - 1]?.cumulativeTotal || 100) / 2)}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Inspected Surah Live Strip & Interactive Scrubber */}
              {inspectedSurahData && (
                <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/50 dark:bg-[#142825]/50 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-mono font-bold text-xs">
                        #{inspectedSurahData.number}
                      </span>
                      <strong className="text-sm font-bold font-sans text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(inspectedSurahData.rawName)}
                      </strong>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-[4px] border ${
                        inspectedSurahData.type === 'مكية'
                          ? 'border-[#B8935F]/40 text-[#8C6B37] dark:text-[#C5A16A] bg-[#F7F2E8] dark:bg-[#262118]'
                          : 'border-[#1A5C5C]/30 text-[#1A5C5C] dark:text-[#79A9A0] bg-[#E8F1EF] dark:bg-[#163330]'
                      }`}>
                        {inspectedSurahData.type}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span>ورود بالسورة: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{inspectedSurahData.countInSurah.toLocaleString('en-US')}</strong> ({formatStatValue(inspectedSurahData.pctInSurah, { maxDecimals: 2 })}%)</span>
                      <span>|</span>
                      <span>التراكم: <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{inspectedSurahData.cumulativeTotal.toLocaleString('en-US')}</strong> ({inspectedProgressPct}%)</span>
                    </div>
                  </div>

                  {/* Range Slider & Quick Steppers */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setInspectedSurahNumber(prev => Math.max(1, prev - 1))}
                      disabled={inspectedSurahNumber <= 1}
                      className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans text-[#0F1419] dark:text-[#F4F0E7] disabled:opacity-40 cursor-pointer flex items-center gap-1"
                      title="السورة السابقة"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      <span>السابقة</span>
                    </button>

                    <input
                      type="range"
                      min={1}
                      max={114}
                      value={inspectedSurahNumber}
                      onChange={(e) => setInspectedSurahNumber(Number(e.target.value))}
                      className="flex-1 accent-[#1A5C5C] dark:accent-[#2B7470] cursor-pointer h-1.5 rounded-lg bg-[#DED8C9] dark:bg-[#33433F]"
                      aria-label="تحديد السورة المفحوصة"
                    />

                    <button
                      type="button"
                      onClick={() => setInspectedSurahNumber(prev => Math.min(114, prev + 1))}
                      disabled={inspectedSurahNumber >= 114}
                      className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans text-[#0F1419] dark:text-[#F4F0E7] disabled:opacity-40 cursor-pointer flex items-center gap-1"
                      title="السورة التالية"
                    >
                      <span>التالية</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quick Jump Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-sans">
                    <span className="text-[#7B8885] dark:text-[#7D8C87] text-[10px]">قفز سريع:</span>
                    <button
                      type="button"
                      onClick={() => setInspectedSurahNumber(1)}
                      className={`px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer ${
                        inspectedSurahNumber === 1 
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470]' 
                          : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      الفاتحة (1)
                    </button>

                    {topSurah && (
                      <button
                        type="button"
                        onClick={() => setInspectedSurahNumber(topSurah.number)}
                        className={`px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer ${
                          inspectedSurahNumber === topSurah.number 
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470]' 
                            : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        أعلى سورة: {getCleanSurahName(topSurah.rawName)} ({topSurah.countInSurah})
                      </button>
                    )}

                    {midpointSurah && (
                      <button
                        type="button"
                        onClick={() => setInspectedSurahNumber(midpointSurah.number)}
                        className={`px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer ${
                          inspectedSurahNumber === midpointSurah.number 
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470]' 
                            : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        نقطة المنتصف 50%: {formatSurahName(midpointSurah.rawName)}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setInspectedSurahNumber(114)}
                      className={`px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer ${
                        inspectedSurahNumber === 114 
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470]' 
                          : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      الناس (114)
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Synchronized 114 Surahs Panel (4 Cols) */}
            <div className="lg:col-span-4 w-full min-w-0">
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col h-auto lg:h-[480px]">
                {/* Panel Header */}
                <div className="pb-2.5 mb-2 border-b border-[#DED8C9] dark:border-[#33433F] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-sans font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#2B7470]" />
                      <span>قائمة سور المصحف الشريف</span>
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                      {filteredMushafSurahs.length} سورة
                    </span>
                  </div>

                  {/* Search Field */}
                  <SearchField
                    value={surahSearchQuery}
                    onChangeValue={setSurahSearchQuery}
                    placeholder="ابحث باسم السورة أو رقمها..."
                    sizeVariant="sm"
                  />
                  {surahSearchQuery.trim() && surahSearchParsed.kind === 'invalid' && (
                    <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                      {surahSearchParsed.error}
                    </p>
                  )}

                  {/* Filter Chips */}
                  <div className="flex flex-wrap gap-1 text-[10px] font-sans">
                    <button
                      type="button"
                      onClick={() => setSurahCategoryFilter('all')}
                      className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                        surahCategoryFilter === 'all'
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                          : 'bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      الكل (114)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurahCategoryFilter('top')}
                      className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                        surahCategoryFilter === 'top'
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                          : 'bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      الوارد فيها ({accumulationLetterSummary.surahsWithLetter})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurahCategoryFilter('zero')}
                      className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                        surahCategoryFilter === 'zero'
                          ? 'bg-[#BE123C] text-[#F4F0E7] dark:bg-[#F43F5E]'
                          : 'bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      الخالية ({zeroCountSurahs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurahCategoryFilter('meccan')}
                      className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                        surahCategoryFilter === 'meccan'
                          ? 'bg-[#B8935F] text-[#F4F0E7] dark:bg-[#C5A16A]'
                          : 'bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      مكية
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurahCategoryFilter('medinan')}
                      className={`px-2 py-0.5 rounded-[4px] transition-colors cursor-pointer ${
                        surahCategoryFilter === 'medinan'
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                          : 'bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      مدنية
                    </button>
                  </div>
                </div>

                {/* Scrollable Surah Items */}
                <div className="flex-1 overflow-y-auto max-h-72 lg:max-h-none space-y-1 pr-0.5 text-xs font-sans">
                  {filteredMushafSurahs.map(item => {
                    const isSelected = item.number === inspectedSurahNumber;
                    const itemProgress = accumulationLetterSummary.totalCount > 0 
                      ? ((item.cumulativeTotal / accumulationLetterSummary.totalCount) * 100).toFixed(1)
                      : '0';

                    return (
                      <div
                        key={item.number}
                        onClick={() => setInspectedSurahNumber(item.number)}
                        className={`p-2 rounded-[6px] border transition-colors cursor-pointer flex items-center justify-between min-h-[40px] ${
                          isSelected 
                            ? 'bg-[#E8F1EF] dark:bg-[#163330] border-[#1A5C5C] dark:border-[#2B7470] text-[#0F1419] dark:text-[#F4F0E7]' 
                            : 'bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F1ECE0] dark:hover:bg-[#1F2E2D] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono tabular-nums text-[#7B8885] w-6 text-center">
                            {item.number}
                          </span>
                          <span className="font-heading text-sm font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                            {item.rawName}
                          </span>
                          <span className={`text-[9px] px-1 py-0.2 rounded-[4px] border ${
                            item.type === 'مكية'
                              ? 'border-[#B8935F]/40 text-[#8C6B37] dark:text-[#C5A16A]'
                              : 'border-[#1A5C5C]/30 text-[#1A5C5C] dark:text-[#79A9A0]'
                          }`}>
                            {item.type}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 text-left font-mono text-[11px]">
                          <div>
                            <span className="text-[9px] text-[#7B8885] block">بالسورة:</span>
                            <span className={`font-semibold tabular-nums ${item.countInSurah === 0 ? 'text-[#7B8885]' : 'text-[#0F1419] dark:text-[#F4F0E7]'}`}>
                              {item.countInSurah}
                            </span>
                          </div>
                          <div>
                            <span className="text-[9px] text-[#7B8885] block">التراكم:</span>
                            <span className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                              {item.cumulativeTotal}
                            </span>
                            <span className="text-[9px] text-[#7B8885] block tabular-nums">({itemProgress}%)</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {filteredMushafSurahs.length === 0 && (
                    <div className="p-4 text-center text-xs text-[#7B8885]">
                      لا توجد سور مطابقة لخيارات البحث والتصفية
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </ResearchCard>

      {/* 3. QUANTITATIVE STATISTICAL BENCHMARKS (P50 & P80 PARETO) */}
      {chartMode === 'surahs-curve' && (
        <ResearchCard padding="md" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
            <h3 className="text-sm font-bold font-sans text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A]" />
              <span>معايير تركز الحروف وظاهرة باريتو القرآنية (Pareto Concentration Benchmarks)</span>
            </h3>
            <span className="text-[11px] font-sans text-[#7B8885] dark:text-[#7D8C87]">
              حساب إحصائي دقيق: كم حرفاً يستوعب نصف و80% من حروف السورة؟
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {concentrationStats.map((c, idx) => {
              const color = SURAH_PALETTE[idx % SURAH_PALETTE.length];
              return (
                <div 
                  key={c.surah.number}
                  className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/30 dark:bg-[#142825]/40 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span 
                        className="w-2.5 h-2.5 rounded-full shrink-0" 
                        style={{ backgroundColor: isLight ? color.hex : color.darkHex }} 
                      />
                      <strong className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatSurahName(c.surah.name)}
                      </strong>
                    </div>
                    <span className="text-[10px] font-mono text-[#7B8885] dark:text-[#7D8C87]">
                      {c.surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • {c.surah.totalChars.toLocaleString('en-US')} حرف
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs pt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">نقطة النصف 50% (P50):</span>
                      <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                        {c.p50Letters} حروف فقط 
                        <span className="text-[10px] font-normal text-[#7B8885] mr-1">
                          («{c.p50Chars.join('»، «')}»)
                        </span>
                      </strong>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">نقطة باريتو 80% (P80):</span>
                      <strong className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                        {c.p80Letters} حرفاً
                        <span className="text-[10px] font-normal text-[#7B8885] mr-1">
                          («{c.p80Chars.join('»، «')}»)
                        </span>
                      </strong>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">تنوع الحروف المستخدمة:</span>
                      <span className="font-mono tabular-nums font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {c.distinctCount} حرفاً من {totalLettersCount}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] pt-0.5 leading-relaxed">
                      {c.distinctCount <= 18 || c.p50Letters <= 4 
                        ? 'تركز صوتي هائل: عدد محدود جداً من الحروف يهيمن على النسيج الصوتي للسورة.'
                        : 'توزيع صوتي رحب: تتوزع الكلمات على طيف أوسع ومتجانس من مخارج الهجاء.'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </ResearchCard>
      )}


      {/* 5. SCHOLARLY METHODOLOGY & PARETO GUIDE (ACCORDION) */}
      <ResearchCard padding="none" className="overflow-hidden">
        <button
          type="button"
          onClick={() => setShowExplainer(prev => !prev)}
          className="w-full p-4 flex items-center justify-between text-right cursor-pointer transition-colors hover:bg-[#F1ECE0]/50 dark:hover:bg-[#142825]/50"
          aria-expanded={showExplainer}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-[6px] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#163330] dark:text-[#79A9A0]">
              <HelpCircle className="w-5 h-5 shrink-0" />
            </div>
            <div>
              <div className="text-sm font-bold font-sans text-[#0F1419] dark:text-[#F4F0E7]">
                دليل فهم منحنى الكثافة التراكمية للحروف وقاعدة باريتو القرآنية
              </div>
              <div className="text-[11px] font-sans text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                {showExplainer ? 'انقر لطي الشرح العلمي' : 'انقر لاستعراض الأسس الإحصائية، وأنماط الترتيب، وجدول التواتر القرآني العام'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-sans text-[#53605E] dark:text-[#B7C1BC]">
            <span>{showExplainer ? 'إخفاء الشرح' : 'عرض الشرح'}</span>
            {showExplainer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        {showExplainer && (
          <div className="px-4 pb-5 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] text-xs font-sans space-y-3.5 leading-relaxed text-[#53605E] dark:text-[#B7C1BC]">
            <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1">
              <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0] block text-sm">
                ١. ما هو المنحنى التراكمي (Cumulative Distribution Curve)؟
              </span>
              <p className="text-[11px] leading-relaxed">
                المنحنى يبدأ دائماً من الصفر (أول حرف)، ومع إضافة الفئات واحدةً تلو الأخرى تتصاعد النسبة التراكمية تدريجياً حتى تصل إلى <strong className="text-[#0F1419] dark:text-[#F4F0E7]">100%</strong> (أو كامل عدد وحدات السورة) عند استيعاب جميع الفئات النشطة ({totalLettersCount}).
              </p>
            </div>

            <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1">
              <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0] block text-sm">
                ٢. سر الصعود السريع في البداية (قاعدة باريتو القرآنية 80/20):
              </span>
              <p className="text-[11px] leading-relaxed">
                في المتن القرآني الكريم، تتركز الكلمات في عدد قليل جداً من الحروف؛ حيث تكفي <strong className="text-[#0F1419] dark:text-[#F4F0E7]">4 إلى 5 أحرف فقط</strong> (مثل الألف واللام والميم والنون) لتغطية أكثر من <strong className="text-[#0F1419] dark:text-[#F4F0E7]">50%</strong> من حروف السورة، وتكفي <strong className="text-[#0F1419] dark:text-[#F4F0E7]">7 إلى 11 حرفاً</strong> فقط لتغطية <strong className="text-[#0F1419] dark:text-[#F4F0E7]">80%</strong> من إجمالي حروف السورة، وهو ما يفسر الانحناء الصاعد الحاد في الثلث الأول من الرسم البياني.
              </p>
            </div>

            <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2">
              <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] block text-sm">
                ٣. الفرق بين أنماط الترتيب الأربعة على المحور الأفقي (س):
              </span>
              <ul className="list-disc list-inside space-y-1.5 text-[11px]">
                <li>
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">منحنى باريتو للسورة (تنازلي ذاتي):</strong> يرتب فئات كل سورة على حدة من الأكثر تكراراً فيها إلى الأقل (من الرتبة #1 إلى #{totalLettersCount}). هذا هو الوضع الأدق للمقارنة ومعرفة سرعة تركز الأصوات ومعامل باريتو لكل سورة.
                </li>
                <li>
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">التواتر القرآني العام (ا، ل، ن، م...):</strong> يثبت الحروف بترتيب ورودها الإجمالي في القرآن كاملاً، مما يجعله خطاً مرجعياً (Baseline) يوضح هل السورة تسير على النسق القرآني العام أم تتفرد ببناء صوتي خاص.
                </li>
                <li>
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">أبجدية (أبجد هوّز):</strong> الترتيب الأبجدي السامي التاريخي القديم المستخدم في حساب الجُمّل وتشفير المخطوطات.
                </li>
                <li>
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الترتيب الهجائي (أ - ي):</strong> الترتيب الألفبائي الصرفي المدرسي المعتاد (نصر بن عاصم) لتتبع توزع حروف السورة حسب شكلها المعجمي.
                </li>
              </ul>
            </div>

            {/* General Quranic Frequency Letter Breakdown */}
            <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/40 dark:bg-[#142825]/40 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>٤. جدول التواتر القرآني العام ورتب الشيوع الإحصائي ({totalLettersCount} حرفاً):</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5 font-mono text-[10px]">
                {quranLetterFreqRanked.list.map((item, idx) => (
                  <div 
                    key={item.letter}
                    className={`p-2 rounded-[6px] border flex flex-col justify-between transition-colors ${
                      idx < 4 
                        ? 'bg-[#E8F1EF] dark:bg-[#163330] border-[#1A5C5C]/40 dark:border-[#2B7470]/50 text-[#0F1419] dark:text-[#F4F0E7]' 
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] text-[#7B8885]">#{idx + 1}</span>
                      <span className="font-heading text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">{item.letter}</span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between pt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
                      <span className="text-[9px] text-[#7B8885]">{item.pct}%</span>
                      <strong className="tabular-nums">{item.count.toLocaleString('en-US')}</strong>
                    </div>
                  </div>
                ))}
              </div>

              {(() => {
                const top4 = quranLetterFreqRanked.list.slice(0, 4);
                const top6Extra = quranLetterFreqRanked.list.slice(4, 6);
                const totalAll = quranLetterFreqRanked.totalAll || 1;
                const top4Count = top4.reduce((sum, item) => sum + item.count, 0);
                const top6Count = top4Count + top6Extra.reduce((sum, item) => sum + item.count, 0);
                const top4Pct = ((top4Count / totalAll) * 100).toFixed(1);
                const top6Pct = ((top6Count / totalAll) * 100).toFixed(1);
                const top4Names = top4.map(item => item.letter).join('، ');
                const next2Names = top6Extra.map(item => item.letter).join('، ');
                return (
                  <div className="pt-1 space-y-1 text-[11px]">
                    <p>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">• التركز الهائل:</strong> الفئات الأربعة الأولى فقط ({top4Names}) تستوعب وحدها نحو <strong>{top4Pct}%</strong> من إجمالي الوحدات المختارة
                      {top6Extra.length > 0 && (
                        <>! ومع إضافة الفئتين التاليتين ({next2Names}) تبلغ النسبة <strong>{top6Pct}%</strong></>
                      )}
                      .
                    </p>
                    <p>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">• الارتباط بالحروف المقطعة:</strong> هذه الحروف الأكثر وروداً تقع في صميم فواتح السور النورانية (الم، الر، المر، طسم، حم، ن)، في تناغم بين مفتتح السورة وجوهر النسيج اللغوي القرآني.
                    </p>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </ResearchCard>
    </div>
  );
};
