import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
  Search, 
  TrendingUp, 
  TrendingDown, 
  Hash, 
  Percent, 
  ExternalLink, 
  BookOpen, 
  Award,
  ArrowDown,
  ArrowUp,
  Info,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { SurahData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { formatSurahName, formatStatValue } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useSafeStatisticalStandards } from '../context/StatisticalStandardsContext';
import { isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';
import { Modal } from './overlay/Modal';
import { ExportMenu } from './export/ExportMenu';
import {
  buildLetterRankingExportPayload,
  type ExportScopeOption,
} from '../export';


interface LetterRankingModalProps {
  letter: string | null;
  onClose: () => void;
  surahs: SurahData[];
  letters: string[];
  letterNames: Record<string, string>;
  onSelectSurah: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
  onSelectLetter: (letter: string) => void;
  initialMetric?: 'count' | 'percentage';
}

export const LetterRankingModal: React.FC<LetterRankingModalProps> = ({
  letter,
  onClose,
  surahs,
  letters,
  letterNames,
  onSelectSurah,
  onOpenInReader,
  onSelectLetter,
  initialMetric = 'count'
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const corpusCtx = useSafeQuranCorpus();
  const standardsCtx = useSafeStatisticalStandards();
  const activeProfile = standardsCtx?.activeProfile;
  const isBaselineActive = standardsCtx?.isBaselineActive ?? true;
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const dynamicTotalAyahs = useMemo(
    () => surahs.reduce((sum, s) => sum + (s.totalAyahs || 0), 0),
    [surahs]
  );
  const dynamicTotalLetterUnits = useMemo(
    () => surahs.reduce((sum, s) => sum + (s.letters?.totalLettersPlain || s.totalChars || 0), 0),
    [surahs]
  );
  const dynamicTotalOrthographicWords = useMemo(
    () => surahs.reduce((sum, s) => sum + (s.totalWords || 0), 0),
    [surahs]
  );
  const dynamicTotalAnalyticalUnits = useMemo(
    () => surahs.reduce((sum, s) => sum + (s.totalAnalyticalUnits ?? s.totalWords ?? 0), 0),
    [surahs]
  );
  const mushafLabel = corpusCtx?.activeMeta?.canonicalName || 'المصحف النشط';
  const letterDenomUnitLabel = isBaselineActive ? 'حرف' : 'وحدة حرفية';
  const letterDenomPossessive = isBaselineActive ? 'حروفها' : 'وحداتها الحرفية';

  const [metric, setMetric] = useState<'count' | 'percentage'>(initialMetric);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [excludeZeroCount, setExcludeZeroCount] = useState<boolean>(true);
  const [typeFilter, setTypeFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  // Show filters initially on larger desktop screens (>=768px), keep collapsed on mobile phones for optimal vertical room
  const [showFilters, setShowFilters] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768;
    }
    return false;
  });
  
  // Dedicated reference for scrolling container
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false);

  // Sync initialMetric if prop changes
  useEffect(() => {
    setMetric(initialMetric);
  }, [initialMetric]);


  // Scroll listener to toggle the floating jump button
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop } = scrollContainerRef.current;
    setIsScrolledDown(scrollTop > 240);
  };

  const scrollToBottom = () => {
    if (!scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTo({
      top: scrollContainerRef.current.scrollHeight,
      behavior: 'smooth'
    });
  };

  const scrollToTop = () => {
    if (!scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  const letterName = letter ? (letterNames[letter] || letter) : '';

  // Comprehensive letter summary statistics
  const letterStatsSummary = useMemo(() => {
    if (!letter) {
      return {
        totalOccurrences: 0,
        presentCount: 0,
        zeroCount: 0,
        zeroSurahs: [] as SurahData[],
        maxCountItem: { surah: undefined as SurahData | undefined, count: 0, pct: 0 },
        minCountItem: { surah: undefined as SurahData | undefined, count: 0, pct: 0, tiedCount: 0 },
        maxPctItem: { surah: undefined as SurahData | undefined, count: 0, pct: 0 },
        minPctItem: { surah: undefined as SurahData | undefined, count: 0, pct: 0, tiedCount: 0 }
      };
    }

    let totalOccurrences = 0;
    const nonZeroSurahs: Array<{ surah: SurahData; count: number; pct: number }> = [];
    const zeroSurahs: Array<SurahData> = [];

    const resolveSurahLetterMetrics = (s: SurahData) => {
      const count = s.letters?.plainCounts?.[letter] || 0;
      const denom = s.letters?.totalLettersPlain || s.totalChars || 0;
      const pct =
        s.letters?.plainPercentages?.[letter] ??
        (denom > 0 ? Number(((count / denom) * 100).toFixed(2)) : 0);
      return { count, pct };
    };

    surahs.forEach(s => {
      const { count, pct } = resolveSurahLetterMetrics(s);
      totalOccurrences += count;
      if (count > 0) {
        nonZeroSurahs.push({ surah: s, count, pct });
      } else {
        zeroSurahs.push(s);
      }
    });

    // Extremes by real count
    const sortedByCountDesc = [...surahs].sort((a, b) => {
      const ca = a.letters?.plainCounts?.[letter] || 0;
      const cb = b.letters?.plainCounts?.[letter] || 0;
      return cb - ca;
    });

    const maxCountSurah = sortedByCountDesc[0];
    const maxCountMetrics = maxCountSurah ? resolveSurahLetterMetrics(maxCountSurah) : { count: 0, pct: 0 };
    const maxCount = maxCountMetrics.count;
    const maxCountPct = maxCountMetrics.pct;

    // Non-zero min count
    const nonZeroByCountAsc = [...nonZeroSurahs].sort((a, b) => a.count - b.count);
    const minCountItem = nonZeroByCountAsc[0] || { surah: undefined, count: 0, pct: 0 };
    const tiedMinCount = nonZeroSurahs.filter(item => item.count === minCountItem.count).length;

    // Extremes by percentage
    const sortedByPctDesc = [...surahs].sort((a, b) => {
      const pa = resolveSurahLetterMetrics(a).pct;
      const pb = resolveSurahLetterMetrics(b).pct;
      return pb - pa;
    });

    const maxPctSurah = sortedByPctDesc[0];
    const maxPctMetrics = maxPctSurah ? resolveSurahLetterMetrics(maxPctSurah) : { count: 0, pct: 0 };
    const maxPct = maxPctMetrics.pct;
    const maxPctCount = maxPctMetrics.count;

    // Non-zero min percentage
    const nonZeroByPctAsc = [...nonZeroSurahs].sort((a, b) => a.pct - b.pct);
    const minPctItem = nonZeroByPctAsc[0] || { surah: undefined, count: 0, pct: 0 };
    const tiedMinPct = nonZeroSurahs.filter(item => item.pct === minPctItem.pct).length;

    return {
      totalOccurrences,
      presentCount: nonZeroSurahs.length,
      zeroCount: zeroSurahs.length,
      zeroSurahs,
      maxCountItem: { surah: maxCountSurah, count: maxCount, pct: maxCountPct },
      minCountItem: { surah: minCountItem.surah, count: minCountItem.count, pct: minCountItem.pct, tiedCount: tiedMinCount },
      maxPctItem: { surah: maxPctSurah, count: maxPctCount, pct: maxPct },
      minPctItem: { surah: minPctItem.surah, count: minPctItem.count, pct: minPctItem.pct, tiedCount: tiedMinPct }
    };
  }, [letter, surahs]);

  // Ranked surahs list according to metric, sorting, zero exclusion, and type filter
  const rankedSurahs = useMemo(() => {
    if (!letter) return [];

    let list = surahs.map(s => {
      const count = s.letters?.plainCounts?.[letter] || 0;
      const denom = s.letters?.totalLettersPlain || s.totalChars || 0;
      const percentage =
        s.letters?.plainPercentages?.[letter] ??
        (denom > 0 ? Number(((count / denom) * 100).toFixed(2)) : 0);
      return {
        surah: s,
        count,
        percentage
      };
    });

    // Filter by revelation type
    if (typeFilter === 'Meccan') {
      list = list.filter(item => item.surah.isMeccan);
    } else if (typeFilter === 'Medinan') {
      list = list.filter(item => !item.surah.isMeccan);
    }

    // Exclude zero-occurrence surahs if requested
    if (excludeZeroCount) {
      list = list.filter(item => item.count > 0);
    }

    // Search query filter
    if (searchQuery.trim()) {
      const parsed = parseSearchQuery(searchQuery);
      if (parsed.kind === 'invalid') return [];
      const engine = getSharedSearchEngine();
      list = list.filter(item =>
        engine.isTextMatch(item.surah.name, searchQuery, { mode: 'orthographic', dotlessSearch: false }) ||
        parsed.terms.some(t => item.surah.number.toString() === t) ||
        (item.surah.englishName && parsed.terms.some(t => item.surah.englishName.toLowerCase().includes(t.toLowerCase())))
      );
    }

    // Sort order
    list.sort((a, b) => {
      if (metric === 'count') {
        const diff = sortOrder === 'desc' ? b.count - a.count : a.count - b.count;
        if (diff !== 0) return diff;
        return a.surah.number - b.surah.number;
      } else {
        const diff = sortOrder === 'desc' ? b.percentage - a.percentage : a.percentage - b.percentage;
        if (diff !== 0) return diff;
        return a.surah.number - b.surah.number;
      }
    });

    return list;
  }, [letter, surahs, metric, sortOrder, excludeZeroCount, typeFilter, searchQuery]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    if (!letter) return [];
    const buildPayloadForScope = (scope: 'filtered' | 'all') => () => {
      const sourceList =
        scope === 'all'
          ? [...surahs]
              .map((s) => {
                const count = s.letters?.plainCounts?.[letter] || 0;
                const denom = s.letters?.totalLettersPlain || s.totalChars || 0;
                const percentage =
                  s.letters?.plainPercentages?.[letter] ??
                  (denom > 0 ? Number(((count / denom) * 100).toFixed(2)) : 0);
                return { surah: s, count, percentage };
              })
              .sort((a, b) => {
                const diff =
                  metric === 'count'
                    ? sortOrder === 'desc'
                      ? b.count - a.count
                      : a.count - b.count
                    : sortOrder === 'desc'
                    ? b.percentage - a.percentage
                    : a.percentage - b.percentage;
                return diff !== 0 ? diff : a.surah.number - b.surah.number;
              })
          : rankedSurahs;

      return buildLetterRankingExportPayload({
        letter,
        letterName,
        metric,
        sortOrder,
        typeFilter: scope === 'all' ? 'all' : typeFilter,
        excludeZeroCount: scope === 'all' ? false : excludeZeroCount,
        searchQuery: scope === 'all' ? '' : searchQuery,
        categoriesCount: letters.length,
        isSplitActive,
        totalOccurrences: letterStatsSummary.totalOccurrences,
        presentCount: letterStatsSummary.presentCount,
        zeroCount: letterStatsSummary.zeroCount,
        maxCount: letterStatsSummary.maxCountItem.surah
          ? {
              surahName: letterStatsSummary.maxCountItem.surah.name,
              count: letterStatsSummary.maxCountItem.count,
              pct: letterStatsSummary.maxCountItem.pct,
            }
          : null,
        minCount: letterStatsSummary.minCountItem.surah
          ? {
              surahName: letterStatsSummary.minCountItem.surah.name,
              count: letterStatsSummary.minCountItem.count,
              pct: letterStatsSummary.minCountItem.pct,
              tiedCount: letterStatsSummary.minCountItem.tiedCount,
            }
          : null,
        maxPct: letterStatsSummary.maxPctItem.surah
          ? {
              surahName: letterStatsSummary.maxPctItem.surah.name,
              count: letterStatsSummary.maxPctItem.count,
              pct: letterStatsSummary.maxPctItem.pct,
            }
          : null,
        minPct: letterStatsSummary.minPctItem.surah
          ? {
              surahName: letterStatsSummary.minPctItem.surah.name,
              count: letterStatsSummary.minPctItem.count,
              pct: letterStatsSummary.minPctItem.pct,
              tiedCount: letterStatsSummary.minPctItem.tiedCount,
            }
          : null,
        zeroSurahs: letterStatsSummary.zeroSurahs.map((s) => ({
          number: s.number,
          name: s.name,
          revelationType: s.isMeccan ? 'مكية' : 'مدنية',
        })),
        rankedSurahs: sourceList.map((item) => ({
          surahNumber: item.surah.number,
          surahName: item.surah.name,
          revelationType: item.surah.isMeccan ? 'مكية' : 'مدنية',
          count: item.count,
          percentage: item.percentage,
          totalLettersDenom: item.surah.letters?.totalLettersPlain || item.surah.totalChars || 0,
          totalWords: item.surah.totalWords || 0,
          totalAnalyticalUnits: item.surah.totalAnalyticalUnits ?? item.surah.totalWords ?? 0,
        })),
        totalAvailableCount: surahs.length,
        scope,
        mushaf: corpusCtx?.activeMushaf
          ? {
              id: corpusCtx.activeMushaf,
              name: mushafLabel,
              riwayah: corpusCtx.activeMushaf === 'madani' ? 'warsh' : 'hafs',
            }
          : undefined,
        statisticalStandard: activeProfile
          ? { id: activeProfile.id, name: activeProfile.name }
          : undefined,
      });
    };

    const isFiltered = rankedSurahs.length < surahs.length;
    const options: ExportScopeOption[] = [];
    if (isFiltered) {
      options.push({
        scope: 'filtered',
        label: `النتائج المصفّاة (${rankedSurahs.length})`,
        count: rankedSurahs.length,
        totalAvailableCount: surahs.length,
        description: 'يصدّر السور المطابقة للفلاتر والبحث والترتيب الحالي.',
        buildPayload: buildPayloadForScope('filtered'),
      });
    }
    options.push({
      scope: 'all',
      label: `جميع السور (${surahs.length})`,
      count: surahs.length,
      totalAvailableCount: surahs.length,
      description: 'يصدّر جميع السور مرتبة بنفس المعيار واتجاه الفرز النشطين.',
      buildPayload: buildPayloadForScope('all'),
    });
    return options;
  }, [
    letter,
    letterName,
    metric,
    sortOrder,
    typeFilter,
    excludeZeroCount,
    searchQuery,
    letters.length,
    isSplitActive,
    letterStatsSummary,
    rankedSurahs,
    surahs,
    corpusCtx?.activeMushaf,
    mushafLabel,
    activeProfile,
  ]);

  return (
    <Modal
      isOpen={Boolean(letter)}
      onClose={onClose}
      maxWidth="4xl"
      ariaLabel={`ترتيب السور بحسب ورود حرف ${letterName}`}
    >

        {/* 1. MODAL HEADER (PINNED AT TOP) */}
        <div className="p-3 sm:p-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-[8px] flex items-center justify-center font-heading font-bold text-2xl shrink-0 shadow-sm border ${
              isLight 
                ? 'bg-[#F7F2E8] border-[#DED8C9] text-[#8C6B37]' 
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
            }`}>
              {letter}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`text-base font-bold font-heading ${
                  isLight ? 'text-ink-900' : 'text-ink-100'
                }`}>
                  ترتيب سور القرآن الكريم بحسب حرف «{letter}» ({letterName})
                </h3>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border ${
                  isLight 
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}>
                  {metric === 'count' ? 'مُرتب بالتعداد الفعلي' : 'مُرتب بالنسبة المئوية'}
                </span>
              </div>
              <p className={`text-xs font-mono mt-0.5 ${
                isLight ? 'text-ink-600' : 'text-ink-400'
              }`}>
                إجمالي التكرار: <strong className={`font-bold ${isLight ? 'text-[#1A5C5C]' : 'text-emerald-400'}`}>{letterStatsSummary.totalOccurrences.toLocaleString('en-US')}</strong> • وارد في <strong className={`font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>{letterStatsSummary.presentCount}</strong> سورة • غائب عن <strong className={`font-bold ${isLight ? 'text-red-700' : 'text-red-400'}`}>{letterStatsSummary.zeroCount}</strong> سورة • {letters.length} فئة
                {activeProfile ? ` (${activeProfile.name})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ExportMenu
              scopes={exportScopes}
              defaultScope={rankedSurahs.length < surahs.length ? 'filtered' : 'all'}
              buttonLabel="تصدير"
              fileName={`ترتيب_السور_حرف_${letterName || letter || 'حرف'}`}
              variant="secondary"
              size="sm"
            />
            {/* Quick jump to bottom button */}
            <button
              onClick={scrollToBottom}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all border ${
                isLight 
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800' 
                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
              }`}
              title="النزول المباشر إلى أسفل القائمة لرؤية الأقل تكراراً والسور الخالية"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">إلى الأقل</span>
            </button>

            <button
              onClick={onClose}
              className={`p-2 rounded-[8px] border transition-all shrink-0 ${
                isLight 
                  ? 'bg-ink-100 hover:bg-ink-200 border-ink-300 text-ink-700' 
                  : 'bg-ink-800 hover:bg-ink-700 border-ink-700 text-ink-300 hover:text-white'
              }`}
              title="إغلاق النافذة (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2. QUICK LETTER NAVIGATION STRIP (PINNED COMPACT BAR) */}
        <div className={`px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0 ${
          isLight ? 'bg-ink-100/95 border-ink-200' : 'bg-ink-900/70 border-ink-800'
        }`}>
          <span className={`text-[10px] font-mono whitespace-nowrap pl-1 ${
            isLight ? 'text-ink-600 font-bold' : 'text-ink-400'
          }`}>انتقال لحرف:</span>
          {letters.map((l) => (
            <button
              key={l}
              onClick={() => onSelectLetter(l)}
              className={`w-7 h-7 rounded-lg font-heading font-bold text-sm flex items-center justify-center transition-all shrink-0 active:scale-95 ${
                l === letter
                  ? 'bg-[#1A5C5C] text-white shadow-sm font-extrabold scale-105'
                  : isLight
                    ? 'bg-white hover:bg-emerald-100 text-ink-800 border border-ink-300'
                    : 'bg-ink-900 hover:bg-ink-800 text-ink-300 border border-ink-800'
              }`}
              title={`استعراض حرف ${letterNames[l] || l}`}
            >
              {l}
            </button>
          ))}
        </div>

        {/* 3. SCROLLABLE BODY (UNIFIED SCROLL CONTAINER ENCOMPASSING EXTREMES, FILTERS & LIST) */}
        <div 
          ref={scrollContainerRef}
          onScroll={handleScroll}
          tabIndex={0}
          className="flex-1 min-h-0 overflow-y-auto scroll-smooth focus:outline-none flex flex-col"
        >
          {/* A. QUICK EXTREMES SUMMARY BANNER (INSIDE SCROLL BODY SO SCROLLING WORKS ANYWHERE) */}
          <div className={`p-2 sm:p-3 border-b grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 text-xs font-mono ${
            isLight ? 'bg-ink-50/90 border-ink-200' : 'bg-ink-900/40 border-ink-800'
          }`}>
            {/* Max Surah Box */}
            <div className={`p-2 sm:p-2.5 rounded-[8px] border flex items-center justify-between transition-colors ${
              isLight 
                ? 'bg-emerald-50/90 border-emerald-300 text-ink-900' 
                : 'bg-emerald-950/20 border-emerald-500/30 text-ink-100'
            }`}>
              <div className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                  isLight 
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-700' 
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                }`}>
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <div className={`text-[10px] font-bold ${
                    isLight ? 'text-emerald-800' : 'text-emerald-400'
                  }`}>
                    {metric === 'count' ? 'الأكثر تكراراً (بالتعداد الفعلي)' : 'الأعلى نسبة مئوية (%)'}
                  </div>
                  <div className={`font-heading font-bold text-sm ${
                    isLight ? 'text-ink-900' : 'text-ink-100'
                  }`}>
                    {formatSurahName(metric === 'count' 
                      ? letterStatsSummary.maxCountItem.surah?.name 
                      : letterStatsSummary.maxPctItem.surah?.name)}
                  </div>
                </div>
              </div>
              <div className="text-left">
                <div className={`font-bold text-sm ${
                  isLight ? 'text-emerald-800' : 'text-emerald-400'
                }`}>
                  {metric === 'count' 
                    ? `${formatStatValue(letterStatsSummary.maxCountItem.count, { maxDecimals: 2 })} مرة`
                    : formatStatValue(letterStatsSummary.maxPctItem.pct, { maxDecimals: 2, withPercent: true })}
                </div>
                <div className={`text-[10px] ${
                  isLight ? 'text-ink-600' : 'text-ink-400'
                }`}>
                  {metric === 'count' 
                    ? `${formatStatValue(letterStatsSummary.maxCountItem.pct, { maxDecimals: 2, withPercent: true })} من ${letterDenomPossessive}`
                    : `${formatStatValue(letterStatsSummary.maxPctItem.count, { maxDecimals: 2 })} مرة`}
                </div>
              </div>
            </div>

            {/* Min Surah Box (Non-zero) */}
            <div className={`p-2 sm:p-2.5 rounded-[8px] border flex items-center justify-between transition-colors ${
              isLight 
                ? 'bg-green-50/90 border-green-300 text-ink-900' 
                : 'bg-green-950/20 border-green-500/30 text-ink-100'
            }`}>
              <div className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                  isLight 
                    ? 'bg-green-100 border-green-300 text-green-700' 
                    : 'bg-green-500/15 border-green-500/30 text-green-400'
                }`}>
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div>
                  <div className={`text-[10px] font-bold ${
                    isLight ? 'text-green-800' : 'text-green-400'
                  }`}>
                    {metric === 'count' ? 'الأقل تكراراً (غير صفرية > 0)' : 'الأدنى نسبة (غير صفرية > 0)'}
                  </div>
                  <div className={`font-heading font-bold text-sm ${
                    isLight ? 'text-ink-900' : 'text-ink-100'
                  }`}>
                    {formatSurahName(metric === 'count' 
                      ? letterStatsSummary.minCountItem.surah?.name 
                      : letterStatsSummary.minPctItem.surah?.name)}
                  </div>
                </div>
              </div>
              <div className="text-left">
                <div className={`font-bold text-sm ${
                  isLight ? 'text-green-800' : 'text-green-400'
                }`}>
                  {metric === 'count' 
                    ? `${formatStatValue(letterStatsSummary.minCountItem.count, { maxDecimals: 2 })} مرة`
                    : formatStatValue(letterStatsSummary.minPctItem.pct, { maxDecimals: 2, withPercent: true })}
                </div>
                <div className={`text-[10px] ${
                  isLight ? 'text-ink-600' : 'text-ink-400'
                }`}>
                  {metric === 'count' 
                    ? `${formatStatValue(letterStatsSummary.minCountItem.pct, { maxDecimals: 2, withPercent: true })} من ${letterDenomPossessive}`
                    : `${formatStatValue(letterStatsSummary.minPctItem.count, { maxDecimals: 2 })} مرة`}
                  {metric === 'count' && letterStatsSummary.minCountItem.tiedCount > 1 && (
                    <span className={`mr-1 ${isLight ? 'text-green-700' : 'text-green-300'}`}>
                      ({letterStatsSummary.minCountItem.tiedCount} سور)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* B. STICKY CONTROLS & FILTER TOOLBAR (COMPACT & COLLAPSIBLE FOR MOBILE) */}
          <div className={`sticky top-0 z-20 border-b shadow-xs backdrop-blur-md transition-colors ${
            isLight ? 'bg-ink-100/95 border-ink-200' : 'bg-ink-900/95 border-ink-800'
          }`}>
            {/* Top Compact Bar (Always visible: Toggle, Search & Quick Jumps) */}
            <div className="p-2 sm:p-2.5 flex items-center justify-between gap-2 text-xs">
              
              {/* Toggle Criteria Button + Active Badges */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border text-xs font-mono font-bold transition-all active:scale-95 ${
                    showFilters
                      ? isLight
                        ? 'bg-[#1A5C5C] text-white border-emerald-700 shadow-sm'
                        : 'bg-[#1A5C5C] text-white border-emerald-600 shadow-sm'
                      : isLight
                        ? 'bg-white hover:bg-ink-50 text-ink-700 border-ink-300 shadow-xs'
                        : 'bg-ink-950 hover:bg-ink-800 text-ink-300 border-ink-800'
                  }`}
                  title={showFilters ? 'إخفاء لوحة المعايير لتوفير أقصى مساحة للقائمة' : 'إظهار لوحة معايير الترتيب والفلترة'}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{showFilters ? 'إخفاء المعايير' : 'قائمة المعايير'}</span>
                  {showFilters ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                {/* Compact Active Badges (shown when collapsed for quick glance) */}
                {!showFilters && (
                  <div 
                    onClick={() => setShowFilters(true)}
                    className="hidden sm:flex items-center gap-1 cursor-pointer text-[10px] font-mono select-none"
                    title="اضغط لفتح لوحة المعايير"
                  >
                    <span className={`px-2 py-0.5 rounded-md border font-medium ${
                      isLight ? 'bg-white border-ink-300 text-ink-700' : 'bg-ink-950 border-ink-800 text-ink-300'
                    }`}>
                      {metric === 'count' ? 'تعداد حقيقي' : 'نسبة %'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md border font-medium ${
                      isLight ? 'bg-white border-ink-300 text-ink-700' : 'bg-ink-950 border-ink-800 text-ink-300'
                    }`}>
                      {sortOrder === 'desc' ? 'تنازلي' : 'تصاعدي'}
                    </span>
                    {typeFilter !== 'all' && (
                      <span className={`px-2 py-0.5 rounded-md border font-bold ${
                        typeFilter === 'Meccan'
                          ? isLight ? 'bg-amber-50 text-amber-700 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          : isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      }`}>
                        {typeFilter === 'Meccan' ? 'مكية' : 'مدنية'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Quick Search & Direct Jump Buttons (Always reachable) */}
              <div className="flex items-center gap-1.5 flex-1 justify-end max-w-sm">
                {/* Search Input */}
                <div className="flex flex-col gap-1 flex-1 min-w-[100px] max-w-[180px] sm:max-w-[200px]">
                  <div className="relative w-full">
                    <Search className={`w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                      isLight ? 'text-ink-600' : 'text-ink-400'
                    }`} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث بالسورة..."
                      className={`w-full rounded-lg pr-7 pl-2 py-1 text-xs focus:outline-none focus:border-[#1A5C5C] transition-colors ${
                        isLight 
                          ? 'bg-white border border-ink-300 text-ink-900 placeholder-ink-400' 
                          : 'bg-ink-950 border border-ink-700 text-ink-100 placeholder-ink-500'
                      }`}
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute left-1.5 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600 p-0.5"
                        title="مسح البحث"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {searchQuery.trim() && parseSearchQuery(searchQuery).kind === 'invalid' && (
                    <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                      {parseSearchQuery(searchQuery).error}
                    </p>
                  )}
                </div>

                {/* Direct Jump Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={scrollToBottom}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono transition-all flex items-center gap-1 border active:scale-95 ${
                      isLight 
                        ? 'bg-white hover:bg-ink-100 border-ink-300 text-ink-700' 
                        : 'bg-ink-950 hover:bg-ink-800 border-ink-800 text-ink-300'
                    }`}
                    title="القفز لنهاية القائمة (الأقل تكراراً)"
                  >
                    <ArrowDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span className="hidden sm:inline">الأسفل</span>
                  </button>
                  <button
                    onClick={scrollToTop}
                    className={`px-2 py-1 rounded-lg text-[11px] font-mono transition-all flex items-center gap-1 border active:scale-95 ${
                      isLight 
                        ? 'bg-white hover:bg-ink-100 border-ink-300 text-ink-700' 
                        : 'bg-ink-950 hover:bg-ink-800 border-ink-800 text-ink-300'
                    }`}
                    title="القفز لبداية القائمة (الأعلى تكراراً)"
                  >
                    <ArrowUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span className="hidden sm:inline">الأعلى</span>
                  </button>
                </div>
              </div>

            </div>

            {/* Expandable Criteria Panel */}
            {showFilters && (
              <div className={`p-2.5 sm:p-3.5 border-t space-y-3 transition-all text-xs ${
                isLight ? 'bg-ink-50/95 border-ink-200' : 'bg-ink-950/90 border-ink-800'
              }`}>
                {/* Responsive Criteria Grid */}
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                  
                  {/* 1. Metric Selector */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold text-ink-500 block">
                      معيار الترتيب:
                    </span>
                    <div className={`inline-flex items-center gap-1 p-0.5 sm:p-1 rounded-[8px] border ${
                      isLight ? 'bg-white border-ink-300' : 'bg-ink-900 border-ink-800'
                    }`}>
                      <button
                        onClick={() => setMetric('count')}
                        className={`flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                          metric === 'count'
                            ? 'bg-[#1A5C5C] text-white shadow-sm'
                            : isLight 
                              ? 'text-ink-600 hover:text-ink-900' 
                              : 'text-ink-400 hover:text-ink-200'
                        }`}
                        title="عرض وترتيب السور بحسب التعداد الحقيقي"
                      >
                        <Hash className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        <span>التعداد الحقيقي</span>
                      </button>
                      <button
                        onClick={() => setMetric('percentage')}
                        className={`flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                          metric === 'percentage'
                            ? 'bg-[#1A5C5C] text-white shadow-sm'
                            : isLight 
                              ? 'text-ink-600 hover:text-ink-900' 
                              : 'text-ink-400 hover:text-ink-200'
                        }`}
                        title="عرض وترتيب السور بحسب النسبة المئوية"
                      >
                        <Percent className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        <span>النسبة المئوية (%)</span>
                      </button>
                    </div>
                  </div>

                  {/* 2. Sort Order */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold text-ink-500 block">
                      اتجاه الترتيب:
                    </span>
                    <div className={`inline-flex items-center gap-1 p-0.5 sm:p-1 rounded-[8px] border ${
                      isLight ? 'bg-white border-ink-300' : 'bg-ink-900 border-ink-800'
                    }`}>
                      <button
                        onClick={() => setSortOrder('desc')}
                        className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-mono transition-all ${
                          sortOrder === 'desc'
                            ? isLight
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
                            : isLight ? 'text-ink-600 hover:text-ink-900' : 'text-ink-400 hover:text-ink-200'
                        }`}
                        title="من الأكثر إلى الأقل"
                      >
                        تنازلي (الأكثر أولاً)
                      </button>
                      <button
                        onClick={() => setSortOrder('asc')}
                        className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-mono transition-all ${
                          sortOrder === 'asc'
                            ? isLight
                              ? 'bg-green-100 text-green-800 border border-green-300 font-bold'
                              : 'bg-green-500/20 text-green-300 border border-green-500/40 font-bold'
                            : isLight ? 'text-ink-600 hover:text-ink-900' : 'text-ink-400 hover:text-ink-200'
                        }`}
                        title="من الأقل إلى الأكثر"
                      >
                        تصاعدي (الأقل أولاً)
                      </button>
                    </div>
                  </div>

                  {/* 3. Revelation Type Filter */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold text-ink-500 block">
                      مكان النزول:
                    </span>
                    <div className={`inline-flex items-center gap-1 p-0.5 sm:p-1 rounded-[8px] border ${
                      isLight ? 'bg-white border-ink-300' : 'bg-ink-900 border-ink-800'
                    }`}>
                      {[
                        { id: 'all', label: 'الكل' },
                        { id: 'Meccan', label: 'مكية' },
                        { id: 'Medinan', label: 'مدنية' }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setTypeFilter(tab.id as any)}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-mono transition-all ${
                            typeFilter === tab.id
                              ? isLight 
                                ? 'bg-ink-200 text-ink-900 font-bold' 
                                : 'bg-ink-800 text-ink-100 font-bold'
                              : isLight 
                                ? 'text-ink-600 hover:text-ink-900' 
                                : 'text-ink-400 hover:text-ink-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 4. Exclude Zero Occurrences */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold text-ink-500 block">
                      السور الخالية:
                    </span>
                    <label className={`inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-[8px] border select-none transition-colors ${
                      isLight 
                        ? 'bg-white border-ink-300 text-ink-800' 
                        : 'bg-ink-900 border-ink-800 text-ink-300'
                    }`}>
                      <input
                        type="checkbox"
                        checked={excludeZeroCount}
                        onChange={(e) => setExcludeZeroCount(e.target.checked)}
                        className="rounded bg-ink-800 border-ink-600 text-[#1A5C5C] focus:ring-0 focus:ring-offset-0 cursor-pointer w-3.5 h-3.5"
                      />
                      <span className="text-xs font-mono font-medium">
                        استبعاد السور الخالية (تكرار = 0)
                      </span>
                    </label>
                  </div>

                </div>

                {/* Bottom of Criteria Panel: Helper Text & Collapse Button */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-ink-200 dark:border-ink-800">
                  <span className="text-[10px] font-mono text-ink-500">
                    تُطبق هذه المعايير فورياً على ترتيب السور المعروضة
                  </span>
                  <button
                    onClick={() => setShowFilters(false)}
                    className={`flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-mono font-bold transition-all border active:scale-95 ${
                      isLight 
                        ? 'bg-ink-200 hover:bg-ink-300 border-ink-300 text-ink-800' 
                        : 'bg-ink-800 hover:bg-ink-700 border-ink-700 text-ink-200'
                    }`}
                    title="إخفاء لوحة المعايير للتركيز على القائمة"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>إخفاء المعايير</span>
                  </button>
                </div>

              </div>
            )}
          </div>

          {/* C. THE RANKED LIST OF SURAHS */}
          <div className="p-3 space-y-2 flex-1">
            {rankedSurahs.length === 0 ? (
              <div className={`p-8 text-center font-mono text-xs rounded-[8px] border ${
                isLight ? 'bg-ink-50 text-ink-500 border-ink-200' : 'bg-ink-900/30 text-ink-400 border-ink-800'
              }`}>
                لا توجد سور مطابقة لخيارات الفلترة المحددة.
              </div>
            ) : (
              <div className="space-y-1.5">
                {rankedSurahs.map((item, index) => {
                  const rankNumber = index + 1;
                  const isZero = item.count === 0;
                  // The bar width directly represents the true percentage of the letter in this surah (0% to 100%)
                  const barWidth = isZero ? 0 : Math.min(100, Math.max(0, item.percentage));

                  // Rank badge colors with robust theme support
                  const rankBadgeClass = rankNumber === 1
                    ? isLight 
                      ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold' 
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold shadow-sm'
                    : rankNumber === 2
                      ? isLight 
                        ? 'bg-ink-200 text-ink-800 border-ink-300 font-bold' 
                        : 'bg-ink-300/20 text-ink-200 border-ink-300/40 font-bold'
                      : rankNumber === 3
                        ? isLight 
                          ? 'bg-amber-50 text-amber-800 border-amber-200 font-bold' 
                          : 'bg-amber-700/20 text-amber-400 border-amber-700/40 font-bold'
                        : isLight 
                          ? 'bg-ink-100 text-ink-700 border-ink-300 font-mono' 
                          : 'bg-ink-800/60 text-ink-400 border-ink-800 font-mono';

                  return (
                    <div
                      key={item.surah.number}
                      className={`p-2.5 sm:p-3 rounded-[8px] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isZero
                          ? isLight 
                            ? 'bg-red-50/70 border-red-200' 
                            : 'bg-red-950/20 border-red-900/30'
                          : isLight
                            ? 'bg-white hover:bg-emerald-50/60 border-ink-200 text-ink-900 shadow-xs'
                            : 'bg-ink-900/60 hover:bg-ink-900 border-ink-800 text-ink-100'
                      }`}
                    >
                      {/* Left/Start: Rank & Surah Info */}
                      <div className="flex items-center gap-3 min-w-[200px]">
                        {/* Rank Number Badge */}
                        <div className={`w-8 h-8 rounded-lg border flex items-center justify-center text-xs shrink-0 ${rankBadgeClass}`}>
                          {rankNumber === 1 ? <Award className={`w-4 h-4 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} /> : `#${rankNumber}`}
                        </div>

                        {/* Surah Name & Metadata */}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`font-heading font-bold text-base ${
                              isLight ? 'text-ink-900' : 'text-ink-100'
                            }`}>
                              {formatSurahName(item.surah.name)}
                            </span>
                            <span className={`text-[10px] font-mono ${
                              isLight ? 'text-ink-500' : 'text-ink-400'
                            }`}>
                              ({item.surah.number})
                            </span>
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono border ${
                              item.surah.isMeccan 
                                ? isLight 
                                  ? 'bg-amber-50 text-amber-800 border-amber-300' 
                                  : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                : isLight 
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300' 
                                  : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            }`}>
                              {item.surah.isMeccan ? 'مكية' : 'مدنية'}
                            </span>
                          </div>

                          <div className={`text-[10px] font-mono flex flex-wrap items-center gap-2 mt-0.5 ${
                            isLight ? 'text-ink-500' : 'text-ink-400'
                          }`}>
                            <span>{(item.surah.letters?.totalLettersPlain || item.surah.totalChars).toLocaleString('en-US')} {letterDenomUnitLabel} بالسورة (مقام النسبة)</span>
                            <span>•</span>
                            {isSplitActive ? (
                              <>
                                <span>{(item.surah.totalAnalyticalUnits ?? item.surah.totalWords).toLocaleString('en-US')} وحدة تحليلية</span>
                                <span>•</span>
                                <span>{item.surah.totalWords.toLocaleString('en-US')} كلمة إملائية</span>
                              </>
                            ) : (
                              <span>{item.surah.totalWords.toLocaleString('en-US')} كلمة إملائية</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right/End: Real Count, Percentage, Progress Bar & Actions */}
                      <div className="flex items-center gap-3 sm:gap-4 flex-1 justify-between sm:justify-end">
                        
                        {/* Quantitative metric details */}
                        <div className="text-right sm:text-left min-w-[130px]">
                          <div className="flex items-baseline gap-1.5 sm:justify-end">
                            <span className={`font-mono font-bold text-base ${
                              isZero 
                                ? isLight ? 'text-red-600' : 'text-red-400' 
                                : isLight ? 'text-[#1A5C5C]' : 'text-emerald-400'
                            }`}>
                              {metric === 'count' 
                                ? `${formatStatValue(item.count, { maxDecimals: 2 })} مرة`
                                : formatStatValue(item.percentage, { maxDecimals: 2, withPercent: true })}
                            </span>
                            <span className={`text-[10px] font-mono ${
                              isLight ? 'text-ink-500' : 'text-ink-400'
                            }`}>
                              {metric === 'count' 
                                ? `(${formatStatValue(item.percentage, { maxDecimals: 2, withPercent: true })})`
                                : `(${formatStatValue(item.count, { maxDecimals: 2 })} مرة)`}
                            </span>
                          </div>

                          {/* Visual progress bar */}
                          <div className={`w-full sm:w-32 h-1.5 rounded-full overflow-hidden mt-1 ${
                            isLight ? 'bg-ink-200' : 'bg-ink-800'
                          }`}>
                            <div 
                              className={`h-full rounded-full transition-all duration-300 ${
                                isZero
                                  ? 'bg-red-500/40'
                                  : rankNumber === 1
                                    ? isLight ? 'bg-amber-500' : 'bg-amber-400'
                                    : isLight ? 'bg-[#1A5C5C]' : 'bg-[#2B7470]'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1 mr-2">
                          <button
                            onClick={() => {
                              onSelectSurah(item.surah);
                              onClose();
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all flex items-center gap-1 border active:scale-95 ${
                              isLight 
                                ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800' 
                                : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                            }`}
                            title="فتح نافذة بصمة السورة"
                          >
                            <span>البصمة</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>

                          {onOpenInReader && (
                            <button
                              onClick={() => {
                                onOpenInReader(item.surah.number);
                                onClose();
                              }}
                              className={`p-1.5 rounded-lg text-[11px] transition-all border active:scale-95 ${
                                isLight 
                                  ? 'bg-ink-100 hover:bg-ink-200 border-ink-300 text-ink-700 hover:text-ink-900' 
                                  : 'bg-ink-800 hover:bg-ink-700 border-ink-700 text-ink-300 hover:text-white'
                              }`}
                              title="قراءة في المصحف"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* D. DEDICATED BOTTOM INFORMATION SECTION */}
            <div className={`mt-4 p-3.5 rounded-[8px] border space-y-2.5 font-mono text-xs transition-colors ${
              isLight ? 'bg-ink-50 border-ink-200 text-ink-800' : 'bg-ink-900/60 border-ink-800 text-ink-300'
            }`}>
              <div className="flex items-center justify-between border-b pb-2 border-inherit">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-bold text-sm">
                    ملخص نهاية القائمة بحرف «{letter}»
                  </span>
                </div>
                <button 
                  onClick={scrollToTop}
                  className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <ArrowUp className="w-3 h-3" />
                  <span>العودة لأعلى القائمة</span>
                </button>
              </div>

              {/* Absent surahs full list */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-ink-500 text-[11px]">
                    السور الخالية تماماً من حرف «{letter}» (تكرار = 0):
                  </span>
                  <span className={`font-bold ${
                    letterStatsSummary.zeroCount > 0 
                      ? isLight ? 'text-red-600' : 'text-red-400' 
                      : isLight ? 'text-emerald-600' : 'text-emerald-400'
                  }`}>
                    {letterStatsSummary.zeroCount > 0 
                      ? `${letterStatsSummary.zeroCount} سورة` 
                      : 'لا توجد (موجود في جميع سور القرآن الـ 114)'}
                  </span>
                </div>

                {letterStatsSummary.zeroCount > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border bg-inherit max-h-36 overflow-y-auto">
                    {letterStatsSummary.zeroSurahs.map(s => (
                      <button
                        key={s.number}
                        onClick={() => {
                          onSelectSurah(s);
                          onClose();
                        }}
                        className={`text-[10px] px-2 py-0.5 rounded font-heading border transition-all active:scale-95 ${
                          isLight 
                            ? 'bg-red-50 hover:bg-red-100 text-red-800 border-red-200 font-semibold' 
                            : 'bg-red-950/40 hover:bg-red-900/50 text-red-300 border-red-800/40'
                        }`}
                        title={`${formatSurahName(s.name)} (${s.number}) - اضغط لاستعراض بصمتها`}
                      >
                        {formatSurahName(s.name)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Note on data */}
              <p className={`text-[10px] leading-relaxed ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                تم إحصاء مرات الورود بحسب الرسم العثماني الشريف المعتمد في {mushafLabel} ({dynamicTotalAyahs.toLocaleString('en-US')} آية · {letters.length} فئة{activeProfile ? ` وفق ${activeProfile.name}` : ''}). النسبة المئوية تُحسب من إجمالي {isBaselineActive ? 'أحرف' : 'الوحدات الحرفية'} للسورة (إجمالي المصحف: {dynamicTotalLetterUnits.toLocaleString('en-US')} {letterDenomUnitLabel}، {isSplitActive ? `${dynamicTotalAnalyticalUnits.toLocaleString('en-US')} وحدة تحليلية / ${dynamicTotalOrthographicWords.toLocaleString('en-US')} كلمة إملائية` : `${dynamicTotalOrthographicWords.toLocaleString('en-US')} كلمة إملائية`}).
              </p>
            </div>
          </div>
        </div>

        {/* 4. FLOATING QUICK JUMP PILL BUTTON */}
        <div className="absolute bottom-16 left-4 z-30 pointer-events-auto">
          {isScrolledDown ? (
            <button
              onClick={scrollToTop}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full shadow-lg border text-xs font-mono font-bold bg-[#1A5C5C] hover:bg-[#164e4e] text-white border-emerald-600 active:scale-95 transition-all"
              title="الصعود إلى أعلى القائمة"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>للأعلى</span>
            </button>
          ) : (
            <button
              onClick={scrollToBottom}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full shadow-lg border text-xs font-mono font-bold active:scale-95 transition-all ${
                isLight 
                  ? 'bg-white hover:bg-ink-100 text-ink-800 border-ink-300 shadow-ink-300' 
                  : 'bg-ink-900 hover:bg-ink-800 text-emerald-300 border-ink-700 shadow-black'
              }`}
              title="النزول المباشر إلى أسفل القائمة لرؤية السور الأقل تكراراً والخالية"
            >
              <ArrowDown className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>النزول للأسفل</span>
            </button>
          )}
        </div>

        {/* 5. MODAL FOOTER (PINNED AT BOTTOM) */}
        <div className={`p-2.5 sm:p-3 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono shrink-0 ${
          isLight 
            ? 'bg-ink-50 border-ink-200 text-ink-700' 
            : 'bg-ink-950 border-ink-800 text-ink-400'
        }`}>
          <div className="flex items-center gap-2">
            <span>
              عرض <strong className={isLight ? 'text-[#1A5C5C] font-bold' : 'text-emerald-400 font-bold'}>{rankedSurahs.length}</strong> سورة بحسب حرف «{letter}»
            </span>
            <span>•</span>
            <span className={isLight ? 'text-ink-500' : 'text-ink-500'}>
              {excludeZeroCount ? 'مستبعد منها السور الخالية (0)' : 'متضمنة السور الخالية'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={scrollToBottom}
              className={`px-3 py-1 rounded-lg font-mono text-xs transition-all border flex items-center gap-1 ${
                isLight 
                  ? 'bg-white hover:bg-ink-100 border-ink-300 text-ink-700' 
                  : 'bg-ink-900 hover:bg-ink-800 border-ink-700 text-ink-300'
              }`}
            >
              <ArrowDown className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>نهاية القائمة</span>
            </button>

            <button
              onClick={onClose}
              className={`px-4 py-1 rounded-lg font-mono text-xs transition-all border font-bold ${
                isLight 
                  ? 'bg-ink-200 hover:bg-ink-300 border-ink-300 text-ink-800' 
                  : 'bg-ink-800 hover:bg-ink-700 border-ink-700 text-ink-200'
              }`}
            >
              إغلاق
            </button>
          </div>
        </div>
    </Modal>
  );
};

