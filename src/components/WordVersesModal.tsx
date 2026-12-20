import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  X,
  Search,
  BookOpen,
  Copy,
  Check,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Layers,
  Filter,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  ArrowUp,
  RotateCcw
} from 'lucide-react';
import { QuranAyah, QuranSurahCorpus } from '../types';
import { StatisticalStandardProfile, WordStatisticalRules } from '../types/statisticalStandards';
import { 
  WordFrequencyItem, 
  LexicalFilterOptions, 
  LexicalNormalizationLevel,
  findMatchingAyahsForWord, 
  MatchedAyahResult,
  normalizeLexicalUnitWithWordRules,
  normalizeOrthography,
  resolveEffectiveLexicalOptionsForWordRules,
  resolveEffectiveNormLevelForWordRules,
} from '../utils/lexicalFilters';
import { BASELINE_STANDARD_PROFILE } from '../utils/statisticalStandardsEngine';
import { formatSurahName } from '../utils/arabic';
import {
  getInlineHighlightClass,
  getSharedSearchEngine,
  HighlightSpanInput,
  mapWhitespaceTokens,
  parseSearchQuery,
  TextHighlightSegment,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useSafeStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { Modal } from './overlay/Modal';
import { ExportMenu } from './export/ExportMenu';
import {
  buildWordVersesExportPayload,
  type ExportScopeOption,
} from '../export';

const CLUSTER_MODAL_PAGE_SIZE = 30;

function matchesSelectedVariant(
  unitClean: string,
  unitSurface: string,
  variantFilter: string,
  wordRules: WordStatisticalRules,
  effectiveOptions: LexicalFilterOptions
): boolean {
  if (!variantFilter) return true;
  if (unitClean === variantFilter || unitSurface === variantFilter) return true;
  const targetClean =
    normalizeLexicalUnitWithWordRules(variantFilter, wordRules, false).clean || variantFilter;
  if (unitClean === targetClean) return true;
  const normUnit = normalizeOrthography(unitClean, effectiveOptions);
  const normTarget = normalizeOrthography(targetClean, effectiveOptions);
  return Boolean(normUnit && normTarget && normUnit === normTarget);
}

const PRIMARY_WORD_HIGHLIGHT_CLASS = 'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit';

export function buildWordVersesHighlightSpans({
  ayahRawText,
  matchedTokenIndices,
  internalSpans,
  matchedUnits,
  selectedVariantFilter,
  effectiveWordRules,
  effectiveLexicalOptions,
}: {
  ayahRawText: string;
  matchedTokenIndices: readonly number[];
  internalSpans: readonly HighlightSpanInput[];
  matchedUnits?: MatchedAyahResult['matchedUnits'];
  selectedVariantFilter?: string | null;
  effectiveWordRules: WordStatisticalRules;
  effectiveLexicalOptions: LexicalFilterOptions;
}): HighlightSpanInput[] {
  if (!ayahRawText) return [];
  const mappedTokens = mapWhitespaceTokens(ayahRawText);
  const matchedSet = new Set(matchedTokenIndices);
  const combined: HighlightSpanInput[] = [];

  for (let tIdx = 0; tIdx < mappedTokens.length; tIdx++) {
    const tokSpan = mappedTokens[tIdx];
    const isTokenMatched = matchedSet.has(tIdx);
    const isPrimaryMatch =
      isTokenMatched &&
      (!selectedVariantFilter ||
        (matchedUnits && matchedUnits.length > 0
          ? matchedUnits.some(
              unit =>
                unit.tokenIndex === tIdx &&
                matchesSelectedVariant(
                  unit.clean,
                  unit.surface,
                  selectedVariantFilter,
                  effectiveWordRules,
                  effectiveLexicalOptions
                )
            )
          : matchesSelectedVariant(
              normalizeLexicalUnitWithWordRules(tokSpan.text, effectiveWordRules, false).clean ||
                tokSpan.text,
              tokSpan.text,
              selectedVariantFilter,
              effectiveWordRules,
              effectiveLexicalOptions
            )));

    if (!isPrimaryMatch) continue;

    // إذا أحاط تطابق عبارة متعددة الكلمات باللفظ الأساسي وتجاوزه، نُبقي العبارة متصلة دون تجزئة
    const swallowedByWiderInternalSpan = internalSpans.some(
      sp =>
        sp.rawStart <= tokSpan.startOffset &&
        sp.rawEnd >= tokSpan.endOffset &&
        (sp.rawStart < tokSpan.startOffset || sp.rawEnd > tokSpan.endOffset)
    );
    if (!swallowedByWiderInternalSpan) {
      combined.push({
        rawStart: tokSpan.startOffset,
        rawEnd: tokSpan.endOffset,
        term: '__primary__',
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

export interface WordVersesAyahTextProps {
  ayahRawText: string;
  matchedTokenIndices: readonly number[];
  internalSpans: readonly HighlightSpanInput[];
  matchedUnits?: MatchedAyahResult['matchedUnits'];
  selectedVariantFilter?: string | null;
  effectiveWordRules: WordStatisticalRules;
  effectiveLexicalOptions: LexicalFilterOptions;
  primaryClassName?: string;
}

export const WordVersesAyahText: React.FC<WordVersesAyahTextProps> = ({
  ayahRawText,
  matchedTokenIndices,
  internalSpans,
  matchedUnits,
  selectedVariantFilter,
  effectiveWordRules,
  effectiveLexicalOptions,
  primaryClassName = PRIMARY_WORD_HIGHLIGHT_CLASS,
}) => {
  const spans = useMemo(
    () =>
      buildWordVersesHighlightSpans({
        ayahRawText,
        matchedTokenIndices,
        internalSpans,
        matchedUnits,
        selectedVariantFilter,
        effectiveWordRules,
        effectiveLexicalOptions,
      }),
    [
      ayahRawText,
      matchedTokenIndices,
      internalSpans,
      matchedUnits,
      selectedVariantFilter,
      effectiveWordRules,
      effectiveLexicalOptions,
    ]
  );

  if (!ayahRawText) return null;

  return (
    <HighlightedQuranText
      text={ayahRawText}
      spans={spans}
      getMarkClassName={(seg: TextHighlightSegment) =>
        seg.termIndex === -1
          ? primaryClassName
          : getInlineHighlightClass(seg.termIndex ?? 0)
      }
    />
  );
};

export interface WordVersesModalProps {
  isOpen: boolean;
  onClose: () => void;
  word: string;
  surahName: string;
  surahNumber: number;
  totalSurahAyahs: number;
  wordItem?: WordFrequencyItem;
  corpusSurah?: QuranSurahCorpus;
  lexicalOptions?: LexicalFilterOptions;
  normalizationLevel?: LexicalNormalizationLevel;
  activeProfile?: StatisticalStandardProfile;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  designVariant?: 'default' | 'rhyme-reference';
}

export const WordVersesModal: React.FC<WordVersesModalProps> = ({
  isOpen,
  onClose,
  word,
  surahName,
  surahNumber,
  totalSurahAyahs,
  wordItem,
  corpusSurah,
  lexicalOptions,
  normalizationLevel = 'L3' as LexicalNormalizationLevel,
  activeProfile,
  onOpenInReader,
  designVariant = 'default',
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeMushaf, activeMeta } = useQuranCorpus();
  const safeStandards = useSafeStatisticalStandards();

  const effectiveProfile = activeProfile ?? safeStandards?.activeProfile ?? BASELINE_STANDARD_PROFILE;
  const effectiveWordRules = effectiveProfile.wordRules;
  const effectiveNormLevel = resolveEffectiveNormLevelForWordRules(
    normalizationLevel,
    effectiveWordRules
  );
  const effectiveLexicalOptions = useMemo(
    () => resolveEffectiveLexicalOptionsForWordRules(lexicalOptions, effectiveWordRules),
    [lexicalOptions, effectiveWordRules]
  );

  const [copiedAyahNum, setCopiedAyahNum] = useState<number | null>(null);
  const [copiedAyahKey, setCopiedAyahKey] = useState<string | null>(null);
  const [internalSearch, setInternalSearch] = useState<string>('');
  const debouncedInternalSearch = useDebouncedValue(internalSearch, 280);
  const activeInternalSearch = internalSearch ? debouncedInternalSearch : '';
  const [selectedVariantFilter, setSelectedVariantFilter] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<number>(22);
  const [showSearchInput, setShowSearchInput] = useState<boolean>(false);
  const [isSearchOptionsOpen, setIsSearchOptionsOpen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isScrolledDown, setIsScrolledDown] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  // Header collapse state (defaults to false so merged words bar is immediately visible)
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedVariantFilter(null);
      setCurrentPage(1);
      if (designVariant === 'rhyme-reference') {
        setInternalSearch('');
        setIsSearchOptionsOpen(false);
        setCopiedAyahKey(null);
        setIsScrolledDown(false);
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
        }
      }
    }
  }, [isOpen, word, surahNumber, designVariant]);


  // Extract EXCLUSIVELY the matching ayahs containing the target word
  const { matchingAyahs, totalOccurrences } = useMemo(() => {
    if (!corpusSurah || !corpusSurah.ayahs || !word) {
      return { matchingAyahs: [] as MatchedAyahResult[], totalOccurrences: 0 };
    }
    return findMatchingAyahsForWord(
      corpusSurah.ayahs,
      word,
      effectiveLexicalOptions,
      wordItem?.mergedVariants,
      effectiveNormLevel,
      wordItem?.matchedLemmas,
      effectiveProfile,
      wordItem
        ? {
            wordItem,
            isTargetProcessedKey: word.trim() === wordItem.word,
            matchedLemmasProvenance: wordItem.matchedLemmasProvenance,
          }
        : undefined
    );
  }, [
    corpusSurah,
    word,
    effectiveLexicalOptions,
    effectiveNormLevel,
    effectiveProfile,
    wordItem,
  ]);

  // Pre-calculate full merged variants breakdown with exact counts
  const actualMergedVariants = useMemo(() => {
    if (wordItem?.mergedVariants && wordItem.mergedVariants.length > 0) {
      return wordItem.mergedVariants;
    }
    const counts: Record<string, number> = {};
    (matchingAyahs || []).forEach(item => {
      if (!item || !item.ayah) return;
      if (item.matchedUnits && item.matchedUnits.length > 0) {
        item.matchedUnits.forEach(unit => {
          const v = unit.clean || unit.surface;
          if (v) {
            counts[v] = (counts[v] || 0) + 1;
          }
        });
        return;
      }
      const tokens = (item.ayah.textUthmani || item.ayah.textSimple || '').trim().split(/\s+/);
      (item.matchedTokenIndices || []).forEach(idx => {
        const raw = tokens[idx];
        if (raw) {
          const v =
            normalizeLexicalUnitWithWordRules(raw, effectiveWordRules, false).clean || raw;
          if (v) {
            counts[v] = (counts[v] || 0) + 1;
          }
        }
      });
    });
    return Object.entries(counts)
      .map(([variant, count]) => ({ variant, count }))
      .sort((a, b) => b.count - a.count);
  }, [wordItem?.mergedVariants, matchingAyahs, effectiveWordRules]);

  // Filter matching ayahs by internal search query and selected merged variant filter
  const displayedAyahs = useMemo(() => {
    let list = matchingAyahs || [];

    // 1. Filter by specific merged variant if selected by user
    if (selectedVariantFilter) {
      list = list.filter(item => {
        if (!item || !item.ayah) return false;
        if (item.matchedUnits && item.matchedUnits.length > 0) {
          return item.matchedUnits.some(unit =>
            matchesSelectedVariant(
              unit.clean,
              unit.surface,
              selectedVariantFilter,
              effectiveWordRules,
              effectiveLexicalOptions
            )
          );
        }
        const tokens = (item.ayah.textUthmani || item.ayah.textSimple || '').trim().split(/\s+/);
        return (item.matchedTokenIndices || []).some(idx => {
          const raw = tokens[idx];
          if (!raw) return false;
          const unitClean =
            normalizeLexicalUnitWithWordRules(raw, effectiveWordRules, false).clean || raw;
          return matchesSelectedVariant(
            unitClean,
            raw,
            selectedVariantFilter,
            effectiveWordRules,
            effectiveLexicalOptions
          );
        });
      });
    }

    // 2. Filter by search query using Unified Two-Mode Search Engine
    if (!activeInternalSearch.trim()) {
      return list;
    }
    const rawTrimmed = activeInternalSearch.trim();
    if (/^\d+$/.test(rawTrimmed)) {
      const num = parseInt(rawTrimmed, 10);
      return list.filter(item => item?.ayah?.numberInSurah === num);
    }
    const rawQ = activeInternalSearch;
    const parsedInternal = parseSearchQuery(rawQ, { mode: unifiedSearch.searchMode });
    if (parsedInternal.kind === 'invalid') {
      return [];
    }
    return list.filter(item => {
      if (!item || !item.ayah) return false;
      const textUthmani = item.ayah.textUthmani || '';
      const textSimple = item.ayah.textSimple || '';
      return searchEngine.isTextMatch(textUthmani || textSimple, rawQ, {
        mode: unifiedSearch.searchMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
      });
    });
  }, [
    matchingAyahs,
    activeInternalSearch,
    selectedVariantFilter,
    effectiveWordRules,
    effectiveLexicalOptions,
    searchEngine,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const internalSearchParsed = useMemo(() => {
    const rawTrimmed = internalSearch.trim();
    if (!rawTrimmed || /^\d+$/.test(rawTrimmed)) return null;
    const rawQ = internalSearch;
    return parseSearchQuery(rawQ, { mode: unifiedSearch.searchMode });
  }, [internalSearch, unifiedSearch.searchMode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeInternalSearch, selectedVariantFilter]);

  const handleCopyAyah = (ayah: QuranAyah) => {
    const sName = ayah.surahName || surahName;
    const textToCopy = `${ayah.textUthmani} ﴿${ayah.numberInSurah}﴾ [${formatSurahName(sName)}]`;
    navigator.clipboard.writeText(textToCopy);
    const key = `${ayah.surahNumber || surahNumber}:${ayah.numberInSurah}`;
    setCopiedAyahNum(ayah.numberInSurah);
    setCopiedAyahKey(key);
    setTimeout(() => {
      setCopiedAyahNum(null);
      setCopiedAyahKey(null);
    }, 2000);
  };

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const coveragePct =
      totalSurahAyahs > 0
        ? Number(((matchingAyahs.length / totalSurahAyahs) * 100).toFixed(1))
        : 0;
    const excludedNonMatching = Math.max(0, totalSurahAyahs - matchingAyahs.length);
    const mushafMeta = {
      id: activeMushaf,
      name: activeMeta?.canonicalName || (activeMushaf === 'madani' ? 'مصحف ورش' : 'مصحف حفص'),
      riwayah: (activeMushaf === 'madani' ? 'warsh' : 'hafs') as 'warsh' | 'hafs',
    };
    const standardMeta = effectiveProfile
      ? { id: effectiveProfile.id, name: effectiveProfile.name }
      : undefined;

    const mapItems = (list: MatchedAyahResult[]) =>
      list.map((item) => {
        const ayah = item.ayah;
        const matchedForms =
          item.matchedUnits && item.matchedUnits.length > 0
            ? Array.from(new Set(item.matchedUnits.map((u) => u.surface || u.clean).filter(Boolean))).join('، ')
            : (() => {
                const tokens = (ayah.textUthmani || ayah.textSimple || '').trim().split(/\s+/);
                const forms = (item.matchedTokenIndices || [])
                  .map((idx) => tokens[idx])
                  .filter(Boolean);
                return Array.from(new Set(forms)).join('، ');
              })();
        return {
          surahNumber: ayah.surahNumber || surahNumber,
          surahName: ayah.surahName || surahName,
          ayahNumber: ayah.numberInSurah,
          juz: ayah.juz || 0,
          page: ayah.page || 0,
          occurrencesCount: item.occurrencesCount,
          matchedForms,
          textUthmani: ayah.textUthmani,
        };
      });

    const isFiltered =
      displayedAyahs.length < matchingAyahs.length ||
      Boolean(selectedVariantFilter) ||
      Boolean(activeInternalSearch.trim());

    const buildFor = (scope: 'filtered' | 'all') =>
      buildWordVersesExportPayload({
        word,
        surahName,
        surahNumber,
        totalSurahAyahs,
        totalOccurrences,
        matchingAyahsCount: matchingAyahs.length,
        coveragePercentage: coveragePct,
        excludedNonMatchingCount: excludedNonMatching,
        normalizationLevel: effectiveNormLevel,
        searchMode: unifiedSearch.searchMode,
        internalSearch: scope === 'all' ? '' : activeInternalSearch,
        selectedVariantFilter: scope === 'all' ? null : selectedVariantFilter,
        mergedVariants: actualMergedVariants,
        rows: mapItems(scope === 'all' ? matchingAyahs : displayedAyahs),
        totalAvailableCount: matchingAyahs.length,
        scope,
        mushaf: mushafMeta,
        statisticalStandard: standardMeta,
      });

    const options: ExportScopeOption[] = [];
    if (isFiltered) {
      options.push({
        scope: 'filtered',
        label: `النتائج المصفّاة (${displayedAyahs.length})`,
        count: displayedAyahs.length,
        totalAvailableCount: matchingAyahs.length,
        description: 'تصدير جميع الآيات المطابقة للفلاتر الحالية دون اقتطاع الصفحات',
        buildPayload: () => buildFor('filtered'),
      });
    }
    options.push({
      scope: 'all',
      label: `جميع الشواهد (${matchingAyahs.length})`,
      count: matchingAyahs.length,
      totalAvailableCount: matchingAyahs.length,
      description: 'تصدير كامل الآيات الحاوية للفظ في هذا النطاق',
      buildPayload: () => buildFor('all'),
    });
    return options;
  }, [
    word,
    surahName,
    surahNumber,
    totalSurahAyahs,
    totalOccurrences,
    matchingAyahs,
    displayedAyahs,
    effectiveNormLevel,
    unifiedSearch.searchMode,
    activeInternalSearch,
    selectedVariantFilter,
    actualMergedVariants,
    activeMushaf,
    activeMeta?.canonicalName,
    effectiveProfile,
  ]);

  if (!isOpen) return null;

  const coveragePercentage = totalSurahAyahs > 0 
    ? ((matchingAyahs.length / totalSurahAyahs) * 100).toFixed(1) 
    : '0';

  const excludedNonMatchingCount = Math.max(0, totalSurahAyahs - matchingAyahs.length);

  if (designVariant === 'rhyme-reference') {
    const mushafLabel = activeMushaf === 'madani' ? 'مصحف ورش' : 'مصحف حفص';
    const scopeLabel = surahName.includes('العنقود') ? surahName : formatSurahName(surahName);
    const rawFocal = (word || 'ـ').trim();
    const focalGlyph = rawFocal.length <= 5 ? rawFocal : rawFocal.slice(0, 5);
    const hasActiveFilters = Boolean(internalSearch.trim() || selectedVariantFilter !== null);
    const hasModifiedSearchMode = Boolean(
      unifiedSearch.searchMode !== 'orthographic' ||
      unifiedSearch.isCustomModified ||
      unifiedSearch.isRasmCustomModified
    );

    const totalPages = Math.max(1, Math.ceil(displayedAyahs.length / CLUSTER_MODAL_PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedAyahs = displayedAyahs.slice(
      (safePage - 1) * CLUSTER_MODAL_PAGE_SIZE,
      safePage * CLUSTER_MODAL_PAGE_SIZE
    );

    const handleResetFilters = () => {
      setSelectedVariantFilter(null);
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
      if (displayedAyahs.length <= CLUSTER_MODAL_PAGE_SIZE) return null;
      const rangeStart = ((safePage - 1) * CLUSTER_MODAL_PAGE_SIZE) + 1;
      const rangeEnd = Math.min(safePage * CLUSTER_MODAL_PAGE_SIZE, displayedAyahs.length);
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
            عرض <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{rangeStart}–{rangeEnd}</strong> من {displayedAyahs.length.toLocaleString('en-US')} آية
          </span>
          <div className="flex flex-wrap items-center gap-1.5 max-w-full">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(Math.max(1, safePage - 1))}
              className="px-2 sm:px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>السابق</span>
            </button>
            <span className="px-1.5 sm:px-2 font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(Math.min(totalPages, safePage + 1))}
              className="px-2 sm:px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] disabled:opacity-40 cursor-pointer disabled:cursor-default inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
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
        ariaLabel={`شواهد لفظ ${word} في ${surahName}`}
      >
        {/* 1. COMPACT PINNED HEADER */}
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
                {word}
              </h3>
              <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] leading-tight truncate mt-0.5">
                <span className="font-semibold text-[#1A5C5C] dark:text-[#79A9A0]">{scopeLabel}</span>
                <span aria-hidden="true"> · </span>
                <span>حصر حصري للآيات الحاوية</span>
                <span aria-hidden="true"> · </span>
                <span>{mushafLabel}</span>
              </div>
            </div>
          </div>

          {/* Utility Controls: Text Size Stepper + Close */}
          <div className="flex items-center gap-1.5 shrink-0">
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

            <ExportMenu
              scopes={exportScopes}
              buttonLabel="تصدير"
              size="sm"
              variant="secondary"
              fileName={`شواهد-${word}-سورة-${surahNumber}`}
            />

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

        {/* 2. SINGLE UNIFIED SCROLLABLE WORKSPACE */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4 focus:outline-none"
        >
          {/* TIER 1: Primary Quantitative Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Focal Primary Card */}
            <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#1A5C5C] bg-[#1A5C5C] text-[#F4F0E7] flex flex-col justify-between">
              <div className="text-[11px] font-bold text-[#F4F0E7]/85">الآيات الحاوية</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-cat-large-h1-resp font-bold font-mono tabular-nums text-white">
                  {matchingAyahs.length.toLocaleString('en-US')} آية
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#E0CFAE]">
                  من {totalSurahAyahs.toLocaleString('en-US')} ({coveragePercentage}%)
                </span>
              </div>
            </div>

            {/* Secondary Metric: Occurrences & Percentage */}
            <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">مرات التكرار</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-cat-large-h1-resp font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                  {(totalOccurrences || wordItem?.count || 0).toLocaleString('en-US')}
                </span>
                <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] truncate">
                  {wordItem?.percentage !== undefined
                    ? `النسبة: ${wordItem.percentage}%`
                    : `استُبعدت ${excludedNonMatchingCount.toLocaleString('en-US')} آية`}
                </span>
              </div>
            </div>

            {/* Tertiary Metric: Active Filtered Display */}
            <div className="p-3 sm:p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">المعروض حالياً</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-cat-large-h1-resp font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {displayedAyahs.length.toLocaleString('en-US')} آية
                </span>
                <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] truncate">
                  {hasActiveFilters
                    ? 'مصفّاة'
                    : actualMergedVariants.length > 1
                      ? `${actualMergedVariants.length} صيغ مدمجة`
                      : 'جميع المواضع'}
                </span>
              </div>
            </div>
          </div>

          {/* TIER 2: Filter, Search & Merged Variants Toolbar */}
          <div
            className={`p-3 rounded-[8px] border space-y-3 ${
              isLight
                ? 'bg-[#FBF9F2] border-[#DED8C9]'
                : 'bg-[#172322] border-[#33433F]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[170px]">
                <input
                  type="text"
                  value={internalSearch}
                  onChange={(e) => setInternalSearch(e.target.value)}
                  placeholder={`بحث برقم الآية، كلمة، عبارة، أو (/) داخل الآيات الـ ${matchingAyahs.length}...`}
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

            {/* Merged Variants Interactive Filter Strip */}
            {actualMergedVariants && actualMergedVariants.length > 1 && (
              <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC] ml-1">
                  الصيغ المدمجة:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedVariantFilter(null)}
                  className={`px-2.5 py-1 rounded-[6px] text-xs font-mono tabular-nums font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                    selectedVariantFilter === null
                      ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                      : isLight
                        ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                        : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
                  }`}
                >
                  <span>الكل</span>
                  <span className={selectedVariantFilter === null ? 'text-[#E0CFAE]' : 'text-[#7B8885] dark:text-[#8B9B96]'}>
                    ({totalOccurrences || matchingAyahs.length})
                  </span>
                </button>
                {actualMergedVariants.map((v, vIdx) => {
                  const isSelected = selectedVariantFilter === v.variant;
                  return (
                    <button
                      key={vIdx}
                      type="button"
                      onClick={() => setSelectedVariantFilter(isSelected ? null : v.variant)}
                      title={`تصفية الآيات لعرض صيغة "${v.variant}" فقط`}
                      className={`px-2.5 py-1 rounded-[6px] text-xs font-mono tabular-nums font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                          : isLight
                            ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                            : 'bg-[#121C1B] hover:bg-[#1F2E2D] border-[#33433F] text-[#B7C1BC]'
                      }`}
                    >
                      <span>{v.variant}</span>
                      <span className={isSelected ? 'text-[#E0CFAE]' : 'text-[#7B8885] dark:text-[#8B9B96]'}>
                        ({v.count})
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
                {internalSearch
                  ? `لا توجد آيات مطابقة لمعايير البحث الحالية في ${scopeLabel}.`
                  : `لم يتم العثور على آيات تحتوي هذا اللفظ في ${scopeLabel}.`}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-1 px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إظهار جميع الشواهد ({matchingAyahs.length})</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedAyahs.map((item) => {
                const { ayah, occurrencesCount, matchedTokenIndices } = item;
                const itemSurahNum = ayah.surahNumber || surahNumber;
                const itemSurahName = ayah.surahName || surahName;
                const ayahKey = `${itemSurahNum}:${ayah.numberInSurah}`;
                const isCopied = copiedAyahKey === ayahKey;
                const ayahRawText = ayah.textUthmani || ayah.textSimple || '';
                let internalSpans: HighlightSpanInput[] = [];
                if (activeInternalSearch.trim() && !/^\d+$/.test(activeInternalSearch.trim())) {
                  internalSpans = searchEngine.findMatchesInText(ayahRawText, activeInternalSearch, {
                    mode: unifiedSearch.searchMode,
                    orthographicRules: unifiedSearch.orthographicRules,
                    mushafRasmRules: unifiedSearch.mushafRasmRules,
                  });
                }

                return (
                  <article
                    key={ayahKey}
                    id={`word-ayah-${itemSurahNum}-${ayah.numberInSurah}`}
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
                          {ayah.surahName
                            ? `${formatSurahName(itemSurahName)} (${itemSurahNum}:${ayah.numberInSurah})`
                            : `الآية ${ayah.numberInSurah}`}
                        </span>
                        <span aria-hidden="true" className="text-[#7B8885] dark:text-[#8B9B96]">·</span>
                        <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                          الجزء {ayah.juz} · ص {ayah.page}
                        </span>
                        <span aria-hidden="true" className="text-[#7B8885] dark:text-[#8B9B96]">·</span>
                        <span className="font-mono font-bold text-[11px] text-[#8C6B37] dark:text-[#C5A16A]">
                          {occurrencesCount > 1 ? `${occurrencesCount} مرات` : 'ورود واحد'}
                        </span>
                      </div>

                      {/* Direct Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyAyah(ayah)}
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
                              onOpenInReader(itemSurahNum, ayah.numberInSurah);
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
                      <WordVersesAyahText
                        ayahRawText={ayahRawText}
                        matchedTokenIndices={matchedTokenIndices}
                        internalSpans={internalSpans}
                        matchedUnits={item.matchedUnits}
                        selectedVariantFilter={selectedVariantFilter}
                        effectiveWordRules={effectiveWordRules}
                        effectiveLexicalOptions={effectiveLexicalOptions}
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
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      ariaLabel={`شواهد لفظ ${word} في ${surahName}`}
    >
        {/* HEADER SECTION (COLLAPSIBLE / COMPACT) */}

          <div className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-all shrink-0">
            {/* PRIMARY COMPACT BAR (Always visible and ultra-clean on mobile) */}
            <div className="p-2.5 sm:p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="p-1 sm:p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                  <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
                </span>

                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span className="text-sm font-semibold text-ink-400 hidden xs:inline">
                    لفظ:
                  </span>
                  <span className={`px-2 py-0.5 rounded-lg font-heading text-lg font-bold border shadow-xs ${
                    isLight 
                      ? 'bg-amber-100 text-amber-900 border-amber-300' 
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}>
                    {word}
                  </span>
                  <span className="text-xs text-ink-400 hidden sm:inline">في</span>
                  <span className={`font-heading font-bold text-sm truncate ${isLight ? 'text-[#1A5C5C]' : 'text-emerald-300'}`}>
                    {formatSurahName(surahName)}
                  </span>
                  
                  {/* Matching verses badge */}
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border shrink-0 ${
                    isLight 
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}>
                    {matchingAyahs.length} آية
                  </span>

                  {/* Merged variants indicator pill if multiple surface forms exist */}
                  {actualMergedVariants && actualMergedVariants.length > 1 && (
                    <button
                      onClick={() => setIsHeaderCollapsed(false)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border flex items-center gap-1 transition-all cursor-pointer ${
                        selectedVariantFilter
                          ? isLight
                            ? 'bg-amber-100 text-amber-900 border-amber-400 shadow-xs'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-xs'
                          : isLight 
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200' 
                            : 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border-emerald-800/50'
                      }`}
                      title="انقر لعرض وتصفية الصيغ المدمجة (مثل: ولا، فلا، بلا، لا)"
                    >
                      <Layers className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>{actualMergedVariants.length} صيغ مدمجة</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Action controls in top bar */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {/* Font Size Adjusters (Always accessible even in compact mode) */}
                <div className="hidden xs:flex items-center bg-black/20 px-1.5 py-0.5 rounded-lg border border-ink-700/40 text-xs">
                  <button
                    onClick={() => setFontSize(s => Math.max(16, s - 2))}
                    disabled={fontSize <= 16}
                    className="p-1 rounded hover:bg-ink-700 disabled:opacity-30 transition-colors"
                    title="تصغير خط الآيات"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-bold w-4 text-center">{fontSize}</span>
                  <button
                    onClick={() => setFontSize(s => Math.min(32, s + 2))}
                    disabled={fontSize >= 32}
                    className="p-1 rounded hover:bg-ink-700 disabled:opacity-30 transition-colors"
                    title="تكبير خط الآيات"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Quick Search Toggle */}
                <button
                  onClick={() => setShowSearchInput(prev => !prev)}
                  className={`p-1.5 rounded-[8px] border transition-all ${
                    showSearchInput || internalSearch
                      ? 'bg-[#1A5C5C] text-white border-teal-600'
                      : isLight 
                        ? 'hover:bg-ink-200 border-ink-200 text-ink-600' 
                        : 'hover:bg-ink-800 border-ink-700 text-ink-300'
                  }`}
                  title="بحث سريع في الآيات"
                >
                  <Search className="w-4 h-4" />
                </button>

                {/* Collapse / Expand Header Details Toggle */}
                <button
                  onClick={() => setIsHeaderCollapsed(prev => !prev)}
                  className={`px-2 py-1 rounded-[8px] border text-xs font-mono flex items-center gap-1.5 transition-all ${
                    isHeaderCollapsed
                      ? isLight 
                        ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800 font-semibold' 
                        : 'bg-emerald-950/50 hover:bg-emerald-900/60 border-emerald-700/60 text-emerald-300 font-semibold'
                      : isLight
                        ? 'bg-ink-100 hover:bg-ink-200 border-ink-300 text-ink-700'
                        : 'bg-ink-800 hover:bg-ink-700 border-ink-700 text-ink-300'
                  }`}
                  title={isHeaderCollapsed ? 'إظهار الكلمات المدمجة وتفاصيل الإحصاءات' : 'إخفاء الشريط العلوي للتركيز على قراءة الآيات'}
                >
                  {isHeaderCollapsed ? (
                    <>
                      <Layers className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>الكلمات المدمجة ({actualMergedVariants?.length || 1})</span>
                      <ChevronDown className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                      <span>إخفاء الشريط العلوي</span>
                    </>
                  )}
                </button>

                <ExportMenu
                  scopes={exportScopes}
                  buttonLabel="تصدير"
                  size="sm"
                  variant="secondary"
                  fileName={`شواهد-${word}-سورة-${surahNumber}`}
                />

                {/* Close Button */}
                <button
                  onClick={onClose}
                  className={`p-1.5 sm:p-2 rounded-[8px] border transition-all active:scale-95 ${
                    isLight 
                      ? 'hover:bg-ink-200 border-ink-200 text-ink-600' 
                      : 'hover:bg-ink-800 border-ink-700 text-ink-300'
                  }`}
                  title="إغلاق النافذة (Esc)"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            </div>

            {/* EXPANDED DETAILS (Collapsible: can be hidden on mobile or on demand) */}
            {!isHeaderCollapsed && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.15 }}
                className="overflow-hidden border-t border-ink-700/20"
              >
                {/* Precision Note */}
                <div className={`px-3 sm:px-5 py-2 text-xs flex items-center justify-between gap-2 ${
                  isLight ? 'bg-ink-100/70 text-ink-600' : 'bg-ink-900/40 text-ink-400'
                }`}>
                  <p className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-500">
                      <Filter className="w-3 h-3" />
                      حصر حصري:
                    </span>
                    <span>تُعرض حصراً الآيات الحاوية لهذا اللفظ</span>
                    <span className="opacity-75 hidden sm:inline">
                      (استُبعدت {excludedNonMatchingCount} آية لعدم احتوائها على الكلمة).
                    </span>
                  </p>

                  <button
                    onClick={() => setIsHeaderCollapsed(true)}
                    className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-mono shrink-0"
                  >
                    تصغير الترويسة ▲
                  </button>
                </div>

                {/* STATS STRIP */}
                <div className={`px-3 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2.5 text-xs font-mono ${
                  isLight ? 'bg-emerald-50/40 border-ink-200' : 'bg-ink-900/60 border-ink-800/80'
                }`}>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs">
                    <div className="flex items-center gap-1">
                      <span className="text-ink-400">مرات التكرار:</span>
                      <strong className={`font-bold ${isLight ? 'text-[#1A5C5C]' : 'text-emerald-400'}`}>
                        {totalOccurrences || wordItem?.count || 0}
                      </strong>
                    </div>

                    <span className="text-ink-500">•</span>

                    <div className="flex items-center gap-1">
                      <span className="text-ink-400">الآيات الحاوية:</span>
                      <strong className="text-emerald-400 font-bold">
                        {matchingAyahs.length}
                      </strong>
                      <span className="text-[10px] text-ink-400">
                        من {totalSurahAyahs} ({coveragePercentage}%)
                      </span>
                    </div>

                    {wordItem?.percentage !== undefined && (
                      <>
                        <span className="text-ink-500">•</span>
                        <div className="flex items-center gap-1">
                          <span className="text-ink-400">النسبة:</span>
                          <strong className="text-amber-400 font-bold">
                            {wordItem.percentage}%
                          </strong>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Font Zoom buttons on very small screens */}
                  <div className="flex xs:hidden items-center gap-1 bg-black/20 px-2 py-0.5 rounded-lg border border-ink-700/40">
                    <span className="text-[10px] text-ink-400">الخط:</span>
                    <button
                      onClick={() => setFontSize(s => Math.max(16, s - 2))}
                      disabled={fontSize <= 16}
                      className="p-0.5 text-xs"
                    >
                      -
                    </button>
                    <span className="text-[10px] font-bold">{fontSize}</span>
                    <button
                      onClick={() => setFontSize(s => Math.min(32, s + 2))}
                      disabled={fontSize >= 32}
                      className="p-0.5 text-xs"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* MERGED VARIANTS INTERACTIVE STRIP (When multiple surface forms are unified under this word) */}
                {actualMergedVariants && actualMergedVariants.length > 1 && (
                  <div className={`px-3 sm:px-5 py-2.5 border-t flex flex-wrap items-center gap-2 text-xs transition-colors ${
                    isLight 
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950' 
                      : 'bg-emerald-950/40 border-emerald-800/40 text-emerald-100'
                  }`}>
                    <span className="font-bold flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Layers className="w-4 h-4" />
                      الكلمات المدمجة ({actualMergedVariants.length}):
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5 flex-1">
                      {/* All variants button */}
                      <button
                        onClick={() => setSelectedVariantFilter(null)}
                        className={`px-2 py-0.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer border ${
                          selectedVariantFilter === null
                            ? isLight
                              ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                              : 'bg-emerald-500 text-ink-950 border-emerald-400 shadow-xs font-black'
                            : isLight
                              ? 'bg-white hover:bg-emerald-100/70 border-emerald-300 text-emerald-800'
                              : 'bg-emerald-900/40 hover:bg-emerald-900/70 border-emerald-700/60 text-emerald-300'
                        }`}
                      >
                        عرض الكل ({totalOccurrences || matchingAyahs.length})
                      </button>

                      {/* Individual variant pills */}
                      {actualMergedVariants.map((v, vIdx) => {
                        const isSelected = selectedVariantFilter === v.variant;
                        return (
                          <button
                            key={vIdx}
                            onClick={() => setSelectedVariantFilter(isSelected ? null : v.variant)}
                            className={`px-2 py-0.5 rounded-lg text-xs font-mono transition-all cursor-pointer border flex items-center gap-1 ${
                              isSelected
                                ? isLight
                                  ? 'bg-amber-500 text-white border-amber-600 shadow-xs font-bold ring-2 ring-amber-300'
                                  : 'bg-amber-400 text-ink-950 border-amber-300 shadow-xs font-black ring-2 ring-amber-500/40'
                                : isLight 
                                  ? 'bg-white hover:bg-ink-100 border-ink-300 text-ink-800 hover:border-emerald-400' 
                                  : 'bg-ink-900/70 hover:bg-ink-800 border-ink-700 text-ink-200 hover:border-emerald-500/50'
                            }`}
                            title={`تصفية الآيات لعرض صيغة "${v.variant}" فقط`}
                          >
                            <span className="font-heading font-bold text-xs">{v.variant}</span>
                            <span className={`text-[10px] px-1 rounded-full ${
                              isSelected 
                                ? 'bg-black/20 text-inherit' 
                                : 'bg-ink-200 dark:bg-ink-800 text-ink-600 dark:text-ink-400'
                            }`}>
                              {v.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* ACTIVE VARIANT FILTER BANNER (Visible when a variant filter is active, especially useful when header is collapsed) */}
            {selectedVariantFilter && (
              <div className={`px-3 sm:px-5 py-1.5 border-t flex items-center justify-between gap-2 text-xs font-mono shrink-0 ${
                isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/40 border-amber-800/40 text-amber-200'
              }`}>
                <div className="flex items-center gap-1.5 truncate">
                  <Filter className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>تصفية بالصيغة المدمجة:</span>
                  <strong className="font-heading font-bold text-sm text-amber-600 dark:text-amber-400">
                    "{selectedVariantFilter}"
                  </strong>
                  <span className="text-[11px] text-ink-500 dark:text-ink-400">
                    ({displayedAyahs.length} آية)
                  </span>
                </div>
                <button
                  onClick={() => setSelectedVariantFilter(null)}
                  className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 shrink-0 font-bold"
                >
                  <X className="w-3 h-3" />
                  <span>إلغاء التصفية</span>
                </button>
              </div>
            )}

            {/* QUICK SEARCH CONTROLLER (Collapsible or visible if search active) */}
            {(showSearchInput || internalSearch) && (
              <div className={`p-2 sm:px-4 border-t shrink-0 space-y-2 ${
                isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800/80'
              }`}>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-ink-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={internalSearch}
                    onChange={(e) => setInternalSearch(e.target.value)}
                    placeholder={`بحث برقم الآية، كلمة، عبارة، أو (/) داخل الآيات الـ ${matchingAyahs.length}...`}
                    className={`w-full pr-8 pl-7 py-1.5 rounded-lg text-xs font-mono border focus:outline-none transition-all ${
                      isLight 
                        ? 'bg-ink-50 border-ink-300 focus:border-emerald-500 text-ink-900' 
                        : 'bg-[#172322] border-ink-700/70 focus:border-emerald-500 text-ink-100'
                    }`}
                    autoFocus
                  />
                  {internalSearch ? (
                    <button
                      onClick={() => setInternalSearch('')}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-ink-700 text-ink-400"
                      title="مسح البحث"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setShowSearchInput(false)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-ink-400 hover:text-ink-200 font-mono"
                    >
                      إغلاق
                    </button>
                  )}
                </div>

                {internalSearchParsed?.kind === 'invalid' && (
                  <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1">
                    {internalSearchParsed.error}
                  </p>
                )}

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

          {/* SCROLLABLE VERSES LIST */}
          <div className="flex-1 overflow-y-auto p-2.5 sm:p-5 space-y-2.5 sm:space-y-3.5 min-h-[200px]">
            {displayedAyahs.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <BookOpen className="w-8 h-8 mx-auto text-ink-500 opacity-60" />
                <p className="text-sm text-ink-400">
                  {internalSearch 
                    ? 'لا توجد آيات مطابقة لعبارة البحث المحددة.' 
                    : 'لم يتم العثور على آيات تحتوي هذا اللفظ في السورة المحددة.'}
                </p>
                {internalSearch && (
                  <button
                    onClick={() => setInternalSearch('')}
                    className="text-xs text-emerald-600 dark:text-emerald-400 underline font-mono hover:text-emerald-300"
                  >
                    إعادة عرض كافة الآيات الحاوية للفظ ({matchingAyahs.length} آية)
                  </button>
                )}
              </div>
            ) : (
              displayedAyahs.map((item, idx) => {
                const { ayah, occurrencesCount, matchedTokenIndices } = item;
                const isCopied = copiedAyahNum === ayah.numberInSurah;
                const ayahRawText = ayah.textUthmani || ayah.textSimple || '';
                let internalSpans: HighlightSpanInput[] = [];
                if (activeInternalSearch.trim() && !/^\d+$/.test(activeInternalSearch.trim())) {
                  internalSpans = searchEngine.findMatchesInText(ayahRawText, activeInternalSearch, {
                    mode: unifiedSearch.searchMode,
                    orthographicRules: unifiedSearch.orthographicRules,
                    mushafRasmRules: unifiedSearch.mushafRasmRules,
                  });
                }

                return (
                  <div
                    key={`${ayah.surahNumber || surahNumber}-${ayah.numberInSurah}`}
                    id={`word-ayah-${ayah.surahNumber || surahNumber}-${ayah.numberInSurah}`}
                    className={`p-2.5 sm:p-4 rounded-[8px] border transition-all ${
                      isLight 
                        ? 'bg-ink-50 hover:bg-emerald-50/30 border-ink-200' 
                        : 'bg-[#121C1B] hover:bg-[#121C1B] border-ink-800'
                    }`}
                  >
                    {/* Verse Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 mb-2 border-b border-ink-700/30 text-xs font-mono">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Surah Name Tag (if in multi-surah/cluster mode) */}
                        {ayah.surahName && (
                          <span className={`px-2 py-0.5 rounded-lg font-bold border text-xs ${
                            isLight
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-300 font-heading'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-heading'
                          }`}>
                            {formatSurahName(ayah.surahName)}
                          </span>
                        )}

                        {/* Ayah Number Pill */}
                        <span className={`px-2 py-0.5 rounded-lg font-bold border text-xs ${
                          isLight 
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300' 
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}>
                          الآية {ayah.numberInSurah}
                        </span>

                        <span className="text-[11px] text-ink-400">
                          (جزء {ayah.juz} • ص {ayah.page})
                        </span>
                      </div>

                      {/* Repetition indicator in this verse & actions */}
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[11px] font-semibold border ${
                          occurrencesCount > 1
                            ? isLight 
                              ? 'bg-amber-100 text-amber-900 border-amber-300' 
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : isLight
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/40'
                        }`}>
                          {occurrencesCount > 1 
                            ? `${occurrencesCount} مرات` 
                            : 'ورود واحد'}
                        </span>

                        {/* Copy Button */}
                        <button
                          onClick={() => handleCopyAyah(ayah)}
                          className={`p-1 sm:p-1.5 rounded-lg border transition-all flex items-center gap-1 ${
                            isCopied 
                              ? 'bg-emerald-500 text-white border-emerald-500' 
                              : isLight 
                                ? 'bg-white hover:bg-ink-100 border-ink-200 text-ink-600' 
                                : 'bg-[#172322] hover:bg-ink-700 border-ink-700 text-ink-300'
                          }`}
                          title="نسخ نص الآية"
                        >
                          {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span className="text-[10px] hidden md:inline">
                            {isCopied ? 'تم النسخ' : 'نسخ'}
                          </span>
                        </button>

                        {/* Open in Reader Button */}
                        {onOpenInReader && (
                          <button
                            onClick={() => {
                              onClose();
                              onOpenInReader(ayah.surahNumber || surahNumber, ayah.numberInSurah);
                            }}
                            className={`p-1 sm:p-1.5 rounded-lg border transition-all flex items-center gap-1 ${
                              isLight 
                                ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700' 
                                : 'bg-emerald-950/40 hover:bg-emerald-900/60 border-emerald-800/60 text-emerald-300'
                            }`}
                            title="فتح هذه السورة في القارئ"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span className="text-[10px] hidden md:inline">في القارئ</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quranic Text Display with Word Highlighting */}
                    <div 
                      className={`font-quran leading-[2.1] sm:leading-[2.3] text-right ${isLight ? 'text-ink-900' : 'text-ink-100'}`}
                      style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                    >
                      <WordVersesAyahText
                        ayahRawText={ayahRawText}
                        matchedTokenIndices={matchedTokenIndices}
                        internalSpans={internalSpans}
                        matchedUnits={item.matchedUnits}
                        selectedVariantFilter={selectedVariantFilter}
                        effectiveWordRules={effectiveWordRules}
                        effectiveLexicalOptions={effectiveLexicalOptions}
                      />

                      {/* Verse Ending Ornament */}
                      <span className="inline-flex items-center justify-center mx-1 text-[#1A5C5C] dark:text-[#C5A16A] font-serif select-none text-base">
                        {' '}﴿{ayah.numberInSurah}﴾
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* BOTTOM FOOTER */}
          <div className={`p-2 sm:p-2.5 sm:px-4 border-t flex items-center justify-between gap-2 text-xs font-mono shrink-0 ${
            isLight ? 'bg-ink-50 border-ink-200 text-ink-600' : 'bg-[#121C1B] border-ink-800/80 text-ink-400'
          }`}>
            <span className="truncate">
              عرض {displayedAyahs.length} آية من {formatSurahName(surahName)}
            </span>
            <button
              onClick={onClose}
              className={`px-3 py-1 rounded-[8px] border text-xs font-sans font-bold transition-colors shrink-0 ${
                isLight 
                  ? 'bg-white hover:bg-ink-100 border-ink-300 text-ink-800' 
                  : 'bg-ink-800 hover:bg-ink-700 border-ink-700 text-ink-200'
              }`}
            >
              إغلاق
            </button>
          </div>
    </Modal>
  );
};

