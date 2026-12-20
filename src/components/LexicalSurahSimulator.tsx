import React, { useState, useMemo, useRef, useCallback } from 'react';
import { 
  TrendingUp, 
  BookOpen, 
  Info, 
  ExternalLink, 
  Award, 
  GitCompare,
  ArrowRight,
  Maximize2,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Copy,
  Search,
  Columns,
  ListFilter,
  Layers,
  Compass,
  X,
  FileText,
  SlidersHorizontal
} from 'lucide-react';
import { WordComparisonReport, QuranSurahCorpus, WordAyahMatch, WordOccurItem, ExcludedWordInstance } from '../types';
import { useTheme } from '../context/ThemeContext';
import { 
  computeSurahFrequencyProfile, 
  WordSurahProfile, 
  SurahDataPoint, 
  SurahComparisonSummary 
} from '../utils/surahFrequencyCalculator';
import { Modal } from './overlay/Modal';
import {
  getSharedSearchEngine,
  HighlightSpanInput,
  mapWhitespaceTokens,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { ExportMenu } from './export/ExportMenu';
import {
  buildLexicalSurahSimulatorExportPayload,
  type ExportMushafMeta,
  type ExportScopeOption,
  type ExportStandardMeta,
} from '../export';

export interface LexicalSimulatorSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

interface LexicalSurahSimulatorProps {
  report: WordComparisonReport;
  corpus?: QuranSurahCorpus[];
  wordColorMap: Record<string, {
    key: string;
    badge: string;
    highlight: string;
    inlineHighlight?: string;
    dot: string;
    border: string;
    hex: string;
    darkHex: string;
    text: string;
  }>;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  searchMode?: SearchMode;
  excludedVariants?: string[];
  excludedInstances?: Record<string, ExcludedWordInstance>;
}

type AyahComparisonLayout = 'parallel' | 'sequential';
type SurahChartViewMode = 'sequential' | 'halves';

const INLINE_FALLBACK_HIGHLIGHTS = [
  'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit',
  'bg-[#B8935F]/32 dark:bg-[#C5A16A]/32 text-inherit',
  'bg-[#3A4A47]/22 dark:bg-[#6E8B85]/35 text-inherit',
  'bg-[#7A4A3A]/24 dark:bg-[#A06B5B]/36 text-inherit',
  'bg-[#134747]/24 dark:bg-[#3A8474]/36 text-inherit',
];

export function filterLexicalSurahModalAyahs(
  allAyahs: WordAyahMatch[],
  modalWordFilter: string,
  modalSearchQuery: string,
  searchOptions: LexicalSimulatorSearchOptions
): WordAyahMatch[] {
  let list = allAyahs;

  if (modalWordFilter === 'shared_only') {
    list = list.filter(ay =>
      ay.matchedSlots
        ? ay.matchedSlots.filter(items => items.length > 0).length > 1
        : Object.keys(ay.matchedWords || {}).length > 1
    );
  } else if (modalWordFilter.startsWith('slot:')) {
    const sIdx = Number(modalWordFilter.slice(5));
    list = list.filter(ay => Boolean(ay.matchedSlots?.[sIdx]?.length));
  } else if (modalWordFilter !== 'all') {
    list = list.filter(ay => Boolean(ay.matchedWords?.[modalWordFilter]?.length));
  }

  const q = modalSearchQuery.trim();
  if (q) {
    const effectiveQ = modalSearchQuery;
    const parsed = parseSearchQuery(effectiveQ, { mode: searchOptions.mode });
    if (parsed.kind === 'invalid') {
      return [];
    }
    const engine = getSharedSearchEngine();
    const numericTerms = parsed.terms.filter(t => /^\d+$/.test(t));
    list = list.filter(ay =>
      engine.isTextMatch(ay.textUthmani, effectiveQ, searchOptions) ||
      numericTerms.some(numStr => ay.verseNumber.toString() === numStr)
    );
  }

  return list;
}

export function buildLexicalSurahHighlightSpans(
  ayah: WordAyahMatch,
  wordColorMap: LexicalSurahSimulatorProps['wordColorMap'],
  modalSearchQuery?: string,
  searchOptions?: LexicalSimulatorSearchOptions
): HighlightSpanInput[] {
  const out: HighlightSpanInput[] = [];
  const wsTokens = mapWhitespaceTokens(ayah.textUthmani);
  const pushItem = (it: WordOccurItem, slotIdx: number, queryWord: string) => {
    if (it.matchSpans && it.matchSpans.length > 0) {
      for (const sp of it.matchSpans) {
        out.push({
          rawStart: sp.rawStart,
          rawEnd: sp.rawEnd,
          term: queryWord,
          termIndex: slotIdx,
        });
      }
    } else if (typeof it.rawMatchStart === 'number' && typeof it.rawMatchEnd === 'number') {
      out.push({
        rawStart: it.rawMatchStart,
        rawEnd: it.rawMatchEnd,
        term: queryWord,
        termIndex: slotIdx,
      });
    } else {
      const tok = wsTokens[it.wordIndex];
      if (tok) {
        out.push({
          rawStart: tok.startOffset,
          rawEnd: tok.endOffset,
          term: queryWord,
          termIndex: slotIdx,
        });
      }
    }
  };

  if (ayah.matchedSlots) {
    ayah.matchedSlots.forEach((items, slotIdx) => {
      items.forEach(it => {
        const queryWord =
          it.queryText ||
          Object.keys(ayah.matchedWords || {}).find(k => wordColorMap[k] === wordColorMap[`slot:${slotIdx}`]) ||
          it.tokenClean ||
          '';
        pushItem(it, slotIdx, queryWord);
      });
    });
  } else {
    Object.entries(ayah.matchedWords || {}).forEach(([queryWord, items], slotIdx) => {
      (items as WordOccurItem[])?.forEach(it => pushItem(it, slotIdx, it.queryText || queryWord));
    });
  }

  const q = modalSearchQuery?.trim();
  if (q && searchOptions) {
    const effectiveQ = modalSearchQuery || q;
    const parsed = parseSearchQuery(effectiveQ, { mode: searchOptions.mode });
    if (parsed.kind !== 'invalid') {
      const parsedEntries =
        parsed.parsedTerms && parsed.parsedTerms.length > 0
          ? parsed.parsedTerms
          : parsed.terms.map(t => ({
              raw: t,
              term: t.trim(),
              isTrailingSpaceTerminated: false,
              boundaryMode: 'none' as const,
            }));
      const numericTerms = parsedEntries.filter(e => /^\d+$/.test(e.term)).map(e => e.term);
      const textEntries = parsedEntries.filter(e => e.term.length > 0 && !/^\d+$/.test(e.term));
      const textTerms = textEntries.map(e => e.term);
      const textQuery =
        numericTerms.length === 0
          ? effectiveQ
          : parsed.hasSlashSeparator
            ? textEntries
                .map(e => (e.boundaryMode === 'ends_at_word_boundary' ? `${e.term} ` : e.term))
                .join('/')
            : /\s$/.test(effectiveQ)
              ? `${textTerms.join(' ')} `
              : textTerms.join(' ');
      if (textTerms.length > 0 && textQuery) {
        const searchSpans = getSharedSearchEngine().findMatchesInText(
          ayah.textUthmani,
          textQuery,
          searchOptions
        );
        for (const sp of searchSpans) {
          out.push({
            rawStart: sp.rawStart,
            rawEnd: sp.rawEnd,
            term: sp.term,
            termIndex: 100 + (sp.termIndex ?? 0),
          });
        }
      }
    }
  }

  return out;
}

/**
 * Component to highlight exact matched spans within a Quranic verse with distinct inline themes.
 */
export const HighlightedAyahText: React.FC<{
  ayah: WordAyahMatch;
  wordColorMap: LexicalSurahSimulatorProps['wordColorMap'];
  targetWord?: string;
  searchQuery?: string;
  searchOptions?: LexicalSimulatorSearchOptions;
}> = ({ ayah, wordColorMap, targetWord, searchQuery, searchOptions }) => {
  const spans = useMemo(
    () => buildLexicalSurahHighlightSpans(ayah, wordColorMap, searchQuery, searchOptions),
    [ayah, wordColorMap, searchQuery, searchOptions]
  );

  return (
    <p className="font-mushaf text-lg leading-[2.3] text-[#0F1419] dark:text-[#F4F0E7] select-text">
      <HighlightedQuranText
        text={ayah.textUthmani}
        spans={spans}
        getMarkClassName={(seg) => {
          const sIdx = seg.termIndex ?? 0;
          if (sIdx >= 100) {
            return 'bg-[#B8935F]/35 dark:bg-[#C5A16A]/38 text-inherit';
          }
          const themeCol = wordColorMap[`slot:${sIdx}`] || (seg.terms?.[0] ? wordColorMap[seg.terms[0]] : undefined);
          const isTarget =
            !targetWord ||
            targetWord === `slot:${sIdx}` ||
            (seg.terms && seg.terms.includes(targetWord)) ||
            wordColorMap[targetWord] === wordColorMap[`slot:${sIdx}`];
          if (!isTarget) {
            return 'bg-[#B8935F]/15 text-inherit';
          }
          return (
            themeCol?.inlineHighlight ||
            INLINE_FALLBACK_HIGHLIGHTS[sIdx % INLINE_FALLBACK_HIGHLIGHTS.length]
          );
        }}
        getMarkTitle={(seg) =>
          seg.terms && seg.terms.length > 0
            ? (seg.termIndex ?? 0) >= 100
              ? `شاهد بحث: «${seg.terms.join(' / ')}»`
              : `شاهد لفظ: «${seg.terms.join(' / ')}»`
            : undefined
        }
      />
    </p>
  );
};

export const LexicalSurahSimulator: React.FC<LexicalSurahSimulatorProps> = ({
  report,
  corpus,
  wordColorMap,
  onOpenInReader,
  unifiedSearch: externalUnifiedSearch,
  mushaf,
  statisticalStandard,
  searchMode,
  excludedVariants,
  excludedInstances,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [showModalSearchOptions, setShowModalSearchOptions] = useState<boolean>(false);

  // Compute 114 Surahs profile
  const summary: SurahComparisonSummary = useMemo(() => {
    return computeSurahFrequencyProfile(report.matchingAyahs, report.words, corpus);
  }, [report.matchingAyahs, report.words, corpus]);

  // Hover state (surahNumber 1 to 114)
  const [hoveredSurah, setHoveredSurah] = useState<number | null>(null);

  // Selected Surah for Ayah Inspection Modal
  const [inspectingSurah, setInspectingSurah] = useState<number | null>(null);

  // Chart view mode: continuous sequential (1-114) vs two halves (1-57 | 58-114)
  const [chartViewMode, setChartViewMode] = useState<SurahChartViewMode>('sequential');

  // Layout mode inside inspection modal: parallel comparison vs sequential
  const [ayahLayout, setAyahLayout] = useState<AyahComparisonLayout>('parallel');

  // Filter inside inspection modal: 'all', 'shared_only', or specific word
  const [modalWordFilter, setModalWordFilter] = useState<string>('all');

  // Search filter inside inspection modal
  const [modalSearchQuery, setModalSearchQuery] = useState<string>('');

  // Copied ayah citation state
  const [copiedAyahKey, setCopiedAyahKey] = useState<string | null>(null);

  // Words visibility filter in chart (keyed by slotIdx to keep duplicates independent)
  const [visibleWords, setVisibleWords] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    report.words.forEach((_, idx) => {
      init[idx] = true;
    });
    return init;
  });

  // Keep visibleWords synced if report words change
  React.useEffect(() => {
    setVisibleWords(prev => {
      const next: Record<number, boolean> = {};
      report.words.forEach((_, idx) => {
        next[idx] = prev[idx] !== undefined ? prev[idx] : true;
      });
      return next;
    });
  }, [report.words]);

  const toggleWordVisibility = (slotIdx: number) => {
    setVisibleWords(prev => {
      const current = prev[slotIdx] ?? true;
      const activeCount = Object.values(prev).filter(Boolean).length;
      if (activeCount <= 1 && current) return prev;
      return { ...prev, [slotIdx]: !current };
    });
  };

  // Nice Y-axis ticks for unified scale
  const yAxisTicks = useMemo(() => {
    const maxVal = summary.unifiedYMax;
    if (maxVal <= 2) return [0, 1, 2];
    if (maxVal <= 5) return [0, 1, 2, 3, 4, 5];
    if (maxVal <= 10) return [0, 2, 4, 6, 8, 10];
    if (maxVal <= 25) return [0, 5, 10, 15, 20, 25];
    if (maxVal <= 50) return [0, 10, 20, 30, 40, 50];
    const step = Math.ceil(maxVal / 4);
    return [0, step, step * 2, step * 3, Math.max(maxVal, step * 4)];
  }, [summary.unifiedYMax]);

  const yCeiling = yAxisTicks[yAxisTicks.length - 1];

  // Data for Inspected Surah Modal
  const inspectedSurahData = useMemo(() => {
    if (!inspectingSurah) return null;
    const surahProfile = summary.wordProfiles[0]?.points[inspectingSurah - 1];
    if (!surahProfile) return null;

    // Collect all matched ayahs across all words for this surah
    const ayahsMap = new Map<number, WordAyahMatch>();
    for (const prof of summary.wordProfiles) {
      const pt = prof.points[inspectingSurah - 1];
      if (pt && pt.ayahMatches) {
        for (const ay of pt.ayahMatches) {
          ayahsMap.set(ay.verseNumber, ay);
        }
      }
    }

    const allAyahs = Array.from(ayahsMap.values()).sort((a, b) => a.verseNumber - b.verseNumber);

    const countsPerWord = summary.wordProfiles.map((prof, slotIdx) => {
      const pt = prof.points[inspectingSurah - 1];
      const count = pt?.totalCount || 0;
      const percentageOfWord = prof.totalOccurrences > 0
        ? ((count / prof.totalOccurrences) * 100).toFixed(1)
        : '0.0';
      return {
        word: prof.word,
        slotIndex: slotIdx,
        count,
        totalOccurrences: prof.totalOccurrences,
        percentageOfWord
      };
    });

    const totalWordsInSurah = countsPerWord.reduce((sum, item) => sum + item.count, 0);

    // Verses containing 2+ slots
    const cooccurringAyahs = allAyahs.filter(ay =>
      ay.matchedSlots
        ? ay.matchedSlots.filter(items => items.length > 0).length > 1
        : Object.keys(ay.matchedWords || {}).length > 1
    );

    return {
      surahNumber: inspectingSurah,
      surahName: surahProfile.surahName,
      englishName: surahProfile.englishName,
      isMeccan: surahProfile.isMeccan,
      totalAyahs: surahProfile.totalAyahs,
      countsPerWord,
      totalWordsInSurah,
      cooccurringAyahsCount: cooccurringAyahs.length,
      allAyahs
    };
  }, [inspectingSurah, summary]);

  const activeSearchOptions = useMemo<LexicalSimulatorSearchOptions>(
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

  // Filtered and prepared ayahs for comparison display inside modal
  const modalComparisonRows = useMemo(() => {
    if (!inspectedSurahData) return [];
    return filterLexicalSurahModalAyahs(
      inspectedSurahData.allAyahs,
      modalWordFilter,
      modalSearchQuery,
      activeSearchOptions
    );
  }, [inspectedSurahData, modalWordFilter, modalSearchQuery, activeSearchOptions]);

  const modalSearchParsed = useMemo(() => parseSearchQuery(modalSearchQuery), [modalSearchQuery]);

  const hiddenCurvesCount = useMemo(
    () => summary.wordProfiles.filter((_, idx) => visibleWords[idx] === false).length,
    [summary.wordProfiles, visibleWords]
  );

  const hasModalAyahFilter =
    Boolean(inspectedSurahData) &&
    (modalWordFilter !== 'all' || modalSearchQuery.trim().length > 0);

  const hasSimulatorFilter = hiddenCurvesCount > 0 || hasModalAyahFilter;

  const surahExportScopes = useMemo<ExportScopeOption[]>(() => {
    const buildForScope = (scope: 'filtered' | 'all') =>
      buildLexicalSurahSimulatorExportPayload({
        report,
        summary,
        chartViewMode,
        yCeiling,
        visibleWords,
        scope,
        mushaf,
        statisticalStandard,
        searchMode: searchMode ?? unifiedSearch.searchMode,
        excludedVariants,
        excludedInstances,
        inspectedSurah: inspectedSurahData
          ? {
              surahNumber: inspectedSurahData.surahNumber,
              surahName: inspectedSurahData.surahName,
              ayahs: scope === 'filtered' ? modalComparisonRows : inspectedSurahData.allAyahs,
              totalAyahsInSurahModal: inspectedSurahData.allAyahs.length,
              modalWordFilter: scope === 'filtered' ? modalWordFilter : 'all',
              modalSearchQuery: scope === 'filtered' ? modalSearchQuery : undefined,
            }
          : null,
      });

    const list: ExportScopeOption[] = [];
    if (hasSimulatorFilter) {
      list.push({
        scope: 'filtered',
        label: 'البيانات المطابقة لحالة العرض الحالية',
        count: 114,
        totalAvailableCount: 114,
        description: `يشمل 114 سورة للمنحنيات الظاهرة فقط (${summary.wordProfiles.length - hiddenCurvesCount}/${summary.wordProfiles.length})${
          inspectedSurahData ? ` وشواهد سورة ${inspectedSurahData.surahName} المصفّاة (${modalComparisonRows.length})` : ''
        }.`,
        buildPayload: () => buildForScope('filtered'),
      });
    }
    list.push({
      scope: 'all',
      label: 'كامل منحنيات السور الـ114',
      count: 114,
      totalAvailableCount: 114,
      description: `يشمل جميع الألفاظ (${summary.wordProfiles.length}) وكامل منحنيات السور الـ114 والمقارنات الثنائية.`,
      buildPayload: () => buildForScope('all'),
    });
    return list;
  }, [
    report,
    summary,
    chartViewMode,
    yCeiling,
    visibleWords,
    mushaf,
    statisticalStandard,
    searchMode,
    unifiedSearch.searchMode,
    excludedVariants,
    excludedInstances,
    inspectedSurahData,
    modalComparisonRows,
    modalWordFilter,
    modalSearchQuery,
    hiddenCurvesCount,
    hasSimulatorFilter,
  ]);

  // Copy citation handler
  const handleCopyCitation = useCallback((ayah: WordAyahMatch) => {
    const citation = `«${ayah.textUthmani}» [سورة ${ayah.surahName}: ${ayah.verseNumber}]`;
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(citation).then(() => {
        setCopiedAyahKey(`${ayah.surahNumber}:${ayah.verseNumber}`);
        setTimeout(() => setCopiedAyahKey(null), 2000);
      }).catch(() => {});
    }
  }, []);

  // Surah navigation in modal
  const handleNavigateSurah = (direction: 'next' | 'prev') => {
    if (!inspectingSurah) return;
    const nextNum = direction === 'next' 
      ? (inspectingSurah >= 114 ? 1 : inspectingSurah + 1)
      : (inspectingSurah <= 1 ? 114 : inspectingSurah - 1);
    setInspectingSurah(nextNum);
  };

  // SVG dimensions for 114 Surahs charts (matching LexicalHizbSimulator)
  const svgWidth = 1000;
  const svgHeight = 170;
  const margin = { top: 20, right: 40, bottom: 35, left: 50 };
  const innerHeight = svgHeight - margin.top - margin.bottom;

  const getY = (count: number) => {
    const ratio = Math.min(1, Math.max(0, count / yCeiling));
    return margin.top + innerHeight - ratio * innerHeight;
  };

  return (
    <div className="space-y-3.5" dir="rtl">
      
      {/* 1. Header & View Mode Switcher - Compact & Normal Flow (Not Sticky) */}
      <div className={`p-2.5 sm:p-3 rounded-[8px] border shadow-xs transition-colors ${
        isLight 
          ? 'bg-gradient-to-br from-[#FBF9F2] via-[#F8F5EC] to-[#F4EFE6] border-[#DED8C9]' 
          : 'bg-gradient-to-br from-[#162725] via-[#142322] to-[#101C1B] border-[#2F4340]'
      }`}>
        {/* Tier 1: Title, Scale & View Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="p-1 rounded-[5px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
            <h3 className="font-bold font-heading text-base text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
              محاكي التردد المعجمي عبر السور الـ114
            </h3>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20 tabular-nums">
              مقياس [0 - {yCeiling}]
            </span>
            <span className="hidden md:inline-block text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
              · توزيع التكرار المطلق عبر المتن القرآني
            </span>
          </div>

          {/* View Mode Switcher + Dedicated Simulator ExportMenu */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="inline-flex p-0.5 rounded-[6px] bg-[#EFECE2] dark:bg-[#0E1A19] border border-[#DED8C9] dark:border-[#235251] text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setChartViewMode('sequential')}
                className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  chartViewMode === 'sequential'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                العرض المتسلسل (1–114)
              </button>
              <button
                type="button"
                onClick={() => setChartViewMode('halves')}
                className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  chartViewMode === 'halves'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                عرض النصفين (1–57 | 58–114)
              </button>
            </div>
            <ExportMenu
              scopes={surahExportScopes}
              defaultScope={hasSimulatorFilter ? 'filtered' : 'all'}
              buttonLabel="تصدير منحنيات السور (114)"
              fileName={`lexical_surah_simulator_114_${mushaf?.id ?? 'hafs'}`}
              disabled={summary.wordProfiles.length === 0}
              variant="secondary"
              size="sm"
            />
          </div>
        </div>

        {/* Tier 2: Word Toggles + Comparative Summary Metrics */}
        <div className="mt-2.5 pt-2 border-t border-[#DED8C9]/70 dark:border-[#2F4340]/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Words Toggles */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#7B8885] dark:text-[#7D8C87] font-mono text-[10px]">الألفاظ:</span>
            {summary.wordProfiles.map((prof, idx) => {
              const isVis = visibleWords[idx] !== false;
              const colorTheme = wordColorMap[`slot:${idx}`] || wordColorMap[prof.word];
              const isDup = summary.wordProfiles.filter(p => p.word === prof.word).length > 1;
              const label = isDup ? `${prof.word} (ك${idx + 1})` : prof.word;
              const groupBoundary =
                report.session?.queryGroups?.[idx]?.items
                  ?.map(it => it.boundaryMode ?? 'none')
                  .join(',') ??
                report.session?.queryGroups?.[idx]?.boundaryMode ??
                'none';
              return (
                <button
                  key={`${idx}-${prof.word}-${groupBoundary}`}
                  type="button"
                  onClick={() => toggleWordVisibility(idx)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] border font-bold font-heading text-xs transition-all cursor-pointer ${
                    isVis
                      ? `${colorTheme?.badge || 'bg-[#1A5C5C]/15 text-[#1A5C5C]'} ring-1 ring-current`
                      : 'opacity-40 line-through bg-[#EFECE2]/70 dark:bg-[#121C1B]/70 text-[#7B8885] dark:text-[#7D8C87] border-[#DED8C9] dark:border-[#2A3E3B]'
                  }`}
                  title={`انقر لإظهار أو إخفاء «${label}»`}
                >
                  <span className={`w-2 h-2 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                  <span>{label}</span>
                  <span className="font-mono text-[10px] tabular-nums">({prof.totalOccurrences})</span>
                </button>
              );
            })}
          </div>

          {/* Quick Pairwise Insights & Total Matches in One Compact Line */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
            {summary.pairwiseComparisons.slice(0, 1).map((pair, idx) => (
              <span key={idx} className="flex items-center gap-1 bg-[#EFECE2]/70 dark:bg-[#142825] px-2 py-0.5 rounded-[4px] border border-[#DED8C9]/80 dark:border-[#2A423E]">
                <GitCompare className="w-3 h-3 text-[#B8935F]" />
                <span>فارق «{pair.wordA}» و«{pair.wordB}»:</span>
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A] tabular-nums">{Math.abs(pair.diff)}</strong>
                <span className="text-[#B8935F]">·</span>
                <span>تزامن: <strong className="text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{pair.cooccurringSurahs}</strong> سورة</span>
              </span>
            ))}
            <span className="text-[#7B8885]">|</span>
            <span>إجمالي الشواهد: <strong className="text-[#1A5C5C] dark:text-[#C5A16A] tabular-nums">{report.matchingAyahs.length}</strong> آية</span>
          </div>
        </div>
      </div>

      {/* 2. Main Line Charts Area: Independent Curves per Word (matching LexicalHizbSimulator) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 text-xs text-[#53605E] dark:text-[#A8BCB9]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المحور الأفقي:</span>
            <span>السور القرآنية من 1 (اليمين: الفاتحة) إلى 114 (اليسار: الناس) بالتسلسل القرآني المصحفي</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
            <span>انقر على أي نقطة لعرض شواهد السورة والمقارنة المتقابلة</span>
          </div>
        </div>

        {summary.wordProfiles.map((prof, idx) => {
          if (visibleWords[idx] === false) return null;
          const colorTheme = wordColorMap[`slot:${idx}`] || wordColorMap[prof.word];
          const strokeColor = isLight ? (colorTheme?.hex || '#1A5C5C') : (colorTheme?.darkHex || '#C5A16A');
          const isDup = summary.wordProfiles.filter(p => p.word === prof.word).length > 1;
          const label = isDup ? `${prof.word} (ك${idx + 1})` : prof.word;

          // Active hovered point for this word
          const hoveredPoint = hoveredSurah ? prof.points[hoveredSurah - 1] : null;

          const renderSegmentSvg = (
            pointsSlice: SurahDataPoint[],
            startSurah: number,
            endSurah: number,
            xTicks: number[],
            startCaption: string,
            endCaption: string,
            segWidth: number,
            minContainerClass: string
          ) => {
            const segInnerWidth = segWidth - margin.left - margin.right;
            const span = Math.max(1, endSurah - startSurah);
            const getSegX = (surahNum: number) => {
              const ratio = (surahNum - startSurah) / span;
              return margin.right + (1 - ratio) * segInnerWidth;
            };
            const segPathPoints = pointsSlice
              .map((pt) => `${getSegX(pt.surahNumber)},${getY(pt.totalCount)}`)
              .join(' ');
            const colWidth = segInnerWidth / span;

            return (
              <div className="w-full overflow-x-auto pb-1" dir="ltr">
                <div className={minContainerClass}>
                  <svg
                    viewBox={`0 0 ${segWidth} ${svgHeight}`}
                    className="w-full h-auto select-none overflow-visible"
                    onMouseLeave={() => setHoveredSurah(null)}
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
                            x2={margin.right + segInnerWidth}
                            y2={y}
                            stroke={isLight ? '#DED8C9' : '#33433F'}
                            strokeDasharray={tickVal === 0 ? 'none' : '3 3'}
                            strokeWidth={tickVal === 0 ? '1.5' : '1'}
                          />
                        );
                      })}
                    </g>

                    {/* Vertical Grid Lines */}
                    <g className="grid-x opacity-20">
                      {xTicks.map((sNum) => {
                        const x = getSegX(sNum);
                        const isEdgeOrMajor = sNum === startSurah || sNum === endSurah || sNum % 20 === 0;
                        return (
                          <line
                            key={sNum}
                            x1={x}
                            y1={margin.top}
                            x2={x}
                            y2={margin.top + innerHeight}
                            stroke={isLight ? '#8B9B96' : '#53605E'}
                            strokeDasharray={isEdgeOrMajor ? 'none' : '2 4'}
                            strokeOpacity={isEdgeOrMajor ? 0.8 : 0.3}
                          />
                        );
                      })}
                    </g>

                    {/* Y-Axis Labels */}
                    <g className="y-labels text-[10px] font-mono select-none" fill={isLight ? '#7B8885' : '#8B9B96'} textAnchor="start">
                      {yAxisTicks.map((tickVal) => {
                        const y = getY(tickVal);
                        return (
                          <text key={tickVal} x={margin.right + segInnerWidth + 6} y={y + 3}>
                            {tickVal}
                          </text>
                        );
                      })}
                    </g>

                    {/* X-Axis Labels */}
                    <g className="x-labels text-[10px] font-mono select-none" fill={isLight ? '#53605E' : '#A8BCB9'} textAnchor="middle">
                      {xTicks.map((sNum) => {
                        const x = getSegX(sNum);
                        return (
                          <text key={sNum} x={x} y={margin.top + innerHeight + 16}>
                            {sNum}
                          </text>
                        );
                      })}
                      <text x={getSegX(startSurah)} y={margin.top + innerHeight + 28} fill={isLight ? '#1A5C5C' : '#C5A16A'} fontWeight="bold" textAnchor="end">
                        {startCaption}
                      </text>
                      <text x={getSegX(endSurah)} y={margin.top + innerHeight + 28} fill={isLight ? '#1A5C5C' : '#C5A16A'} fontWeight="bold" textAnchor="start">
                        {endCaption}
                      </text>
                    </g>

                    {/* Synchronized Vertical Guide Bar */}
                    {hoveredSurah && hoveredSurah >= startSurah && hoveredSurah <= endSurah && (
                      <line
                        x1={getSegX(hoveredSurah)}
                        y1={margin.top}
                        x2={getSegX(hoveredSurah)}
                        y2={margin.top + innerHeight}
                        stroke={strokeColor}
                        strokeWidth="1.5"
                        strokeDasharray="4 2"
                        opacity={0.8}
                      />
                    )}

                    {/* Shaded Area Under Line */}
                    <polygon
                      points={`${getSegX(startSurah)},${getY(0)} ${segPathPoints} ${getSegX(endSurah)},${getY(0)}`}
                      fill={strokeColor}
                      fillOpacity={isLight ? 0.08 : 0.15}
                    />

                    {/* Frequency Polyline Path */}
                    <polyline
                      points={segPathPoints}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />

                    {/* Data Points */}
                    {pointsSlice.map((pt) => {
                      const cx = getSegX(pt.surahNumber);
                      const cy = getY(pt.totalCount);
                      const isHovered = hoveredSurah === pt.surahNumber;
                      const hasCount = pt.totalCount > 0;

                      return (
                        <g
                          key={pt.surahNumber}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredSurah(pt.surahNumber)}
                          onTouchStart={() => setHoveredSurah(pt.surahNumber)}
                          onClick={() => setInspectingSurah(pt.surahNumber)}
                        >
                          <rect
                            x={cx - colWidth / 2}
                            y={margin.top}
                            width={colWidth}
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
            );
          };

          const half1Points = prof.points.slice(0, 57);
          const half2Points = prof.points.slice(57, 114);
          const half1Sum = half1Points.reduce((acc, pt) => acc + pt.totalCount, 0);
          const half2Sum = half2Points.reduce((acc, pt) => acc + pt.totalCount, 0);

          const groupBoundary =
            report.session?.queryGroups?.[idx]?.items
              ?.map(it => it.boundaryMode ?? 'none')
              .join(',') ??
            report.session?.queryGroups?.[idx]?.boundaryMode ??
            'none';
          return (
            <div
              key={`${idx}-${prof.word}-${groupBoundary}`}
              className={`p-3.5 sm:p-4 rounded-[10px] border shadow-xs transition-colors ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
              }`}
            >
              {/* Chart Top Legend */}
              <div className="flex items-center justify-between gap-3 mb-2 px-1 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                  <span className="font-bold font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    توزيع «{label}» عبر السور الـ114
                  </span>
                  <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                    ({prof.totalOccurrences} موضع في {prof.surahsPresentCount} سورة)
                  </span>
                </div>

                {hoveredPoint && (
                  <div className="flex items-center gap-2 text-xs font-mono animate-in fade-in duration-150">
                    <span className="px-2.5 py-0.5 rounded bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2A3E3B] text-[#0F1419] dark:text-[#F4F0E7]">
                      سورة {hoveredPoint.surahName} [{hoveredPoint.surahNumber}] ({hoveredPoint.totalAyahs} آية · {hoveredPoint.isMeccan ? 'مكية' : 'مدنية'}): 
                      <strong className="mr-1 text-[#1A5C5C] dark:text-[#C5A16A]">{hoveredPoint.totalCount} تكرار</strong>
                    </span>
                  </div>
                )}
              </div>

              {chartViewMode === 'sequential' ? (
                renderSegmentSvg(
                  prof.points,
                  1,
                  114,
                  [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 114],
                  'سورة 1 (الفاتحة)',
                  'سورة 114 (الناس)',
                  svgWidth,
                  'min-w-[720px]'
                )
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 pt-1">
                  <div className={`p-2.5 rounded-[8px] border ${isLight ? 'bg-[#F7F4EA]/70 border-[#DED8C9]/80' : 'bg-[#121C1B]/60 border-[#2F4340]'}`}>
                    <div className="flex items-center justify-between gap-2 mb-1.5 px-1 text-[11px] font-mono">
                      <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">النصف الأول (1–57)</span>
                      <span className="text-[#53605E] dark:text-[#A8BCB9] tabular-nums">{half1Sum} تكرار</span>
                    </div>
                    {renderSegmentSvg(
                      half1Points,
                      1,
                      57,
                      [1, 10, 20, 30, 40, 50, 57],
                      'سورة 1 (الفاتحة)',
                      'سورة 57 (الحديد)',
                      540,
                      'min-w-[420px]'
                    )}
                  </div>

                  <div className={`p-2.5 rounded-[8px] border ${isLight ? 'bg-[#F7F4EA]/70 border-[#DED8C9]/80' : 'bg-[#121C1B]/60 border-[#2F4340]'}`}>
                    <div className="flex items-center justify-between gap-2 mb-1.5 px-1 text-[11px] font-mono">
                      <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">النصف الثاني (58–114)</span>
                      <span className="text-[#53605E] dark:text-[#A8BCB9] tabular-nums">{half2Sum} تكرار</span>
                    </div>
                    {renderSegmentSvg(
                      half2Points,
                      58,
                      114,
                      [58, 60, 70, 80, 90, 100, 110, 114],
                      'سورة 58 (المجادلة)',
                      'سورة 114 (الناس)',
                      540,
                      'min-w-[420px]'
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* 3. Supporting KPI Statistical Cards per Word */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {summary.wordProfiles.map((prof, idx) => {
          const colorTheme = wordColorMap[`slot:${idx}`] || wordColorMap[prof.word];
          const peakSurah = prof.peakSurahs[0];
          const minSurah = prof.minNonZeroSurahs[0];
          const isDup = summary.wordProfiles.filter(p => p.word === prof.word).length > 1;
          const label = isDup ? `${prof.word} (ك${idx + 1})` : prof.word;

          const groupBoundary =
            report.session?.queryGroups?.[idx]?.items
              ?.map(it => it.boundaryMode ?? 'none')
              .join(',') ??
            report.session?.queryGroups?.[idx]?.boundaryMode ??
            'none';
          return (
            <div
              key={`${idx}-${prof.word}-${groupBoundary}`}
              className={`p-3.5 sm:p-4 rounded-[8px] border shadow-xs transition-all ${
                isLight
                  ? 'bg-gradient-to-br from-[#FAF8F2] to-[#F5EFE4] border-[#DED8C9]'
                  : 'bg-gradient-to-br from-[#162725] to-[#121F1E] border-[#2E4542]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#DED8C9]/80 dark:border-[#2E4542]/80 pb-2.5 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                  <h4 className="font-bold font-heading text-base text-[#0F1419] dark:text-[#F4F0E7]">
                    {label}
                  </h4>
                </div>
                <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border tabular-nums ${
                  colorTheme?.badge || 'bg-[#1A5C5C]/10 text-[#1A5C5C]'
                }`}>
                  {prof.totalOccurrences} تكرار
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {/* Coverage */}
                <div className="flex items-center justify-between text-[#53605E] dark:text-[#B7C1BC]">
                  <span>التغطية عبر السور:</span>
                  <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {prof.surahsPresentCount} / 114 ({((prof.surahsPresentCount / 114) * 100).toFixed(0)}٪)
                  </strong>
                </div>

                {/* Peak Surah */}
                <div className="flex items-center justify-between text-[#53605E] dark:text-[#B7C1BC]">
                  <span>أكثر سورة تكراراً:</span>
                  {peakSurah ? (
                    <button
                      type="button"
                      onClick={() => setInspectingSurah(peakSurah.surahNumber)}
                      className="font-mono text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer tabular-nums"
                      title="انقر لاستعراض شواهد السورة"
                    >
                      {peakSurah.surahName} ({peakSurah.count})
                    </button>
                  ) : (
                    <span className="font-mono text-[#7B8885]">—</span>
                  )}
                </div>

                {/* Lowest Non-Zero Surah */}
                <div className="flex items-center justify-between text-[#53605E] dark:text-[#B7C1BC]">
                  <span>أقل سورة ورد فيها:</span>
                  {minSurah ? (
                    <button
                      type="button"
                      onClick={() => setInspectingSurah(minSurah.surahNumber)}
                      className="font-mono text-[#B8935F] hover:underline cursor-pointer tabular-nums"
                      title="انقر لاستعراض شواهد السورة"
                    >
                      {minSurah.surahName} ({minSurah.count})
                    </button>
                  ) : (
                    <span className="font-mono text-[#7B8885]">—</span>
                  )}
                </div>

                {/* Average per Surah */}
                <div className="flex items-center justify-between text-[#53605E] dark:text-[#B7C1BC]">
                  <span>متوسط التكرار لكل سورة:</span>
                  <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                    {prof.avgPerSurah.toFixed(2)}
                  </strong>
                </div>

                {/* Meccan vs Medinan Distribution */}
                <div className="pt-2 border-t border-[#DED8C9]/60 dark:border-[#2E4542]/60 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 text-[#8C6B37] dark:text-[#C5A16A]">
                    <span>🕋 مكي:</span>
                    <strong className="font-mono tabular-nums">{prof.meccanTotal}</strong>
                  </span>
                  <span className="flex items-center gap-1 text-[#1A5C5C] dark:text-[#79A9A0]">
                    <span>🕌 مدني:</span>
                    <strong className="font-mono tabular-nums">{prof.medinanTotal}</strong>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Surah Ayahs Parallel Inspection Modal (Redesigned from scratch) */}
      {inspectedSurahData && (
        <Modal
          isOpen={Boolean(inspectingSurah)}
          onClose={() => setInspectingSurah(null)}
          maxWidth="6xl"
          ariaLabel={`شواهد ومقارنة آيات سورة ${inspectedSurahData.surahName}`}
        >
          <div 
            className="flex flex-col flex-1 min-h-0 text-right" 
            dir="rtl"
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-4 bg-[#FBF9F2] dark:bg-[#172322] flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DED8C9] dark:border-[#33433F] shrink-0">
              <div className="flex items-start sm:items-center gap-3">
                {/* Surah Number Emblem */}
                <div className="w-12 h-12 rounded-[8px] bg-gradient-to-br from-[#1A5C5C] to-[#134747] dark:from-[#2B7470] dark:to-[#173F3D] text-white flex flex-col items-center justify-center shadow-sm shrink-0 border border-[#B8935F]/40">
                  <span className="text-[10px] font-mono text-[#F4F0E7]/80">سورة</span>
                  <span className="text-base font-bold font-mono tabular-nums">{inspectedSurahData.surahNumber}</span>
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-2xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                      سورة {inspectedSurahData.surahName}
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold border border-[#B8935F]/30">
                      {inspectedSurahData.isMeccan ? '🕋 سورة مكية' : '🕌 سورة مدنية'}
                    </span>
                    <span className="text-xs font-mono text-[#53605E] dark:text-[#B7C1BC]">
                      {inspectedSurahData.englishName}
                    </span>
                  </div>

                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] flex flex-wrap items-center gap-2">
                    <span>عدد آيات السورة: <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{inspectedSurahData.totalAyahs}</strong> آية</span>
                    <span className="text-[#B8935F]">·</span>
                    <span>الآيات المتضمنة للألفاظ: <strong className="font-mono text-[#1A5C5C] dark:text-[#C5A16A] tabular-nums">{inspectedSurahData.allAyahs.length}</strong> آية</span>
                    <span className="text-[#B8935F]">·</span>
                    <span>إجمالي ورود الألفاظ في السورة: <strong className="font-mono text-[#B8935F] tabular-nums">{inspectedSurahData.totalWordsInSurah}</strong> تكرار</span>
                  </p>
                </div>
              </div>

              {/* Action Buttons: Surah Navigation, Quran Reader, Close */}
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                {/* Surah prev / next */}
                <div className="inline-flex rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] p-0.5">
                  <button
                    type="button"
                    onClick={() => handleNavigateSurah('prev')}
                    className="p-1.5 rounded-[4px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer"
                    title="السورة السابقة"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateSurah('next')}
                    className="p-1.5 rounded-[4px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer"
                    title="السورة التالية"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                {/* Jump to Reader Button */}
                {onOpenInReader && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenInReader(inspectedSurahData.surahNumber);
                      setInspectingSurah(null);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-white text-xs font-bold transition-colors cursor-pointer shadow-2xs"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>تصفح في المصحف</span>
                  </button>
                )}

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setInspectingSurah(null)}
                  className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer"
                  title="إغلاق والعودة إلى المنحنى"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">

            {/* Counts Breakdown per Word Banner */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
              {inspectedSurahData.countsPerWord.map((item, idx) => {
                const colorTheme = wordColorMap[`slot:${idx}`] || wordColorMap[item.word];
                const isDup = inspectedSurahData.countsPerWord.filter(c => c.word === item.word).length > 1;
                const label = isDup ? `${item.word} (ك${idx + 1})` : item.word;
                return (
                  <div
                    key={`${idx}-${item.word}`}
                    className={`p-2.5 rounded-[6px] border flex flex-col justify-between gap-1 transition-colors ${
                      isLight
                        ? 'bg-gradient-to-br from-[#FAF8F2] to-[#F1ECE0] border-[#DED8C9]'
                        : 'bg-gradient-to-br from-[#142825] to-[#101F1E] border-[#2A423E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 font-bold font-heading text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                        <span className={`w-2.5 h-2.5 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                        <span>{label}</span>
                      </span>
                      <strong className={`font-mono text-sm tabular-nums px-1.5 py-0.2 rounded-[4px] ${
                        item.count > 0
                          ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                          : 'text-[#7B8885]'
                      }`}>
                        {item.count}
                      </strong>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-[#53605E] dark:text-[#B7C1BC] font-mono">
                      <span>نسبة من إجمالي اللفظ:</span>
                      <span className="tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">{item.percentageOfWord}٪</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Comparative Analysis & Layout Toolbar */}
            <div className="p-2.5 rounded-[8px] bg-[#EFECE2]/80 dark:bg-[#0E1A19]/80 border border-[#DED8C9] dark:border-[#2E4542] space-y-2.5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Word Filters */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] ml-1">تصفية العرض:</span>

                <button
                  type="button"
                  onClick={() => setModalWordFilter('all')}
                  className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer text-xs ${
                    modalWordFilter === 'all'
                      ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                      : 'bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2E4542] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
                  }`}
                >
                  <span>كافة الشواهد ({inspectedSurahData.allAyahs.length})</span>
                </button>

                {inspectedSurahData.cooccurringAyahsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setModalWordFilter('shared_only')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer text-xs ${
                      modalWordFilter === 'shared_only'
                        ? 'bg-[#B8935F] text-white shadow-2xs dark:bg-[#A07E4D]'
                        : 'bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2E4542] text-[#8C6B37] dark:text-[#C5A16A] hover:bg-[#F7F2E8]'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>الآيات المشتركة فقط ({inspectedSurahData.cooccurringAyahsCount})</span>
                  </button>
                )}

                {inspectedSurahData.countsPerWord.map((w, idx) => {
                  const slotKey = `slot:${idx}`;
                  const isDup = inspectedSurahData.countsPerWord.filter(c => c.word === w.word).length > 1;
                  const label = isDup ? `${w.word} (ك${idx + 1})` : w.word;
                  return (
                    <button
                      key={`${idx}-${w.word}`}
                      type="button"
                      onClick={() => setModalWordFilter(slotKey)}
                      disabled={w.count === 0}
                      className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors text-xs flex items-center gap-1 ${
                        w.count === 0
                          ? 'opacity-40 cursor-not-allowed bg-transparent text-[#7B8885]'
                          : modalWordFilter === slotKey
                            ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470] cursor-pointer'
                            : 'bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2E4542] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] cursor-pointer'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${(wordColorMap[slotKey] || wordColorMap[w.word])?.dot || 'bg-[#1A5C5C]'}`} />
                      <span>{label}</span>
                      <span className="font-mono text-[10px] tabular-nums">({w.count})</span>
                    </button>
                  );
                })}
              </div>

              {/* View Layout Toggle & Search Bar */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Search in Surah Ayahs */}
                <div className="relative">
                  <input
                    type="text"
                    value={modalSearchQuery}
                    onChange={(e) => setModalSearchQuery(e.target.value)}
                    placeholder="بحث بكلمة أو عبارة أو (/)..."
                    className="w-40 sm:w-48 px-2.5 py-1 pr-7 text-xs rounded-[4px] bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2E4542] text-[#0F1419] dark:text-[#F4F0E7] placeholder-[#7B8885] focus:outline-none focus:ring-1 focus:ring-[#1A5C5C]"
                  />
                  <Search className="w-3 h-3 absolute right-2 top-2 text-[#7B8885]" />
                  {modalSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setModalSearchQuery('')}
                      className="absolute left-1.5 top-1.5 text-[#7B8885] hover:text-[#0F1419] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowModalSearchOptions(v => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    showModalSearchOptions
                      ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                      : 'bg-[#FAF8F2] dark:bg-[#162725] border-[#DED8C9] dark:border-[#2E4542] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/50'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>خيارات البحث</span>
                </button>

                {/* View Layout Segmented Switch */}
                <div className="inline-flex p-0.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#162725] border border-[#DED8C9] dark:border-[#2E4542] text-xs">
                  <button
                    type="button"
                    onClick={() => setAyahLayout('parallel')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer ${
                      ayahLayout === 'parallel'
                        ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
                    }`}
                    title="عرض الآيات في أعمدة متقابلة متوازية تناظر تجربة مقارنة المصحفين"
                  >
                    <Columns className="w-3 h-3" />
                    <span>المقارنة المتقابلة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAyahLayout('sequential')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer ${
                      ayahLayout === 'sequential'
                        ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419]'
                    }`}
                    title="عرض الآيات متسلسلة حسب ترتيبها المصحفي مع إبراز الألفاظ"
                  >
                    <FileText className="w-3 h-3" />
                    <span>العرض المتتابع</span>
                  </button>
                </div>
              </div>
              </div>

              {showModalSearchOptions && (
                <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#2E4542]/70">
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
                    onInsertRasmChar={ch => setModalSearchQuery(prev => prev + ch)}
                  />
                </div>
              )}
            </div>

            {modalSearchQuery.trim() && modalSearchParsed.kind === 'invalid' && (
              <div className="px-3 py-1.5 rounded-[6px] border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-sans-arabic">
                {modalSearchParsed.error}
              </div>
            )}

            {/* Verses Container */}
            <div className="space-y-3.5 max-h-[58vh] overflow-y-auto pr-1">
              {modalComparisonRows.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-dashed border-[#DED8C9] dark:border-[#2E4542] rounded-[8px] bg-[#FAF8F2]/60 dark:bg-[#121C1B]/60">
                  <Info className="w-6 h-6 mx-auto text-[#7B8885]" />
                  <p className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    {inspectedSurahData.allAyahs.length === 0
                      ? `لم يرد أي تكرار للألفاظ المبحوثة في سورة ${inspectedSurahData.surahName} (القيمة: 0 تكرار · إجمالي آيات السورة: ${inspectedSurahData.totalAyahs})`
                      : `لا توجد شواهد تطابق خيارات التصفية الحالية في سورة ${inspectedSurahData.surahName}.`}
                  </p>
                  {(modalWordFilter !== 'all' || modalSearchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalWordFilter('all');
                        setModalSearchQuery('');
                      }}
                      className="text-xs text-[#1A5C5C] dark:text-[#C5A16A] underline cursor-pointer"
                    >
                      إعادة ضبط الفلاتر وعرض كافة شواهد السورة
                    </button>
                  )}
                </div>
              ) : ayahLayout === 'parallel' ? (
                /* ========================================================
                   PARALLEL COMPARISON VIEW (المقارنة المتقابلة المتوازية)
                   ======================================================== */
                <div className="space-y-4">
                  {/* Table Column Headers (Pinned Legend for compared words) */}
                  <div className="hidden sm:grid grid-cols-2 gap-3.5 px-1 font-mono text-xs">
                    {report.words.slice(0, 2).map((w, idx) => {
                      const colorTheme = wordColorMap[`slot:${idx}`] || wordColorMap[w];
                      const wordCount = inspectedSurahData.countsPerWord[idx]?.count || 0;
                      const isDup = report.words.filter(x => x === w).length > 1;
                      const label = isDup ? `${w} (ك${idx + 1})` : w;
                      return (
                        <div
                          key={`col-head-${idx}-${w}`}
                          className={`p-2 rounded-[6px] border flex items-center justify-between font-bold ${
                            isLight
                              ? 'bg-[#FAF8F2] border-[#DED8C9]'
                              : 'bg-[#142825] border-[#2A423E]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 font-heading text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                            <span className={`w-3 h-3 rounded-full ${colorTheme?.dot || 'bg-[#1A5C5C]'}`} />
                            <span>مساق «{label}»</span>
                          </span>
                          <span className={`text-[11px] px-2 py-0.5 rounded-[4px] border tabular-nums ${colorTheme?.badge}`}>
                            {wordCount} تكرار في السورة
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Parallel Rows per Ayah Position */}
                  {modalComparisonRows.map((ayah) => {
                    const ayahKey = `${ayah.surahNumber}:${ayah.verseNumber}`;
                    const isCopied = copiedAyahKey === ayahKey;
                    const countSlotInAyah = (slotIdx: number, wLabel: string): number => {
                      if (typeof ayah.groupUniquePositionsCount?.[slotIdx] === 'number') {
                        return ayah.groupUniquePositionsCount[slotIdx];
                      }
                      const items = ayah.matchedSlots?.[slotIdx] ?? ayah.matchedWords?.[wLabel] ?? [];
                      if (items.length === 0) return 0;
                      return new Set(items.map((it, i) => it.occurrenceId || `${it.wordIndex}:${i}`)).size;
                    };
                    const activeSlotEntries = report.words
                      .map((w, idx) => ({ idx, label: w, count: countSlotInAyah(idx, w) }))
                      .filter(e => e.count > 0);
                    const matchedWordsKeys = activeSlotEntries.length > 0
                      ? activeSlotEntries.map(e => e.label)
                      : Object.keys(ayah.matchedWords || {});
                    const isShared = activeSlotEntries.length > 1 || matchedWordsKeys.length > 1;

                    // If more than 2 groups compared, we handle multi-column or 2 primary groups
                    const primaryWords = report.words.length >= 2 ? report.words.slice(0, 2) : report.words;
                    const countA = countSlotInAyah(0, primaryWords[0]);
                    const countB = primaryWords[1] ? countSlotInAyah(1, primaryWords[1]) : 0;
                    const hasWordA = countA > 0;
                    const hasWordB = countB > 0;

                    // Case 1: Verse contains BOTH words (or co-occurring multi-group)
                    // Rendered as a unified, full-width synchronous row to avoid duplicate text
                    if (isShared) {
                      return (
                        <div 
                          key={ayahKey}
                          className={`p-4 rounded-[8px] border transition-all ${
                            isLight 
                              ? 'bg-gradient-to-br from-[#FAF7EE] via-[#F8F3E8] to-[#F1ECE0] border-[#B8935F]/50 shadow-xs' 
                              : 'bg-gradient-to-br from-[#1A2E2B] via-[#162725] to-[#12201E] border-[#B8935F]/40 shadow-xs'
                          }`}
                        >
                          {/* Shared Header Ribbon */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED8C9]/80 dark:border-[#2F4340]/80 pb-2 mb-2.5 font-mono text-xs">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] font-bold border border-[#B8935F]/30">
                                <Sparkles className="w-3 h-3 text-[#B8935F]" />
                                <span>شاهد مشترك متزامن يجمع ({matchedWordsKeys.join(' + ')})</span>
                              </span>
                              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                [آية {ayah.verseNumber}]
                              </span>
                              <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                                · جزء {ayah.juz} · ص {ayah.page}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              {/* Copy Citation */}
                              <button
                                type="button"
                                onClick={() => handleCopyCitation(ayah)}
                                className="flex items-center gap-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                                title="نسخ الشاهد القرآني الموثق"
                              >
                                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                              </button>

                              {/* Reader Link */}
                              {onOpenInReader && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenInReader(ayah.surahNumber, ayah.verseNumber);
                                    setInspectingSurah(null);
                                  }}
                                  className="flex items-center gap-1 text-[11px] text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                  title="عرض الموضع الدقيق في المصحف الشريف"
                                >
                                  <span>عرض بالمصحف</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Ayah Text with Multi-Word Highlights */}
                          <HighlightedAyahText
                            ayah={ayah}
                            wordColorMap={wordColorMap}
                            searchQuery={modalSearchQuery}
                            searchOptions={activeSearchOptions}
                          />

                          {/* Occurrence badges in this verse */}
                          <div className="mt-3 pt-2 border-t border-[#DED8C9]/60 dark:border-[#2F4340]/60 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                            <span className="text-[#7B8885] dark:text-[#7D8C87]">إحصاء الموضع:</span>
                            {activeSlotEntries.map(ent => {
                              const th = wordColorMap[`slot:${ent.idx}`] || wordColorMap[ent.label];
                              return (
                                <span key={`${ent.idx}-${ent.label}`} className={`px-2 py-0.5 rounded-[4px] border ${th?.badge || 'bg-black/5'}`}>
                                  ورد «{ent.label}» {ent.count} مرة
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    // Case 2: Verse contains one of the compared words
                    // Rendered in a side-by-side 2-column comparative row
                    return (
                      <div 
                        key={ayahKey}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-stretch"
                      >
                        {/* Column 1: Word A Slot */}
                        <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
                          hasWordA
                            ? isLight 
                              ? 'bg-gradient-to-br from-[#FAF8F2] to-[#F5EFE4] border-[#DED8C9] shadow-xs' 
                              : 'bg-gradient-to-br from-[#162725] to-[#121F1E] border-[#2E4542] shadow-xs'
                            : isLight
                              ? 'bg-[#FAF8F2]/40 border-dashed border-[#DED8C9]/80 text-[#7B8885]'
                              : 'bg-[#121C1B]/40 border-dashed border-[#233835] text-[#7D8C87]'
                        }`}>
                          {hasWordA ? (
                            <>
                              <div>
                                <div className="flex items-center justify-between gap-1 border-b border-[#DED8C9]/60 dark:border-[#2E4542]/60 pb-1.5 mb-2 font-mono text-xs">
                                  <div className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#79A9A0]" />
                                    <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                                      الآية [{ayah.verseNumber}]
                                    </span>
                                    <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
                                      · جزء {ayah.juz} · ص {ayah.page}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyCitation(ayah)}
                                      className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer flex items-center gap-0.5"
                                      title="نسخ الشاهد"
                                    >
                                      {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                    </button>
                                    {onOpenInReader && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onOpenInReader(ayah.surahNumber, ayah.verseNumber);
                                          setInspectingSurah(null);
                                        }}
                                        className="text-[10px] text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                        title="عرض بالمصحف"
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <HighlightedAyahText
                                  ayah={ayah}
                                  wordColorMap={wordColorMap}
                                  targetWord="slot:0"
                                  searchQuery={modalSearchQuery}
                                  searchOptions={activeSearchOptions}
                                />
                              </div>

                              <div className="mt-2.5 pt-1.5 border-t border-[#DED8C9]/40 dark:border-[#2E4542]/40 flex items-center justify-between text-[10px] font-mono">
                                <span className="text-[#53605E] dark:text-[#B7C1BC]">تكرار «{primaryWords[0]}»:</span>
                                <strong className="text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                                  {countA} مرة
                                </strong>
                              </div>
                            </>
                          ) : (
                            <div className="h-full flex flex-col items-center justify-center py-6 px-4 text-center space-y-1">
                              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#7D8C87]">
                                — لم يرد لفظ «{primaryWords[0]}» في الآية [{ayah.verseNumber}] —
                              </span>
                              <span className="text-[10px] text-[#7B8885]/70">
                                فارق السياق عند الآية {ayah.verseNumber}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Column 2: Word B Slot */}
                        {primaryWords[1] && (
                          <div className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
                            hasWordB
                              ? isLight 
                                ? 'bg-gradient-to-br from-[#FAF8F2] to-[#F5EFE4] border-[#DED8C9] shadow-xs' 
                                : 'bg-gradient-to-br from-[#162725] to-[#121F1E] border-[#2E4542] shadow-xs'
                              : isLight
                                ? 'bg-[#FAF8F2]/40 border-dashed border-[#DED8C9]/80 text-[#7B8885]'
                                : 'bg-[#121C1B]/40 border-dashed border-[#233835] text-[#7D8C87]'
                          }`}>
                            {hasWordB ? (
                              <>
                                <div>
                                  <div className="flex items-center justify-between gap-1 border-b border-[#DED8C9]/60 dark:border-[#2E4542]/60 pb-1.5 mb-2 font-mono text-xs">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-[#B8935F] dark:bg-[#C5A16A]" />
                                      <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                                        الآية [{ayah.verseNumber}]
                                      </span>
                                      <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
                                        · جزء {ayah.juz} · ص {ayah.page}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => handleCopyCitation(ayah)}
                                        className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer flex items-center gap-0.5"
                                        title="نسخ الشاهد"
                                      >
                                        {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                      </button>
                                      {onOpenInReader && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onOpenInReader(ayah.surahNumber, ayah.verseNumber);
                                            setInspectingSurah(null);
                                          }}
                                          className="text-[10px] text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                          title="عرض بالمصحف"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <HighlightedAyahText
                                    ayah={ayah}
                                    wordColorMap={wordColorMap}
                                    targetWord="slot:1"
                                    searchQuery={modalSearchQuery}
                                    searchOptions={activeSearchOptions}
                                  />
                                </div>

                                <div className="mt-2.5 pt-1.5 border-t border-[#DED8C9]/40 dark:border-[#2E4542]/40 flex items-center justify-between text-[10px] font-mono">
                                  <span className="text-[#53605E] dark:text-[#B7C1BC]">تكرار «{primaryWords[1]}»:</span>
                                  <strong className="text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                                    {countB} مرة
                                  </strong>
                                </div>
                              </>
                            ) : (
                              <div className="h-full flex flex-col items-center justify-center py-6 px-4 text-center space-y-1">
                                <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#7D8C87]">
                                  — لم يرد لفظ «{primaryWords[1]}» في الآية [{ayah.verseNumber}] —
                                </span>
                                <span className="text-[10px] text-[#7B8885]/70">
                                  فارق السياق عند الآية {ayah.verseNumber}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* ========================================================
                   SEQUENTIAL CHRONOLOGICAL VIEW (العرض المتتابع الموحد)
                   ======================================================== */
                <div className="space-y-3">
                  {modalComparisonRows.map((ayah) => {
                    const ayahKey = `${ayah.surahNumber}:${ayah.verseNumber}`;
                    const isCopied = copiedAyahKey === ayahKey;
                    const activeSlotCount = ayah.matchedSlots
                      ? ayah.matchedSlots.filter(items => items.length > 0).length
                      : Object.keys(ayah.matchedWords || {}).length;
                    const matchedWordsKeys = ayah.matchedSlots
                      ? report.words.filter((_, idx) => (ayah.matchedSlots?.[idx]?.length || 0) > 0)
                      : Object.keys(ayah.matchedWords || {});
                    const isShared = activeSlotCount > 1;

                    return (
                      <div
                        key={ayahKey}
                        className={`p-3.5 sm:p-4 rounded-[8px] border transition-all ${
                          isShared
                            ? isLight 
                              ? 'bg-gradient-to-br from-[#FAF7EE] via-[#F8F3E8] to-[#F1ECE0] border-[#B8935F]/50 shadow-xs' 
                              : 'bg-gradient-to-br from-[#1A2E2B] to-[#12201E] border-[#B8935F]/40 shadow-xs'
                            : isLight 
                              ? 'bg-gradient-to-br from-[#FAF8F2] to-[#F5EFE4] border-[#DED8C9]' 
                              : 'bg-gradient-to-br from-[#162725] to-[#121F1E] border-[#2E4542]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED8C9]/60 dark:border-[#2E4542]/60 pb-2 mb-2 font-mono text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                              الآية رقم [{ayah.verseNumber}]
                            </span>
                            <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                              · جزء {ayah.juz} · صفحة {ayah.page}
                            </span>
                            {isShared && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold border border-[#B8935F]/30 flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5" />
                                <span>شاهد مشترك ({matchedWordsKeys.join(' + ')})</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyCitation(ayah)}
                              className="flex items-center gap-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                              title="نسخ الشاهد القرآني"
                            >
                              {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                            </button>

                            {onOpenInReader && (
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenInReader(ayah.surahNumber, ayah.verseNumber);
                                  setInspectingSurah(null);
                                }}
                                className="flex items-center gap-1 text-[11px] text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                title="عرض بالمصحف الشريف"
                              >
                                <span>عرض الموضع بالمصحف</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Ayah Text */}
                        <HighlightedAyahText
                          ayah={ayah}
                          wordColorMap={wordColorMap}
                          searchQuery={modalSearchQuery}
                          searchOptions={activeSearchOptions}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-6 py-3 bg-[#FBF9F2] dark:bg-[#172322] border-t border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
              <div className="text-[#53605E] dark:text-[#B7C1BC] font-mono text-[11px]">
                <span>المعروض: <strong className="text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">{modalComparisonRows.length}</strong> من إجمالي {inspectedSurahData.allAyahs.length} آية</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInspectingSurah(null)}
                  className="px-4 py-1.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#1E2B2A] transition-colors cursor-pointer"
                >
                  إغلاق والعودة للمنحنى
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
};
