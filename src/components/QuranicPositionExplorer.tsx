import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import {
  Hash,
  Search,
  ChevronRight,
  ChevronLeft,
  Copy,
  BookOpen,
  AlertCircle,
  Layers,
  Compass,
  Sparkles,
  TableProperties
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { 
  getCachedQuranicPositionIndex, 
  CharPositionResult, 
  WordPositionResult, 
  VersePositionResult,
  RangeResult,
  WordSearchQueryResult,
  WordSearchResultItem,
  IndexedSurahBounds,
  IndexedVerse
} from '../utils/quranicPositionIndex';
import { formatSurahName } from '../utils/arabic';
import {
  getSharedSearchEngine,
  HighlightSpanInput,
  mapWhitespaceTokens,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  ParsedSearchQuery,
  QuranReading,
  SearchMode,
  TermSearchResult,
} from '../search';
import { countUniquePhysicalSpans } from '../search/queryMatchAggregation';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import { ResearchCard } from './ui/ResearchCard';
import { ExportMenu } from './export/ExportMenu';
import {
  buildQuranicPositionExportPayload,
  MAX_FULL_RANGE_EXPORT_ITEMS,
  type ExportScopeOption,
} from '../export';

type ExplorerSearchMode = 'char' | 'word' | 'word-text' | 'verse' | 'range';
type SearchScope = 'quran' | 'surah';

export function buildPositionExplorerFilterVerseSpans(
  verseText: string,
  filterQuery: string,
  options: {
    mode: SearchMode;
    orthographicRules?: Partial<OrthographicRulesConfig>;
    mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  }
): HighlightSpanInput[] {
  const trimmed = filterQuery.trim();
  if (!trimmed || /^\d+$/.test(trimmed) || !verseText) {
    return [];
  }
  const parsed = parseSearchQuery(filterQuery, { mode: options.mode });
  if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
    return [];
  }
  return getSharedSearchEngine()
    .findMatchesInText(
      verseText,
      filterQuery,
      options
    )
    .map(m => ({
      rawStart: m.rawStart,
      rawEnd: m.rawEnd,
      term: m.term,
      termIndex: m.termIndex,
    }));
}

export function buildPositionExplorerOccurrenceDisplay(
  rawVerse: string,
  rawMatchStart: number,
  rawMatchEnd: number,
  matchedTerm: string,
  termIndex: number
): { text: string; spans: HighlightSpanInput[] } {
  const wsTokens = mapWhitespaceTokens(rawVerse);
  const overlapping = wsTokens.filter(
    t => t.startOffset < rawMatchEnd && t.endOffset > rawMatchStart
  );
  const sliceStart = overlapping.length > 0 ? overlapping[0].startOffset : rawMatchStart;
  const sliceEnd = overlapping.length > 0 ? overlapping[overlapping.length - 1].endOffset : rawMatchEnd;
  return {
    text: rawVerse.slice(sliceStart, sliceEnd),
    spans: [
      {
        rawStart: rawMatchStart - sliceStart,
        rawEnd: rawMatchEnd - sliceStart,
        term: matchedTerm,
        termIndex,
      },
    ],
  };
}

export const PositionExplorerFilterVerseText: React.FC<{
  verseText: string;
  filterQuery: string;
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}> = ({ verseText, filterQuery, mode, orthographicRules, mushafRasmRules }) => {
  const spans = useMemo(
    () =>
      buildPositionExplorerFilterVerseSpans(verseText, filterQuery, {
        mode,
        orthographicRules,
        mushafRasmRules,
      }),
    [verseText, filterQuery, mode, orthographicRules, mushafRasmRules]
  );

  if (spans.length === 0) {
    return <>{verseText}</>;
  }

  return <HighlightedQuranText text={verseText} spans={spans} />;
};

interface QuranicPositionExplorerProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

export const QuranicPositionExplorer: React.FC<QuranicPositionExplorerProps> = ({
  onOpenInReader,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { corpus, activeMushaf, activeMeta, setSelectedReaderSurah, setTargetReaderAyah, jumpToReaderVerse } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();

  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  // Lazily build & memoize the position index based on active corpus (Hafs or Warsh) and active statistical standard profile
  const index = useMemo(() => {
    return getCachedQuranicPositionIndex(corpus, activeProfile);
  }, [corpus, activeProfile]);

  // Scope: 'quran' (whole Quran) or 'surah' (specific Surah)
  const [searchScope, setSearchScope] = useState<SearchScope>('quran');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [isSurahExplorerOpen, setIsSurahExplorerOpen] = useState<boolean>(false);
  const [surahVerseFilter, setSurahVerseFilter] = useState<string>('');

  // Active surah bounds
  const activeSurahBounds: IndexedSurahBounds | null = useMemo(() => {
    return index.getSurahBounds(selectedSurahNumber);
  }, [index, selectedSurahNumber]);

  // Deduplicated and bound-checked quick example numbers to guarantee uniqueness of React keys
  const charQuickExamples = useMemo(() => {
    const total = searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.totalChars : index.totalChars;
    if (total <= 0) return [];
    const candidates = searchScope === 'surah'
      ? [1, Math.round(total * 0.25), Math.round(total * 0.5), total]
      : [1, Math.min(1000, total), Math.round(total * 0.15), Math.round(total * 0.5), total];
    return Array.from(new Set(candidates.filter(n => n >= 1 && n <= total))).sort((a, b) => a - b);
  }, [searchScope, activeSurahBounds, index.totalChars]);

  const wordQuickExamples = useMemo(() => {
    const total = searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.totalWords : index.totalWords;
    if (total <= 0) return [];
    const candidates = searchScope === 'surah'
      ? [1, Math.round(total * 0.25), Math.round(total * 0.5), total]
      : [1, Math.min(500, total), Math.round(total * 0.15), Math.round(total * 0.5), total];
    return Array.from(new Set(candidates.filter(n => n >= 1 && n <= total))).sort((a, b) => a - b);
  }, [searchScope, activeSurahBounds, index.totalWords]);

  const verseQuickExamples = useMemo(() => {
    const total = searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.totalVerses : index.totalVerses;
    if (total <= 0) return [];
    const candidates = searchScope === 'surah'
      ? [1, Math.max(1, Math.round(total * 0.5)), total]
      : [1, Math.min(7, total), Math.min(286, total), Math.round(total * 0.5), total];
    return Array.from(new Set(candidates.filter(n => n >= 1 && n <= total))).sort((a, b) => a - b);
  }, [searchScope, activeSurahBounds, index.totalVerses]);

  // Mode and inputs state
  const [mode, setMode] = useState<ExplorerSearchMode>('char');

  // Specific query inputs (strings so user can type cleanly)
  const [charInput, setCharInput] = useState<string>('');
  const [wordInput, setWordInput] = useState<string>('');
  const [verseInput, setVerseInput] = useState<string>('');

  // Word Text Search state
  const [wordTextInput, setWordTextInput] = useState<string>('');
  const [committedWordTextQuery, setCommittedWordTextQuery] = useState<string | null>(null);
  const [wordTextPage, setWordTextPage] = useState<number>(1);
  const [selectedOccurrenceIndex, setSelectedOccurrenceIndex] = useState<number>(0);
  const [directPageInput, setDirectPageInput] = useState<string>('');
  const [excludedPositionTermIndices, setExcludedPositionTermIndices] = useState<number[]>([]);
  const [focusedPositionTermIndex, setFocusedPositionTermIndex] = useState<number | null>(null);
  const wordTextPageSize = 6;
  const occurrencesListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setWordTextPage(1);
    setSelectedOccurrenceIndex(0);
  }, [
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    activeMushaf,
    searchScope,
    selectedSurahNumber,
    excludedPositionTermIndices,
    focusedPositionTermIndex,
  ]);

  // Reset occurrences list scroll position when navigating pages
  useEffect(() => {
    if (occurrencesListRef.current) {
      occurrencesListRef.current.scrollTop = 0;
    }
  }, [wordTextPage]);

  // Range inputs
  const [rangeType, setRangeType] = useState<'char' | 'word' | 'verse'>('word');
  const [rangeStartInput, setRangeStartInput] = useState<string>('');
  const [rangeEndInput, setRangeEndInput] = useState<string>('');
  const [rangePage, setRangePage] = useState<number>(1);
  const pageSize = 25;

  // UI feedback state
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedToast, setCopiedToast] = useState<string | null>(null);

  // Active searched numbers (committed state - empty by default)
  const [activeCharIndex, setActiveCharIndex] = useState<number | null>(null);
  const [activeWordIndex, setActiveWordIndex] = useState<number | null>(null);
  const [activeVerseIndex, setActiveVerseIndex] = useState<number | null>(null);
  const [activeRange, setActiveRange] = useState<{ 
    type: 'char' | 'word' | 'verse'; 
    start: number; 
    end: number; 
    scope: SearchScope; 
    surahNumber?: number 
  } | null>(null);

  // Derived results
  const charResult: CharPositionResult | null = useMemo(() => {
    if (mode !== 'char' || activeCharIndex === null) return null;
    return index.getCharPosition(activeCharIndex);
  }, [index, mode, activeCharIndex]);

  const wordResult: WordPositionResult | null = useMemo(() => {
    if (mode !== 'word' || activeWordIndex === null) return null;
    return index.getWordPosition(activeWordIndex);
  }, [index, mode, activeWordIndex]);

  const verseLookupMap = useMemo(() => {
    const map = new Map<string, IndexedVerse>();
    for (const v of index.verses) {
      map.set(`${v.surahNumber}:${v.verseNumberInSurah}`, v);
    }
    return map;
  }, [index]);

  // Word Text Search derived result via Unified Two-Mode Search Engine
  type ExplorerWordItem = WordSearchResultItem & {
    matchedTerm: string;
    termIndex: number;
    matchedSlice: string;
    matchedWordIndices: number[];
    rawMatchStart: number;
    rawMatchEnd: number;
  };
  type ExplorerWordQueryResult = Omit<WordSearchQueryResult, 'items' | 'pagedItems'> & {
    items: ExplorerWordItem[];
    pagedItems: ExplorerWordItem[];
    allScopeItems: ExplorerWordItem[];
    parsedQuery: ParsedSearchQuery;
    uniquePositionsCount: number;
    uniqueAyahsCount: number;
    termResults: Array<{ term: string; termIndex: number; kind: 'single_word' | 'phrase'; count: number }>;
  };

  const rawWordSearchResult: {
    parsedQuery: ParsedSearchQuery;
    terms: Array<{ term: string; termIndex: number; kind: 'single_word' | 'phrase' }>;
    items: ExplorerWordItem[];
  } | null = useMemo(() => {
    if (mode !== 'word-text' || !committedWordTextQuery) return null;
    const reading: QuranReading = activeMushaf === 'madani' ? 'warsh' : 'hafs';
    const res = searchEngine.search(committedWordTextQuery, {
      mode: unifiedSearch.searchMode,
      reading,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });

    const items: ExplorerWordItem[] = [];
    const seenKeys = new Set<string>();

    for (const m of res.matches) {
      const verse = verseLookupMap.get(`${m.surahNumber}:${m.ayahNumber}`);
      if (!verse || verse.words.length === 0) continue;

      const targetIndices = m.matchedWordIndices.length > 0 ? m.matchedWordIndices : [1];
      const firstIdx = targetIndices[0];
      const wordObj =
        verse.words.find(w => w.orthographicWordIndex === firstIdx) ||
        verse.words[firstIdx - 1] ||
        verse.words[0];
      if (!wordObj) continue;

      const slotIdx = typeof m.termIndex === 'number' ? m.termIndex : res.parsedQuery.terms.indexOf(m.query);
      const dedupeKey = `${slotIdx}::${wordObj.globalIndex}::${m.rawMatchStart}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      items.push({
        word: wordObj,
        verse,
        matchType: unifiedSearch.searchMode === 'mushaf_rasm' ? 'mushaf_rasm' : 'orthographic',
        matchedTerm: m.query,
        termIndex: slotIdx,
        matchedSlice: m.matchedSlice,
        matchedWordIndices: targetIndices,
        rawMatchStart: m.rawMatchStart,
        rawMatchEnd: m.rawMatchEnd,
      });
    }

    return {
      parsedQuery: res.parsedQuery,
      terms: res.termResults.map((t, idx) => ({
        term: t.term,
        termIndex: typeof t.termIndex === 'number' ? t.termIndex : idx,
        kind: t.kind,
      })),
      items,
    };
  }, [
    mode,
    committedWordTextQuery,
    activeMushaf,
    searchEngine,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    verseLookupMap,
  ]);

  // Filter word text search by scope + per-slot exclusion/focus
  const wordSearchResult: ExplorerWordQueryResult | null = useMemo(() => {
    if (!rawWordSearchResult || !committedWordTextQuery) return null;
    const scopedItems =
      searchScope === 'quran'
        ? rawWordSearchResult.items
        : rawWordSearchResult.items.filter(item => item.word.surahNumber === selectedSurahNumber);

    const perTermCounts: number[] = rawWordSearchResult.terms.map(() => 0);
    for (const item of scopedItems) {
      if (item.termIndex >= 0 && item.termIndex < perTermCounts.length) {
        perTermCounts[item.termIndex] += 1;
      }
    }

    const termResults = rawWordSearchResult.terms.map((t, idx) => ({
      term: t.term,
      termIndex: t.termIndex,
      kind: t.kind,
      count: perTermCounts[idx] || 0,
    }));

    const excludedSet = new Set(excludedPositionTermIndices);
    const visibleItems = scopedItems.filter(item => {
      if (excludedSet.has(item.termIndex)) return false;
      if (focusedPositionTermIndex !== null && item.termIndex !== focusedPositionTermIndex) return false;
      return true;
    });

    const total = visibleItems.length;
    const uniquePositionsCount = countUniquePhysicalSpans(
      visibleItems.map(item => ({
        surahNumber: item.word.surahNumber,
        ayahNumber: item.verse.verseNumberInSurah,
        rawMatchStart: item.rawMatchStart,
        rawMatchEnd: item.rawMatchEnd,
      }))
    );
    const uniqueAyahsCount = new Set(
      visibleItems.map(item => `${item.word.surahNumber}:${item.verse.verseNumberInSurah}`)
    ).size;
    const totalPages = Math.ceil(total / wordTextPageSize) || 1;
    const safePage = Math.max(1, Math.min(wordTextPage, totalPages));
    const start = (safePage - 1) * wordTextPageSize;

    return {
      query: committedWordTextQuery,
      normalizedQuery: committedWordTextQuery,
      matchType: unifiedSearch.searchMode === 'mushaf_rasm' ? 'mushaf_rasm' : 'orthographic',
      totalOccurrences: total,
      uniquePositionsCount,
      uniqueAyahsCount,
      items: visibleItems,
      allScopeItems: scopedItems,
      parsedQuery: rawWordSearchResult.parsedQuery,
      termResults,
      mushafType: activeMushaf,
      page: safePage,
      pageSize: wordTextPageSize,
      totalPages,
      pagedItems: visibleItems.slice(start, start + wordTextPageSize),
    };
  }, [
    rawWordSearchResult,
    committedWordTextQuery,
    searchScope,
    selectedSurahNumber,
    excludedPositionTermIndices,
    focusedPositionTermIndex,
    wordTextPage,
    wordTextPageSize,
    unifiedSearch.searchMode,
    activeMushaf,
  ]);

  // Selected occurrence from text search
  const selectedOccurrenceItem: ExplorerWordItem | null = useMemo(() => {
    if (!wordSearchResult || wordSearchResult.items.length === 0) return null;
    const safeIdx = Math.max(0, Math.min(selectedOccurrenceIndex, wordSearchResult.items.length - 1));
    return wordSearchResult.items[safeIdx] || null;
  }, [wordSearchResult, selectedOccurrenceIndex]);

  // Unified Word Result for the selected occurrence
  const selectedOccurrenceWordResult: WordPositionResult | null = useMemo(() => {
    if (!selectedOccurrenceItem) return null;
    return index.getWordPosition(selectedOccurrenceItem.word.globalIndex);
  }, [index, selectedOccurrenceItem]);

  const verseResult: VersePositionResult | null = useMemo(() => {
    if (mode !== 'verse' || activeVerseIndex === null) return null;
    return index.getVersePosition(activeVerseIndex);
  }, [index, mode, activeVerseIndex]);

  const rangeResult: RangeResult | null = useMemo(() => {
    if (mode !== 'range' || activeRange === null) return null;
    if (activeRange.scope === 'surah' && activeRange.surahNumber) {
      return index.getRangeInSurah(
        activeRange.surahNumber,
        activeRange.type,
        activeRange.start,
        activeRange.end,
        rangePage,
        pageSize
      );
    }
    return index.getRange(activeRange.type, activeRange.start, activeRange.end, rangePage, pageSize);
  }, [index, mode, activeRange, rangePage]);

  // All verses in selected surah for the boundaries explorer
  const surahVersesList: IndexedVerse[] = useMemo(() => {
    return index.getVersesInSurah(selectedSurahNumber);
  }, [index, selectedSurahNumber]);

  const surahVerseFilterParsed = useMemo(
    () => parseSearchQuery(surahVerseFilter, { mode: unifiedSearch.searchMode }),
    [surahVerseFilter, unifiedSearch.searchMode]
  );

  const filteredSurahVerses = useMemo(() => {
    if (!surahVerseFilter.trim()) return surahVersesList;
    const q = surahVerseFilter.trim();
    if (/^\d+$/.test(q)) {
      const num = parseInt(q, 10);
      return surahVersesList.filter(v => v.verseNumberInSurah === num || v.globalIndex === num);
    }
    if (surahVerseFilterParsed.kind === 'invalid') {
      return [];
    }
    return surahVersesList.filter(v => {
      return searchEngine.isTextMatch(v.textUthmani, surahVerseFilter, {
        mode: unifiedSearch.searchMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
      });
    });
  }, [surahVersesList, surahVerseFilter, surahVerseFilterParsed, searchEngine, unifiedSearch.searchMode, unifiedSearch.orthographicRules, unifiedSearch.mushafRasmRules]);

  // Copy helper
  const handleCopy = useCallback((text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToast(label);
    setTimeout(() => setCopiedToast(null), 2500);
  }, []);

  // Jump to reader helper with exact verse targeting
  const handleGoToReader = useCallback((surahNumber: number, verseNumber?: number) => {
    if (jumpToReaderVerse) {
      jumpToReaderVerse(surahNumber, verseNumber);
    } else {
      if (setSelectedReaderSurah) {
        setSelectedReaderSurah(surahNumber);
      }
      if (setTargetReaderAyah && verseNumber !== undefined) {
        setTargetReaderAyah(verseNumber);
      }
    }
    if (onOpenInReader) {
      onOpenInReader(surahNumber, verseNumber);
    }
  }, [onOpenInReader, jumpToReaderVerse, setSelectedReaderSurah, setTargetReaderAyah]);

  // Execute Search for Character
  const handleSearchChar = useCallback((target?: number) => {
    const rawVal = target !== undefined ? target : parseInt(charInput.trim().replace(/,/g, ''), 10);
    if (isNaN(rawVal)) {
      setValidationError('يرجى إدخال رقم حرف صحيح صالح');
      return;
    }
    if (rawVal < 1) {
      setValidationError('رقم الحرف يجب أن يبدأ من 1 فما فوق');
      return;
    }

    if (searchScope === 'surah') {
      if (!activeSurahBounds) return;
      if (rawVal > activeSurahBounds.totalChars) {
        setValidationError(
          `رقم الحرف (${rawVal.toLocaleString()}) يتجاوز إجمالي حروف ${formatSurahName(activeSurahBounds.surahName)} (${activeSurahBounds.totalChars.toLocaleString()} حرفاً). النطاق المسموح داخل السورة: 1 — ${activeSurahBounds.totalChars.toLocaleString()}`
        );
        return;
      }
      setValidationError(null);
      const globalChar = activeSurahBounds.startChar + rawVal - 1;
      setActiveCharIndex(globalChar);
      setCharInput(rawVal.toString());
    } else {
      if (rawVal > index.totalChars) {
        setValidationError(
          `رقم الحرف (${rawVal.toLocaleString()}) يتجاوز إجمالي حروف ${activeMeta.name} (${index.totalChars.toLocaleString()} حرفاً). النطاق المسموح: 1 — ${index.totalChars.toLocaleString()}`
        );
        return;
      }
      setValidationError(null);
      setActiveCharIndex(rawVal);
      setCharInput(rawVal.toString());
    }
  }, [charInput, searchScope, activeSurahBounds, index.totalChars, activeMeta.name]);

  // Execute Search for Word
  const handleSearchWord = useCallback((target?: number) => {
    const rawVal = target !== undefined ? target : parseInt(wordInput.trim().replace(/,/g, ''), 10);
    if (isNaN(rawVal)) {
      setValidationError('يرجى إدخال رقم كلمة صحيح صالح');
      return;
    }
    if (rawVal < 1) {
      setValidationError('رقم الكلمة يجب أن يبدأ من 1 فما فوق');
      return;
    }

    if (searchScope === 'surah') {
      if (!activeSurahBounds) return;
      if (rawVal > activeSurahBounds.totalWords) {
        setValidationError(
          `رقم الكلمة (${rawVal.toLocaleString()}) يتجاوز إجمالي كلمات ${formatSurahName(activeSurahBounds.surahName)} (${activeSurahBounds.totalWords.toLocaleString()} كلمة). النطاق المسموح داخل السورة: 1 — ${activeSurahBounds.totalWords.toLocaleString()}`
        );
        return;
      }
      setValidationError(null);
      const globalWord = activeSurahBounds.startWord + rawVal - 1;
      setActiveWordIndex(globalWord);
      setWordInput(rawVal.toString());
    } else {
      if (rawVal > index.totalWords) {
        setValidationError(
          `رقم الكلمة (${rawVal.toLocaleString()}) يتجاوز إجمالي كلمات ${activeMeta.name} (${index.totalWords.toLocaleString()} كلمة). النطاق المسموح: 1 — ${index.totalWords.toLocaleString()}`
        );
        return;
      }
      setValidationError(null);
      setActiveWordIndex(rawVal);
      setWordInput(rawVal.toString());
    }
  }, [wordInput, searchScope, activeSurahBounds, index.totalWords, activeMeta.name]);

  // Execute Search for Verse
  const handleSearchVerse = useCallback((target?: number) => {
    const rawVal = target !== undefined ? target : parseInt(verseInput.trim().replace(/,/g, ''), 10);
    if (isNaN(rawVal)) {
      setValidationError('يرجى إدخال رقم آية صحيح صالح');
      return;
    }
    if (rawVal < 1) {
      setValidationError('رقم الآية يجب أن يبدأ من 1 فما فوق');
      return;
    }

    if (searchScope === 'surah') {
      if (!activeSurahBounds) return;
      if (rawVal > activeSurahBounds.totalVerses) {
        setValidationError(
          `رقم الآية (${rawVal.toLocaleString()}) يتجاوز إجمالي آيات ${formatSurahName(activeSurahBounds.surahName)} (${activeSurahBounds.totalVerses.toLocaleString()} آية). النطاق المسموح داخل السورة: 1 — ${activeSurahBounds.totalVerses.toLocaleString()}`
        );
        return;
      }
      setValidationError(null);
      const globalVerse = activeSurahBounds.startVerse + rawVal - 1;
      setActiveVerseIndex(globalVerse);
      setVerseInput(rawVal.toString());
    } else {
      if (rawVal > index.totalVerses) {
        setValidationError(
          `رقم الآية (${rawVal.toLocaleString()}) يتجاوز إجمالي آيات ${activeMeta.name} (${index.totalVerses.toLocaleString()} آية). النطاق المسموح: 1 — ${index.totalVerses.toLocaleString()}`
        );
        return;
      }
      setValidationError(null);
      setActiveVerseIndex(rawVal);
      setVerseInput(rawVal.toString());
    }
  }, [verseInput, searchScope, activeSurahBounds, index.totalVerses, activeMeta.name]);

  // Execute Search for Range
  const handleSearchRange = useCallback((typeOverride?: 'char' | 'word' | 'verse', sOverride?: number, eOverride?: number) => {
    const t = typeOverride || rangeType;
    const s = sOverride !== undefined ? sOverride : parseInt(rangeStartInput.trim().replace(/,/g, ''), 10);
    const e = eOverride !== undefined ? eOverride : parseInt(rangeEndInput.trim().replace(/,/g, ''), 10);

    let maxLimit = index.totalVerses;
    let label = 'آية';
    if (t === 'word') {
      maxLimit = index.totalWords;
      label = 'كلمة';
    } else if (t === 'char') {
      maxLimit = index.totalChars;
      label = 'حرفاً';
    }

    if (searchScope === 'surah' && activeSurahBounds) {
      if (t === 'verse') maxLimit = activeSurahBounds.totalVerses;
      else if (t === 'word') maxLimit = activeSurahBounds.totalWords;
      else maxLimit = activeSurahBounds.totalChars;
    }

    if (isNaN(s) || isNaN(e)) {
      setValidationError('يرجى إدخال أرقام بداية ونهاية صحيحة للنطاق');
      return;
    }
    if (s < 1 || e < 1) {
      setValidationError('بداية ونهاية النطاق يجب أن تبدأ من 1 فما فوق');
      return;
    }
    if (s > maxLimit || e > maxLimit) {
      const scopeLabel = searchScope === 'surah' && activeSurahBounds ? formatSurahName(activeSurahBounds.surahName) : activeMeta.name;
      setValidationError(`النطاق المدخل يتجاوز الحد الأقصى البالغ ${maxLimit.toLocaleString()} ${label} في ${scopeLabel}`);
      return;
    }
    if (s > e) {
      setValidationError('رقم بداية النطاق يجب أن يكون أصغر من أو يساوي رقم النهاية');
      return;
    }

    setValidationError(null);
    setRangePage(1);
    setActiveRange({ 
      type: t, 
      start: s, 
      end: e, 
      scope: searchScope, 
      surahNumber: searchScope === 'surah' ? selectedSurahNumber : undefined 
    });
  }, [rangeType, rangeStartInput, rangeEndInput, searchScope, activeSurahBounds, index, activeMeta.name, selectedSurahNumber]);

  // Execute Search for Word by Text
  const handleSearchWordText = useCallback((targetQuery?: string) => {
    const rawVal = targetQuery !== undefined ? targetQuery : wordTextInput;
    const cleanQ = rawVal.trim();

    if (!cleanQ) {
      setValidationError('يرجى كتابة كلمة أو عبارة قرآنية للبحث عنها');
      return;
    }

    const effectiveQuery = rawVal;
    const parsed = parseSearchQuery(effectiveQuery, { mode: unifiedSearch.searchMode });
    if (parsed.kind === 'invalid') {
      setValidationError(parsed.error || 'صيغة البحث غير صالحة');
      setCommittedWordTextQuery(null);
      return;
    }

    setValidationError(null);
    setExcludedPositionTermIndices([]);
    setFocusedPositionTermIndex(null);
    setCommittedWordTextQuery(effectiveQuery);
    setWordTextInput(effectiveQuery);
    setWordTextPage(1);
    setDirectPageInput('');
    setSelectedOccurrenceIndex(0);
  }, [wordTextInput, unifiedSearch.searchMode]);

  const handleSelectOccurrence = useCallback((indexInList: number) => {
    setSelectedOccurrenceIndex(indexInList);
  }, []);

  const handleDirectPageJump = useCallback((targetPageStr: string) => {
    if (!wordSearchResult) return;
    const p = parseInt(targetPageStr.trim(), 10);
    if (!isNaN(p) && p >= 1 && p <= wordSearchResult.totalPages) {
      setWordTextPage(p);
      setDirectPageInput('');
    }
  }, [wordSearchResult]);

  // Stepper handlers
  const handleStep = useCallback((delta: -1 | 1) => {
    if (mode === 'char') {
      if (activeCharIndex === null) return;
      if (searchScope === 'surah' && activeSurahBounds) {
        const localChar = activeCharIndex - activeSurahBounds.startChar + 1;
        const nextLocal = localChar + delta;
        if (nextLocal >= 1 && nextLocal <= activeSurahBounds.totalChars) {
          handleSearchChar(nextLocal);
        }
      } else {
        const next = activeCharIndex + delta;
        if (next >= 1 && next <= index.totalChars) {
          handleSearchChar(next);
        }
      }
    } else if (mode === 'word') {
      if (activeWordIndex === null) return;
      if (searchScope === 'surah' && activeSurahBounds) {
        const localWord = activeWordIndex - activeSurahBounds.startWord + 1;
        const nextLocal = localWord + delta;
        if (nextLocal >= 1 && nextLocal <= activeSurahBounds.totalWords) {
          handleSearchWord(nextLocal);
        }
      } else {
        const next = activeWordIndex + delta;
        if (next >= 1 && next <= index.totalWords) {
          handleSearchWord(next);
        }
      }
    } else if (mode === 'word-text') {
      if (!wordSearchResult || wordSearchResult.items.length === 0) return;
      const nextIdx = selectedOccurrenceIndex + delta;
      if (nextIdx >= 0 && nextIdx < wordSearchResult.items.length) {
        setSelectedOccurrenceIndex(nextIdx);
        const neededPage = Math.floor(nextIdx / wordTextPageSize) + 1;
        if (neededPage !== wordTextPage) {
          setWordTextPage(neededPage);
        }
      }
    } else if (mode === 'verse') {
      if (activeVerseIndex === null) return;
      if (searchScope === 'surah' && activeSurahBounds) {
        const localVerse = activeVerseIndex - activeSurahBounds.startVerse + 1;
        const nextLocal = localVerse + delta;
        if (nextLocal >= 1 && nextLocal <= activeSurahBounds.totalVerses) {
          handleSearchVerse(nextLocal);
        }
      } else {
        const next = activeVerseIndex + delta;
        if (next >= 1 && next <= index.totalVerses) {
          handleSearchVerse(next);
        }
      }
    }
  }, [
    mode, 
    activeCharIndex, 
    activeWordIndex, 
    activeVerseIndex, 
    searchScope, 
    activeSurahBounds, 
    wordSearchResult, 
    selectedOccurrenceIndex, 
    wordTextPage, 
    wordTextPageSize, 
    index, 
    handleSearchChar, 
    handleSearchWord, 
    handleSearchVerse
  ]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const mushafMeta = {
      id: activeMushaf,
      name: activeMeta.canonicalName,
      riwayah: activeMushaf,
    };
    const standardMeta = {
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    };
    const selectedSurahName = activeSurahBounds?.surahName ?? '';
    const indexTotals = {
      totalVerses: index.totalVerses,
      totalWords: index.totalWords,
      totalChars: index.totalChars,
    };

    const resolveFullRange = () => {
      if (!rangeResult || !activeRange) {
        return { fullRangeItems: null, rangeTruncatedReason: null };
      }
      if (rangeResult.totalCount <= rangeResult.items.length) {
        return { fullRangeItems: rangeResult.items, rangeTruncatedReason: null };
      }
      if (rangeResult.totalCount > MAX_FULL_RANGE_EXPORT_ITEMS) {
        const capped =
          activeRange.scope === 'surah' && activeRange.surahNumber
            ? index.getRangeInSurah(
                activeRange.surahNumber,
                activeRange.type,
                activeRange.start,
                activeRange.end,
                1,
                MAX_FULL_RANGE_EXPORT_ITEMS
              )
            : index.getRange(
                activeRange.type,
                activeRange.start,
                activeRange.end,
                1,
                MAX_FULL_RANGE_EXPORT_ITEMS
              );
        return {
          fullRangeItems: capped?.items ?? rangeResult.items,
          rangeTruncatedReason: `نظراً لضخامة النطاق (${rangeResult.totalCount.toLocaleString('en-US')} عنصر)، تم تصدير أول ${MAX_FULL_RANGE_EXPORT_ITEMS.toLocaleString('en-US')} عنصر تفصيلي مع كامل توزيع السور الـ ${rangeResult.surahsSpanned.length} دون اقتطاع في الملخص.`,
        };
      }
      const full =
        activeRange.scope === 'surah' && activeRange.surahNumber
          ? index.getRangeInSurah(
              activeRange.surahNumber,
              activeRange.type,
              activeRange.start,
              activeRange.end,
              1,
              rangeResult.totalCount
            )
          : index.getRange(
              activeRange.type,
              activeRange.start,
              activeRange.end,
              1,
              rangeResult.totalCount
            );
      return { fullRangeItems: full?.items ?? rangeResult.items, rangeTruncatedReason: null };
    };

    const buildForScope = (scope: 'all' | 'filtered') => {
      const { fullRangeItems, rangeTruncatedReason } = resolveFullRange();
      return buildQuranicPositionExportPayload({
        mode,
        searchScope,
        scope,
        selectedSurahNumber,
        selectedSurahName,
        mushaf: mushafMeta,
        statisticalStandard: standardMeta,
        indexTotals,
        surahBounds: index.surahBounds,
        surahVersesList,
        filteredSurahVerses,
        surahVerseFilter,
        charResult,
        wordResult,
        wordSearchResult: wordSearchResult
          ? {
              query: wordSearchResult.query,
              matchType: wordSearchResult.matchType,
              searchMode: unifiedSearch.searchMode,
              totalOccurrences: wordSearchResult.totalOccurrences,
              uniquePositionsCount: wordSearchResult.uniquePositionsCount,
              uniqueAyahsCount: wordSearchResult.uniqueAyahsCount,
              items: wordSearchResult.items,
              allScopeItemsCount: wordSearchResult.allScopeItems.length,
              termResults: wordSearchResult.termResults,
              excludedTermIndices: excludedPositionTermIndices,
              focusedTermIndex: focusedPositionTermIndex,
            }
          : null,
        verseResult,
        rangeResult,
        fullRangeItems,
        rangeTruncatedReason,
      });
    };

    const activeCount =
      mode === 'word-text' && wordSearchResult
        ? wordSearchResult.items.length
        : mode === 'range' && rangeResult
        ? rangeResult.totalCount
        : mode === 'char' && charResult
        ? 1
        : mode === 'word' && wordResult
        ? 1
        : mode === 'verse' && verseResult
        ? 1
        : searchScope === 'surah'
        ? filteredSurahVerses.length
        : index.surahBounds.length;

    const totalAvail =
      mode === 'word-text' && wordSearchResult
        ? wordSearchResult.allScopeItems.length
        : searchScope === 'surah'
        ? surahVersesList.length
        : index.surahBounds.length;

    const scopes: ExportScopeOption[] = [
      {
        scope: 'all',
        label:
          searchScope === 'surah'
            ? `النتائج النشطة + آيات ${formatSurahName(selectedSurahName)}`
            : 'النتائج النشطة كاملة + حدود السور الـ 114',
        count: activeCount,
        totalAvailableCount: Math.max(activeCount, totalAvail),
        description: 'يشمل جميع النتائج المطابقة دون اقتطاع الصفحات مع حفظ النص القرآني حرفياً.',
        buildPayload: () => buildForScope('all'),
      },
    ];

    const hasFilteredView =
      (mode === 'word-text' &&
        Boolean(
          wordSearchResult &&
            (excludedPositionTermIndices.length > 0 || focusedPositionTermIndex !== null)
        )) ||
      (searchScope === 'surah' && surahVerseFilter.trim().length > 0);

    if (hasFilteredView) {
      scopes.unshift({
        scope: 'filtered',
        label: 'النتائج المفلترة الحالية فقط',
        count: mode === 'word-text' && wordSearchResult ? wordSearchResult.items.length : filteredSurahVerses.length,
        totalAvailableCount: Math.max(activeCount, totalAvail),
        description: 'يعكس الفلاتر والاستبعادات والتركيز النشط حالياً دون الجداول المرجعية الكاملة.',
        buildPayload: () => buildForScope('filtered'),
      });
    }

    return scopes;
  }, [
    activeMeta.canonicalName,
    activeMushaf,
    activeProfile,
    activeRange,
    activeSurahBounds?.surahName,
    charResult,
    excludedPositionTermIndices,
    filteredSurahVerses,
    focusedPositionTermIndex,
    index,
    mode,
    rangeResult,
    searchScope,
    selectedSurahNumber,
    surahVerseFilter,
    surahVersesList,
    unifiedSearch.searchMode,
    verseResult,
    wordResult,
    wordSearchResult,
  ]);

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-6 select-text" dir="rtl">
      
      {/* 1. Header Banner & Mushaf Spec Card */}
      <ResearchCard withCorners={true} padding="lg" className="shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
              <span className="w-1.5 h-6 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
              <span className="p-1.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20">
                <Hash className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] tracking-tight">
                فهرس المواضع القرآنية
              </h1>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30">
                Quranic Position Explorer
              </span>
            </div>
            <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] pr-3.5">
              نظام الفهرسة الموضعية المزدوج: استكشاف مواضع الحروف والكلمات والآيات محلياً (داخل السورة) وعاماً (في المصحف كاملًا)
            </p>
          </div>

          {/* Active Mushaf & Statistical Standard Spec Chips */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#2C3835] dark:text-[#D8E1DD]">
              <div className="flex items-center gap-1.5 font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470] animate-pulse" />
                {activeMeta.canonicalName}
              </div>
              <span className="text-[#8C6B37] dark:text-[#C5A16A]">·</span>
              <span>{index.totalVerses.toLocaleString()} آية</span>
              <span className="text-[#8C6B37] dark:text-[#C5A16A]">·</span>
              <span>{index.totalWords.toLocaleString()} كلمة</span>
              <span className="text-[#8C6B37] dark:text-[#C5A16A]">·</span>
              <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">{index.totalChars.toLocaleString()} حرفاً</span>
            </div>

            <div className={`flex items-center gap-2 p-2.5 rounded-[6px] border text-xs font-mono ${
              activeProfile.id !== 'preset_baseline_28'
                ? 'bg-[#F7F2E8] dark:bg-[#262118] border-[#B8935F]/40 text-[#8C6B37] dark:text-[#C5A16A]'
                : 'bg-[#F1ECE0] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
            }`}>
              <span className="font-sans-arabic font-bold flex items-center gap-1.5">
                {activeProfile.id !== 'preset_baseline_28' && (
                  <span className="w-2 h-2 rounded-full bg-[#B8935F] dark:bg-[#C5A16A]" />
                )}
                {activeProfile.name}
              </span>
              <span className="text-[10px] px-1 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[#7B8885] dark:text-[#8B9B96]">
                {activeProfile.hash}
              </span>
            </div>

            <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />
          </div>
        </div>
      </ResearchCard>

      {/* 2. SEARCH SCOPE SELECTOR: القرآن كاملًا vs داخل سورة محددة */}
      <ResearchCard padding="md" className="shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          
          {/* Scope Segmented Switch */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] shrink-0">
              نطاق البحث والفهرسة:
            </span>
            <div className="inline-flex p-1 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
              <button
                type="button"
                onClick={() => {
                  setSearchScope('quran');
                  setValidationError(null);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] text-xs font-bold font-sans-arabic transition-all cursor-pointer ${
                  searchScope === 'quran'
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>القرآن كاملًا (الفهرسة العامة)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSearchScope('surah');
                  setValidationError(null);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] text-xs font-bold font-sans-arabic transition-all cursor-pointer ${
                  searchScope === 'surah'
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>داخل سورة محددة (الفهرسة المحلية)</span>
              </button>
            </div>
          </div>

          {/* Surah Dropdown & Quick Boundaries Explorer trigger */}
          {searchScope === 'surah' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold text-[#7B8885] dark:text-[#8B9B96]">السورة:</span>
              <select
                value={selectedSurahNumber}
                onChange={(e) => {
                  const sNum = parseInt(e.target.value, 10);
                  setSelectedSurahNumber(sNum);
                  setValidationError(null);
                  // Reset previous inputs
                  setActiveCharIndex(null);
                  setActiveWordIndex(null);
                  setActiveVerseIndex(null);
                  setActiveRange(null);
                  setCharInput('');
                  setWordInput('');
                  setVerseInput('');
                  setRangeStartInput('');
                  setRangeEndInput('');
                }}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-bold font-sans-arabic cursor-pointer focus:border-[#1A5C5C] dark:focus:border-[#2B7470] focus:outline-none transition-colors"
              >
                {corpus.map((s) => {
                  const b = index.getSurahBounds(s.number);
                  return (
                    <option key={s.number} value={s.number}>
                      {s.number}. {formatSurahName(s.name)} ({s.isMeccan ? 'مكية' : 'مدنية'} · {b?.totalVerses || s.totalAyahs} آية · {b?.totalWords} كلمة · {b?.totalChars} حرفاً)
                    </option>
                  );
                })}
              </select>

              <button
                type="button"
                onClick={() => setIsSurahExplorerOpen(prev => !prev)}
                className={`px-3 py-1.5 rounded-[6px] border text-xs font-bold font-sans-arabic flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSurahExplorerOpen
                    ? 'bg-[#B8935F] dark:bg-[#C5A16A] border-[#A07E4D] dark:border-[#B38F58] text-[#0F1419] shadow-xs'
                    : 'border-[#B8935F]/40 dark:border-[#C5A16A]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] hover:bg-[#B8935F]/20'
                }`}
                title="عرض الحدود الموضعية الشاملة لجميع آيات السورة المختارة"
              >
                <TableProperties className="w-3.5 h-3.5" />
                <span>{isSurahExplorerOpen ? 'إخفاء حدود السورة' : 'مستكشف حدود السورة'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Bounds Cards Banner */}
        <div className="mt-4 pt-4 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
          {searchScope === 'surah' && activeSurahBounds ? (
            /* Surah Local Bounds Summary */
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]" />
                  <span className="font-heading text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {formatSurahName(activeSurahBounds.surahName)}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-bold font-sans-arabic">
                    {activeSurahBounds.isMeccan ? 'مكية' : 'مدنية'}
                  </span>
                  <span className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-mono">
                    السورة #{activeSurahBounds.surahNumber}
                  </span>
                </div>

                <span className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                  النطاق الحسابي المحلي المتاح للبحث داخل هذه السورة
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-[6px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-bold block">الآيات داخل السورة</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      1 — {activeSurahBounds.totalVerses}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                    عاماً: {activeSurahBounds.startVerse}..{activeSurahBounds.endVerse}
                  </span>
                </div>

                <div className="p-3 rounded-[6px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-bold block">الكلمات داخل السورة</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      1 — {activeSurahBounds.totalWords.toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                    عاماً: {activeSurahBounds.startWord.toLocaleString()}..{activeSurahBounds.endWord.toLocaleString()}
                  </span>
                </div>

                <div className="p-3 rounded-[6px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-bold block">الحروف داخل السورة</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      1 — {activeSurahBounds.totalChars.toLocaleString()}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                    عاماً: {activeSurahBounds.startChar.toLocaleString()}..{activeSurahBounds.endChar.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* Whole Quran Global Bounds Summary */
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[4px] bg-[#B8935F]/15 dark:bg-[#C5A16A]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 flex items-center justify-center font-bold text-sm">
                    ح
                  </span>
                  <div>
                    <span className="text-[11px] block font-bold text-[#7B8885] dark:text-[#8B9B96]">إجمالي الحروف (القرآن كاملًا)</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      1 — {index.totalChars.toLocaleString()}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#182321] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F]">
                  {index.totalChars.toLocaleString()} حرفاً
                </span>
              </div>

              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 flex items-center justify-center font-bold text-sm">
                    ك
                  </span>
                  <div>
                    <span className="text-[11px] block font-bold text-[#7B8885] dark:text-[#8B9B96]">إجمالي الكلمات (القرآن كاملًا)</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      1 — {index.totalWords.toLocaleString()}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#182321] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F]">
                  {index.totalWords.toLocaleString()} كلمة
                </span>
              </div>

              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 flex items-center justify-center font-bold text-sm">
                    آ
                  </span>
                  <div>
                    <span className="text-[11px] block font-bold text-[#7B8885] dark:text-[#8B9B96]">إجمالي الآيات (القرآن كاملًا)</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#2C3835] dark:text-[#D8E1DD]">
                      1 — {index.totalVerses.toLocaleString()}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#182321] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F]">
                  {index.totalVerses.toLocaleString()} آية
                </span>
              </div>
            </div>
          )}
        </div>
      </ResearchCard>

      {/* SURAH BOUNDARIES EXPLORER PANEL (المرحلة السادسة) */}
      {searchScope === 'surah' && isSurahExplorerOpen && activeSurahBounds && (
        <ResearchCard padding="md" className="space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-4 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs shrink-0" />
              <TableProperties className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A]" />
              <h3 className="font-bold font-sans-arabic text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                مستكشف الحدود الموضعية لآيات {formatSurahName(activeSurahBounds.surahName)} ({activeSurahBounds.totalVerses} آية)
              </h3>
            </div>

            {/* Filter Verse Input */}
            <div className="w-full sm:w-64 space-y-1">
              <div className="relative">
                <input
                  type="text"
                  value={surahVerseFilter}
                  onChange={(e) => setSurahVerseFilter(e.target.value)}
                  placeholder="تصفية برقم الآية أو نصها..."
                  className="w-full py-1.5 px-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-sans-arabic focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                />
                {surahVerseFilter && (
                  <button
                    type="button"
                    onClick={() => setSurahVerseFilter('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7] cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
              {surahVerseFilterParsed.kind === 'invalid' && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  {surahVerseFilterParsed.error}
                </p>
              )}
            </div>
          </div>

          {/* Verses Boundaries Table */}
          <div className="max-h-80 overflow-y-auto overflow-x-auto rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-[#DED8C9] dark:border-[#33433F] text-[11px] font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] sticky top-0 bg-[#F1ECE0] dark:bg-[#121C1B]">
                <tr>
                  <th className="py-2.5 px-3">الآية بالسورة</th>
                  <th className="py-2.5 px-3">الآية عاماً</th>
                  <th className="py-2.5 px-3">نطاق الكلمات (محلي)</th>
                  <th className="py-2.5 px-3">نطاق الكلمات (عام)</th>
                  <th className="py-2.5 px-3">نطاق الحروف (محلي)</th>
                  <th className="py-2.5 px-3">نطاق الحروف (عام)</th>
                  <th className="py-2.5 px-3 text-center">كلمات / حروف</th>
                  <th className="py-2.5 px-3">نص الآية</th>
                  <th className="py-2.5 px-3 text-center">فحص</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/40 dark:divide-[#33433F]/40 font-mono text-[11px] tabular-nums">
                {filteredSurahVerses.map((v) => (
                  <tr 
                    key={v.verseNumberInSurah}
                    className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10 transition-colors"
                  >
                    <td className="py-2 px-3 font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                      #{v.verseNumberInSurah}
                    </td>
                    <td className="py-2 px-3 text-[#53605E] dark:text-[#B7C1BC]">
                      {v.globalIndex}
                    </td>
                    <td className="py-2 px-3 text-[#1A5C5C] dark:text-[#79A9A0]">
                      {v.startWordInSurah}..{v.endWordInSurah}
                    </td>
                    <td className="py-2 px-3 text-[#7B8885] dark:text-[#8B9B96]">
                      {v.startWord}..{v.endWord}
                    </td>
                    <td className="py-2 px-3 text-[#8C6B37] dark:text-[#C5A16A]">
                      {v.startCharInSurah}..{v.endCharInSurah}
                    </td>
                    <td className="py-2 px-3 text-[#7B8885] dark:text-[#8B9B96]">
                      {v.startChar}..{v.endChar}
                    </td>
                    <td className="py-2 px-3 text-center font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                      {v.wordCount} ك · {v.charCount} ح
                    </td>
                    <td className="py-2 px-3 font-quran text-sm max-w-xs truncate text-[#0F1419] dark:text-[#F4F0E7]">
                      <PositionExplorerFilterVerseText
                        verseText={v.textUthmani}
                        filterQuery={surahVerseFilter}
                        mode={unifiedSearch.searchMode}
                        orthographicRules={unifiedSearch.orthographicRules}
                        mushafRasmRules={unifiedSearch.mushafRasmRules}
                      />
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMode('verse');
                            handleSearchVerse(v.verseNumberInSurah);
                          }}
                          className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-sans-arabic font-bold text-[10px] transition-colors cursor-pointer"
                        >
                          فحص
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGoToReader(v.surahNumber, v.verseNumberInSurah)}
                          title="عرض الآية في قارئ المصحف"
                          className="px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 hover:bg-[#B8935F]/25 text-[#8C6B37] dark:text-[#C5A16A] font-sans-arabic font-bold text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-2.5 h-2.5" />
                          <span>عرض</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ResearchCard>
      )}

      {/* 3. Search Mode Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <button
          onClick={() => { setMode('char'); setValidationError(null); }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-[6px] border text-sm font-bold font-sans-arabic transition-all cursor-pointer ${
            mode === 'char'
              ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470] shadow-xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/50 hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C]'
          }`}
        >
          <span className="font-mono text-xs text-[#B8935F] dark:text-[#C5A16A]">١.</span>
          <span>البحث برقم الحرف</span>
        </button>

        <button
          onClick={() => { setMode('word'); setValidationError(null); }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-[6px] border text-sm font-bold font-sans-arabic transition-all cursor-pointer ${
            mode === 'word'
              ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470] shadow-xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/50 hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C]'
          }`}
        >
          <span className="font-mono text-xs text-[#B8935F] dark:text-[#C5A16A]">٢.</span>
          <span>البحث برقم الكلمة</span>
        </button>

        <button
          onClick={() => { setMode('word-text'); setValidationError(null); }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-[6px] border text-sm font-bold font-sans-arabic transition-all cursor-pointer ${
            mode === 'word-text'
              ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470] shadow-xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/50 hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C]'
          }`}
        >
          <span className="font-mono text-xs text-[#B8935F] dark:text-[#C5A16A]">٣.</span>
          <span>البحث عن كلمة قرآنية</span>
        </button>

        <button
          onClick={() => { setMode('verse'); setValidationError(null); }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-[6px] border text-sm font-bold font-sans-arabic transition-all cursor-pointer ${
            mode === 'verse'
              ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470] shadow-xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/50 hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C]'
          }`}
        >
          <span className="font-mono text-xs text-[#B8935F] dark:text-[#C5A16A]">٤.</span>
          <span>البحث برقم الآية</span>
        </button>

        <button
          onClick={() => { setMode('range'); setValidationError(null); }}
          className={`col-span-2 sm:col-span-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-[6px] border text-sm font-bold font-sans-arabic transition-all cursor-pointer ${
            mode === 'range'
              ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470] shadow-xs'
              : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/50 hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C]'
          }`}
        >
          <span className="font-mono text-xs text-[#B8935F] dark:text-[#C5A16A]">٥.</span>
          <span>استكشاف النطاقات</span>
        </button>
      </div>

      {/* 4. Search Bar & Controls */}
      <ResearchCard padding="md" className="shadow-xs">
        
        {/* Mode 1: Character Search Input */}
        {mode === 'char' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  value={charInput}
                  onChange={(e) => setCharInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSearchChar(); }}
                  placeholder={
                    searchScope === 'surah' && activeSurahBounds
                      ? `رقم الحرف داخل ${formatSurahName(activeSurahBounds.surahName)} (1 — ${activeSurahBounds.totalChars.toLocaleString()})...`
                      : `رقم الحرف في القرآن كاملًا (1 — ${index.totalChars.toLocaleString()})...`
                  }
                  className="w-full px-3.5 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                  dir="rtl"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSearchChar()}
                  className="flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] dark:bg-[#2B7470] dark:hover:bg-[#358A85] font-bold font-sans-arabic text-sm flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>انتقال إلى الحرف</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    disabled={activeCharIndex === null || activeCharIndex <= (searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.startChar : 1)}
                    title="الحرف السابق"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    disabled={activeCharIndex === null || activeCharIndex >= (searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.endChar : index.totalChars)}
                    title="الحرف التالي"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Hint & quick examples */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7B8885] dark:text-[#8B9B96] pt-1">
              <span>
                {searchScope === 'surah' && activeSurahBounds
                  ? `النطاق المحلي المسموح: 1 إلى ${activeSurahBounds.totalChars.toLocaleString()} حرفاً (المقابل العام: ${activeSurahBounds.startChar.toLocaleString()}..${activeSurahBounds.endChar.toLocaleString()})`
                  : `النطاق العام: 1 إلى ${index.totalChars.toLocaleString()} حرفاً`}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-sans-arabic">أمثلة سريعة:</span>
                {charQuickExamples.map((num) => (
                  <button
                    key={`char-ex-${num}`}
                    type="button"
                    onClick={() => {
                      setCharInput(num.toString());
                      handleSearchChar(num);
                    }}
                    className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] font-mono text-[11px] text-[#53605E] dark:text-[#B7C1BC] transition-colors cursor-pointer"
                  >
                    #{num.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mode 2: Word Search Input */}
        {mode === 'word' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  value={wordInput}
                  onChange={(e) => setWordInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSearchWord(); }}
                  placeholder={
                    searchScope === 'surah' && activeSurahBounds
                      ? `رقم الكلمة داخل ${formatSurahName(activeSurahBounds.surahName)} (1 — ${activeSurahBounds.totalWords.toLocaleString()})...`
                      : `رقم الكلمة في القرآن كاملًا (1 — ${index.totalWords.toLocaleString()})...`
                  }
                  className="w-full px-3.5 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                  dir="rtl"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSearchWord()}
                  className="flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] dark:bg-[#2B7470] dark:hover:bg-[#358A85] font-bold font-sans-arabic text-sm flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>انتقال إلى الكلمة</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    disabled={activeWordIndex === null || activeWordIndex <= (searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.startWord : 1)}
                    title="الكلمة السابقة"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    disabled={activeWordIndex === null || activeWordIndex >= (searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.endWord : index.totalWords)}
                    title="الكلمة التالية"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Hint & quick examples */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7B8885] dark:text-[#8B9B96] pt-1">
              <span>
                {searchScope === 'surah' && activeSurahBounds
                  ? `النطاق المحلي المسموح: 1 إلى ${activeSurahBounds.totalWords.toLocaleString()} كلمة (المقابل العام: ${activeSurahBounds.startWord.toLocaleString()}..${activeSurahBounds.endWord.toLocaleString()})`
                  : `النطاق العام: 1 إلى ${index.totalWords.toLocaleString()} كلمة`}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-sans-arabic">أمثلة سريعة:</span>
                {wordQuickExamples.map((num) => (
                  <button
                    key={`word-ex-${num}`}
                    type="button"
                    onClick={() => {
                      setWordInput(num.toString());
                      handleSearchWord(num);
                    }}
                    className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] font-mono text-[11px] text-[#53605E] dark:text-[#B7C1BC] transition-colors cursor-pointer"
                  >
                    #{num.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mode 3: Word Text Search Input */}
        {mode === 'word-text' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  value={wordTextInput}
                  onChange={(e) => setWordTextInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSearchWordText(); }}
                  placeholder={
                    searchScope === 'surah' && activeSurahBounds
                      ? `ابحث داخل ${formatSurahName(activeSurahBounds.surahName)} (كلمة، عبارة، أو ك1 / ك2)...`
                      : "ابحث بكلمة أو عبارة متتابعة أو كلمات مستقلة بـ ( / ) مثل: محمد / عيسى / موسى"
                  }
                  className="w-full px-3.5 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-sans-arabic focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                  dir="rtl"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSearchWordText()}
                  className="flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] dark:bg-[#2B7470] dark:hover:bg-[#358A85] font-bold font-sans-arabic text-sm flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>تنفيذ البحث</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    disabled={!wordSearchResult || wordSearchResult.totalOccurrences === 0 || selectedOccurrenceIndex <= 0}
                    title="الموضع السابق للكلمة"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    disabled={!wordSearchResult || wordSearchResult.totalOccurrences === 0 || selectedOccurrenceIndex >= wordSearchResult.totalOccurrences - 1}
                    title="الموضع التالي للكلمة"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Unified Two-Mode Search Control & Advanced Orthographic Rules Panel */}
            <div className="pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 space-y-2.5">
              <SearchModeControl
                mode={unifiedSearch.searchMode}
                onModeChange={unifiedSearch.setSearchMode}
                rules={unifiedSearch.orthographicRules}
                presets={unifiedSearch.presets}
                activePresetId={unifiedSearch.activePresetId}
                isCustomModified={unifiedSearch.isCustomModified}
                isSettingsOpen={unifiedSearch.isSettingsOpen}
                onToggleSettings={() => unifiedSearch.setIsSettingsOpen(prev => !prev)}
                onUpdateRule={unifiedSearch.updateRule}
                onApplyPreset={unifiedSearch.applyPreset}
                onSavePreset={unifiedSearch.savePreset}
                onDeletePreset={unifiedSearch.deletePreset}
                onResetDefaults={unifiedSearch.resetDefaultRules}
                mushafRasmRules={unifiedSearch.mushafRasmRules}
                isRasmCustomModified={unifiedSearch.isRasmCustomModified}
                isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
                onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen(prev => !prev)}
                onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
                onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
                onInsertRasmChar={(ch) => setWordTextInput(prev => prev + ch)}
              />

              {/* Quick suggestion chips */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                <span className="font-sans-arabic">أمثلة:</span>
                {['الرحمن', 'الحمد لله رب العالمين', 'محمد / عيسى / موسى', 'مالك', 'إبراهيم'].map((exampleWord) => (
                  <button
                    key={exampleWord}
                    type="button"
                    onClick={() => {
                      setWordTextInput(exampleWord);
                      handleSearchWordText(exampleWord);
                    }}
                    className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] font-sans-arabic transition-colors cursor-pointer"
                  >
                    {exampleWord}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mode 4: Verse Search Input */}
        {mode === 'verse' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1">
                <input
                  type="text"
                  value={verseInput}
                  onChange={(e) => setVerseInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSearchVerse(); }}
                  placeholder={
                    searchScope === 'surah' && activeSurahBounds
                      ? `رقم الآية داخل ${formatSurahName(activeSurahBounds.surahName)} (1 — ${activeSurahBounds.totalVerses})...`
                      : `رقم الآية في القرآن كاملًا (1 — ${index.totalVerses.toLocaleString()})...`
                  }
                  className="w-full px-3.5 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                  dir="rtl"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSearchVerse()}
                  className="flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] dark:bg-[#2B7470] dark:hover:bg-[#358A85] font-bold font-sans-arabic text-sm flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>انتقال إلى الآية</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    disabled={activeVerseIndex === null || activeVerseIndex <= (searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.startVerse : 1)}
                    title="الآية السابقة"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    disabled={activeVerseIndex === null || activeVerseIndex >= (searchScope === 'surah' && activeSurahBounds ? activeSurahBounds.endVerse : index.totalVerses)}
                    title="الآية التالية"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Hint & quick examples */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7B8885] dark:text-[#8B9B96] pt-1">
              <span>
                {searchScope === 'surah' && activeSurahBounds
                  ? `النطاق المحلي: 1 إلى ${activeSurahBounds.totalVerses} آية (المقابل العام: ${activeSurahBounds.startVerse}..${activeSurahBounds.endVerse})`
                  : `النطاق العام: 1 إلى ${index.totalVerses.toLocaleString()} آية`}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-sans-arabic">أمثلة:</span>
                {verseQuickExamples.map((num) => (
                  <button
                    key={`verse-ex-${num}`}
                    type="button"
                    onClick={() => {
                      setVerseInput(num.toString());
                      handleSearchVerse(num);
                    }}
                    className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] font-mono text-[11px] text-[#53605E] dark:text-[#B7C1BC] transition-colors cursor-pointer"
                  >
                    #{num}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mode 5: Range Search Inputs */}
        {mode === 'range' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">نوع النطاق:</span>
              <div className="inline-flex p-1 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
                {(['char', 'word', 'verse'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setRangeType(t);
                    }}
                    className={`px-3 py-1 rounded-[4px] font-sans-arabic text-xs font-bold transition-all cursor-pointer ${
                      rangeType === t
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    {t === 'char' ? 'نطاق حروف' : t === 'word' ? 'نطاق كلمات' : 'نطاق آيات'}
                  </button>
                ))}
              </div>

              <span className="text-xs text-[#7B8885] dark:text-[#8B9B96] mr-auto font-mono">
                {searchScope === 'surah' && activeSurahBounds
                  ? `داخل ${formatSurahName(activeSurahBounds.surahName)}: الأقصى ${
                      rangeType === 'verse' 
                        ? activeSurahBounds.totalVerses 
                        : rangeType === 'word' 
                          ? activeSurahBounds.totalWords.toLocaleString() 
                          : activeSurahBounds.totalChars.toLocaleString()
                    }`
                  : `الحد الأقصى في المصحف: ${
                      rangeType === 'verse' 
                        ? index.totalVerses.toLocaleString() 
                        : rangeType === 'word' 
                          ? index.totalWords.toLocaleString() 
                          : index.totalChars.toLocaleString()
                    }`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mb-1">
                  بداية النطاق ({searchScope === 'surah' ? 'محلياً بالسورة' : 'عاماً بالمصحف'}):
                </label>
                <input
                  type="text"
                  value={rangeStartInput}
                  onChange={(e) => setRangeStartInput(e.target.value)}
                  placeholder="رقم البداية..."
                  className="w-full px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                  dir="rtl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mb-1">
                  نهاية النطاق ({searchScope === 'surah' ? 'محلياً بالسورة' : 'عاماً بالمصحف'}):
                </label>
                <input
                  type="text"
                  value={rangeEndInput}
                  onChange={(e) => setRangeEndInput(e.target.value)}
                  placeholder="رقم النهاية..."
                  className="w-full px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-sm font-mono tabular-nums focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] transition-colors"
                  dir="rtl"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => handleSearchRange()}
                  className="w-full py-2.5 px-4 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] dark:bg-[#2B7470] dark:hover:bg-[#358A85] font-bold font-sans-arabic text-sm flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>استكشاف النطاق الموضعي</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Validation Error Banner */}
        {validationError && (
          <div className="mt-3 p-3 rounded-[6px] bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 font-sans-arabic">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Copied Toast */}
        {copiedToast && (
          <div className="mt-3 p-2.5 rounded-[6px] bg-[#1A5C5C]/10 border border-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] text-xs flex items-center gap-2 font-bold font-sans-arabic animate-in fade-in">
            <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <span>تم نسخ {copiedToast} بنجاح إلى الحافظة</span>
          </div>
        )}
      </ResearchCard>

      {/* 5. RESULTS PRESENTATION */}

      {/* MODE 1: CHARACTER RESULT WITH DUAL LOCAL & GLOBAL COORDINATES */}
      {mode === 'char' && charResult && (
        <div className="space-y-5 animate-in fade-in duration-200">
          
          {/* Top Metric Cards Grid with DUAL COORDINATES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            
            {/* 1. Target Letter Identity & Provenance */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="flex items-center justify-between text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">
                <span>الوحدة الإحصائية والرمز المكتوب</span>
                {charResult.isDecomposedUnit && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-mono text-[10px]">
                    تفكيك 1←{charResult.totalUnitsFromGrapheme || 2}
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold font-quran text-[#1A5C5C] dark:text-[#79A9A0]">
                    {charResult.canonicalLetter}
                  </span>
                  <span className="text-xs font-mono text-[#7B8885] dark:text-[#8B9B96]">
                    (أصل الرسم: <span className="font-quran text-base text-[#8C6B37] dark:text-[#C5A16A] font-bold">{charResult.grapheme}</span>)
                  </span>
                </div>
                <span className="text-sm font-bold font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                  ({charResult.letterName})
                </span>
              </div>
              <div className="mt-2 text-xs font-mono text-[#53605E] dark:text-[#B7C1BC]">
                الوحدة الإحصائية <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{charResult.indexInWord}</strong> من {charResult.totalLettersInWord} في كلمة «{charResult.word.token}»
              </div>
            </ResearchCard>

            {/* 2. LOCAL Surah Position (الموضع المحلي داخل السورة) */}
            <ResearchCard padding="md" className="shadow-xs border-[#B8935F]/40 dark:border-[#C5A16A]/40 bg-[#FAF8F2] dark:bg-[#1C2826] relative overflow-hidden">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1 font-sans-arabic">
                <span>الموضع داخل السورة (محلي)</span>
                <span className="px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] text-[10px]">فهرسة محلية</span>
              </div>
              <div className="text-3xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                #{charResult.localCharIndex.toLocaleString()}
              </div>
              <div className="mt-2 text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                في {formatSurahName(charResult.verse.surahName)} (الوحدة #{charResult.charIndexInVerse} بالآية)
              </div>
            </ResearchCard>

            {/* 3. GLOBAL Position (الموضع العام في القرآن كاملًا) */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#7B8885] dark:text-[#8B9B96] mb-1 font-sans-arabic">
                <span>رقم الوحدة الإحصائية العام</span>
                <span className="px-1.5 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] font-mono text-[10px] text-[#53605E] dark:text-[#B7C1BC]">المصحف كاملًا</span>
              </div>
              <div className="text-3xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                #{charResult.globalCharIndex.toLocaleString()}
              </div>
              <div className="mt-2 text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                من إجمالي {index.totalChars.toLocaleString()} وحدة ({((charResult.globalCharIndex / index.totalChars) * 100).toFixed(2)}%)
              </div>
            </ResearchCard>

            {/* 4. Enclosing Surah & Verse */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">السورة والآية الحاضنة</div>
              <div className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                {formatSurahName(charResult.verse.surahName)} (#{charResult.verse.surahNumber})
              </div>
              <div className="mt-2 text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                الآية <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{charResult.verse.verseNumberInSurah}</strong> (العامة: {charResult.verse.globalIndex.toLocaleString()})
              </div>
            </ResearchCard>
          </div>

          {/* Multi-unit decomposition provenance explanation banner */}
          {charResult.isDecomposedUnit && (
            <div className="p-3.5 rounded-[6px] bg-[#F7F2E8] dark:bg-[#262118] border border-[#B8935F]/40 text-[#8C6B37] dark:text-[#C5A16A] text-xs flex items-start gap-2.5 font-sans-arabic">
              <Sparkles className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A] shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold mb-0.5">توضيح منهجي للتفكيك متعدد الوحدات (1←N):</strong>
                <span>
                  هذا الموضع يمثل وحدة إحصائية فرعية (رقم {(charResult.unitIndexInChar ?? 0) + 1} من {charResult.totalUnitsFromGrapheme ?? 2}) ناتجة عن تفكيك الرمز المكتوب الواحد «{charResult.grapheme}» وفق قواعد المعيار النشط ({activeProfile.name}). 
                  كلا الوحدتين الإحصائيتين ترجعان لنفس الحرف المكتوب في النص القرآني الأصلي دون توليد حروف مكتوبة وهمية.
                </span>
              </div>
            </div>
          )}

          {/* Full Verse Context Card with letter highlighted */}
          <ResearchCard padding="md" className="shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
                <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <span className="font-bold font-sans-arabic text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  سياق الآية الكريمة (الحرف المستهدف مُميَّز باللون)
                </span>
                <span className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
                  ({formatSurahName(charResult.verse.surahName)}: {charResult.verse.verseNumberInSurah})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(
                    `${charResult.verse.textUthmani} [${formatSurahName(charResult.verse.surahName)}: ${charResult.verse.verseNumberInSurah}] - الحرف: ${charResult.grapheme} (محلياً: #${charResult.localCharIndex}، عاماً: #${charResult.globalCharIndex.toLocaleString()})`,
                    'نص الآية وإحداثيات الحرف'
                  )}
                  className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ الإحداثيات</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGoToReader(charResult.verse.surahNumber, charResult.verse.verseNumberInSurah)}
                  className="px-2.5 py-1 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 text-xs font-bold font-sans-arabic flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>عرض في المصحف</span>
                </button>
              </div>
            </div>

            {/* Quran Text with targeted word & letter visual highlight */}
            <div 
              className="p-5 sm:p-7 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-center font-quran text-2xl leading-[2.6] sm:leading-[3.0] select-text text-[#0F1419] dark:text-[#F4F0E7]"
              dir="rtl"
            >
              <span className="opacity-60 select-none">« </span>
              {charResult.verse.words.map((w, idx) => {
                const isTargetWord = w.globalIndex === charResult.word.globalIndex;
                if (isTargetWord) {
                  return (
                    <span 
                      key={idx}
                      className="inline-block px-2.5 py-0.5 mx-1 rounded-[6px] bg-[#F7F2E8] dark:bg-[#262118] border border-[#B8935F]/60 text-[#8C6B37] dark:text-[#C5A16A] shadow-xs font-bold transition-all"
                    >
                      {/* Highlighted target letter within word */}
                      {w.letters.map((letUnit, lIdx) => {
                        const isTargetLetter = letUnit.indexInWord === charResult.indexInWord;
                        if (isTargetLetter) {
                          return (
                            <span 
                              key={lIdx}
                              className="bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] px-1.5 py-0.5 rounded-[3px] shadow-xs font-bold mx-0.5 inline-block"
                            >
                              {letUnit.grapheme}
                            </span>
                          );
                        }
                        return <span key={lIdx}>{letUnit.grapheme}</span>;
                      })}
                    </span>
                  );
                }
                return (
                  <span 
                    key={idx}
                    onClick={() => {
                      setMode('word');
                      if (searchScope === 'surah') {
                        handleSearchWord(w.indexInSurah);
                      } else {
                        handleSearchWord(w.globalIndex);
                      }
                    }}
                    title={`انقر لفحص الكلمة (محلياً: #${w.indexInSurah}، عاماً: #${w.globalIndex})`}
                    className="cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] transition-colors"
                  >
                    {' '}{w.token}
                  </span>
                );
              })}
              <span className="opacity-60 select-none"> » </span>
              <span className="text-[#8C6B37] dark:text-[#C5A16A] font-mono text-base mr-2 select-none">
                ۝ {charResult.verse.verseNumberInSurah}
              </span>
            </div>
          </ResearchCard>
        </div>
      )}

      {/* UNIFIED WORD DETAIL CARD RENDERER WITH DUAL COORDINATES */}
      {(() => {
        const renderUnifiedWordCard = (
          wRes: WordPositionResult,
          options?: {
            titlePrefix?: string;
            occurrenceBadge?: React.ReactNode;
            matchedWordIndices?: number[];
            matchedSlice?: string;
            matchedTerm?: string;
            highlightSpans?: HighlightSpanInput[];
          }
        ) => {
          const highlightedIndicesSet = new Set(
            options?.matchedWordIndices && options.matchedWordIndices.length > 0
              ? options.matchedWordIndices
              : [wRes.word.indexInVerse]
          );
          const exactSpans = options?.highlightSpans && options.highlightSpans.length > 0
            ? options.highlightSpans
            : null;
          return (
            <div className="space-y-5 animate-in fade-in duration-200">
              
              {/* Top Metric Cards Grid with DUAL COORDINATES */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                
                {/* 1. Target Word Card */}
                <ResearchCard padding="md" className="shadow-xs">
                  <div className="flex items-center justify-between text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">
                    <span>{options?.titlePrefix || 'الكلمة المستهدفة'}</span>
                    {options?.occurrenceBadge}
                  </div>
                  <div className="flex items-baseline justify-between gap-2 flex-wrap">
                    <span className="text-2xl font-bold font-quran text-[#1A5C5C] dark:text-[#79A9A0]">
                      {options?.matchedSlice || wRes.word.token}
                    </span>
                    <span className="text-xs font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] bg-[#F1ECE0] dark:bg-[#121C1B] px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F]" title="الكلمة بعد التطبيع الإملائي المعتمد">
                      {options?.matchedTerm ? `الاستعلام: ${options.matchedTerm}` : `تطبيع: ${wRes.word.normalizedText || wRes.word.canonicalText}`}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    الكلمة <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{wRes.word.indexInVerse}</strong> من {wRes.word.totalWordsInVerse} في الآية
                  </div>
                </ResearchCard>

                {/* 2. LOCAL Surah Position (الموضع المحلي داخل السورة) */}
                <ResearchCard padding="md" className="shadow-xs border-[#B8935F]/40 dark:border-[#C5A16A]/40 bg-[#FAF8F2] dark:bg-[#1C2826] relative overflow-hidden">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1 font-sans-arabic">
                    <span>الموضع داخل السورة (محلي)</span>
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] text-[10px]">فهرسة محلية</span>
                  </div>
                  <div className="text-3xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    #{wRes.localWordIndex.toLocaleString()}
                  </div>
                  <div className="mt-2 text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                    في {formatSurahName(wRes.verse.surahName)} (الحروف: {wRes.word.startCharInSurah}..{wRes.word.endCharInSurah})
                  </div>
                </ResearchCard>

                {/* 3. GLOBAL Position (الموضع القرآني العام) */}
                <ResearchCard padding="md" className="shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#7B8885] dark:text-[#8B9B96] mb-1 font-sans-arabic">
                    <span>الموضع القرآني العام</span>
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] font-mono text-[10px] text-[#53605E] dark:text-[#B7C1BC]">مصحف كامل</span>
                  </div>
                  <div className="text-3xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                    #{wRes.globalWordIndex.toLocaleString()}
                  </div>
                  <div className="mt-2 text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                    من {index.totalWords.toLocaleString()} كلمة (الحروف: {wRes.word.startChar.toLocaleString()}..{wRes.word.endChar.toLocaleString()})
                  </div>
                </ResearchCard>

                {/* 4. Surah & Ayah */}
                <ResearchCard padding="md" className="shadow-xs">
                  <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">السورة والآية الحاضنة</div>
                  <div className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    {formatSurahName(wRes.verse.surahName)} ({wRes.verse.surahNumber})
                  </div>
                  <div className="mt-2 text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    الآية <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{wRes.verse.verseNumberInSurah}</strong> (العامة: {wRes.verse.globalIndex.toLocaleString()})
                  </div>
                </ResearchCard>
              </div>

              {/* Word Decomposition Grid Card: Shows BOTH local and global letter numbers */}
              <ResearchCard padding="md" className="shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-4 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs shrink-0" />
                    <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                      تفكيك بنية الكلمة وإحداثيات حروفها (محلياً وعاماً): <span className="font-quran text-lg text-[#1A5C5C] dark:text-[#79A9A0] mr-1">[{wRes.word.token}]</span>
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                    {wRes.word.charCount} أحرف (انقر على أي حرف لفتحه برقم موضعه)
                  </span>
                </div>

                {/* Letters Blocks with DUAL indices */}
                <div className="flex flex-wrap items-center gap-2">
                  {wRes.word.letters.map((letter) => (
                    <div
                      key={letter.indexInWord}
                      onClick={() => {
                        setMode('char');
                        if (searchScope === 'surah') {
                          handleSearchChar(letter.charIndexInSurah);
                        } else {
                          handleSearchChar(letter.globalCharIndex);
                        }
                      }}
                      className="cursor-pointer flex flex-col items-center justify-center min-w-[72px] sm:min-w-[84px] p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] hover:scale-105 transition-all shadow-2xs"
                      title={`الحرف: ${letter.letterName} | محلياً بالسورة: #${letter.charIndexInSurah} | عاماً: #${letter.globalCharIndex}`}
                    >
                      <span className="text-2xl font-bold font-quran text-[#1A5C5C] dark:text-[#79A9A0]">{letter.grapheme}</span>
                      <span className="text-[10px] mt-0.5 font-sans-arabic font-bold text-[#7B8885] dark:text-[#8B9B96]">
                        {letter.letterName}
                      </span>
                      <div className="w-full mt-1.5 pt-1.5 border-t border-[#DED8C9]/40 dark:border-[#33433F]/40 flex flex-col gap-0.5 text-[9px] font-mono tabular-nums">
                        <span className="px-1 rounded bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                          سورة: #{letter.charIndexInSurah}
                        </span>
                        <span className="px-1 rounded bg-[#F1ECE0] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]">
                          عام: #{letter.globalCharIndex}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </ResearchCard>

              {/* Direct Context Snippet Card */}
              <ResearchCard padding="md" className="shadow-xs">
                <div className="text-xs font-bold font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mb-2">
                  السياق المباشر (الكلمات السابقة واللاحقة داخل الآية):
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 font-quran text-xl py-2" dir="rtl">
                  {exactSpans ? (
                    (() => {
                      const rawVerse = wRes.verse.textUthmani;
                      const wsTokens = mapWhitespaceTokens(rawVerse);
                      const firstSpan = exactSpans[0];
                      const lastSpan = exactSpans[exactSpans.length - 1];
                      const firstTokIdx = wsTokens.findIndex(
                        t => t.startOffset < lastSpan.rawEnd && t.endOffset > firstSpan.rawStart
                      );
                      let lastTokIdx = firstTokIdx;
                      if (firstTokIdx !== -1) {
                        for (let i = firstTokIdx; i < wsTokens.length; i++) {
                          if (wsTokens[i].startOffset < lastSpan.rawEnd && wsTokens[i].endOffset > firstSpan.rawStart) {
                            lastTokIdx = i;
                          }
                        }
                      }
                      const targetStart = firstTokIdx !== -1 ? wsTokens[firstTokIdx].startOffset : firstSpan.rawStart;
                      const targetEnd = firstTokIdx !== -1 ? wsTokens[lastTokIdx].endOffset : lastSpan.rawEnd;
                      const targetSlice = rawVerse.slice(targetStart, targetEnd);
                      const relSpans: HighlightSpanInput[] = exactSpans.map(sp => ({
                        rawStart: sp.rawStart - targetStart,
                        rawEnd: sp.rawEnd - targetStart,
                        term: sp.term,
                        termIndex: sp.termIndex,
                      }));
                      const beforeSlice = firstTokIdx > 0
                        ? wsTokens.slice(Math.max(0, firstTokIdx - 3), firstTokIdx).map(t => t.text).join(' ')
                        : '';
                      const afterSlice = firstTokIdx !== -1 && lastTokIdx < wsTokens.length - 1
                        ? wsTokens.slice(lastTokIdx + 1, Math.min(wsTokens.length, lastTokIdx + 4)).map(t => t.text).join(' ')
                        : '';
                      return (
                        <>
                          {beforeSlice && (
                            <span className="opacity-60 text-sm">{firstTokIdx > 3 ? '... ' : ''}{beforeSlice}</span>
                          )}
                          <span className="px-2 py-0.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]">
                            <HighlightedQuranText text={targetSlice} spans={relSpans} />
                          </span>
                          {afterSlice && (
                            <span className="opacity-60 text-sm">{afterSlice}{lastTokIdx + 4 < wsTokens.length ? ' ...' : ''}</span>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <>
                      {wRes.precedingWords.length > 0 && (
                        <span className="opacity-60 text-sm">... {wRes.precedingWords.join(' ')}</span>
                      )}
                      <span className="px-3.5 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold shadow-xs">
                        {wRes.word.token}
                      </span>
                      {wRes.succeedingWords.length > 0 && (
                        <span className="opacity-60 text-sm">{wRes.succeedingWords.join(' ')} ...</span>
                      )}
                    </>
                  )}
                </div>
              </ResearchCard>

              {/* Enclosing Verse Card */}
              <ResearchCard padding="md" className="shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
                    <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                    <span className="font-bold font-sans-arabic text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      نص الآية الكريمة كاملة
                    </span>
                    <span className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
                      ({formatSurahName(wRes.verse.surahName)}: {wRes.verse.verseNumberInSurah})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(
                        `${wRes.verse.textUthmani} [${formatSurahName(wRes.verse.surahName)}: ${wRes.verse.verseNumberInSurah}] - الكلمة: ${wRes.word.token} (محلياً بالسورة: #${wRes.localWordIndex}، عاماً: #${wRes.globalWordIndex.toLocaleString()})`,
                        'نص الآية والكلمة'
                      )}
                      className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ الإحداثيات</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleGoToReader(wRes.verse.surahNumber, wRes.verse.verseNumberInSurah)}
                      className="px-2.5 py-1 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 text-xs font-bold font-sans-arabic flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>عرض في المصحف</span>
                    </button>
                  </div>
                </div>

                <div 
                  className="p-5 sm:p-7 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-center font-quran text-2xl leading-[2.6] sm:leading-[3.0] select-text text-[#0F1419] dark:text-[#F4F0E7]"
                  dir="rtl"
                >
                  <span className="opacity-60 select-none">« </span>
                  {exactSpans ? (
                    <HighlightedQuranText text={wRes.verse.textUthmani} spans={exactSpans} />
                  ) : (
                    wRes.verse.words.map((w, idx) => {
                      const isTarget = highlightedIndicesSet.has(w.indexInVerse);
                      return (
                        <span 
                          key={idx}
                          className={`inline-block mx-0.5 px-1.5 py-0.5 rounded-[4px] transition-colors ${
                            isTarget 
                              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold shadow-xs' 
                              : 'hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] cursor-pointer'
                          }`}
                          onClick={() => {
                            if (!isTarget) {
                              setMode('word');
                              if (searchScope === 'surah') {
                                handleSearchWord(w.indexInSurah);
                              } else {
                                handleSearchWord(w.globalIndex);
                              }
                            }
                          }}
                          title={`الكلمة: #${w.indexInSurah} بالسورة · #${w.globalIndex} عاماً`}
                        >
                          {w.token}
                        </span>
                      );
                    })
                  )}
                  <span className="opacity-60 select-none"> » </span>
                  <span className="text-[#8C6B37] dark:text-[#C5A16A] font-mono text-base mr-2 select-none">
                    ۝ {wRes.verse.verseNumberInSurah}
                  </span>
                </div>
              </ResearchCard>
            </div>
          );
        };

        if (mode === 'word' && wordResult) {
          return renderUnifiedWordCard(wordResult);
        }

        if (mode === 'word-text') {
          if (!committedWordTextQuery) {
            return (
              <ResearchCard padding="lg" className="text-center shadow-xs">
                <div className="w-12 h-12 mx-auto mb-3 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 flex items-center justify-center">
                  <Search className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] mb-1">
                  البحث النصي المباشر عن الكلمات القرآنية
                </h3>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic max-w-lg mx-auto">
                  اكتب أي كلمة قرآنية في شريط البحث أعلاه لمعرفة إجمالي عدد مواضع ورودها واستعراض بطاقة خصائص كل موضع محلياً وعاماً.
                </p>
              </ResearchCard>
            );
          }

          if (!wordSearchResult || wordSearchResult.allScopeItems.length === 0) {
            return (
              <ResearchCard padding="lg" className="text-center shadow-xs">
                <div className="w-12 h-12 mx-auto mb-3 rounded-[6px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] mb-1">
                  لم يتم العثور على أي موضع لـ «{committedWordTextQuery}» {searchScope === 'surah' && activeSurahBounds ? `في ${formatSurahName(activeSurahBounds.surahName)}` : `في ${activeMeta.name}`}
                </h3>
                {searchScope === 'surah' && (
                  <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic mt-1">
                    يمكنك التبديل إلى وضع «القرآن كاملًا» للبحث عنها عبر سور المصحف كافة.
                  </p>
                )}
              </ResearchCard>
            );
          }

          return (
            <div className="space-y-6">
              {/* Results Summary Bar */}
              <ResearchCard padding="sm" className="space-y-3 shadow-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="text-xs font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">نتائج البحث عن:</span>
                    {wordSearchResult.parsedQuery.kind === 'phrase' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/12 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/25">
                        عبارة متتابعة
                      </span>
                    )}
                    {wordSearchResult.parsedQuery.kind === 'multi_word' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30">
                        بحث متعدد ({wordSearchResult.termResults.length} كلمات مستقلة)
                      </span>
                    )}
                    <span className="text-base font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0] bg-[#FFFFFF] dark:bg-[#121C1B] px-2.5 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F]">
                      «{committedWordTextQuery}»
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-sans-arabic">
                      {searchScope === 'surah' && activeSurahBounds ? `في ${formatSurahName(activeSurahBounds.surahName)}` : `في عموم ${activeMeta.name}`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {wordSearchResult.uniquePositionsCount < wordSearchResult.totalOccurrences ? (
                        <>
                          المواضع الفريدة:{' '}
                          <strong className="text-sm font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                            {wordSearchResult.uniquePositionsCount.toLocaleString()}
                          </strong>{' '}
                          <span className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#A8BCB9]">
                            (من {wordSearchResult.totalOccurrences.toLocaleString()} تطابق)
                          </span>
                        </>
                      ) : (
                        <>
                          عدد مرات الورود:{' '}
                          <strong className="text-sm font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                            {wordSearchResult.totalOccurrences.toLocaleString()}
                          </strong>{' '}
                          موضعاً
                        </>
                      )}
                    </div>
                    <span className="text-[#8C6B37] dark:text-[#C5A16A]">·</span>
                    <div className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                      الآيات: <strong className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{wordSearchResult.uniqueAyahsCount.toLocaleString()}</strong>
                    </div>
                    <span className="text-[#8C6B37] dark:text-[#C5A16A]">·</span>
                    <div className="text-xs font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      الموضع المحدد: {wordSearchResult.totalOccurrences > 0 ? selectedOccurrenceIndex + 1 : 0} / {wordSearchResult.totalOccurrences}
                    </div>
                  </div>
                </div>

                {wordSearchResult.termResults.length > 1 && (() => {
                  const termFreq = new Map<string, number>();
                  for (const item of wordSearchResult.termResults) {
                    termFreq.set(item.term, (termFreq.get(item.term) || 0) + 1);
                  }
                  return (
                    <div className="pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 flex flex-wrap items-center gap-1.5 text-xs">
                      {wordSearchResult.termResults.map(tr => {
                        const isExcluded = excludedPositionTermIndices.includes(tr.termIndex);
                        const isFocused = focusedPositionTermIndex === tr.termIndex;
                        const isDup = (termFreq.get(tr.term) || 0) > 1;
                        const label = isDup ? `${tr.term} (${tr.termIndex + 1})` : tr.term;
                        return (
                          <div
                            key={`${tr.termIndex}-${tr.term}`}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] border text-[11px] transition-colors ${
                              isExcluded
                                ? 'opacity-50 line-through bg-[#F1ECE0] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]'
                                : isFocused
                                ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470]'
                                : 'bg-[#FFFFFF] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (isExcluded) return;
                                setFocusedPositionTermIndex(prev => (prev === tr.termIndex ? null : tr.termIndex));
                              }}
                              title={isFocused ? 'إظهار جميع الكلمات' : `تصفية مواضع «${label}» فقط`}
                              className="font-bold cursor-pointer flex items-center gap-1"
                            >
                              <span>{label}</span>
                              <span className="font-mono text-[10px] opacity-80">({tr.count})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExcludedPositionTermIndices(prev =>
                                  prev.includes(tr.termIndex) ? prev.filter(x => x !== tr.termIndex) : [...prev, tr.termIndex]
                                );
                                if (focusedPositionTermIndex === tr.termIndex) setFocusedPositionTermIndex(null);
                              }}
                              title={isExcluded ? `استرجاع «${label}»` : `إقصاء «${label}»`}
                              className="text-[10px] px-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                            >
                              {isExcluded ? '↺' : '×'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </ResearchCard>

              {/* Occurrences List - True 6-item Pagination without internal scrolling */}
              <ResearchCard padding="none" className="overflow-hidden shadow-xs flex flex-col">
                <div 
                  ref={occurrencesListRef}
                  className="divide-y divide-[#DED8C9]/40 dark:divide-[#33433F]/40"
                >
                  {wordSearchResult.pagedItems.length === 0 ? (
                    <div className="p-6 text-center text-xs font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">
                      جميع الكلمات المحددة مستبعدة حالياً. استخدم زر الاسترجاع (↺) أعلاه لعرض نتائجها.
                    </div>
                  ) : wordSearchResult.pagedItems.map((item, pIdx) => {
                    const globalListIndex = (wordSearchResult.page - 1) * wordSearchResult.pageSize + pIdx;
                    const isSelected = globalListIndex === selectedOccurrenceIndex;
                    const termIsDup = wordSearchResult.termResults.filter(t => t.term === item.matchedTerm).length > 1;
                    const badgeLabel = termIsDup ? `${item.matchedTerm} (${item.termIndex + 1})` : item.matchedTerm;

                    return (
                      <div
                        key={`${item.termIndex}-${item.word.globalIndex}-${item.rawMatchStart}-${globalListIndex}`}
                        onClick={() => handleSelectOccurrence(globalListIndex)}
                        className={`p-3 sm:px-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 border-r-3 border-[#1A5C5C] dark:border-[#2B7470] font-bold'
                            : 'hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-xs text-[#7B8885] dark:text-[#8B9B96] shrink-0">
                            #{globalListIndex + 1}
                          </span>
                          {wordSearchResult.termResults.length > 1 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 font-sans-arabic shrink-0">
                              {badgeLabel}
                            </span>
                          )}
                          <span className="font-sans-arabic text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] shrink-0">
                            {formatSurahName(item.verse.surahName)}: {item.verse.verseNumberInSurah}
                          </span>
                          <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] truncate">
                            {(() => {
                              const { text: displaySlice, spans } = buildPositionExplorerOccurrenceDisplay(
                                item.verse.textUthmani,
                                item.rawMatchStart,
                                item.rawMatchEnd,
                                item.matchedTerm,
                                item.termIndex
                              );
                              return <HighlightedQuranText text={displaySlice} spans={spans} />;
                            })()}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
                          <span className="text-[#8C6B37] dark:text-[#C5A16A]">
                            سورة: #{item.word.indexInSurah}
                          </span>
                          <span className="text-[#7B8885] dark:text-[#8B9B96]">
                            عام: #{item.word.globalIndex.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination Controls Bar */}
                {wordSearchResult.totalPages > 1 && (
                  <div className="p-3 bg-[#FAF8F2] dark:bg-[#14201F] border-t border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3 text-xs font-sans-arabic">
                    {/* Previous / Next Buttons & Page Status */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setWordTextPage(prev => Math.max(1, prev - 1))}
                        disabled={wordSearchResult.page <= 1}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#182625] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F3EFE3] dark:hover:bg-[#20302E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-bold text-xs shadow-2xs"
                        title="الصفحة السابقة"
                      >
                        <ChevronRight className="w-4 h-4" />
                        <span>السابق</span>
                      </button>

                      <div className="flex items-center gap-1 font-mono text-xs text-[#0F1419] dark:text-[#F4F0E7] px-2.5 py-1 rounded-lg bg-white dark:bg-[#182625] border border-[#DED8C9]/80 dark:border-[#33433F]/80">
                        <span>صفحة</span>
                        <strong className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">{wordSearchResult.page}</strong>
                        <span className="text-[#7B8885]">من</span>
                        <strong className="font-bold">{wordSearchResult.totalPages}</strong>
                        <span className="text-[11px] text-[#7B8885] font-sans-arabic mr-1">
                          (النتائج {((wordSearchResult.page - 1) * wordSearchResult.pageSize) + 1} - {Math.min(wordSearchResult.page * wordSearchResult.pageSize, wordSearchResult.totalOccurrences)} من {wordSearchResult.totalOccurrences})
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setWordTextPage(prev => Math.min(wordSearchResult.totalPages, prev + 1))}
                        disabled={wordSearchResult.page >= wordSearchResult.totalPages}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#182625] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F3EFE3] dark:hover:bg-[#20302E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer font-bold text-xs shadow-2xs"
                        title="الصفحة التالية"
                      >
                        <span>التالي</span>
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Direct Page Navigation */}
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="direct-page-jump-input" className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-medium shrink-0">
                        الانتقال المباشر لصفحة:
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="direct-page-jump-input"
                          type="number"
                          min={1}
                          max={wordSearchResult.totalPages}
                          value={directPageInput}
                          onChange={(e) => setDirectPageInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleDirectPageJump(directPageInput);
                            }
                          }}
                          placeholder={`${wordSearchResult.page}`}
                          className="w-16 px-2 py-1 rounded-lg border border-[#DED8C9] dark:border-[#33433F] bg-white dark:bg-[#182625] text-[#0F1419] dark:text-[#F4F0E7] text-center font-mono text-xs outline-none focus:ring-1 focus:ring-[#1A5C5C] dark:focus:ring-[#79A9A0]"
                          title={`أدخل رقم صفحة بين 1 و ${wordSearchResult.totalPages}`}
                        />
                        <button
                          type="button"
                          onClick={() => handleDirectPageJump(directPageInput)}
                          disabled={!directPageInput || parseInt(directPageInput, 10) < 1 || parseInt(directPageInput, 10) > wordSearchResult.totalPages}
                          className="px-2.5 py-1 rounded-lg font-bold bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] hover:bg-[#144848] dark:hover:bg-[#358A85] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-xs"
                        >
                          انتقال
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </ResearchCard>

              {/* Unified Card for selected occurrence */}
              {selectedOccurrenceWordResult && selectedOccurrenceItem && renderUnifiedWordCard(selectedOccurrenceWordResult, {
                titlePrefix: `الموضع المحدد (#${selectedOccurrenceIndex + 1} من ${wordSearchResult.totalOccurrences})`,
                matchedWordIndices: selectedOccurrenceItem.matchedWordIndices,
                matchedSlice: selectedOccurrenceItem.matchedSlice,
                matchedTerm: selectedOccurrenceItem.matchedTerm,
                highlightSpans: [
                  {
                    rawStart: selectedOccurrenceItem.rawMatchStart,
                    rawEnd: selectedOccurrenceItem.rawMatchEnd,
                    term: selectedOccurrenceItem.matchedTerm,
                    termIndex: selectedOccurrenceItem.termIndex,
                  },
                ],
              })}
            </div>
          );
        }

        return null;
      })()}

      {/* MODE 4: VERSE RESULT WITH DUAL LOCAL & GLOBAL BOUNDS */}
      {mode === 'verse' && verseResult && (
        <div className="space-y-5 animate-in fade-in duration-200">
          
          {/* Top Metric Cards Grid with DUAL COORDINATES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            
            {/* 1. Surah & Ayah */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">السورة ورقم الآية</div>
              <div className="text-2xl font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0]">
                {formatSurahName(verseResult.verse.surahName)}
              </div>
              <div className="mt-2 text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                الآية <strong className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">#{verseResult.localVerseIndex}</strong> بالسورة
              </div>
            </ResearchCard>

            {/* 2. Global Verse Index */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">الموضع القرآني العام للآية</div>
              <div className="text-3xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                #{verseResult.globalVerseIndex.toLocaleString()}
              </div>
              <div className="mt-2 text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                من إجمالي {index.totalVerses.toLocaleString()} آية ({((verseResult.globalVerseIndex / index.totalVerses) * 100).toFixed(2)}%)
              </div>
            </ResearchCard>

            {/* 3. Word Range (Local & Global) */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">نطاق الكلمات في الآية</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                سورة: {verseResult.verse.startWordInSurah}..{verseResult.verse.endWordInSurah}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                عاماً: {verseResult.verse.startWord.toLocaleString()}..{verseResult.verse.endWord.toLocaleString()} ({verseResult.verse.wordCount} كلمة)
              </div>
            </ResearchCard>

            {/* 4. Character Range (Local & Global) */}
            <ResearchCard padding="md" className="shadow-xs">
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] mb-1 font-bold font-sans-arabic">نطاق الحروف الأصلية في الآية</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                سورة: {verseResult.verse.startCharInSurah}..{verseResult.verse.endCharInSurah}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                عاماً: {verseResult.verse.startChar.toLocaleString()}..{verseResult.verse.endChar.toLocaleString()} ({verseResult.verse.charCount} حرفاً)
              </div>
            </ResearchCard>
          </div>

          {/* Full Verse Presentation */}
          <ResearchCard padding="md" className="shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
                <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <span className="font-bold font-sans-arabic text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  نص الآية الكريمة (رقم {verseResult.localVerseIndex} في السورة · رقم {verseResult.globalVerseIndex.toLocaleString()} عاماً)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(
                    `${verseResult.verse.textUthmani} [${formatSurahName(verseResult.verse.surahName)}: ${verseResult.verse.verseNumberInSurah}] - الآية العامة: #${verseResult.globalVerseIndex.toLocaleString()}، الكلمات: ${verseResult.verse.startWordInSurah}..${verseResult.verse.endWordInSurah}، الحروف: ${verseResult.verse.startCharInSurah}..${verseResult.verse.endCharInSurah}`,
                    'نص الآية وإحداثياتها'
                  )}
                  className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGoToReader(verseResult.verse.surahNumber, verseResult.verse.verseNumberInSurah)}
                  className="px-2.5 py-1 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 text-xs font-bold font-sans-arabic flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>عرض في المصحف</span>
                </button>
              </div>
            </div>

            <div 
              className="p-6 sm:p-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-center font-quran text-3xl leading-[2.6] sm:leading-[3.0] select-text text-[#0F1419] dark:text-[#F4F0E7]"
              dir="rtl"
            >
              <span className="opacity-60 select-none">« </span>
              {verseResult.verse.words.map((w, idx) => (
                <span 
                  key={idx}
                  onClick={() => {
                    setMode('word');
                    if (searchScope === 'surah') {
                      handleSearchWord(w.indexInSurah);
                    } else {
                      handleSearchWord(w.globalIndex);
                    }
                  }}
                  title={`الكلمة: #${w.indexInSurah} بالسورة · #${w.globalIndex} عاماً`}
                  className="cursor-pointer hover:bg-[#1A5C5C]/15 hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] px-1.5 py-0.5 rounded-[3px] transition-colors"
                >
                  {w.token}{' '}
                </span>
              ))}
              <span className="opacity-60 select-none">» </span>
              <span className="text-[#8C6B37] dark:text-[#C5A16A] font-mono text-base mr-2 select-none">
                ۝ {verseResult.verse.verseNumberInSurah}
              </span>
            </div>

            {/* Stepper Footer for Verse */}
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] text-xs font-sans-arabic">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                disabled={searchScope === 'surah' ? !verseResult.hasPreviousInSurah : !verseResult.hasPrevious}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 font-bold transition-colors cursor-pointer text-[#0F1419] dark:text-[#F4F0E7]"
              >
                <ChevronRight className="w-4 h-4" />
                <span>الآية السابقة ({searchScope === 'surah' ? verseResult.localVerseIndex - 1 : verseResult.globalVerseIndex - 1})</span>
              </button>

              <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono tabular-nums">
                {searchScope === 'surah' && activeSurahBounds
                  ? `الآية ${verseResult.localVerseIndex} من ${activeSurahBounds.totalVerses} (عاماً: ${verseResult.globalVerseIndex}/${index.totalVerses})`
                  : `الآية ${verseResult.globalVerseIndex} / ${index.totalVerses}`}
              </span>

              <button
                type="button"
                onClick={() => handleStep(1)}
                disabled={searchScope === 'surah' ? !verseResult.hasNextInSurah : !verseResult.hasNext}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 font-bold transition-colors cursor-pointer text-[#0F1419] dark:text-[#F4F0E7]"
              >
                <span>الآية التالية ({searchScope === 'surah' ? verseResult.localVerseIndex + 1 : verseResult.globalVerseIndex + 1})</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </ResearchCard>
        </div>
      )}

      {/* MODE 5: RANGE SEARCH RESULT WITH DUAL INDICES */}
      {mode === 'range' && rangeResult && (
        <div className="space-y-5 animate-in fade-in duration-200">
          
          {/* Range Overview Banner */}
          <ResearchCard padding="md" className="shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-bold font-sans-arabic block mb-1">
                  ملخص النطاق المستكشف {rangeResult.surahScope ? `(داخل ${formatSurahName(rangeResult.startLocation.surahName)})` : '(في عموم المصحف)'}:
                </span>
                <div className="text-xl font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  من {rangeResult.rangeType === 'char' ? 'الحرف' : rangeResult.rangeType === 'word' ? 'الكلمة' : 'الآية'} {rangeResult.localStart !== undefined ? rangeResult.localStart.toLocaleString() : rangeResult.start.toLocaleString()} إلى {rangeResult.localEnd !== undefined ? rangeResult.localEnd.toLocaleString() : rangeResult.end.toLocaleString()}
                  {rangeResult.surahScope && (
                    <span className="text-xs font-mono tabular-nums font-normal text-[#7B8885] dark:text-[#8B9B96] mr-2">
                      (المقابل العام: من {rangeResult.start.toLocaleString()} إلى {rangeResult.end.toLocaleString()})
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                  يمتد من <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{formatSurahName(rangeResult.startLocation.surahName)} (آية {rangeResult.startLocation.verseNumberInSurah})</strong> إلى <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{formatSurahName(rangeResult.endLocation.surahName)} (آية {rangeResult.endLocation.verseNumberInSurah})</strong>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="px-3.5 py-2 rounded-[6px] bg-[#1A5C5C]/10 border border-[#1A5C5C]/20 text-center">
                  <div className="text-xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                    {rangeResult.totalCount.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">إجمالي العناصر</div>
                </div>

                <div className="px-3.5 py-2 rounded-[6px] bg-[#B8935F]/15 border border-[#B8935F]/30 text-center">
                  <div className="text-xl font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                    {rangeResult.surahsSpanned.length}
                  </div>
                  <div className="text-[10px] font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">سور مشمولة</div>
                </div>
              </div>
            </div>

            {/* Surahs Spanned Breakdown */}
            {rangeResult.surahsSpanned.length > 0 && !rangeResult.surahScope && (
              <div className="mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] space-y-2">
                <div className="text-xs font-bold font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">توزيع العناصر عبر السور:</div>
                <div className="flex flex-wrap items-center gap-2">
                  {rangeResult.surahsSpanned.map((s) => (
                    <span 
                      key={s.surahNumber}
                      className="px-2 py-1 rounded-[4px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-xs font-mono tabular-nums text-[#2C3835] dark:text-[#D8E1DD]"
                    >
                      {formatSurahName(s.surahName)}: <strong>{s.count.toLocaleString()}</strong> ({s.percentage}%)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </ResearchCard>

          {/* Paginated Results Table Card with DUAL INDICES */}
          <ResearchCard padding="none" className="shadow-xs overflow-hidden">
            <div className="p-3.5 sm:px-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] flex items-center justify-between">
              <span className="font-bold font-sans-arabic text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                قائمة عناصر النطاق (الصفحة {rangeResult.page} من {rangeResult.totalPages})
              </span>

              {/* Pagination Controls */}
              <div className="flex items-center gap-1.5 font-sans-arabic">
                <button
                  type="button"
                  onClick={() => setRangePage(p => Math.max(1, p - 1))}
                  disabled={rangeResult.page <= 1}
                  className="px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans-arabic disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] cursor-pointer"
                >
                  السابق
                </button>
                <span className="text-xs font-mono tabular-nums px-2">
                  {rangeResult.page} / {rangeResult.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setRangePage(p => Math.min(rangeResult.totalPages, p + 1))}
                  disabled={rangeResult.page >= rangeResult.totalPages}
                  className="px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans-arabic disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] cursor-pointer"
                >
                  التالي
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-[#DED8C9] dark:border-[#33433F] text-[11px] font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] bg-[#FAF8F2] dark:bg-[#172322]">
                  <tr>
                    <th className="py-2.5 px-3">الرقم بالسورة</th>
                    <th className="py-2.5 px-3">الرقم العام</th>
                    <th className="py-2.5 px-3">السورة</th>
                    <th className="py-2.5 px-3">رقم الآية</th>
                    <th className="py-2.5 px-3">المتن / المعاينة</th>
                    <th className="py-2.5 px-3 text-center">فحص مباشر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DED8C9]/40 dark:divide-[#33433F]/40 font-mono text-[11px] tabular-nums">
                  {rangeResult.items.map((item) => (
                    <tr 
                      key={item.index}
                      className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        #{item.localIndex?.toLocaleString() || item.verseNumberInSurah}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        #{item.index.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-bold font-sans-arabic">
                        {formatSurahName(item.surahName)}
                      </td>
                      <td className="py-2.5 px-3">
                        {item.verseNumberInSurah}
                      </td>
                      <td className="py-2.5 px-3 font-quran text-sm max-w-md truncate text-[#0F1419] dark:text-[#F4F0E7]">
                        {item.textSnippet}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.type === 'char') {
                              setMode('char');
                              if (searchScope === 'surah' && item.localIndex) {
                                handleSearchChar(item.localIndex);
                              } else {
                                handleSearchChar(item.index);
                              }
                            } else if (item.type === 'word') {
                              setMode('word');
                              if (searchScope === 'surah' && item.localWordIndex) {
                                handleSearchWord(item.localWordIndex);
                              } else {
                                handleSearchWord(item.index);
                              }
                            } else {
                              setMode('verse');
                              if (searchScope === 'surah') {
                                handleSearchVerse(item.verseNumberInSurah);
                              } else {
                                handleSearchVerse(item.index);
                              }
                            }
                          }}
                          className="px-2.5 py-1 rounded-[4px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-bold font-sans-arabic text-[11px] transition-colors cursor-pointer"
                        >
                          فحص
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Pagination Bar */}
            <div className="p-3 border-t border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between text-xs text-[#7B8885] dark:text-[#8B9B96] bg-[#F1ECE0] dark:bg-[#121C1B]">
              <span className="font-sans-arabic">
                عرض {rangeResult.items.length} من أصل {rangeResult.totalCount.toLocaleString()} عنصر
              </span>

              <div className="flex items-center gap-1.5 font-sans-arabic">
                <button
                  type="button"
                  onClick={() => setRangePage(p => Math.max(1, p - 1))}
                  disabled={rangeResult.page <= 1}
                  className="px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans-arabic disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] cursor-pointer"
                >
                  السابق
                </button>
                <span className="text-xs font-mono tabular-nums px-2">
                  {rangeResult.page} / {rangeResult.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setRangePage(p => Math.min(rangeResult.totalPages, p + 1))}
                  disabled={rangeResult.page >= rangeResult.totalPages}
                  className="px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-sans-arabic disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F3EFE3] dark:hover:bg-[#1E2D2C] cursor-pointer"
                >
                  التالي
                </button>
              </div>
            </div>
          </ResearchCard>
        </div>
      )}

    </div>
  );
};
