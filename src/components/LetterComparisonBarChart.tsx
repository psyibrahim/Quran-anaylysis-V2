import React, { useState, useMemo, useEffect } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  ReferenceLine,
  Cell 
} from 'recharts';
import { 
  ArrowLeftRight, 
  BarChart3, 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Layers, 
  Table, 
  ChevronDown
} from 'lucide-react';
import { SurahData, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { ARABIC_LETTER_NAMES, ARABIC_LETTERS, ABJAD_HAWWAZ_LETTERS, formatSurahName } from '../utils/arabic';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { COMPARATOR_PALETTE, ComparatorPaletteEntry } from '../utils/comparatorHelpers';
import type { LettersComparatorExportSnapshot } from '../export/phase11Adapters';

export interface LetterComparisonBarChartProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  onSelectSurah?: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
  initialSurahA?: number;
  initialSurahB?: number;
  surahANum?: number;
  surahBNum?: number;
  onSurahAChange?: (num: number) => void;
  onSurahBChange?: (num: number) => void;
  onPairChange?: (surahA: number, surahB: number) => void;
  paletteA?: ComparatorPaletteEntry;
  paletteB?: ComparatorPaletteEntry;
  hideSurahSelectors?: boolean;
  onExportStateChange?: (snapshot: LettersComparatorExportSnapshot) => void;
}

export type ComparisonMetric = 'percentage' | 'count' | 'difference';
export type ComparisonSort = 'hijai' | 'abjadi' | 'diff_desc' | 'surahA_desc' | 'surahB_desc';

/**
 * Calculates Cosine Similarity between two active-category plain percentage vectors
 */
function calculateVectorCosineSimilarity(
  vecA: Record<string, number>,
  vecB: Record<string, number>,
  letters: string[]
): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (const letter of letters) {
    const a = vecA[letter] || 0;
    const b = vecB[letter] || 0;
    dotProduct += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return Number((dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));
}

export const LetterComparisonBarChart: React.FC<LetterComparisonBarChartProps> = ({
  surahs,
  letterStats,
  initialSurahA = 1,
  initialSurahB = 112,
  surahANum: propSurahANum,
  surahBNum: propSurahBNum,
  onSurahAChange,
  onSurahBChange,
  onPairChange,
  paletteA,
  paletteB,
  hideSurahSelectors = false,
  onSelectSurah,
  onOpenInReader,
  onExportStateChange
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();

  const [internalSurahA, setInternalSurahA] = useState<number>(initialSurahA);
  const [internalSurahB, setInternalSurahB] = useState<number>(initialSurahB);

  useEffect(() => {
    if (initialSurahA) setInternalSurahA(initialSurahA);
  }, [initialSurahA]);

  useEffect(() => {
    if (initialSurahB) setInternalSurahB(initialSurahB);
  }, [initialSurahB]);

  const surahANum = propSurahANum !== undefined ? propSurahANum : internalSurahA;
  const surahBNum = propSurahBNum !== undefined ? propSurahBNum : internalSurahB;

  const handleSelectPair = (nextA: number, nextB: number) => {
    if (nextA === nextB) return;
    if (onPairChange) {
      onPairChange(nextA, nextB);
      if (propSurahANum === undefined) setInternalSurahA(nextA);
      if (propSurahBNum === undefined) setInternalSurahB(nextB);
      return;
    }
    setInternalSurahA(nextA);
    setInternalSurahB(nextB);
    if (onSurahAChange) onSurahAChange(nextA);
    if (onSurahBChange) onSurahBChange(nextB);
  };

  const handleUpdateA = (num: number) => {
    if (num === surahBNum) {
      handleSelectPair(surahBNum, surahANum);
      return;
    }
    if (onPairChange) {
      onPairChange(num, surahBNum);
      if (propSurahANum === undefined) setInternalSurahA(num);
      return;
    }
    setInternalSurahA(num);
    if (onSurahAChange) onSurahAChange(num);
  };

  const handleUpdateB = (num: number) => {
    if (num === surahANum) {
      handleSelectPair(surahBNum, surahANum);
      return;
    }
    if (onPairChange) {
      onPairChange(surahANum, num);
      if (propSurahBNum === undefined) setInternalSurahB(num);
      return;
    }
    setInternalSurahB(num);
    if (onSurahBChange) onSurahBChange(num);
  };

  const [metric, setMetric] = useState<ComparisonMetric>('percentage');
  const [sortOrder, setSortOrder] = useState<ComparisonSort>('hijai');
  const [showTable, setShowTable] = useState<boolean>(true);

  // Palette-coordinated colors for Surah A and Surah B (falls back to default pair when standalone)
  const palA = paletteA || COMPARATOR_PALETTE[0];
  const palB = paletteB || COMPARATOR_PALETTE[1];
  const colorA = isLight ? palA.hexLight : palA.hexDark;
  const colorB = isLight ? palB.hexLight : palB.hexDark;
  const textClassA = isLight ? palA.textLight : palA.textSub;
  const textClassB = isLight ? palB.textLight : palB.textSub;
  const badgeClassA = isLight ? palA.bgBadgeLight : `border ${palA.bgBadge}`;
  const badgeClassB = isLight ? palB.bgBadgeLight : `border ${palB.bgBadge}`;
  const cardBorderA = isLight ? palA.borderLight : palA.border;
  const cardBorderB = isLight ? palB.borderLight : palB.border;

  // Quick preset pairs
  const PRESET_PAIRS = [
    { label: 'الفاتحة vs الإخلاص', a: 1, b: 112, desc: 'أم الكتاب مع سورة التوحيد الخالص' },
    { label: 'البقرة vs آل عمران', a: 2, b: 3, desc: 'الزهراوان وأطول سور القرآن' },
    { label: 'الفلق vs الناس', a: 113, b: 114, desc: 'المعوذتان' },
    { label: 'يوسف vs الكهف', a: 12, b: 18, desc: 'درر القصص القرآني' },
    { label: 'الرحمن vs الواقعة', a: 55, b: 56, desc: 'سور الإيقاع والجزاء والنعيم' },
    { label: 'القدر vs العلق', a: 97, b: 96, desc: 'نزول الوحي وليلة القدر' }
  ];

  // Resolve Surah objects
  const surahA = useMemo(() => {
    return surahs.find(s => s.number === surahANum) || surahs[0];
  }, [surahs, surahANum]);

  const surahB = useMemo(() => {
    return surahs.find(s => s.number === surahBNum) || surahs[1] || surahs[0];
  }, [surahs, surahBNum]);

  // Swap function (atomic when onPairChange is provided)
  const handleSwap = () => {
    handleSelectPair(surahBNum, surahANum);
  };

  const letters = useMemo(() => {
    if (letterStats?.letters && letterStats.letters.length > 0) {
      return letterStats.letters;
    }
    const terminalCats = getTerminalCategories(activeProfile);
    return terminalCats.length > 0 ? terminalCats.map(c => c.symbol) : ARABIC_LETTERS;
  }, [letterStats, activeProfile]);

  // Cosine Similarity between the two surahs
  const similarityScore = useMemo(() => {
    if (!surahA || !surahB) return 0;
    return calculateVectorCosineSimilarity(
      surahA.letters.plainPercentages,
      surahB.letters.plainPercentages,
      letters
    );
  }, [surahA, surahB, letters]);

  // Comparison items across active terminal categories
  const comparisonData = useMemo(() => {
    if (!surahA || !surahB) return [];

    const items = letters.map(letter => {
      const name = ARABIC_LETTER_NAMES[letter] || letter;
      const countA = surahA.letters.plainCounts[letter] || 0;
      const pctA = Number((surahA.letters.plainPercentages[letter] || 0).toFixed(2));
      const countB = surahB.letters.plainCounts[letter] || 0;
      const pctB = Number((surahB.letters.plainPercentages[letter] || 0).toFixed(2));
      
      const countDiff = countA - countB;
      const pctDiff = Number((pctA - pctB).toFixed(2));
      const absPctDiff = Math.abs(pctDiff);

      return {
        letter,
        letterName: name,
        letterDisplay: `${letter} (${name})`,
        countA,
        pctA,
        countB,
        pctB,
        countDiff,
        pctDiff,
        absPctDiff,
        favorsSurahA: pctDiff > 0,
        favorsSurahB: pctDiff < 0,
        isEqual: pctDiff === 0,
        // Chart values based on current metric
        valA: metric === 'percentage' ? pctA : countA,
        valB: metric === 'percentage' ? pctB : countB,
        valDiff: metric === 'percentage' ? pctDiff : countDiff
      };
    });

    // Apply sorting
    if (sortOrder === 'hijai') {
      return items;
    }
    if (sortOrder === 'abjadi') {
      return [...items].sort((a, b) => {
        const iA = ABJAD_HAWWAZ_LETTERS.indexOf(a.letter);
        const iB = ABJAD_HAWWAZ_LETTERS.indexOf(b.letter);
        const rankA = iA === -1 ? Number.MAX_SAFE_INTEGER : iA;
        const rankB = iB === -1 ? Number.MAX_SAFE_INTEGER : iB;
        if (rankA !== rankB) return rankA - rankB;
        return letters.indexOf(a.letter) - letters.indexOf(b.letter);
      });
    }
    if (sortOrder === 'diff_desc') {
      return [...items].sort((a, b) => b.absPctDiff - a.absPctDiff);
    }
    if (sortOrder === 'surahA_desc') {
      return [...items].sort((a, b) => b.pctA - a.pctA);
    }
    if (sortOrder === 'surahB_desc') {
      return [...items].sort((a, b) => b.pctB - a.pctB);
    }

    return items;
  }, [surahA, surahB, letters, sortOrder, metric]);

  // Statistical extremes
  const statsHighlights = useMemo(() => {
    if (comparisonData.length === 0) return null;

    // Largest deviation favoring Surah A
    const sortedFavorsA = [...comparisonData].sort((a, b) => b.pctDiff - a.pctDiff);
    const topA = sortedFavorsA[0];

    // Largest deviation favoring Surah B
    const sortedFavorsB = [...comparisonData].sort((a, b) => a.pctDiff - b.pctDiff);
    const topB = sortedFavorsB[0];

    // Absent letters in A vs B
    const absentInA = comparisonData.filter(d => d.countA === 0).map(d => d.letter);
    const absentInB = comparisonData.filter(d => d.countB === 0).map(d => d.letter);
    const sharedAbsent = absentInA.filter(l => absentInB.includes(l));

    return {
      topA,
      topB,
      absentInA,
      absentInB,
      sharedAbsent
    };
  }, [comparisonData]);

  // Emit exact live comparison snapshot for unified ExportMenu
  useEffect(() => {
    if (!onExportStateChange || !surahA || !surahB) return;
    onExportStateChange({
      surahA: {
        number: surahA.number,
        name: surahA.name,
        revelationType: surahA.revelationType,
        totalAyahs: surahA.totalAyahs,
        totalWords: surahA.totalWords,
        totalChars: surahA.totalChars,
      },
      surahB: {
        number: surahB.number,
        name: surahB.name,
        revelationType: surahB.revelationType,
        totalAyahs: surahB.totalAyahs,
        totalWords: surahB.totalWords,
        totalChars: surahB.totalChars,
      },
      metric,
      sortOrder,
      similarityScore,
      lettersCount: letters.length,
      rows: comparisonData.map(d => ({
        letter: d.letter,
        letterName: d.letterName,
        countA: d.countA,
        pctA: d.pctA,
        countB: d.countB,
        pctB: d.pctB,
        countDiff: d.countDiff,
        pctDiff: d.pctDiff,
        absPctDiff: d.absPctDiff,
        favorsSurahA: d.favorsSurahA,
        favorsSurahB: d.favorsSurahB,
        isEqual: d.isEqual,
      })),
      highlights: statsHighlights
        ? {
            topA: statsHighlights.topA
              ? {
                  letter: statsHighlights.topA.letter,
                  letterName: statsHighlights.topA.letterName,
                  countA: statsHighlights.topA.countA,
                  pctA: statsHighlights.topA.pctA,
                  countB: statsHighlights.topA.countB,
                  pctB: statsHighlights.topA.pctB,
                  countDiff: statsHighlights.topA.countDiff,
                  pctDiff: statsHighlights.topA.pctDiff,
                  absPctDiff: statsHighlights.topA.absPctDiff,
                  favorsSurahA: statsHighlights.topA.favorsSurahA,
                  favorsSurahB: statsHighlights.topA.favorsSurahB,
                  isEqual: statsHighlights.topA.isEqual,
                }
              : null,
            topB: statsHighlights.topB
              ? {
                  letter: statsHighlights.topB.letter,
                  letterName: statsHighlights.topB.letterName,
                  countA: statsHighlights.topB.countA,
                  pctA: statsHighlights.topB.pctA,
                  countB: statsHighlights.topB.countB,
                  pctB: statsHighlights.topB.pctB,
                  countDiff: statsHighlights.topB.countDiff,
                  pctDiff: statsHighlights.topB.pctDiff,
                  absPctDiff: statsHighlights.topB.absPctDiff,
                  favorsSurahA: statsHighlights.topB.favorsSurahA,
                  favorsSurahB: statsHighlights.topB.favorsSurahB,
                  isEqual: statsHighlights.topB.isEqual,
                }
              : null,
            absentInA: statsHighlights.absentInA,
            absentInB: statsHighlights.absentInB,
            sharedAbsent: statsHighlights.sharedAbsent,
          }
        : null,
    });
  }, [onExportStateChange, surahA, surahB, metric, sortOrder, similarityScore, letters.length, comparisonData, statsHighlights]);

  // Custom Tooltip for Clustered Bar Chart
  const CustomChartTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;

    const data = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className={`p-3.5 rounded-[8px] border shadow-md text-right min-w-[220px] ${
        isLight 
          ? 'bg-[#FAF8F2] text-[#0F1419] border-[#DED8C9]' 
          : 'bg-[#121C1B] text-[#F4F0E7] border-[#33433F]'
      }`}>
        <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2 mb-2">
          <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] text-sm">
            حرف «{data.letter}» — {data.letterName}
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#7B8885] dark:text-[#8B9B96]">
            مقارنة تكرار
          </span>
        </div>

        <div className="space-y-1.5 text-xs font-mono">
          <div className={`flex items-center justify-between gap-3 ${textClassA}`}>
            <span className="flex items-center gap-1.5 font-bold">
              <span className={`w-2.5 h-2.5 rounded-full ${palA.dot}`}></span>
              <span>{formatSurahName(surahA.name)} (#{surahA.number}):</span>
            </span>
            <span className="font-bold tabular-nums">
              {metric === 'percentage' ? `${data.pctA}%` : `${data.countA} حرف`}
              <span className="text-[10px] text-[#7B8885] mr-1">
                ({metric === 'percentage' ? `${data.countA} تكرار` : `${data.pctA}%`})
              </span>
            </span>
          </div>

          <div className={`flex items-center justify-between gap-3 ${textClassB}`}>
            <span className="flex items-center gap-1.5 font-bold">
              <span className={`w-2.5 h-2.5 rounded-full ${palB.dot}`}></span>
              <span>{formatSurahName(surahB.name)} (#{surahB.number}):</span>
            </span>
            <span className="font-bold tabular-nums">
              {metric === 'percentage' ? `${data.pctB}%` : `${data.countB} حرف`}
              <span className="text-[10px] text-[#7B8885] mr-1">
                ({metric === 'percentage' ? `${data.countB} تكرار` : `${data.pctB}%`})
              </span>
            </span>
          </div>

          <div className="border-t border-[#DED8C9] dark:border-[#33433F] pt-1.5 mt-1.5 flex items-center justify-between text-[11px]">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-bold">فارق التباين:</span>
            <span className={`font-bold tabular-nums ${
              data.pctDiff > 0 ? textClassA : data.pctDiff < 0 ? textClassB : 'text-[#7B8885]'
            }`}>
              {data.pctDiff > 0 ? `+${data.pctDiff}% لصالح ${formatSurahName(surahA.name)}` : 
               data.pctDiff < 0 ? `${data.pctDiff}% لصالح ${formatSurahName(surahB.name)}` : 'تطابق تام (0%)'}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Surah Selectors & Control Panel */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        {/* Row 1: Surah A and Surah B Pair Header / Dropdowns */}
        {!hideSurahSelectors ? (
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
            {/* Surah A Box */}
            <div className={`md:col-span-5 p-3 rounded-[6px] border flex flex-col gap-1.5 transition-colors ${
              isLight ? 'bg-[#F7F4EA]' : 'bg-[#0E201E]'
            } ${cardBorderA}`}>
              <div className={`flex items-center justify-between text-xs font-mono font-bold ${textClassA}`}>
                <span className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${palA.dot}`}></span>
                  <span>السورة الأولى (أ):</span>
                </span>
                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                  {surahA.isMeccan ? 'مكية' : 'مدنية'} • {surahA.totalAyahs} آية • {surahA.totalChars.toLocaleString()} حرف
                </span>
              </div>
              <select
                value={surahANum}
                onChange={(e) => handleUpdateA(Number(e.target.value))}
                className={`w-full rounded-[6px] px-3 py-1.5 text-sm font-bold border transition-colors focus:outline-none focus:border-[#1A5C5C] cursor-pointer ${
                  isLight 
                    ? 'bg-white border-[#DED8C9] text-[#0F1419]' 
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                {surahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.totalAyahs} آية — {s.isMeccan ? 'مكية' : 'مدنية'})
                  </option>
                ))}
              </select>
            </div>

            {/* Swap Button */}
            <div className="md:col-span-1 flex justify-center">
              <button
                type="button"
                onClick={handleSwap}
                className={`p-2.5 rounded-[8px] border transition-all cursor-pointer hover:scale-105 active:scale-95 ${
                  isLight 
                    ? 'bg-[#EFECE2] hover:bg-[#DED8C9] text-[#1A5C5C] border-[#DED8C9] shadow-2xs' 
                    : 'bg-[#122B2A] hover:bg-[#1A3836] text-[#79A9A0] border-[#33433F]'
                }`}
                title="تبديل السورتين (أ ⇄ ب)"
              >
                <ArrowLeftRight className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
              </button>
            </div>

            {/* Surah B Box */}
            <div className={`md:col-span-5 p-3 rounded-[6px] border flex flex-col gap-1.5 transition-colors ${
              isLight ? 'bg-[#F7F4EA]' : 'bg-[#0E201E]'
            } ${cardBorderB}`}>
              <div className={`flex items-center justify-between text-xs font-mono font-bold ${textClassB}`}>
                <span className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${palB.dot}`}></span>
                  <span>السورة الثانية (ب):</span>
                </span>
                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                  {surahB.isMeccan ? 'مكية' : 'مدنية'} • {surahB.totalAyahs} آية • {surahB.totalChars.toLocaleString()} حرف
                </span>
              </div>
              <select
                value={surahBNum}
                onChange={(e) => handleUpdateB(Number(e.target.value))}
                className={`w-full rounded-[6px] px-3 py-1.5 text-sm font-bold border transition-colors focus:outline-none focus:border-[#B8935F] cursor-pointer ${
                  isLight 
                    ? 'bg-white border-[#DED8C9] text-[#0F1419]' 
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                {surahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.totalAyahs} آية — {s.isMeccan ? 'مكية' : 'مدنية'})
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          /* Compact banner when embedded in SurahComparator (surahs managed by parent comparator) */
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-[6px] bg-[#EFECE2]/70 dark:bg-[#0E201E]/70 border border-[#DED8C9] dark:border-[#33433F]">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] font-bold">
                السورتان قيد المقارنة الشريطية:
              </span>
              <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-bold font-mono ${badgeClassA}`}>
                <span className={`w-2 h-2 rounded-full ${palA.dot}`}></span>
                <span>(أ) {formatSurahName(surahA.name)} (#{surahA.number})</span>
                <span className="text-[10px] opacity-80">({surahA.totalChars.toLocaleString()} حرف)</span>
              </div>
              <button
                type="button"
                onClick={handleSwap}
                className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] hover:bg-[#DED8C9]/40 dark:hover:bg-[#1A3836] text-[#7B8885] dark:text-[#8B9B96] transition-colors cursor-pointer"
                title="تبديل السورتين (أ ⇄ ب)"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
              <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-bold font-mono ${badgeClassB}`}>
                <span className={`w-2 h-2 rounded-full ${palB.dot}`}></span>
                <span>(ب) {formatSurahName(surahB.name)} (#{surahB.number})</span>
                <span className="text-[10px] opacity-80">({surahB.totalChars.toLocaleString()} حرف)</span>
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
              يتم التحكم في السورتين من شريط المقارنة العلوي
            </span>
          </div>
        )}

        {/* Row 2: Preset Quick Pair Buttons */}
        <div className="mt-3 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] flex items-center gap-1.5 flex-wrap text-xs">
          <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px] font-bold">مقارنات مقترحة:</span>
          {PRESET_PAIRS.map((pair, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectPair(pair.a, pair.b)}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-mono transition-colors cursor-pointer border ${
                surahANum === pair.a && surahBNum === pair.b
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] font-bold dark:bg-[#2B7470]'
                  : isLight
                  ? 'bg-[#EFECE2] hover:bg-[#DED8C9] text-[#53605E] border-[#DED8C9]'
                  : 'bg-[#122B2A] hover:bg-[#1A3836] text-[#A8BCB9] border-[#33433F]'
              }`}
              title={pair.desc}
            >
              {pair.label}
            </button>
          ))}
        </div>

        {/* Row 3: Metric and Sort Controls */}
        <div className="mt-3 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          {/* Metric Selector */}
          <div className="flex items-center gap-2">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px] font-bold">المقياس الإحصائي:</span>
            <div className="inline-flex p-0.5 rounded-[6px] bg-[#EFECE2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251]">
              <button
                type="button"
                onClick={() => setMetric('percentage')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                  metric === 'percentage'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
                title="النسبة المئوية لكل حرف من إجمالي حروف السورة (أدق للمقارنة العلمية بين السور مختلفة الطول)"
              >
                النسبة المئوية (%)
              </button>
              <button
                type="button"
                onClick={() => setMetric('count')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                  metric === 'count'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
                title="التعداد الحقيقي الخام للحروف"
              >
                التكرار المطلق (العدد)
              </button>
              <button
                type="button"
                onClick={() => setMetric('difference')}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                  metric === 'difference'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
                title="فارق التباين المباشر (السورة الأولى - السورة الثانية)"
              >
                فارق التباين (Δ)
              </button>
            </div>
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2">
            <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px] font-bold">ترتيب الحروف:</span>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as ComparisonSort)}
              className={`rounded-[6px] px-2.5 py-1 text-xs font-mono font-bold border transition-colors focus:outline-none focus:border-[#1A5C5C] cursor-pointer ${
                isLight 
                  ? 'bg-white border-[#DED8C9] text-[#0F1419]' 
                  : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
              }`}
            >
              <option value="hijai">الترتيب الهجائي القياسي (أ، ب، ت...)</option>
              <option value="abjadi">الترتيب الأبجدي المشرقي (أبجد، هوز...)</option>
              <option value="diff_desc">الأعلى تبايناً واختلافاً (الفرق الأكبر أولاً)</option>
              <option value="surahA_desc">الأكثر تكراراً في {formatSurahName(surahA.name)}</option>
              <option value="surahB_desc">الأكثر تكراراً في {formatSurahName(surahB.name)}</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards: Similarity and Key Extrema */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Cosine Similarity Score */}
        <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
          isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          <div className="flex items-center justify-between text-xs text-[#7B8885] dark:text-[#8B9B96] font-mono">
            <span>التوافق الهجائي لتوزيع الحروف:</span>
            <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
              {(similarityScore * 100).toFixed(1)}%
            </span>
            <span className="text-[11px] text-[#7B8885] font-mono">جيب التمام ({letters.length} فئة)</span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate">
            {similarityScore >= 0.98 ? 'توافق هجائي مرتفع جداً' : similarityScore >= 0.90 ? 'توافق هجائي مرتفع' : 'توافق هجائي أقل'}
          </div>
        </div>

        {/* Highest Advantage for Surah A */}
        {statsHighlights?.topA && (
          <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`flex items-center justify-between text-xs font-mono ${textClassA}`}>
              <span className="truncate">أعلى تفوق لـ {formatSurahName(surahA.name)}:</span>
              <TrendingUp className={`w-3.5 h-3.5 shrink-0 ${textClassA}`} />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-xl font-bold font-mono ${textClassA}`}>
                حرف «{statsHighlights.topA.letter}»
              </span>
              <span className={`text-xs font-mono font-bold tabular-nums ${textClassA}`}>
                +{statsHighlights.topA.pctDiff}%
              </span>
            </div>
            <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate tabular-nums">
              {statsHighlights.topA.pctA}% مقابل {statsHighlights.topA.pctB}%
            </div>
          </div>
        )}

        {/* Highest Advantage for Surah B */}
        {statsHighlights?.topB && (
          <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`flex items-center justify-between text-xs font-mono ${textClassB}`}>
              <span className="truncate">أعلى تفوق لـ {formatSurahName(surahB.name)}:</span>
              <TrendingDown className={`w-3.5 h-3.5 shrink-0 ${textClassB}`} />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-xl font-bold font-mono ${textClassB}`}>
                حرف «{statsHighlights.topB.letter}»
              </span>
              <span className={`text-xs font-mono font-bold tabular-nums ${textClassB}`}>
                +{Math.abs(statsHighlights.topB.pctDiff)}%
              </span>
            </div>
            <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate tabular-nums">
              {statsHighlights.topB.pctB}% مقابل {statsHighlights.topB.pctA}%
            </div>
          </div>
        )}

        {/* Absent Letters Comparison */}
        <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
          isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          <div className="flex items-center justify-between text-xs text-[#7B8885] dark:text-[#8B9B96] font-mono">
            <span>الحروف الغائبة:</span>
            <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2 text-xs font-mono">
            <span className="text-[#53605E] dark:text-[#A8BCB9]">
              {formatSurahName(surahA.name)}: <strong className={`${textClassA} tabular-nums`}>{statsHighlights?.absentInA.length || 0}</strong>
            </span>
            <span>•</span>
            <span className="text-[#53605E] dark:text-[#A8BCB9]">
              {formatSurahName(surahB.name)}: <strong className={`${textClassB} tabular-nums`}>{statsHighlights?.absentInB.length || 0}</strong>
            </span>
          </div>
          <div className="mt-1 text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-mono truncate">
            {statsHighlights?.sharedAbsent.length 
              ? `المشتركة غياباً: ${statsHighlights.sharedAbsent.join('، ')}`
              : 'لا توجد حروف غائبة مشتركة'}
          </div>
        </div>
      </div>

      {/* CLUSTERED BAR CHART (المخطط الشريطي المتداخل) */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-3 mb-4">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
              <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>المخطط الشريطي المتداخل لتباين تكرار الفئات ({letters.length})</span>
            </h3>
            <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
              مقارنة شريطية متجاورة لكل حرف تبين الحجم النسبي وتكشف الفوارق الإيقاعية واللفظية بين السورتين
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-[3px] ${palA.dot}`}></span>
              <span className={`${textClassA} font-bold`}>{formatSurahName(surahA.name)} (#{surahA.number})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-[3px] ${palB.dot}`}></span>
              <span className={`${textClassB} font-bold`}>{formatSurahName(surahB.name)} (#{surahB.number})</span>
            </div>
          </div>
        </div>

        {/* Recharts Container */}
        <div className="w-full h-[380px] select-none" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            {metric === 'difference' ? (
              // Difference Delta Bar Chart (Positive/Negative Divergence)
              <BarChart
                data={comparisonData}
                margin={{ top: 20, right: 20, left: 10, bottom: 25 }}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={isLight ? 0.25 : 0.08} stroke={isLight ? '#DED8C9' : '#33433F'} />
                <XAxis 
                  dataKey="letter" 
                  tick={{ fill: isLight ? '#0F1419' : '#D1D5DB', fontSize: 13, fontFamily: 'Amiri, Traditional Arabic, serif', fontWeight: 'bold' }} 
                  dy={5}
                />
                <YAxis 
                  tick={{ fill: isLight ? '#53605E' : '#9CA3AF', fontSize: 11, fontFamily: 'IBM Plex Mono, ui-monospace, monospace' }}
                  tickFormatter={(val) => `${val}%`}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <ReferenceLine y={0} stroke={isLight ? '#B3A897' : '#53605E'} />
                <Bar 
                  dataKey="valDiff" 
                  name="فارق التباين" 
                  radius={[3, 3, 0, 0]}
                >
                  {comparisonData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={entry.valDiff >= 0 ? colorA : colorB} 
                    />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              // Standard Clustered Bar Chart (Two bars side-by-side per letter)
              <BarChart
                data={comparisonData}
                margin={{ top: 20, right: 20, left: 10, bottom: 25 }}
                barGap={2}
                barCategoryGap="20%"
              >
                <CartesianGrid strokeDasharray="3 3" opacity={isLight ? 0.25 : 0.08} stroke={isLight ? '#DED8C9' : '#33433F'} />
                <XAxis 
                  dataKey="letter" 
                  tick={{ fill: isLight ? '#0F1419' : '#D1D5DB', fontSize: 13, fontFamily: 'Amiri, Traditional Arabic, serif', fontWeight: 'bold' }} 
                  dy={5}
                />
                <YAxis 
                  tick={{ fill: isLight ? '#53605E' : '#9CA3AF', fontSize: 11, fontFamily: 'IBM Plex Mono, ui-monospace, monospace' }}
                  tickFormatter={(val) => metric === 'percentage' ? `${val}%` : `${val}`}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar 
                  dataKey="valA" 
                  name={formatSurahName(surahA.name)} 
                  fill={colorA} 
                  radius={[3, 3, 0, 0]} 
                />
                <Bar 
                  dataKey="valB" 
                  name={formatSurahName(surahB.name)} 
                  fill={colorB} 
                  radius={[3, 3, 0, 0]} 
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* DETAILED DATA TABLE (قابل للطي) */}
      <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
      }`}>
        <div 
          onClick={() => setShowTable(!showTable)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center gap-2">
            <Table className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              جدول المقارنة الرقمية التفصيلية ({letters.length} فئة — النسب والتكرارات والفروق)
            </h4>
          </div>
          <ChevronDown className={`w-4 h-4 text-[#7B8885] transition-transform duration-200 ${showTable ? 'rotate-180' : ''}`} />
        </div>

        {showTable && (
          <div className={`mt-4 overflow-x-auto max-h-[420px] overflow-y-auto border rounded-[6px] ${
            isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <table className="w-full text-right text-xs">
              <thead className={`sticky top-0 border-b text-[11px] z-10 font-mono ${
                isLight ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#7B8885]' : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
              }`}>
                <tr>
                  <th className="py-2.5 px-3">الحرف</th>
                  <th className="py-2.5 px-3">الاسم</th>
                  <th className={`py-2.5 px-3 font-bold ${textClassA}`}>{formatSurahName(surahA.name)} (تكرار)</th>
                  <th className={`py-2.5 px-3 font-bold ${textClassA}`}>{formatSurahName(surahA.name)} (%)</th>
                  <th className={`py-2.5 px-3 font-bold ${textClassB}`}>{formatSurahName(surahB.name)} (تكرار)</th>
                  <th className={`py-2.5 px-3 font-bold ${textClassB}`}>{formatSurahName(surahB.name)} (%)</th>
                  <th className="py-2.5 px-3">فارق النسبة (Δ)</th>
                  <th className="py-2.5 px-3">السورة الأرجح</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${isLight ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                {comparisonData.map(d => (
                  <tr key={d.letter} className={`transition-colors ${isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#0E201E]'}`}>
                    <td className={`py-2 px-3 font-serif text-base font-bold ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>{d.letter}</td>
                    <td className="py-2 px-3 text-[#7B8885] dark:text-[#8B9B96]">{d.letterName}</td>
                    <td className={`py-2 px-3 font-bold tabular-nums ${textClassA}`}>{d.countA}</td>
                    <td className={`py-2 px-3 font-semibold tabular-nums ${textClassA}`}>{d.pctA.toFixed(2)}%</td>
                    <td className={`py-2 px-3 font-bold tabular-nums ${textClassB}`}>{d.countB}</td>
                    <td className={`py-2 px-3 font-semibold tabular-nums ${textClassB}`}>{d.pctB.toFixed(2)}%</td>
                    <td className={`py-2 px-3 font-bold tabular-nums ${
                      d.pctDiff > 0 ? textClassA : d.pctDiff < 0 ? textClassB : 'text-[#7B8885]'
                    }`}>
                      {d.pctDiff > 0 ? `+${d.pctDiff.toFixed(2)}%` : `${d.pctDiff.toFixed(2)}%`}
                    </td>
                    <td className="py-2 px-3">
                      {d.pctDiff > 0 ? (
                        <span className={`px-2 py-0.5 rounded-[4px] text-[10px] ${badgeClassA}`}>
                          {formatSurahName(surahA.name)} (+{d.pctDiff.toFixed(2)}%)
                        </span>
                      ) : d.pctDiff < 0 ? (
                        <span className={`px-2 py-0.5 rounded-[4px] text-[10px] ${badgeClassB}`}>
                          {formatSurahName(surahB.name)} (+{Math.abs(d.pctDiff).toFixed(2)}%)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-[4px] text-[10px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#7B8885] dark:text-[#8B9B96]">
                          متطابق
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
