import React, { useState, useMemo, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { SurahData, QuranAyah, LetterStatsData } from '../types';
import { MuqattaatSurahMeta } from '../utils/surahFamilies';
import { ARABIC_LETTER_NAMES, formatSurahName } from '../utils/arabic';
import type { MuqattaatHeatmapExportState } from '../export';
import {
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { normalizeArabicChar } from '../utils/verseLetterAnalysis';
import { getHeatmapColorByRatio, getHeatmapStops } from '../design/heatmapPalette';

import {
  Sparkles,
  Grid,
  BarChart3,
  TrendingUp,
  BookOpen,
  Search,
  Award,
  CheckCircle2,
  Filter,
  ArrowUpDown,
  SlidersHorizontal
} from 'lucide-react';

interface MuqattaatVerseHeatmapProps {
  surahData: SurahData;
  muqattaatMeta: MuqattaatSurahMeta;
  ayahs: QuranAyah[];
  letterStats?: LetterStatsData;
  onOpenInReader?: (surahNumber: number, ayahNumber?: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  onExportStateChange?: (state: MuqattaatHeatmapExportState) => void;
}

export interface MuqattaatSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export interface AyahLetterDistribution {
  ayahNumber: number;
  textUthmani: string;
  textSimple: string;
  totalLetters: number;
  openingLetterCounts: Record<string, number>;
  totalOpeningCount: number;
  densityPct: number;
  hasAllLetters: boolean;
  page?: number;
  juz?: number;
}

/**
 * Counts the 28 standard Arabic letters in an Ayah text according to Normalization v1.0.0
 */
function countAyahLetters(text: string): { counts: Record<string, number>; total: number } {
  const counts: Record<string, number> = {};
  let total = 0;
  if (!text) return { counts, total: 0 };

  for (let i = 0; i < text.length; i++) {
    const letter = normalizeArabicChar(text[i]);
    if (letter) {
      counts[letter] = (counts[letter] || 0) + 1;
      total++;
    }
  }

  return { counts, total };
}

export function filterMuqattaatVerseList(
  versesData: AyahLetterDistribution[],
  listSearch: string,
  searchOptions: MuqattaatSearchOptions
): AyahLetterDistribution[] {
  const q = listSearch.trim();
  if (!q) return versesData;
  const effectiveQ = listSearch;
  const parsed = parseSearchQuery(effectiveQ, { mode: searchOptions.mode });
  if (parsed.kind === 'invalid') return [];
  const engine = getSharedSearchEngine();
  return versesData.filter(
    v =>
      parsed.terms.some(t => v.ayahNumber.toString() === t) ||
      engine.isTextMatch(v.textUthmani || v.textSimple, effectiveQ, searchOptions)
  );
}

export const MuqattaatVerseHeatmap: React.FC<MuqattaatVerseHeatmapProps> = ({
  surahData,
  muqattaatMeta,
  ayahs,
  letterStats,
  onOpenInReader,
  unifiedSearch: externalUnifiedSearch,
  onExportStateChange
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const isLight = theme === 'light';

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [showSearchOptions, setShowSearchOptions] = useState<boolean>(false);

  // Selected letter filter: 'all' or one specific letter (e.g. 'ا', 'ل', 'م')
  const [selectedLetter, setSelectedLetter] = useState<string>('all');
  // Metric display: 'density' (%) or 'count' (raw occurrences)
  const [metricMode, setMetricMode] = useState<'density' | 'count'>('density');
  // Visual presentation tab: 'grid' | 'quarters' | 'list'
  const [viewMode, setViewMode] = useState<'grid' | 'quarters' | 'list'>('grid');
  // Active hovered/clicked verse for the inspector drawer
  const [activeAyahNumber, setActiveAyahNumber] = useState<number | null>(null);
  // Search filter for verse list
  const [listSearch, setListSearch] = useState<string>('');
  // Sort order for verse list
  const [listSort, setListSort] = useState<'number' | 'density-desc' | 'density-asc' | 'count-desc'>('number');

  // 1. Overall Surah Letter Rankings for the 28 Arabic letters
  const surahLetterRankings = useMemo(() => {
    const plainCounts = surahData.letters?.plainCounts || {};
    const totalChars = surahData.totalChars || surahData.letters?.totalLettersPlain || 1;

    const allSorted = Object.entries(plainCounts)
      .map(([letter, count]) => ({
        letter,
        name: ARABIC_LETTER_NAMES[letter] || letter,
        count: count as number,
        percentage: Number((((count as number) / totalChars) * 100).toFixed(2))
      }))
      .sort((a, b) => b.count - a.count);

    return allSorted.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }, [surahData]);

  // Combined stats for the opening letters in the entire surah
  const openingLettersOverview = useMemo(() => {
    const totalChars = surahData.totalChars || surahData.letters?.totalLettersPlain || 1;
    let totalOpeningLettersCount = 0;

    const openingDetails = muqattaatMeta.letters.map(letter => {
      const rankInfo = surahLetterRankings.find(r => r.letter === letter);
      const count = rankInfo ? rankInfo.count : 0;
      const rank = rankInfo ? rankInfo.rank : 28;
      const percentage = Number(((count / totalChars) * 100).toFixed(2));
      totalOpeningLettersCount += count;

      return {
        letter,
        name: ARABIC_LETTER_NAMES[letter] || letter,
        count,
        rank,
        percentage,
        isTop3: rank <= 3,
        isTop5: rank <= 5
      };
    });

    const combinedPercentage = Number(((totalOpeningLettersCount / totalChars) * 100).toFixed(2));
    const allInTop5 = openingDetails.every(d => d.isTop5);

    return {
      totalOpeningLettersCount,
      combinedPercentage,
      openingDetails,
      allInTop5,
      surahTotalChars: totalChars
    };
  }, [surahData, muqattaatMeta, surahLetterRankings]);

  // 2. Verse-by-verse calculations
  const versesData: AyahLetterDistribution[] = useMemo(() => {
    if (!ayahs || ayahs.length === 0) return [];

    return ayahs.map(ayah => {
      const { counts, total } = countAyahLetters(ayah.textUthmani || ayah.textSimple || '');
      const openingCounts: Record<string, number> = {};
      let totalOpening = 0;
      let presentCount = 0;

      muqattaatMeta.letters.forEach(letter => {
        const c = counts[letter] || 0;
        openingCounts[letter] = c;
        totalOpening += c;
        if (c > 0) presentCount++;
      });

      const density = total > 0 ? Number(((totalOpening / total) * 100).toFixed(1)) : 0;
      const hasAll = presentCount === muqattaatMeta.letters.length;

      return {
        ayahNumber: ayah.numberInSurah,
        textUthmani: ayah.textUthmani,
        textSimple: ayah.textSimple,
        totalLetters: total,
        openingLetterCounts: openingCounts,
        totalOpeningCount: totalOpening,
        densityPct: density,
        hasAllLetters: hasAll,
        page: ayah.page,
        juz: ayah.juz
      };
    });
  }, [ayahs, muqattaatMeta]);

  // Active value extractor based on selected letter & metric
  const getValueForAyah = (item: AyahLetterDistribution): number => {
    if (selectedLetter === 'all') {
      return metricMode === 'density' ? item.densityPct : item.totalOpeningCount;
    }
    const count = item.openingLetterCounts[selectedLetter] || 0;
    if (metricMode === 'density') {
      return item.totalLetters > 0 ? Number(((count / item.totalLetters) * 100).toFixed(1)) : 0;
    }
    return count;
  };

  // 3. Peak and summary statistics across verses
  const verseMetricsSummary = useMemo(() => {
    if (versesData.length === 0) {
      return {
        peakAyah: null,
        minAyah: null,
        avgDensity: 0,
        avgCount: 0,
        versesWithAllLetters: 0,
        versesWithAllLettersPct: 0,
        versesWithAnyLetters: 0,
        maxCalculatedValue: 1
      };
    }

    let peakAyah = versesData[0];
    let minAyah = versesData[0];
    let maxVal = -1;
    let minVal = Infinity;
    let sumDensity = 0;
    let sumCount = 0;
    let withAll = 0;
    let withAny = 0;

    versesData.forEach(v => {
      const val = getValueForAyah(v);
      if (val > maxVal) {
        maxVal = val;
        peakAyah = v;
      }
      if (val < minVal) {
        minVal = val;
        minAyah = v;
      }
      sumDensity += v.densityPct;
      sumCount += v.totalOpeningCount;
      if (v.hasAllLetters) withAll++;
      if (v.totalOpeningCount > 0) withAny++;
    });

    const avgDensity = Number((sumDensity / versesData.length).toFixed(1));
    const avgCount = Number((sumCount / versesData.length).toFixed(1));
    const withAllPct = Number(((withAll / versesData.length) * 100).toFixed(1));

    return {
      peakAyah,
      minAyah,
      avgDensity,
      avgCount,
      versesWithAllLetters: withAll,
      versesWithAllLettersPct: withAllPct,
      versesWithAnyLetters: withAny,
      maxCalculatedValue: maxVal > 0 ? maxVal : 1
    };
  }, [versesData, selectedLetter, metricMode]);

  // 4. Surah Quarters breakdown (أرباع السورة الأربعة لبيان التوزيع الهيكلي)
  const quartersDistribution = useMemo(() => {
    if (versesData.length === 0) return [];
    const n = versesData.length;
    const quarterSize = Math.ceil(n / 4);

    const quarters = [
      { id: 1, name: 'الربع الأول (البداية والمطلع)', from: 1, to: Math.min(quarterSize, n) },
      { id: 2, name: 'الربع الثاني (تنامي السياق)', from: quarterSize + 1, to: Math.min(quarterSize * 2, n) },
      { id: 3, name: 'الربع الثالث (عمق السورة)', from: quarterSize * 2 + 1, to: Math.min(quarterSize * 3, n) },
      { id: 4, name: 'الربع الرابع (الخاتمة والفواصل)', from: quarterSize * 3 + 1, to: n }
    ];

    return quarters.map(q => {
      const slice = versesData.slice(q.from - 1, q.to);
      const totalCharsInQ = slice.reduce((acc, v) => acc + v.totalLetters, 0);
      const totalOpeningInQ = slice.reduce((acc, v) => {
        if (selectedLetter === 'all') return acc + v.totalOpeningCount;
        return acc + (v.openingLetterCounts[selectedLetter] || 0);
      }, 0);

      const density = totalCharsInQ > 0 ? Number(((totalOpeningInQ / totalCharsInQ) * 100).toFixed(2)) : 0;
      const avgPerVerse = slice.length > 0 ? Number((totalOpeningInQ / slice.length).toFixed(1)) : 0;

      return {
        ...q,
        verseCount: slice.length,
        totalCharsInQ,
        totalOpeningInQ,
        density,
        avgPerVerse
      };
    });
  }, [versesData, selectedLetter]);

  // Selected ayah for inspector (defaults to peak ayah if none explicitly clicked)
  const inspectedAyah = useMemo(() => {
    if (activeAyahNumber !== null) {
      return versesData.find(v => v.ayahNumber === activeAyahNumber) || versesData[0];
    }
    return verseMetricsSummary.peakAyah || versesData[0];
  }, [versesData, activeAyahNumber, verseMetricsSummary]);

  const activeSearchOptions = useMemo<MuqattaatSearchOptions>(
    () => ({
      mode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    }),
    [
      unifiedSearch.searchMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  const listSearchParsed = useMemo(
    () => parseSearchQuery(listSearch, { mode: unifiedSearch.searchMode }),
    [listSearch, unifiedSearch.searchMode]
  );

  // Filtered & sorted verse list
  const filteredVerseList = useMemo(() => {
    const list = [...filterMuqattaatVerseList(versesData, listSearch, activeSearchOptions)];

    if (listSort === 'number') {
      list.sort((a, b) => a.ayahNumber - b.ayahNumber);
    } else if (listSort === 'density-desc') {
      list.sort((a, b) => getValueForAyah(b) - getValueForAyah(a));
    } else if (listSort === 'density-asc') {
      list.sort((a, b) => getValueForAyah(a) - getValueForAyah(b));
    } else if (listSort === 'count-desc') {
      list.sort((a, b) => b.totalOpeningCount - a.totalOpeningCount);
    }

    return list;
  }, [versesData, listSearch, activeSearchOptions, listSort, selectedLetter, metricMode]);

  useEffect(() => {
    if (!onExportStateChange) return;
    onExportStateChange({
      surahNumber: muqattaatMeta.surahNumber,
      versesData,
      filteredVerseList,
      quartersDistribution,
      surahLetterRankings,
      openingLettersOverview,
      selectedLetter,
      metricMode,
      listSearch,
      listSort,
      searchMode: unifiedSearch.searchMode,
    });
  }, [
    onExportStateChange,
    muqattaatMeta.surahNumber,
    versesData,
    filteredVerseList,
    quartersDistribution,
    surahLetterRankings,
    openingLettersOverview,
    selectedLetter,
    metricMode,
    listSearch,
    listSort,
    unifiedSearch.searchMode,
  ]);

  // Heatmap cell color generator using the unified 7-stop palette (from LettersLab)
  const getCellBgClass = (val: number, maxVal: number) => {
    const ratio = Math.min(1, val / (maxVal || 1));
    const stop = getHeatmapColorByRatio(ratio, !isDark, val === 0);
    return `${stop.className} shadow-2xs`;
  };

  return (
    <div className="p-5 rounded-[8px] border transition-all bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] shadow-xs">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-[6px] flex items-center justify-center border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
            <TrendingUp className="w-5 h-5 text-[#1A5C5C] dark:text-[#C5A16A]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
              <h3 className="text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
                إحصاءات وخريطة توزع حروف ({muqattaatMeta.openingText}) في آيات {formatSurahName(surahData.name)}
              </h3>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] text-xs font-mono font-bold border border-[#B8935F]/40">
                {surahData.totalAyahs} آية
              </span>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1 max-w-2xl leading-relaxed font-sans-arabic">
              تحليل توزيعي وكثافي دقيق لحروف الفاتحة المقطعة عبر سائر آيات السورة، لقياس مدى هيمنتها ومواقع قممها ونقاط تمركزها الصوتي واللفظي.
            </p>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1.5 bg-[#F7F4EA] dark:bg-[#121C1B] p-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] shrink-0 self-start md:self-auto">
          <button
            onClick={() => setViewMode('grid')}
            className={`px-3 py-1.5 rounded-[4px] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            خريطة الآيات
          </button>
          <button
            onClick={() => setViewMode('quarters')}
            className={`px-3 py-1.5 rounded-[4px] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'quarters'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            أرباع السورة
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-[4px] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            جدول الآيات
          </button>
        </div>
      </div>

      {/* 1. Macro KPIs Cards: Full Surah Opening Letter Statistics */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Total Opening Occurrences */}
        <div className="p-3 rounded-[6px] border bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
            <span>مجموع حروف الفاتحة:</span>
            <Sparkles className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
              {openingLettersOverview.totalOpeningLettersCount.toLocaleString()}
            </span>
            <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">حرفاً</span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
            من إجمالي {openingLettersOverview.surahTotalChars.toLocaleString()} حرف بالسورة
          </div>
        </div>

        {/* Combined Density % */}
        <div className="p-3 rounded-[6px] border bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
            <span>كثافة حروف الفاتحة بالسورة:</span>
            <Award className="w-3.5 h-3.5 text-[#15803D] dark:text-[#22C55E]" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold font-mono text-[#15803D] dark:text-[#22C55E]">
              {openingLettersOverview.combinedPercentage}%
            </span>
          </div>
          <div className="mt-1 text-[10px] text-[#15803D] dark:text-[#22C55E] font-medium truncate">
            {openingLettersOverview.combinedPercentage >= 35 ? 'كثافة مهيمنة جداً' : 'كثافة متوازنة'}
          </div>
        </div>

        {/* Verses with ALL Opening Letters */}
        <div className="p-3 rounded-[6px] border bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
            <span>الآيات الجامعة لكافة الحروف:</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
              {verseMetricsSummary.versesWithAllLetters}
            </span>
            <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">آية</span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
            تمثل {verseMetricsSummary.versesWithAllLettersPct}% من آيات السورة
          </div>
        </div>

        {/* Peak Density Verse */}
        <div className="p-3 rounded-[6px] border bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]">
          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
            <span>ذروة الكثافة في آية:</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A]" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold font-mono text-[#8C6B37] dark:text-[#C5A16A]">
              {verseMetricsSummary.peakAyah ? `${verseMetricsSummary.peakAyah.densityPct}%` : '—'}
            </span>
            <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
              (آية {verseMetricsSummary.peakAyah?.ayahNumber})
            </span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#7D8C87] truncate">
            متوسط الكثافة: {verseMetricsSummary.avgDensity}% / آية
          </div>
        </div>
      </div>

      {/* 2. Opening Letters Ranking Badges */}
      <div className="mt-3 p-3 rounded-[8px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#0F1419] dark:text-[#F4F0E7]">ترتيب حروف الفاتحة بين حروف المعجم الـ 28 في السورة:</span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {openingLettersOverview.openingDetails.map(d => (
            <div 
              key={d.letter}
              className={`px-2.5 py-1 rounded-[6px] border text-xs flex items-center gap-1.5 ${
                d.isTop3 
                  ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 border-[#1A5C5C]/30 dark:border-[#2B7470]/40 text-[#1A5C5C] dark:text-[#C5A16A] font-bold' 
                  : d.isTop5 
                  ? 'bg-[#1A5C5C]/5 dark:bg-[#2B7470]/15 border-[#1A5C5C]/20 dark:border-[#2B7470]/30 text-[#1A5C5C] dark:text-[#C5A16A]' 
                  : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
              }`}
            >
              <span className="w-5 h-5 rounded-[4px] bg-[#EDE8D8] dark:bg-[#162C29] text-center font-mono font-bold leading-5 text-[#0F1419] dark:text-[#F4F0E7]">
                {d.letter}
              </span>
              <span>{d.name}</span>
              <span className="text-[10px] font-mono px-1 rounded-[3px] bg-[#EDE8D8] dark:bg-[#162C29] text-[#53605E] dark:text-[#B7C1BC]">
                الرتبة #{d.rank}
              </span>
              <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">({d.count} مرة)</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Heatmap Controls Toolbar */}
      <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-[8px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
        {/* Letter Selector Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-[#53605E] dark:text-[#B7C1BC] ml-1">تحديد الحرف:</span>
          <button
            onClick={() => setSelectedLetter('all')}
            className={`px-2.5 py-1 rounded-[6px] text-xs font-bold transition-all cursor-pointer ${
              selectedLetter === 'all'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : 'bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            كافة حروف الفاتحة ({muqattaatMeta.openingText})
          </button>
          {muqattaatMeta.letters.map(letter => (
            <button
              key={letter}
              onClick={() => setSelectedLetter(letter)}
              className={`px-2.5 py-1 rounded-[6px] text-xs font-mono font-bold transition-all flex items-center gap-1 cursor-pointer ${
                selectedLetter === letter
                  ? 'bg-[#1A5C5C] text-white shadow-xs'
                  : 'bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <span>حرف {letter}</span>
              <span className="text-[10px] opacity-75">({ARABIC_LETTER_NAMES[letter] || letter})</span>
            </button>
          ))}
        </div>

        {/* Metric Selector Toggle */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">المقياس:</span>
          <div className="flex items-center bg-[#F1ECE0] dark:bg-[#142825] rounded-[6px] p-0.5 border border-[#DED8C9] dark:border-[#33433F]">
            <button
              onClick={() => setMetricMode('density')}
              className={`px-2.5 py-0.5 rounded-[4px] text-xs font-semibold transition-all cursor-pointer ${
                metricMode === 'density' ? 'bg-[#1A5C5C] text-white shadow-xs' : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              نسبة الكثافة (%)
            </button>
            <button
              onClick={() => setMetricMode('count')}
              className={`px-2.5 py-0.5 rounded-[4px] text-xs font-semibold transition-all cursor-pointer ${
                metricMode === 'count' ? 'bg-[#1A5C5C] text-white shadow-xs' : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              التكرار المطلق (عدد)
            </button>
          </div>
        </div>
      </div>

      {/* 4. MAIN CONTENT AREA ACCORDING TO VIEW MODE */}

      {/* VIEW 1: VERSE HEATMAP GRID */}
      {viewMode === 'grid' && (
        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between text-xs text-[#53605E] dark:text-[#B7C1BC]">
            <div>
              <span>انقر أو مرر الفأرة فوق أي آية للاطلاع على إحصائياتها الدقيقة ونصها الشريف:</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono">
              <span className="text-xs">تدرج الكثافة:</span>
              <div className="flex items-center gap-1">
                {getHeatmapStops(!isDark).map((stop) => (
                  <span
                    key={stop.level}
                    className={`px-1.5 py-0.5 rounded-[3px] border text-[9.5px] ${stop.className}`}
                  >
                    {stop.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Heatmap Grid Matrix */}
          <div className="p-3 rounded-[8px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] max-h-[360px] overflow-y-auto">
            <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-14 lg:grid-cols-18 gap-1.5">
              {versesData.map(v => {
                const val = getValueForAyah(v);
                const isInspected = inspectedAyah?.ayahNumber === v.ayahNumber;
                const cellBg = getCellBgClass(val, verseMetricsSummary.maxCalculatedValue);

                return (
                  <button
                    key={v.ayahNumber}
                    onClick={() => setActiveAyahNumber(v.ayahNumber)}
                    onMouseEnter={() => setActiveAyahNumber(v.ayahNumber)}
                    className={`h-9 rounded-[6px] border text-center font-mono text-[11px] transition-all flex flex-col items-center justify-center relative group cursor-pointer ${cellBg} ${
                      isInspected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] scale-105 z-10' : 'hover:scale-105'
                    }`}
                    title={`آية ${v.ayahNumber}: ${val}${metricMode === 'density' ? '%' : ''}`}
                  >
                    <span className="text-[10px] leading-none opacity-80">{v.ayahNumber}</span>
                    <span className="text-[9px] font-bold leading-none mt-0.5">
                      {metricMode === 'density' ? `${Math.round(val)}%` : val}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inspected Ayah Detailed Card */}
          {inspectedAyah && (
            <div className="p-4 rounded-[8px] border transition-all bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#DED8C9] dark:border-[#33433F]">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 text-[#1A5C5C] dark:text-[#C5A16A] font-mono font-bold text-xs flex items-center justify-center border border-[#1A5C5C]/30 dark:border-[#2B7470]/40">
                    {inspectedAyah.ayahNumber}
                  </span>
                  <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    تفاصيل الآية {inspectedAyah.ayahNumber} من {formatSurahName(surahData.name)}
                  </span>
                  {inspectedAyah.page && (
                    <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      (صفحة {inspectedAyah.page} - جزء {inspectedAyah.juz})
                    </span>
                  )}
                  {inspectedAyah.hasAllLetters && (
                    <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-semibold bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/40">
                      جامعة لكافة حروف الفاتحة
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    كثافة حروف الفاتحة:{' '}
                    <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] font-mono text-sm">
                      {inspectedAyah.densityPct}%
                    </span>
                  </span>
                  {onOpenInReader && (
                    <button
                      onClick={() => onOpenInReader(surahData.number, inspectedAyah.ayahNumber)}
                      className="px-2.5 py-1 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#1A5C5C] hover:text-white text-[#53605E] dark:text-[#B7C1BC] text-xs font-semibold flex items-center gap-1 transition-all border border-[#DED8C9] dark:border-[#33433F] cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      عرض في المصحف
                    </button>
                  )}
                </div>
              </div>

              {/* Ayah Text Display */}
              <div className="mt-3 py-2 px-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed text-right">
                {inspectedAyah.textUthmani}
              </div>

              {/* Breakdown of letters in this ayah */}
              <div className="mt-3 flex items-center gap-2 flex-wrap text-xs">
                <span className="text-[#53605E] dark:text-[#B7C1BC]">تكرار حروف الفاتحة في الآية ({inspectedAyah.totalLetters} حرفاً إجمالياً):</span>
                {muqattaatMeta.letters.map(letter => {
                  const cnt = inspectedAyah.openingLetterCounts[letter] || 0;
                  return (
                    <span 
                      key={letter}
                      className={`px-2 py-0.5 rounded-[4px] font-mono text-xs flex items-center gap-1 border ${
                        cnt > 0 
                          ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/30 dark:border-[#2B7470]/40 font-bold' 
                          : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#7D8C87]'
                      }`}
                    >
                      <span>حرف {letter}:</span>
                      <span>{cnt}</span>
                    </span>
                  );
                })}
                <span className="mr-auto font-mono text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  المجموع: <span className="text-[#1A5C5C] dark:text-[#C5A16A] font-bold">{inspectedAyah.totalOpeningCount}</span> حرفاً
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: QUARTERS STRUCTURAL DISTRIBUTION */}
      {viewMode === 'quarters' && (
        <div className="mt-4 space-y-4">
          <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
            توزيع حروف الفاتحة المقطعة على الأرباع الأربعة المتتالية للسورة (من المطلع وحتى الختام)، لرصد تطور الكثافة والنسيج الصوتي:
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {quartersDistribution.map(q => (
              <div 
                key={q.id}
                className="p-4 rounded-[8px] border bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20 text-[#1A5C5C] dark:text-[#C5A16A] font-mono text-xs font-bold flex items-center justify-center border border-[#1A5C5C]/20 dark:border-[#2B7470]/30">
                      Q{q.id}
                    </span>
                    <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">{q.name}</span>
                  </div>
                  <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-mono">
                    الآيات {q.from} - {q.to} ({q.verseCount} آية)
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[#53605E] dark:text-[#B7C1BC] text-[11px]">مجموع حروف الفاتحة:</div>
                    <div className="text-sm font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A] mt-0.5">
                      {q.totalOpeningInQ.toLocaleString()} حرفاً
                    </div>
                  </div>
                  <div>
                    <div className="text-[#53605E] dark:text-[#B7C1BC] text-[11px]">نسبة الكثافة:</div>
                    <div className="text-sm font-bold font-mono text-[#15803D] dark:text-[#22C55E] mt-0.5">
                      {q.density}%
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-3 w-full h-2 rounded-full bg-[#EDE8D8] dark:bg-[#162C29] overflow-hidden">
                  <div 
                    className="h-full rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                    style={{ width: `${Math.min(100, Math.max(0, q.density))}%` }}
                  ></div>
                </div>

                <div className="mt-2 text-[10px] text-[#53605E] dark:text-[#B7C1BC] flex justify-between">
                  <span>معدل الحروف لكل آية:</span>
                  <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7]">{q.avgPerVerse} حرف/آية</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 3: DETAILED VERSE TABLE */}
      {viewMode === 'list' && (
        <div className="mt-4 space-y-3">
          {/* List Search & Sorting Toolbar */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-col gap-1 flex-1 max-w-xs">
                <div className="relative w-full">
                  <input
                    type="text"
                    placeholder="ابحث برقم الآية أو كلماتها..."
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    className={`w-full px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none ${
                      isLight 
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]' 
                        : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder-[#7D8C87] focus:border-[#2B7470]'
                    }`}
                  />
                  <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`} />
                </div>
                {listSearch.trim() && listSearchParsed.kind === 'invalid' && (
                  <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                    {listSearchParsed.error}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowSearchOptions(v => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    showSearchOptions
                      ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                      : isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]/50'
                      : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC] hover:border-[#2B7470]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>خيارات البحث</span>
                </button>

                <span className="text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1">
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  ترتيب حسب:
                </span>
                <select
                  value={listSort}
                  onChange={(e) => setListSort(e.target.value as any)}
                  className={`px-2.5 py-1 rounded-[6px] text-xs border outline-none cursor-pointer ${
                    isLight 
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' 
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                  }`}
                >
                  <option value="number">رقم الآية (تسلسلي)</option>
                  <option value="density-desc">الأعلى كثافة (%)</option>
                  <option value="density-asc">الأقل كثافة (%)</option>
                  <option value="count-desc">الأعلى تكراراً (حروف)</option>
                </select>
              </div>
            </div>

            {showSearchOptions && (
              <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
                <SearchModeControl
                  compact
                  mode={unifiedSearch.searchMode}
                  onModeChange={unifiedSearch.setSearchMode}
                  rules={unifiedSearch.orthographicRules}
                  presets={unifiedSearch.presets}
                  activePresetId={unifiedSearch.activePresetId}
                  isCustomModified={unifiedSearch.isCustomModified}
                  isSettingsOpen={unifiedSearch.isSettingsOpen}
                  onToggleSettings={() => unifiedSearch.setIsSettingsOpen(v => !v)}
                  onUpdateRule={unifiedSearch.updateRule}
                  onApplyPreset={unifiedSearch.applyPreset}
                  onSavePreset={unifiedSearch.savePreset}
                  onDeletePreset={unifiedSearch.deletePreset}
                  onResetDefaults={unifiedSearch.resetDefaultRules}
                  mushafRasmRules={unifiedSearch.mushafRasmRules}
                  isRasmCustomModified={unifiedSearch.isRasmCustomModified}
                  isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
                  onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen(v => !v)}
                  onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
                  onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
                  onInsertRasmChar={ch => setListSearch(prev => prev + ch)}
                />
              </div>
            )}
          </div>

          {/* Verses Table */}
          <div className="overflow-x-auto max-h-[400px] overflow-y-auto border border-[#DED8C9] dark:border-[#33433F] rounded-[8px]">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 bg-[#F7F4EA] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] text-[11px] z-10">
                <tr>
                  <th className="py-2 px-3">رقم الآية</th>
                  <th className="py-2 px-3">نص الآية الشريف</th>
                  <th className="py-2 px-3">إجمالي الحروف</th>
                  <th className="py-2 px-3">تكرار حروف الفاتحة</th>
                  <th className="py-2 px-3">نسبة الكثافة</th>
                  <th className="py-2 px-3 text-center">المصحف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9] dark:divide-[#33433F] font-mono">
                {filteredVerseList.map(v => {
                  return (
                    <tr 
                      key={v.ayahNumber}
                      onClick={() => setActiveAyahNumber(v.ayahNumber)}
                      className={`transition-colors cursor-pointer ${
                        inspectedAyah?.ayahNumber === v.ayahNumber 
                          ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20' 
                          : 'hover:bg-[#FAF7EF] dark:hover:bg-[#1F2E2D]'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold text-[#1A5C5C] dark:text-[#C5A16A]">{v.ayahNumber}</td>
                      <td className="py-2.5 px-3 font-serif text-[#0F1419] dark:text-[#F4F0E7] text-sm max-w-md truncate">
                        {v.textUthmani}
                      </td>
                      <td className="py-2.5 px-3 text-[#53605E] dark:text-[#B7C1BC]">{v.totalLetters}</td>
                      <td className="py-2.5 px-3 text-[#0F1419] dark:text-[#F4F0E7] font-bold">{v.totalOpeningCount}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-12 h-1.5 rounded-full bg-[#EDE8D8] dark:bg-[#162C29] overflow-hidden">
                            <div 
                              className="h-full rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                              style={{ width: `${Math.min(100, Math.max(0, v.densityPct))}%` }}
                            ></div>
                          </div>
                          <span className="text-[#1A5C5C] dark:text-[#C5A16A] font-bold">{v.densityPct}%</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {onOpenInReader && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenInReader(surahData.number, v.ayahNumber);
                            }}
                            className="p-1 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#1A5C5C] hover:text-white text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F] transition-all cursor-pointer"
                            title="فتح الآية في المصحف"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                          </button>
                        )}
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
  );
};
