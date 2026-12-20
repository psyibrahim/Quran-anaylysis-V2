import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  Search,
  Copy,
  Check,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Filter,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  ArrowUp,
  RotateCcw
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { ARABIC_LETTER_NAMES, formatSurahName } from '../utils/arabic';
import {
  getInlineHighlightClass,
  getSharedSearchEngine,
  HighlightSpanInput,
  mapWhitespaceTokens,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
  TextHighlightSegment,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import {
  getMatchingAyahsForRhyme,
  RhymeFilterCriteria,
  MatchedRhymeAyah
} from '../utils/verseEndings';
import { Level1StandardConfig } from '../types/verseEndingsStandards';
import {
  classifyLevel1VerseEnding,
  filterAyahsByLevel1Category,
  getAyahFeatures
} from '../utils/verseEndingsLevel1Engine';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { Modal } from './overlay/Modal';
import { ExportMenu } from './export/ExportMenu';
import {
  buildRhymeVersesExportPayload,
  type ExportScopeOption,
} from '../export';

export interface RhymeVersesModalProps {
  isOpen: boolean;
  onClose: () => void;
  rhymeTitle: string;
  rhymeValue: string;
  rhymeType?: 'pattern' | 'ending' | 'letter' | 'level1_custom' | 'level1_subkey';
  level1Config?: Level1StandardConfig;
  scope?: 'surah' | 'corpus';
  surahNumber: number;
  surahName?: string;
  expectedCount?: number;
  expectedPercentage?: number;
  onOpenInReader?: (surahNumber: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
}

export interface RhymeModalSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export function filterRhymeModalAyahs(
  matchedAyahs: MatchedRhymeAyah[],
  options: {
    effectiveScope: 'surah' | 'corpus';
    selectedSurahFilter: number | 'all';
    searchQuery: string;
    searchOptions: RhymeModalSearchOptions;
  }
): MatchedRhymeAyah[] {
  const { effectiveScope, selectedSurahFilter, searchQuery, searchOptions } = options;
  let base = matchedAyahs;
  if (effectiveScope === 'corpus' && selectedSurahFilter !== 'all') {
    base = base.filter(item => item.surahNumber === selectedSurahFilter);
  }

  const qTrimmed = searchQuery.trim();
  if (!qTrimmed) return base;

  if (/^\d+$/.test(qTrimmed)) {
    return base.filter(item => String(item.ayah.numberInSurah).includes(qTrimmed));
  }

  const effectiveQ = searchQuery;
  const parsedInternal = parseSearchQuery(effectiveQ, { mode: searchOptions.mode });
  if (parsedInternal.kind === 'invalid') {
    return [];
  }

  const engine = getSharedSearchEngine();
  return base.filter(item => {
    const text = item.ayah.textUthmani || item.ayah.textSimple || '';
    return engine.isTextMatch(text, effectiveQ, searchOptions);
  });
}

export function computeRhymeModalInternalSpans(
  textUthmani: string,
  searchQuery: string,
  searchOptions: RhymeModalSearchOptions
): HighlightSpanInput[] {
  const qTrimmed = searchQuery.trim();
  if (!qTrimmed || /^\d+$/.test(qTrimmed)) return [];
  const effectiveQ = searchQuery;
  return getSharedSearchEngine().findMatchesInText(textUthmani, effectiveQ, searchOptions);
}

const PAGE_SIZE = 30;
const RHYME_ENDING_HIGHLIGHT_CLASS = 'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit';

export function buildRhymeVersesHighlightSpans(
  textUthmani: string,
  internalSpans: readonly HighlightSpanInput[]
): HighlightSpanInput[] {
  if (!textUthmani) return [];
  const mappedTokens = mapWhitespaceTokens(textUthmani);
  const lastToken = mappedTokens.length > 0 ? mappedTokens[mappedTokens.length - 1] : null;
  const combined: HighlightSpanInput[] = [];

  if (lastToken && lastToken.endOffset > lastToken.startOffset) {
    const swallowedByWiderInternalSpan = internalSpans.some(
      sp =>
        sp.rawStart <= lastToken.startOffset &&
        sp.rawEnd >= lastToken.endOffset &&
        (sp.rawStart < lastToken.startOffset || sp.rawEnd > lastToken.endOffset)
    );
    if (!swallowedByWiderInternalSpan) {
      combined.push({
        rawStart: lastToken.startOffset,
        rawEnd: lastToken.endOffset,
        term: '__rhyme__',
        termIndex: -1,
      });
    }
  }

  for (const sp of internalSpans) {
    if (sp.rawEnd > sp.rawStart) {
      combined.push({
        rawStart: sp.rawStart,
        rawEnd: sp.rawEnd,
        term: sp.term,
        termIndex: sp.termIndex ?? 0,
      });
    }
  }

  return combined;
}

export interface RhymeVersesAyahTextProps {
  textUthmani: string;
  internalSpans: readonly HighlightSpanInput[];
  rhymeLabel?: string;
}

export const RhymeVersesAyahText: React.FC<RhymeVersesAyahTextProps> = ({
  textUthmani,
  internalSpans,
  rhymeLabel = '',
}) => {
  const spans = useMemo(
    () => buildRhymeVersesHighlightSpans(textUthmani, internalSpans),
    [textUthmani, internalSpans]
  );

  const lastTokenBounds = useMemo(() => {
    const mappedTokens = mapWhitespaceTokens(textUthmani);
    return mappedTokens.length > 0 ? mappedTokens[mappedTokens.length - 1] : null;
  }, [textUthmani]);

  if (!textUthmani) return null;

  return (
    <HighlightedQuranText
      text={textUthmani}
      spans={spans}
      getMarkClassName={(seg: TextHighlightSegment) =>
        seg.termIndex === -1
          ? RHYME_ENDING_HIGHLIGHT_CLASS
          : getInlineHighlightClass(seg.termIndex ?? 0)
      }
      getMarkTitle={(seg: TextHighlightSegment) => {
        if (!lastTokenBounds) return undefined;
        const overlapsRhyme =
          seg.start < lastTokenBounds.endOffset && seg.end > lastTokenBounds.startOffset;
        if (!overlapsRhyme) return undefined;
        const hasSearchHit = seg.termIndex !== -1 || (seg.termIndices?.some(idx => idx !== -1) ?? false);
        return hasSearchHit
          ? `مطابقة البحث · نمط الفاصلة: ${rhymeLabel}`
          : `نمط الفاصلة: ${rhymeLabel}`;
      }}
    />
  );
};

export const RhymeVersesModal: React.FC<RhymeVersesModalProps> = ({
  isOpen,
  onClose,
  rhymeTitle,
  rhymeValue,
  rhymeType = 'pattern',
  level1Config,
  scope,
  surahNumber,
  surahName: fallbackSurahName,
  expectedPercentage,
  onOpenInReader,
  unifiedSearch: externalUnifiedSearch,
}) => {
  const { corpus, activeMushaf } = useQuranCorpus();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const effectiveScope: 'surah' | 'corpus' = scope || (surahNumber === 0 ? 'corpus' : 'surah');

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;

  const activeSearchOptions = useMemo<RhymeModalSearchOptions>(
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

  const [activeSubFilter, setActiveSubFilter] = useState<string>('الكل');
  const [selectedSurahFilter, setSelectedSurahFilter] = useState<number | 'all'>('all');
  const [internalSearch, setInternalSearch] = useState<string>('');
  const debouncedInternalSearch = useDebouncedValue(internalSearch, 250);
  const activeInternalSearch = internalSearch ? debouncedInternalSearch : '';
  const [isSearchOptionsOpen, setIsSearchOptionsOpen] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(22);
  const [copiedAyahKey, setCopiedAyahKey] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isScrolledDown, setIsScrolledDown] = useState<boolean>(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveSubFilter('الكل');
      setSelectedSurahFilter('all');
      setInternalSearch('');
      setIsSearchOptionsOpen(false);
      setCopiedAyahKey(null);
      setCurrentPage(1);
      setIsScrolledDown(false);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, rhymeValue, surahNumber, effectiveScope]);

  const currentSurah = useMemo(() => {
    if (effectiveScope === 'corpus') return undefined;
    return corpus.find(s => s.number === surahNumber);
  }, [corpus, surahNumber, effectiveScope]);

  const surahDisplayName = effectiveScope === 'corpus'
    ? 'المصحف الكامل (114 سورة)'
    : (currentSurah?.name || fallbackSurahName || `سورة ${surahNumber}`);

  const totalScopeVerses = useMemo(() => {
    if (effectiveScope === 'corpus') {
      return corpus.reduce((acc, s) => acc + (s.ayahs?.length || 0), 0);
    }
    return currentSurah?.ayahs?.length || 0;
  }, [effectiveScope, corpus, currentSurah]);

  const isCustomLevel1Mode = Boolean(level1Config && (rhymeType === 'level1_custom' || rhymeType === 'letter'));

  const baseCriteria: RhymeFilterCriteria = useMemo(() => ({
    type: rhymeType === 'level1_custom' || rhymeType === 'level1_subkey' ? 'letter' : rhymeType,
    value: rhymeValue,
    subValue: effectiveScope === 'corpus' ? 'الكل' : activeSubFilter
  }), [rhymeType, rhymeValue, activeSubFilter, effectiveScope]);

  const { matchedAyahs, subVariants, corpusSurahCounts } = useMemo(() => {
    if (!rhymeValue) {
      return {
        matchedAyahs: [] as MatchedRhymeAyah[],
        subVariants: [] as { label: string; count: number }[],
        corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
      };
    }

    if (effectiveScope === 'corpus') {
      const allMatches: (MatchedRhymeAyah & { subKey?: string })[] = [];
      const corpusEndingCounts: Record<string, number> = {};

      for (const s of corpus) {
        const res =
          isCustomLevel1Mode && level1Config
            ? filterAyahsByLevel1Category(s.ayahs || [], level1Config, rhymeValue)
            : getMatchingAyahsForRhyme(s.ayahs || [], baseCriteria);
        for (const item of res.matchedAyahs) {
          const subVariantKey = (item as { subKey?: string }).subKey || item.rhymeEnding;
          allMatches.push({
            ...item,
            surahNumber: s.number,
            surahName: s.name
          });
          corpusEndingCounts[subVariantKey] = (corpusEndingCounts[subVariantKey] || 0) + 1;
        }
      }

      let corpusSubVariants: { label: string; count: number }[] = [];
      if (rhymeType === 'letter' || rhymeType === 'level1_custom') {
        const entries = Object.entries(corpusEndingCounts).filter(([, cnt]) => cnt > 0);
        if (entries.length > 1) {
          corpusSubVariants = [
            { label: 'الكل', count: allMatches.length },
            ...entries
              .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
              .map(([ending, count]) => ({ label: ending, count }))
          ];
        }
      }

      const activeMatches = activeSubFilter && activeSubFilter !== 'الكل'
        ? allMatches.filter(item => (item.subKey || item.rhymeEnding) === activeSubFilter)
        : allMatches;

      const surahMap = new Map<number, { surahNumber: number; surahName: string; count: number }>();
      for (const item of activeMatches) {
        const sNum = item.surahNumber || 0;
        const prev = surahMap.get(sNum);
        if (prev) prev.count++;
        else surahMap.set(sNum, { surahNumber: sNum, surahName: item.surahName || '', count: 1 });
      }

      return {
        matchedAyahs: activeMatches,
        subVariants: corpusSubVariants,
        corpusSurahCounts: Array.from(surahMap.values()).sort((a, b) => a.surahNumber - b.surahNumber)
      };
    }

    if (!currentSurah || !currentSurah.ayahs) {
      return {
        matchedAyahs: [] as MatchedRhymeAyah[],
        subVariants: [] as { label: string; count: number }[],
        corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
      };
    }

    if (rhymeType === 'level1_subkey' && level1Config) {
      const subMatches: MatchedRhymeAyah[] = [];
      for (const ayah of currentSurah.ayahs) {
        const classified = classifyLevel1VerseEnding(getAyahFeatures(ayah), level1Config);
        if (classified.subKey === rhymeValue) {
          subMatches.push({
            ayah,
            lastWord: classified.lastWord,
            rawLastWord: classified.rawLastWord,
            rhymeEnding: classified.subKey,
            rhymeLetter: classified.parentGroup,
            rhymeLetterName: ARABIC_LETTER_NAMES[classified.parentGroup] || classified.parentGroup,
            harakah: classified.harakah,
            ruleBadge: classified.ruleBadge,
            surahNumber: currentSurah.number,
            surahName: currentSurah.name
          });
        }
      }
      return {
        matchedAyahs: subMatches,
        subVariants: [] as { label: string; count: number }[],
        corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
      };
    }

    const res =
      isCustomLevel1Mode && level1Config
        ? filterAyahsByLevel1Category(currentSurah.ayahs, level1Config, rhymeValue, activeSubFilter)
        : getMatchingAyahsForRhyme(currentSurah.ayahs, baseCriteria);
    return {
      matchedAyahs: res.matchedAyahs.map(item => ({
        ...item,
        surahNumber: currentSurah.number,
        surahName: currentSurah.name
      })),
      subVariants: res.subVariants,
      corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
    };
  }, [effectiveScope, corpus, currentSurah, baseCriteria, rhymeValue, rhymeType, activeSubFilter, isCustomLevel1Mode, level1Config]);

  const filteredAyahs = useMemo(() => {
    return filterRhymeModalAyahs(matchedAyahs, {
      effectiveScope,
      selectedSurahFilter,
      searchQuery: activeInternalSearch,
      searchOptions: activeSearchOptions,
    });
  }, [
    matchedAyahs,
    effectiveScope,
    selectedSurahFilter,
    activeInternalSearch,
    activeSearchOptions,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeInternalSearch, activeSubFilter, selectedSurahFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAyahs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAyahs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAyahs.slice(start, start + PAGE_SIZE);
  }, [filteredAyahs, safePage]);

  const internalSearchParsed = useMemo(() => {
    const q = internalSearch.trim();
    if (!q || /^\d+$/.test(q)) return null;
    const effectiveQ = internalSearch;
    return parseSearchQuery(effectiveQ, { mode: unifiedSearch.searchMode });
  }, [internalSearch, unifiedSearch.searchMode]);

  const matchCount = matchedAyahs.length;
  const matchPercentage = totalScopeVerses > 0
    ? Number(((matchCount / totalScopeVerses) * 100).toFixed(effectiveScope === 'corpus' ? 2 : 1))
    : (expectedPercentage || 0);

  const hasActiveFilters = Boolean(
    internalSearch.trim() ||
    activeSubFilter !== 'الكل' ||
    selectedSurahFilter !== 'all'
  );

  const hasModifiedSearchMode = Boolean(
    unifiedSearch.searchMode !== 'orthographic' ||
    unifiedSearch.isCustomModified ||
    unifiedSearch.isRasmCustomModified
  );

  const levelLabel =
    rhymeType === 'level1_custom' || rhymeType === 'level1_subkey'
      ? 'المستوى الأول (المعيار النشط)'
      : rhymeType === 'letter'
        ? 'المستوى الأول (حرف الروي)'
        : 'المستوى الثاني (النهاية الصوتية)';

  const scopeLabel = effectiveScope === 'corpus'
    ? 'المصحف الكامل (114 سورة)'
    : formatSurahName(surahDisplayName);

  const mushafLabel = activeMushaf === 'madani' ? 'مصحف ورش' : 'مصحف حفص';

  // Concise glyph inside focal square tile
  const focalGlyph = useMemo(() => {
    const raw = (rhymeValue || rhymeTitle || 'ـ').trim();
    if (raw.length <= 5) return raw;
    return raw.slice(0, 5);
  }, [rhymeValue, rhymeTitle]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const makePayload = (scope: 'filtered' | 'all') => () => {
      const source = scope === 'all' ? matchedAyahs : filteredAyahs;
      return buildRhymeVersesExportPayload({
        rhymeTitle,
        rhymeValue,
        rhymeType,
        levelLabel,
        effectiveScope,
        scopeLabel,
        surahNumber,
        totalScopeVerses,
        matchCount,
        matchPercentage,
        activeSubFilter: scope === 'all' ? 'الكل' : activeSubFilter,
        selectedSurahFilter: scope === 'all' ? 'all' : selectedSurahFilter,
        internalSearch: scope === 'all' ? '' : activeInternalSearch,
        searchMode: unifiedSearch.searchMode,
        subVariants,
        corpusSurahCounts,
        rows: source.map((item) => ({
          surahNumber: item.surahNumber || surahNumber,
          surahName: item.surahName || surahDisplayName,
          ayahNumber: item.ayah.numberInSurah,
          juz: item.ayah.juz,
          page: item.ayah.page,
          lastWord: item.lastWord,
          rawLastWord: item.rawLastWord,
          rhymeEnding: item.rhymeEnding,
          rhymeLetter: item.rhymeLetter,
          rhymeLetterName: item.rhymeLetterName,
          harakah: item.harakah,
          ruleBadge: item.ruleBadge,
          textUthmani: item.ayah.textUthmani || item.ayah.textSimple || '',
        })),
        totalAvailableCount: matchedAyahs.length,
        scope,
        mushaf: {
          id: activeMushaf,
          name: mushafLabel,
          riwayah: activeMushaf === 'madani' ? 'warsh' : 'hafs',
        },
      });
    };

    const isFiltered = filteredAyahs.length < matchedAyahs.length;
    const opts: ExportScopeOption[] = [];
    if (isFiltered) {
      opts.push({
        scope: 'filtered',
        label: `الشواهد المصفّاة (${filteredAyahs.length})`,
        count: filteredAyahs.length,
        totalAvailableCount: matchedAyahs.length,
        description: 'يصدّر جميع الآيات المطابقة للبحث والتفريع الحالي (دون اقتطاع الصفحات).',
        buildPayload: makePayload('filtered'),
      });
    }
    opts.push({
      scope: 'all',
      label: `جميع شواهد الفاصلة (${matchedAyahs.length})`,
      count: matchedAyahs.length,
      totalAvailableCount: matchedAyahs.length,
      description: 'يصدّر كامل الآيات المطابقة للفاصلة في النطاق النشط مع جدول التفريعات وتوزيع السور.',
      buildPayload: makePayload('all'),
    });
    return opts;
  }, [
    matchedAyahs,
    filteredAyahs,
    rhymeTitle,
    rhymeValue,
    rhymeType,
    levelLabel,
    effectiveScope,
    scopeLabel,
    surahNumber,
    surahDisplayName,
    totalScopeVerses,
    matchCount,
    matchPercentage,
    activeSubFilter,
    selectedSurahFilter,
    activeInternalSearch,
    unifiedSearch.searchMode,
    subVariants,
    corpusSurahCounts,
    activeMushaf,
    mushafLabel,
  ]);

  const handleCopyAyah = (item: MatchedRhymeAyah) => {
    const ayah = item.ayah;
    const sName = item.surahName || surahDisplayName;
    const textToCopy = `${ayah.textUthmani || ayah.textSimple} [${sName}: ${ayah.numberInSurah}]`;
    navigator.clipboard.writeText(textToCopy);
    const key = `${item.surahNumber || surahNumber}:${ayah.numberInSurah}`;
    setCopiedAyahKey(key);
    setTimeout(() => setCopiedAyahKey(null), 2000);
  };

  const handleResetFilters = () => {
    setActiveSubFilter('الكل');
    setSelectedSurahFilter('all');
    setInternalSearch('');
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    setIsScrolledDown(scrollContainerRef.current.scrollTop > 180);
  };

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderPaginationControls = (compactLayout = false) => {
    if (filteredAyahs.length <= PAGE_SIZE) return null;
    const rangeStart = ((safePage - 1) * PAGE_SIZE) + 1;
    const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredAyahs.length);
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-xs font-mono tabular-nums ${
          compactLayout ? 'mt-1' : ''
        } ${
          isLight
            ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]'
            : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC]'
        }`}
      >
        <span>
          عرض <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{rangeStart}–{rangeEnd}</strong> من {filteredAyahs.length.toLocaleString('en-US')} آية
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => handlePageChange(Math.max(1, safePage - 1))}
            className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5" />
            <span>السابق</span>
          </button>
          <span className="px-2 font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => handlePageChange(Math.min(totalPages, safePage + 1))}
            className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <span>التالي</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      ariaLabel={`شواهد فاصلة ${rhymeTitle || rhymeValue} في ${surahDisplayName}`}
    >
      {/* 1. COMPACT PINNED HEADER (Title + Unboxed Metadata + Font Size + Close) */}
      <div
        className={`px-3 py-2 sm:px-5 sm:py-2.5 border-b shrink-0 flex items-center justify-between gap-2 transition-colors ${
          isLight
            ? 'bg-[#FBF9F2] border-[#DED8C9]'
            : 'bg-[#172322] border-[#33433F]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`hidden md:flex w-9 h-9 rounded-[8px] border items-center justify-center font-heading font-bold text-base shrink-0 ${
              isLight
                ? 'bg-[#F7F2E8] border-[#DED8C9] text-[#8C6B37]'
                : 'bg-[#162C29] border-[#33433F] text-[#C5A16A]'
            }`}
            aria-hidden="true"
          >
            {focalGlyph}
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-heading font-bold font-cat-large-h3-resp leading-tight text-[#0F1419] dark:text-[#F4F0E7] truncate">
              {rhymeTitle || rhymeValue}
            </h3>
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] leading-tight truncate mt-0.5">
              <span className="font-semibold text-[#1A5C5C] dark:text-[#79A9A0]">{scopeLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>{levelLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>{mushafLabel}</span>
            </div>
          </div>
        </div>

        {/* Utility Controls: Export + Text Size Stepper + Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ExportMenu
            scopes={exportScopes}
            defaultScope={filteredAyahs.length < matchedAyahs.length ? 'filtered' : 'all'}
            buttonLabel="تصدير"
            fileName={`شواهد_فاصلة_${rhymeValue || rhymeTitle}`}
            variant="secondary"
            size="sm"
          />
          <div
            className={`flex items-center px-1 py-0.5 rounded-[6px] border ${
              isLight
                ? 'bg-[#F7F4EA] border-[#DED8C9]'
                : 'bg-[#121C1B] border-[#33433F]'
            }`}
            aria-label="حجم خط الآيات"
          >
            <button
              type="button"
              onClick={() => setFontSize(s => Math.max(16, s - 2))}
              disabled={fontSize <= 16}
              className="p-1 rounded-[4px] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
              title="تصغير خط الآيات"
              aria-label="تصغير خط الآيات"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums font-bold px-1 text-center min-w-[2ch]">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize(s => Math.min(32, s + 2))}
              disabled={fontSize >= 32}
              className="p-1 rounded-[4px] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
              title="تكبير خط الآيات"
              aria-label="تكبير خط الآيات"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-[8px] border transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
            }`}
            title="إغلاق النافذة (Esc)"
            aria-label="إغلاق النافذة"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* 2. SINGLE UNIFIED SCROLLABLE WORKSPACE (Zero nested scrollbars, never crushes body at 220% zoom) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4 focus:outline-none"
      >
        {/* TIER 1: Primary Quantitative Summary Strip (Heritage KPI Hierarchy) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* Focal Primary Card */}
          <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#1A5C5C] bg-[#1A5C5C] text-[#F4F0E7] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#F4F0E7]/85">الآيات المطابقة</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-cat-large-h1-resp font-bold font-mono tabular-nums text-white">
                {matchCount.toLocaleString('en-US')} آية
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#E0CFAE]">
                من {totalScopeVerses.toLocaleString('en-US')}
              </span>
            </div>
          </div>

          {/* Secondary Metric: Percentage & Distribution */}
          <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">نسبة الحضور</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-cat-large-h1-resp font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                {matchPercentage}%
              </span>
              <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] truncate">
                {effectiveScope === 'corpus'
                  ? `في ${corpusSurahCounts.length} سورة`
                  : 'من آيات السورة'}
              </span>
            </div>
          </div>

          {/* Tertiary Metric: Active Filtered Display */}
          <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
            <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">المعروض حالياً</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-cat-large-h1-resp font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                {filteredAyahs.length.toLocaleString('en-US')} آية
              </span>
              <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] truncate">
                {hasActiveFilters
                  ? 'مصفّاة'
                  : subVariants.length > 1
                    ? `${subVariants.length - 1} تفريع فرعي`
                    : 'جميع المواضع'}
              </span>
            </div>
          </div>
        </div>

        {/* Keep canonical text indicator subtly available in DOM for numeric verification */}
        <span className="sr-only">
          المطابقة: {matchCount.toLocaleString('en-US')} آية ({matchPercentage}%)
        </span>

        {/* TIER 2: Filter, Search & Sub-Variants Toolbar */}
        <div
          className={`p-3 rounded-[8px] border space-y-3 ${
            isLight
              ? 'bg-[#FBF9F2] border-[#DED8C9]'
              : 'bg-[#172322] border-[#33433F]'
          }`}
        >
          {/* Search Input + Optional Surah Filter + Advanced Search Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[170px]">
              <input
                type="text"
                value={internalSearch}
                onChange={(e) => setInternalSearch(e.target.value)}
                placeholder="ابحث بكلمة أو عبارة أو ( / ) أو رقم الآية..."
                aria-label="بحث داخل الشواهد"
                className={`w-full px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none font-sans-arabic transition-colors ${
                  isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] placeholder-[#7D8C87] focus:border-[#79A9A0]'
                }`}
              />
              {internalSearch ? (
                <button
                  type="button"
                  onClick={() => setInternalSearch('')}
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] p-0.5 cursor-pointer"
                  title="مسح البحث"
                  aria-label="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <Search className="w-3.5 h-3.5 text-[#8C9895] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </div>

            {effectiveScope === 'corpus' && corpusSurahCounts.length > 1 && (
              <select
                value={selectedSurahFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedSurahFilter(val === 'all' ? 'all' : Number(val));
                }}
                aria-label="تصفية المواضع حسب السورة"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-mono font-bold border outline-none cursor-pointer max-w-full ${
                  isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#79A9A0]'
                }`}
              >
                <option value="all">كل السور ({corpusSurahCounts.length})</option>
                {corpusSurahCounts.map(sc => (
                  <option key={sc.surahNumber} value={sc.surahNumber}>
                    {sc.surahNumber}. {formatSurahName(sc.surahName)} ({sc.count})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setIsSearchOptionsOpen(v => !v)}
              aria-expanded={isSearchOptionsOpen}
              className={`px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSearchOptionsOpen || hasModifiedSearchMode
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C]'
                  : isLight
                    ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                    : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
              }`}
              title="التبديل بين البحث الإملائي ورسم المصحف الحقيقي وإعداداتهما"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>خيارات البحث</span>
              {isSearchOptionsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className={`px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isLight
                    ? 'bg-[#F7F2E8] hover:bg-[#EFE7DA] border-[#E0CFAE] text-[#8C6B37]'
                    : 'bg-[#262118] hover:bg-[#332B1F] border-[#6B5333] text-[#C5A16A]'
                }`}
                title="إعادة ضبط البحث والتصفية"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ضبط الكل</span>
              </button>
            )}
          </div>

          {/* Sub-variants Interactive Filter Strip */}
          {subVariants.length > 1 && (
            <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC] ml-1">
                التفريعات:
              </span>
              {subVariants.map((variant) => {
                const isSelected = activeSubFilter === variant.label;
                return (
                  <button
                    key={variant.label}
                    type="button"
                    onClick={() => setActiveSubFilter(variant.label)}
                    className={`px-2.5 py-1 rounded-[6px] text-xs font-mono tabular-nums font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                        : isLight
                          ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                          : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
                    }`}
                  >
                    <span>{variant.label}</span>
                    <span className={isSelected ? 'text-[#E0CFAE]' : 'text-[#7B8885] dark:text-[#8B9B96]'}>
                      ({variant.count})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {internalSearchParsed?.kind === 'invalid' && (
            <p className="text-[11px] font-sans-arabic text-amber-800 dark:text-amber-300 bg-[#F7F2E8] dark:bg-[#262118] border border-[#E0CFAE] dark:border-[#6B5333] rounded-[6px] px-2.5 py-1.5">
              {internalSearchParsed.error}
            </p>
          )}

          {/* Collapsible Advanced Search Mode Controls */}
          {isSearchOptionsOpen && (
            <div className="pt-2.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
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
                onInsertRasmChar={(ch) => setInternalSearch(prev => prev + ch)}
              />
            </div>
          )}
        </div>

        {/* Top Pagination Bar */}
        {renderPaginationControls(false)}

        {/* TIER 3: Verses Results List */}
        {paginatedAyahs.length === 0 ? (
          <div className="py-12 px-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] space-y-2.5">
            <div className="w-10 h-10 rounded-[8px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] flex items-center justify-center mx-auto">
              <Filter className="w-5 h-5" />
            </div>
            <p className="font-bold text-base text-[#0F1419] dark:text-[#F4F0E7]">
              لم يتم العثور على آيات مطابقة
            </p>
            <p className="text-xs max-w-sm mx-auto leading-relaxed">
              لا توجد آيات مطابقة لمعايير البحث الحالية في {scopeLabel}.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-1 px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إظهار جميع الشواهد ({matchCount})</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {paginatedAyahs.map((item) => {
              const ayah = item.ayah;
              const itemSurahNum = item.surahNumber || surahNumber;
              const itemSurahName = item.surahName || surahDisplayName;
              const ayahKey = `${itemSurahNum}:${ayah.numberInSurah}`;
              const isCopied = copiedAyahKey === ayahKey;
              const textUthmani = ayah.textUthmani || ayah.textSimple || '';

              const internalSpans = computeRhymeModalInternalSpans(
                textUthmani,
                activeInternalSearch,
                activeSearchOptions
              );

              return (
                <article
                  key={ayahKey}
                  className={`p-3.5 sm:p-4 rounded-[8px] border transition-colors ${
                    isLight
                      ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/50'
                      : 'bg-[#152221] border-[#33433F] hover:border-[#79A9A0]/50'
                  }`}
                >
                  {/* Clean Uncluttered Ayah Metadata Header + Actions */}
                  <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {effectiveScope === 'corpus'
                          ? `${formatSurahName(itemSurahName)} (${itemSurahNum}:${ayah.numberInSurah})`
                          : `الآية ${ayah.numberInSurah}`}
                      </span>
                      <span aria-hidden="true" className="text-[#7B8885] dark:text-[#8B9B96]">·</span>
                      <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                        الجزء {ayah.juz} · ص {ayah.page}
                      </span>
                      <span aria-hidden="true" className="text-[#7B8885] dark:text-[#8B9B96]">·</span>
                      <span className="font-mono font-bold text-[11px] text-[#8C6B37] dark:text-[#C5A16A]">
                        الفاصلة: {item.rhymeEnding}
                      </span>
                      {item.ruleBadge && (
                        <span className="text-[10px] font-sans-arabic font-semibold px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A]">
                          {item.ruleBadge}
                        </span>
                      )}
                      {item.harakah && (
                        <>
                          <span aria-hidden="true" className="hidden sm:inline text-[#7B8885] dark:text-[#8B9B96]">·</span>
                          <span className="hidden sm:inline font-sans-arabic text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            {item.harakah}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Direct Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyAyah(item)}
                        className={`px-2.5 py-1 rounded-[6px] border text-xs font-sans-arabic inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                          isCopied
                            ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                            : isLight
                              ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                              : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
                        }`}
                        title="نسخ نص الآية"
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span className="text-[11px] font-medium">{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                      </button>

                      {onOpenInReader && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenInReader(itemSurahNum);
                          }}
                          className={`px-2.5 py-1 rounded-[6px] border text-xs font-sans-arabic inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                            isLight
                              ? 'bg-[#E8F1EF] hover:bg-[#DCE9E5] border-[#BFD8D2] text-[#1A5C5C]'
                              : 'bg-[#162C29] hover:bg-[#1E3B37] border-[#2B7470]/50 text-[#79A9A0]'
                          }`}
                          title="فتح السورة في القارئ القرآني"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="text-[11px] font-bold">في القارئ</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Full Quranic Text */}
                  <div
                    className="font-quran leading-[2.2] sm:leading-[2.35] text-right select-text"
                    style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                  >
                    <RhymeVersesAyahText
                      textUthmani={textUthmani}
                      internalSpans={internalSpans}
                      rhymeLabel={item.rhymeEnding || rhymeValue}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Bottom Pagination Bar for Long Lists */}
        {renderPaginationControls(true)}
      </div>

      {/* 3. COMPACT ACTION FOOTER */}
      <div
        className={`px-3.5 py-2 sm:px-5 border-t shrink-0 flex items-center justify-between gap-2 text-xs transition-colors ${
          isLight
            ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#53605E]'
            : 'bg-[#172322] border-[#33433F] text-[#B7C1BC]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isScrolledDown && (
            <button
              type="button"
              onClick={scrollToTop}
              className={`px-2.5 py-1 rounded-[6px] border text-xs font-sans-arabic inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                isLight
                  ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                  : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>أعلى الشواهد</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-white font-sans-arabic font-bold text-xs transition-colors cursor-pointer shrink-0"
        >
          إغلاق
        </button>
      </div>
    </Modal>
  );
};

export default RhymeVersesModal;
