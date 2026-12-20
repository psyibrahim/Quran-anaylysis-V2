import React, { useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  Search,
  AlignJustify,
  List,
  Sparkles,
  Flame,
  SlidersHorizontal,
  X,
  ArrowUp,
  PanelRightOpen,
  PanelRightClose,
  Globe,
  RotateCcw,
  ListFilter
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import {
  READER_SIDEBAR_DEFAULT_WIDTH,
  READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH,
  READER_SIDEBAR_MAX_WIDTH,
  READER_SIDEBAR_MIN_WIDTH,
  READER_SIDEBAR_SEARCH_DEFAULT_WIDTH,
  computeReaderSidebarLayout,
  estimateInitialReaderContainerWidth,
} from '../utils/readerSidebarLayout';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { analyzeTextWithStandard, tokenizeOriginalQuranWords, tokenizeStatisticalUnits, isAnalyticalSplitActive, getTerminalCategories } from '../utils/statisticalStandardsEngine';
import {
  isDotlessCategoriesStandardActive,
  loadQuranDisplayPreferences,
  resolveEffectiveDisplayOptions,
  saveQuranDisplayPreferences,
  transformQuranTextForDisplay,
} from '../utils/dotlessDisplay';
import {
  buildWawVisualChunks,
  computeRawWawPrefixRanges,
  loadWawVisualSplitPreference,
  mapWawPrefixRangesToDisplay,
  saveWawVisualSplitPreference,
} from '../utils/wawVisualSplit';
import {
  buildSurahCategoryHighlightSpansMap,
  toggleSelectedFingerprintCategory,
} from '../utils/fingerprintLetterHighlight';
import { formatSurahName } from '../utils/arabic';
import {
  WHOLE_QURAN_RESULTS_PAGE_SIZE,
  buildWholeQuranSurahResultGroups,
  makeAyahKey,
} from '../utils/readerWholeQuranSearch';
import { SurahData } from '../types';
import {
  AyahMetaLookupEntry,
  FINGERPRINT_HIGHLIGHT_CLASS,
  getSharedSearchEngine,
  getDetachedWawGroupSlices,
  groupAndClassifyMatches,
  HighlightSpanInput,
  matchesSurfaceFormFilter,
  MatchProvenance,
  parseSearchQuery,
  ParsedSearchQuery,
  QuranReading,
  ResultsSortBy,
  TermSearchResult,
} from '../search';
import { countUniquePhysicalSpans } from '../search/queryMatchAggregation';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import { DotlessSearchCheckbox } from './search/DotlessSearchCheckbox';
import { SearchResultsSidebarPanel, SearchScopeMode } from './search/SearchResultsSidebarPanel';
import { VerseNumberMedallion } from './ui/VerseNumberMedallion';
import { ManuscriptCorner } from './ui/ManuscriptCorner';
import { SegmentedControl } from './ui/SegmentedControl';
import { ResearchButton } from './ui/ResearchButton';
import { ResearchCard } from './ui/ResearchCard';


interface QuranReaderProps {
  surahs?: SurahData[];
  onSelectSurahForAnalysis?: (surahNumber: number) => void;
  onNavigateTab?: (tab: any) => void;
  onCompareWith?: (surahA: number, surahB?: number) => void;
  targetAyah?: number | null;
  onClearTargetAyah?: () => void;
}

const QuranReaderComponent: React.FC<QuranReaderProps> = ({ 
  surahs: propSurahs,
  onSelectSurahForAnalysis,
  onNavigateTab,
  onCompareWith,
  targetAyah,
  onClearTargetAyah
}) => {
  const { 
    activeMushaf,
    setActiveMushaf,
    activeMeta,
    corpus, 
    surahs: corpusSurahs,
    letterStats: baseLetterStats,
    macroStats: baseMacroStats,
    selectedReaderSurah, 
    setSelectedReaderSurah, 
    targetReaderAyah,
    setTargetReaderAyah,
    targetReaderAyahNonce,
    readingMode,
    setReadingMode
  } = useQuranCorpus();

  const { activeProfile, dotlessSearchPrefs, setSearchDotsMode, setDotlessMatchMode } = useStatisticalStandards();
  const isDotlessStandardActive = isDotlessCategoriesStandardActive(activeProfile);
  const isDotlessSearchEnabled = dotlessSearchPrefs.searchDotsMode === 'dotless';

  const readerDotlessSearchOption = useMemo(
    () =>
      isDotlessSearchEnabled
        ? {
            enabled: true as const,
            dotlessMatchMode: isDotlessStandardActive
              ? dotlessSearchPrefs.dotlessMatchMode
              : ('reader_dotless' as const),
            standaloneHamzaMode: 'distinct' as const,
            activeProfile,
          }
        : false,
    [isDotlessSearchEnabled, isDotlessStandardActive, dotlessSearchPrefs.dotlessMatchMode, activeProfile]
  );

  const readerDotlessNoonLabel = useMemo(() => {
    if (!isDotlessSearchEnabled) return '';
    if (!isDotlessStandardActive) return 'رسم القارئ';
    if (dotlessSearchPrefs.dotlessMatchMode === 'merged_noon') return 'دمج شامل';
    if (dotlessSearchPrefs.dotlessMatchMode === 'category') return 'فئات العد';
    return 'رسم القارئ';
  }, [isDotlessSearchEnabled, isDotlessStandardActive, dotlessSearchPrefs.dotlessMatchMode]);

  const [dotlessEnabled, setDotlessEnabled] = useState<boolean>(() => {
    if (!isDotlessCategoriesStandardActive(activeProfile)) return false;
    return loadQuranDisplayPreferences().dotlessEnabled;
  });
  const [stripTashkeel, setStripTashkeel] = useState<boolean>(
    () => loadQuranDisplayPreferences().stripTashkeel
  );
  const [visualSplitWaw, setVisualSplitWaw] = useState<boolean>(
    () => loadWawVisualSplitPreference()
  );

  // عند الانتقال إلى أي معيار إحصائي آخر يُعاد خيار إزالة النقاط إلى وضعه الافتراضي (منقوط)
  const prevProfileIdRef = useRef<string>(activeProfile.id);
  useEffect(() => {
    if (
      prevProfileIdRef.current !== activeProfile.id &&
      !isDotlessCategoriesStandardActive(activeProfile)
    ) {
      setDotlessEnabled(false);
    }
    prevProfileIdRef.current = activeProfile.id;
  }, [activeProfile]);

  useEffect(() => {
    saveQuranDisplayPreferences({
      dotlessEnabled,
      stripTashkeel,
    });
  }, [dotlessEnabled, stripTashkeel]);

  useEffect(() => {
    saveWawVisualSplitPreference(visualSplitWaw);
  }, [visualSplitWaw]);

  const effectiveDisplayOptions = useMemo(
    () =>
      resolveEffectiveDisplayOptions(activeProfile, {
        dotlessEnabled,
        stripTashkeel,
      }),
    [activeProfile, dotlessEnabled, stripTashkeel]
  );

  const isDotlessDisplayActive = effectiveDisplayOptions.removeDots;
  const isDotlessPlainDisplayActive =
    effectiveDisplayOptions.removeDots && effectiveDisplayOptions.stripTashkeel;
  const quranFontModeClass = isDotlessPlainDisplayActive
    ? 'font-quran-dotless-plain'
    : isDotlessDisplayActive
      ? 'font-quran-dotless'
      : '';
  const basmalahDisplayText = useMemo(
    () =>
      transformQuranTextForDisplay(
        'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
        effectiveDisplayOptions
      ).text,
    [effectiveDisplayOptions]
  );

  // Resolve dynamic surahs for accurate linguistic fingerprint card
  const effectiveSurahs = useMemo(() => {
    if (propSurahs && propSurahs.length > 0) return propSurahs;
    return getEffectiveSurahsAndStats(
      corpus,
      corpusSurahs,
      baseLetterStats,
      activeProfile,
      activeMushaf,
      baseMacroStats
    ).surahs;
  }, [propSurahs, corpus, corpusSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats]);

  const { theme } = useTheme();
  const isLight = theme === 'light';

  // فصل نص الإدخال في الحقل عن استعلام البحث المعتمد لتفادي التجميد وتكرار البحث أثناء الكتابة
  const [searchInput, setSearchInput] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [excludedReaderTermIndices, setExcludedReaderTermIndices] = useState<number[]>([]);
  const [focusedReaderTermIndex, setFocusedReaderTermIndex] = useState<number | null>(null);
  const [selectedFingerprintCategoryId, setSelectedFingerprintCategoryId] = useState<string | null>(null);

  // حالة لوحة نتائج البحث الجانبية (النطاق، الإقصاءات، الفرز، التوسيع، الطي وتغيير العرض)
  const [searchScope, setSearchScope] = useState<SearchScopeMode>('surah');
  const [wholeQuranVisibleLimit, setWholeQuranVisibleLimit] = useState<number>(WHOLE_QURAN_RESULTS_PAGE_SIZE);
  const [activeWholeQuranHoverKey, setActiveWholeQuranHoverKey] = useState<string | null>(null);
  const [excludedForms, setExcludedForms] = useState<Set<string>>(() => new Set());
  const [excludedOccurrenceIds, setExcludedOccurrenceIds] = useState<Set<string>>(() => new Set());
  const [expandedForms, setExpandedForms] = useState<Set<string>>(() => new Set());
  const [selectedForms, setSelectedForms] = useState<Set<string>>(() => new Set());
  const [resultsSortBy, setResultsSortBy] = useState<ResultsSortBy>('frequency_desc');
  const [resultsFilterText, setResultsFilterText] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [customSidebarWidth, setCustomSidebarWidth] = useState<number | null>(null);
  const [resultsDrawerOpen, setResultsDrawerOpen] = useState(false);
  const readingLayoutRef = useRef<HTMLDivElement>(null);
  const [layoutContainerWidth, setLayoutContainerWidth] = useState<number>(() =>
    estimateInitialReaderContainerWidth()
  );
  const canShowInlineSidebar =
    layoutContainerWidth >= READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH;
  const [panelJumpTarget, setPanelJumpTarget] = useState<{
    surahNumber: number;
    ayahNumber: number;
    nonce: number;
  } | null>(null);

  useLayoutEffect(() => {
    const el = readingLayoutRef.current;
    if (!el) return;

    const updateWidth = (nextWidth?: number) => {
      if (!isMountedRef.current) return;
      const raw =
        typeof nextWidth === 'number' && Number.isFinite(nextWidth)
          ? nextWidth
          : el.clientWidth || el.getBoundingClientRect().width;
      // Ignore 0 widths emitted while the QuranReader tab is hidden via display:none
      if (!Number.isFinite(raw) || raw <= 0) return;
      const rounded = Math.round(raw);
      setLayoutContainerWidth(prev => (prev === rounded ? prev : rounded));
    };

    updateWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(entries => {
        const entry = entries[0];
        updateWidth(entry?.contentRect?.width);
      });
      ro.observe(el);
    }

    const onWindowResize = () => updateWidth();
    window.addEventListener('resize', onWindowResize);
    window.visualViewport?.addEventListener('resize', onWindowResize);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      window.visualViewport?.removeEventListener('resize', onWindowResize);
    };
  }, []);

  useEffect(() => {
    if (canShowInlineSidebar) {
      setResultsDrawerOpen(false);
      setMobileDrawerOpen(false);
    }
  }, [canShowInlineSidebar]);

  useEffect(() => {
    if (!resultsDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isMountedRef.current) return;
      if (e.key === 'Escape') {
        setResultsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resultsDrawerOpen]);

  const handleToggleOrOpenResultsPanel = useCallback(() => {
    if (canShowInlineSidebar) {
      setSidebarCollapsed(prev => !prev);
    } else {
      setResultsDrawerOpen(prev => !prev);
    }
  }, [canShowInlineSidebar]);

  const resetPanelSelectionsAndExclusions = useCallback(() => {
    setExcludedForms(new Set());
    setExcludedOccurrenceIds(new Set());
    setExpandedForms(new Set());
    setSelectedForms(new Set());
    setResultsFilterText('');
  }, []);

  const handleExecuteSearch = useCallback(() => {
    setExcludedReaderTermIndices([]);
    setFocusedReaderTermIndex(null);
    setSelectedFingerprintCategoryId(null);
    resetPanelSelectionsAndExclusions();
    setSidebarCollapsed(false);
    setActiveSearchQuery(searchInput);
  }, [searchInput, resetPanelSelectionsAndExclusions]);

  const handleClearSearch = useCallback(() => {
    setSearchInput('');
    setActiveSearchQuery('');
    setExcludedReaderTermIndices([]);
    setFocusedReaderTermIndex(null);
    resetPanelSelectionsAndExclusions();
    setResultsDrawerOpen(false);
    setPanelJumpTarget(null);
  }, [resetPanelSelectionsAndExclusions]);

  const unifiedSearch = useUnifiedSearchState('orthographic');
  const activeReading: QuranReading = activeMushaf === 'madani' ? 'warsh' : 'hafs';
  const [fontSize, setFontSize] = useState<number>(24);
  const [activeAyahHover, setActiveAyahHover] = useState<number | null>(null);
  const [highlightedAyah, setHighlightedAyah] = useState<number | null>(null);
  const [targetAyahInput, setTargetAyahInput] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isMountedRef.current) return;
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  // إعادة ضبط الإقصاءات عند تبديل الرواية (حفص / ورش) لاختلاف الصيغ اللفظية والرسم
  useEffect(() => {
    resetPanelSelectionsAndExclusions();
  }, [activeMushaf, resetPanelSelectionsAndExclusions]);

  // إعادة ضبط دفعة التحميل التدريجي لنتائج كامل القرآن عند تغيير الاستعلام أو النطاق أو القواعد
  useEffect(() => {
    setWholeQuranVisibleLimit(WHOLE_QURAN_RESULTS_PAGE_SIZE);
    setActiveWholeQuranHoverKey(null);
  }, [
    activeSearchQuery,
    searchScope,
    activeMushaf,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    isDotlessSearchEnabled,
    isDotlessStandardActive,
    activeProfile.hash,
    dotlessSearchPrefs.dotlessMatchMode,
    visualSplitWaw,
  ]);

  const topTargetRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTokenRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(false);
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  const clearHighlightTimer = useCallback(() => {
    highlightTokenRef.current += 1;
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  const scheduleAyahHighlight = useCallback((ayahNum: number) => {
    clearHighlightTimer();
    const token = highlightTokenRef.current;
    setHighlightedAyah(ayahNum);
    highlightTimerRef.current = setTimeout(() => {
      highlightTimerRef.current = null;
      if (!isMountedRef.current || highlightTokenRef.current !== token) return;
      setHighlightedAyah(null);
    }, 3500);
  }, [clearHighlightTimer]);

  // تنظيف شامل للمؤقتات ومستمعات التحجيم عند إلغاء تركيب المكون
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearHighlightTimer();
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
      if (resizeCleanupRef.current) {
        resizeCleanupRef.current();
        resizeCleanupRef.current = null;
      }
    };
  }, [clearHighlightTimer]);

  // مراقبة التمرير لإظهار أو إخفاء الزر العائم بسلاسة
  useEffect(() => {
    const handleScroll = () => {
      if (!isMountedRef.current) return;
      const windowY = typeof window !== 'undefined' ? (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0) : 0;
      const containerY = containerRef.current ? containerRef.current.scrollTop : 0;
      const scrollPos = Math.max(windowY, containerY);
      setShowScrollTop(scrollPos > 280);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });

    const containerEl = containerRef.current;
    if (containerEl) {
      containerEl.addEventListener('scroll', handleScroll, { passive: true });
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (containerEl) {
        containerEl.removeEventListener('scroll', handleScroll);
      }
    };
  }, []);

  // العودة بسلاسة إلى أعلى منطقة المحتوى حيث يوجد زر اختيار وتغيير السورة
  const scrollToTop = useCallback(() => {
    if (topTargetRef.current) {
      topTargetRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (containerRef.current && containerRef.current.scrollTop > 0) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Current surah data
  const currentCorpusSurah = useMemo(() => {
    return corpus.find(s => s.number === selectedReaderSurah) || corpus[0];
  }, [corpus, selectedReaderSurah]);

  const currentStatsSurah = useMemo(() => {
    return effectiveSurahs.find(s => s.number === selectedReaderSurah) || effectiveSurahs[0];
  }, [effectiveSurahs, selectedReaderSurah]);

  // Complete Linguistic Fingerprint (Present & Absent letters) based on active statistical standard and surah stats
  const surahFingerprint = useMemo(() => {
    const categories = getTerminalCategories(activeProfile);
    const counts = currentStatsSurah?.letters?.plainCounts || {};
    const pcts = currentStatsSurah?.letters?.plainPercentages || {};
    // المقام الدقيق: إجمالي الوحدات الإحصائية في السورة وفقاً للمعيار النشط
    const totalUnits = currentStatsSurah?.totalChars || currentStatsSurah?.letters?.totalLettersPlain || 0;

    const present: Array<{ id: string; symbol: string; label: string; count: number; pct: number }> = [];
    const absent: Array<{ id: string; symbol: string; label: string; count: number; pct: number }> = [];

    for (const cat of categories) {
      const sym = cat.symbol || cat.id;
      const count = counts[sym] ?? 0;
      // نسبة الحرف = (عدد مرات ظهور الحرف ÷ إجمالي الوحدات الإحصائية في السورة) × 100
      const pct = count > 0 && totalUnits > 0
        ? Number(((count / totalUnits) * 100).toFixed(2))
        : (pcts[sym] ?? 0);
      const item = { id: cat.id, symbol: sym, label: cat.label || sym, count, pct };
      if (count > 0) {
        present.push(item);
      } else {
        absent.push(item);
      }
    }

    // Sort present letters by count descending (highest first)
    present.sort((a, b) => b.count - a.count);

    return {
      allCategoriesCount: categories.length,
      totalUnits,
      present,
      absent
    };
  }, [activeProfile, currentStatsSurah]);

  const fingerprintContextKey = `${selectedReaderSurah}:${activeMushaf}:${activeProfile.id}:${activeProfile.hash || ''}`;
  const prevFingerprintContextKeyRef = useRef<string>(fingerprintContextKey);

  useEffect(() => {
    if (prevFingerprintContextKeyRef.current !== fingerprintContextKey) {
      prevFingerprintContextKeyRef.current = fingerprintContextKey;
      setSelectedFingerprintCategoryId(prev => (prev === null ? prev : null));
    }
  }, [fingerprintContextKey]);

  const selectedFingerprintItem = useMemo(() => {
    if (!selectedFingerprintCategoryId) return null;
    if (prevFingerprintContextKeyRef.current !== fingerprintContextKey) return null;
    return surahFingerprint.present.find(item => item.id === selectedFingerprintCategoryId) || null;
  }, [selectedFingerprintCategoryId, fingerprintContextKey, surahFingerprint.present]);

  useEffect(() => {
    if (selectedFingerprintCategoryId && !selectedFingerprintItem) {
      setSelectedFingerprintCategoryId(prev => (prev === null ? prev : null));
    }
  }, [selectedFingerprintCategoryId, selectedFingerprintItem]);

  const handleToggleFingerprintLetter = useCallback((categoryId: string) => {
    setSelectedFingerprintCategoryId(prev => toggleSelectedFingerprintCategory(prev, categoryId));
  }, []);

  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  // Base surah ayahs directly from the selected Mushaf's canonical corpus
  const baseSurahAyahs = currentCorpusSurah.ayahs;

  // فهرس بيانات الآيات (اسم السورة، الجزء، الصفحة) عبر المصحف النشط لتزويد لوحة النتائج بها بدقة
  const ayahMetaMap = useMemo(() => {
    const map = new Map<string, AyahMetaLookupEntry>();
    for (const surah of corpus) {
      for (const ayah of surah.ayahs) {
        map.set(`${surah.number}:${ayah.numberInSurah}`, {
          surahNumber: surah.number,
          surahName: surah.name,
          ayahNumber: ayah.numberInSurah,
          juz: ayah.juz,
          page: ayah.page,
        });
      }
    }
    return map;
  }, [corpus]);

  const hasActiveTextSearch = Boolean(
    activeSearchQuery.trim() && !/^\d+$/.test(activeSearchQuery.trim())
  );

  // Unified Two-Mode Search spans, grouped surface forms, and exclusion-aware verse filtering
  const readerSearchData = useMemo(() => {
    const map = new Map<number, Array<{ rawStart: number; rawEnd: number; term: string; termIndex: number }>>();
    const allSpansMap = new Map<string, Array<{ rawStart: number; rawEnd: number; term: string; termIndex: number }>>();
    const rawQ = activeSearchQuery;
    const rawTrimmed = rawQ.trim();
    const emptySummary = groupAndClassifyMatches({
      matches: [],
      mode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
      reading: activeReading,
      ayahMetaMap,
      excludedForms,
      excludedOccurrenceIds,
      sortBy: resultsSortBy,
      filterText: resultsFilterText,
      dotlessSearch: readerDotlessSearchOption,
      includeDetachedWaw: visualSplitWaw,
    });

    if (!rawTrimmed || /^\d+$/.test(rawTrimmed)) {
      return {
        parsedQuery: null as ParsedSearchQuery | null,
        termResults: [] as TermSearchResult[],
        spansMap: map,
        allSpansMap,
        groupedSummary: emptySummary,
        currentSurahRawMatchesCount: 0,
        currentSurahActiveMatchesCount: 0,
        currentSurahActiveUniquePositionsCount: 0,
        scopeRawMatchesCount: 0,
        scopeActiveMatchesCount: 0,
        scopeActiveUniquePositionsCount: 0,
      };
    }

    const parsed = parseSearchQuery(rawQ, { mode: unifiedSearch.searchMode });
    if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
      return {
        parsedQuery: parsed,
        termResults: [] as TermSearchResult[],
        spansMap: map,
        allSpansMap,
        groupedSummary: emptySummary,
        currentSurahRawMatchesCount: 0,
        currentSurahActiveMatchesCount: 0,
        currentSurahActiveUniquePositionsCount: 0,
        scopeRawMatchesCount: 0,
        scopeActiveMatchesCount: 0,
        scopeActiveUniquePositionsCount: 0,
      };
    }

    const excludedSet = new Set(excludedReaderTermIndices);
    const res = searchEngine.search(rawQ, {
      mode: unifiedSearch.searchMode,
      reading: activeReading,
      surahFilter: searchScope === 'surah' ? [selectedReaderSurah] : undefined,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
      dotlessSearch: readerDotlessSearchOption,
      includeDetachedWaw: visualSplitWaw,
    });
    const termResults = res.termResults;
    const rawMatches = res.matches;

    // Apply multi-term (/) slot focus/exclusion first
    const termVisibleMatches = rawMatches.filter(m => {
      const slotIdx = typeof m.termIndex === 'number' ? m.termIndex : parsed.terms.indexOf(m.query);
      return !excludedSet.has(slotIdx) && (focusedReaderTermIndex === null || focusedReaderTermIndex === slotIdx);
    });

    const parsedBoundaryMode =
      parsed.boundaryMode ??
      (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');

    const canvasSummary = groupAndClassifyMatches({
      matches: termVisibleMatches,
      mode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
      boundaryMode: parsedBoundaryMode,
      termBoundaryModes: parsed.termBoundaryModes,
      reading: activeReading,
      ayahMetaMap,
      excludedForms,
      excludedOccurrenceIds,
      sortBy: resultsSortBy,
      filterText: '',
      dotlessSearch: readerDotlessSearchOption,
      includeDetachedWaw: visualSplitWaw,
    });

    // Build active verse highlight spans strictly for the currently displayed surah,
    // honoring both form-level and single-occurrence exclusions
    let currentSurahRawMatchesCount = 0;
    for (const m of termVisibleMatches) {
      if (m.surahNumber === selectedReaderSurah) {
        currentSurahRawMatchesCount++;
      }
    }

    map.clear();
    let currentSurahActiveMatchesCount = 0;
    let scopeActiveMatchesCount = 0;
    const scopeActiveProvs: MatchProvenance[] = [];
    const currentSurahActiveProvs: MatchProvenance[] = [];
    for (const group of canvasSummary.forms) {
      for (const occ of group.activeOccurrences) {
        scopeActiveMatchesCount++;
        scopeActiveProvs.push(occ.provenance);
        const spanEntry = {
          rawStart: occ.provenance.rawMatchStart,
          rawEnd: occ.provenance.rawMatchEnd,
          term: occ.queryTerm,
          termIndex: occ.termIndex,
        };
        const compositeKey = makeAyahKey(occ.surahNumber, occ.ayahNumber);
        const existingAll = allSpansMap.get(compositeKey) || [];
        existingAll.push(spanEntry);
        allSpansMap.set(compositeKey, existingAll);

        if (occ.surahNumber === selectedReaderSurah) {
          currentSurahActiveMatchesCount++;
          currentSurahActiveProvs.push(occ.provenance);
          const existing = map.get(occ.ayahNumber) || [];
          existing.push(spanEntry);
          map.set(occ.ayahNumber, existing);
        }
      }
    }

    const scopeActiveUniquePositionsCount = countUniquePhysicalSpans(scopeActiveProvs);
    const currentSurahActiveUniquePositionsCount = countUniquePhysicalSpans(currentSurahActiveProvs);

    return {
      parsedQuery: parsed,
      termResults,
      spansMap: map,
      allSpansMap,
      groupedSummary: canvasSummary,
      currentSurahRawMatchesCount,
      currentSurahActiveMatchesCount,
      currentSurahActiveUniquePositionsCount,
      scopeRawMatchesCount: termVisibleMatches.length,
      scopeActiveMatchesCount,
      scopeActiveUniquePositionsCount,
    };
  }, [
    searchEngine,
    activeSearchQuery,
    searchScope,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    activeReading,
    selectedReaderSurah,
    excludedReaderTermIndices,
    focusedReaderTermIndex,
    ayahMetaMap,
    excludedForms,
    excludedOccurrenceIds,
    resultsSortBy,
    readerDotlessSearchOption,
    isDotlessSearchEnabled ? activeProfile.hash : '',
    visualSplitWaw,
  ]);

  const filteredGroupedSummary = useMemo(() => {
    const trimmedFilter = resultsFilterText.trim();
    if (!trimmedFilter) return readerSearchData.groupedSummary;
    return {
      ...readerSearchData.groupedSummary,
      forms: readerSearchData.groupedSummary.forms.filter(group =>
        matchesSurfaceFormFilter(group.surfaceForm, resultsFilterText, {
          mode: unifiedSearch.searchMode,
          orthographicRules: unifiedSearch.orthographicRules,
          mushafRasmRules: unifiedSearch.mushafRasmRules,
          dotlessSearch: readerDotlessSearchOption,
          includeDetachedWaw: visualSplitWaw,
          isDetachedWawGroup: group.isDetachedWawGroup,
          detachedWawSlices: getDetachedWawGroupSlices(group),
        })
      ),
    };
  }, [
    readerSearchData.groupedSummary,
    resultsFilterText,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    readerDotlessSearchOption,
    visualSplitWaw,
  ]);

  const ayahMatchSpansMap = readerSearchData.spansMap;
  const isWholeQuranSearchActive = hasActiveTextSearch && searchScope === 'quran';

  // Grouped whole-Quran matching ayahs with progressive rendering limit
  const wholeQuranResults = useMemo(() => {
    if (!isWholeQuranSearchActive || readerSearchData.parsedQuery?.kind === 'invalid') {
      return buildWholeQuranSurahResultGroups([], new Map(), 0);
    }
    return buildWholeQuranSurahResultGroups(
      corpus,
      readerSearchData.allSpansMap,
      wholeQuranVisibleLimit
    );
  }, [
    isWholeQuranSearchActive,
    readerSearchData.parsedQuery,
    readerSearchData.allSpansMap,
    corpus,
    wholeQuranVisibleLimit,
  ]);

  // Filtered ayahs based on search query (surah mode)
  const filteredAyahs = useMemo(() => {
    const rawQ = activeSearchQuery.trim();
    if (!rawQ) return baseSurahAyahs;
    if (/^\d+$/.test(rawQ)) {
      const targetNum = parseInt(rawQ, 10);
      return baseSurahAyahs.filter(a => a.numberInSurah === targetNum);
    }
    if (readerSearchData.parsedQuery?.kind === 'invalid') {
      return [];
    }
    return baseSurahAyahs.filter(a => ayahMatchSpansMap.has(a.numberInSurah));
  }, [baseSurahAyahs, activeSearchQuery, ayahMatchSpansMap, readerSearchData.parsedQuery]);

  const isCliticsActive = isAnalyticalSplitActive(activeProfile);

  // إحصائيات الآيات المعروضة فقط (مفهرسة بمفتاح السورة:الآية لتفادي التصادم في عرض كامل القرآن)
  const ayahStatsMap = useMemo(() => {
    const map = new Map<string, { wordsCount: number; analyticalUnitsCount: number; charsCount: number }>();
    if (isWholeQuranSearchActive) {
      for (const group of wholeQuranResults.visibleGroups) {
        for (const ayah of group.visibleAyahs) {
          const rawText = ayah.textUthmani || ayah.textSimple || '';
          const analysis = analyzeTextWithStandard(rawText, activeProfile);
          const originalWords = tokenizeOriginalQuranWords(rawText);
          const analyticalUnits = tokenizeStatisticalUnits(rawText, activeProfile);
          map.set(makeAyahKey(group.surah.number, ayah.numberInSurah), {
            wordsCount: originalWords.length,
            analyticalUnitsCount: analyticalUnits.length,
            charsCount: analysis.totalUnits
          });
        }
      }
      return map;
    }
    for (const ayah of filteredAyahs) {
      const rawText = ayah.textUthmani || ayah.textSimple || '';
      const analysis = analyzeTextWithStandard(rawText, activeProfile);
      const originalWords = tokenizeOriginalQuranWords(rawText);
      const analyticalUnits = tokenizeStatisticalUnits(rawText, activeProfile);
      map.set(makeAyahKey(currentCorpusSurah.number, ayah.numberInSurah), {
        wordsCount: originalWords.length,
        analyticalUnitsCount: analyticalUnits.length,
        charsCount: analysis.totalUnits
      });
    }
    return map;
  }, [isWholeQuranSearchActive, wholeQuranResults.visibleGroups, filteredAyahs, activeProfile, currentCorpusSurah.number]);

  const fingerprintLetterSpansMap = useMemo(() => {
    if (hasActiveTextSearch || !selectedFingerprintItem) {
      return new Map<number, HighlightSpanInput[]>();
    }
    return buildSurahCategoryHighlightSpansMap(
      baseSurahAyahs,
      selectedFingerprintItem.id,
      activeProfile,
      selectedFingerprintItem.symbol
    );
  }, [hasActiveTextSearch, selectedFingerprintItem, baseSurahAyahs, activeProfile]);

  // تظليل الجزء المطابق بدقة UTF-16 عبر المحرك الموحد دون تقطيع اتصال الحروف
  const renderHighlightedVerseTokens = useCallback((rawAyahText: string, ayahNumber: number, surahNumber?: number) => {
    const transformed = transformQuranTextForDisplay(rawAyahText, effectiveDisplayOptions);
    const displayText = transformed.text;

    const wawPrefixRanges = visualSplitWaw
      ? mapWawPrefixRangesToDisplay(
          computeRawWawPrefixRanges(rawAyahText),
          displayText.length,
          transformed.mapSpan
        )
      : undefined;

    const spans = hasActiveTextSearch
      ? (surahNumber !== undefined
          ? readerSearchData.allSpansMap.get(makeAyahKey(surahNumber, ayahNumber))
          : ayahMatchSpansMap.get(ayahNumber))
      : fingerprintLetterSpansMap.get(ayahNumber);

    if (!spans || spans.length === 0) {
      if (!wawPrefixRanges || wawPrefixRanges.length === 0) {
        return displayText;
      }
      return buildWawVisualChunks(displayText, wawPrefixRanges).map((chunk) =>
        chunk.isWawPrefix ? (
          <span
            key={`${chunk.start}-${chunk.end}`}
            data-waw-prefix="true"
            className="me-[0.18em] text-[#1A5C5C] dark:text-[#C5A16A]"
          >
            {chunk.text}
          </span>
        ) : (
          <React.Fragment key={`${chunk.start}-${chunk.end}`}>
            {chunk.text}
          </React.Fragment>
        )
      );
    }

    const displaySpans = spans.map(transformed.mapSpan);
    return (
      <HighlightedQuranText
        text={displayText}
        spans={displaySpans}
        markClassName={!hasActiveTextSearch ? FINGERPRINT_HIGHLIGHT_CLASS : undefined}
        wawPrefixRanges={wawPrefixRanges}
      />
    );
  }, [hasActiveTextSearch, ayahMatchSpansMap, readerSearchData.allSpansMap, fingerprintLetterSpansMap, effectiveDisplayOptions, visualSplitWaw]);

  // التمرير التلقائي السلس والتمييز البصري المؤقت للآية المستهدفة
  useEffect(() => {
    const targetNum = targetAyah ?? targetReaderAyah;
    if (!targetNum) return;

    // مسح تصفية البحث إذا كانت نشطة لضمان عرض الآية المستهدفة ضمن DOM
    if (activeSearchQuery || searchInput) {
      handleClearSearch();
    }

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 15;

    const attemptScroll = () => {
      if (cancelled || !isMountedRef.current) return;
      const el = document.getElementById(`ayah-${targetNum}`);
      const isVisible = !!el && (el.offsetParent !== null || el.getClientRects().length > 0);
      if (el && isVisible) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setActiveAyahHover(targetNum);
        scheduleAyahHighlight(targetNum);

        if (setTargetReaderAyah) {
          setTargetReaderAyah(null);
        }
        if (onClearTargetAyah) {
          onClearTargetAyah();
        }
      } else if (attempts < maxAttempts) {
        attempts++;
        const delay = attempts <= 3 ? 50 : 100;
        if (scrollTimeoutRef.current) {
          clearTimeout(scrollTimeoutRef.current);
        }
        scrollTimeoutRef.current = setTimeout(attemptScroll, delay);
      }
    };

    const rAF = requestAnimationFrame(() => {
      attemptScroll();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rAF);
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
    };
  }, [selectedReaderSurah, targetAyah, targetReaderAyah, targetReaderAyahNonce, filteredAyahs, setTargetReaderAyah, onClearTargetAyah, activeSearchQuery, searchInput, handleClearSearch, scheduleAyahHighlight]);

  // الانتقال المباشر من لوحة نتائج البحث إلى السورة والآية المستهدفة دون إلغاء البحث أو فقدان حالة الإقصاءات
  useEffect(() => {
    if (!panelJumpTarget) return;
    if (panelJumpTarget.surahNumber !== selectedReaderSurah) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 20;

    const attemptPanelScroll = () => {
      if (cancelled || !isMountedRef.current) return;
      const el = document.getElementById(`ayah-${panelJumpTarget.ayahNumber}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setActiveAyahHover(panelJumpTarget.ayahNumber);
        scheduleAyahHighlight(panelJumpTarget.ayahNumber);
        setPanelJumpTarget(null);
      } else if (attempts < maxAttempts) {
        attempts++;
        if (scrollTimeoutRef.current) {
          clearTimeout(scrollTimeoutRef.current);
        }
        scrollTimeoutRef.current = setTimeout(attemptPanelScroll, attempts <= 4 ? 50 : 100);
      }
    };

    const rAF = requestAnimationFrame(attemptPanelScroll);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rAF);
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
    };
  }, [panelJumpTarget, selectedReaderSurah, filteredAyahs, scheduleAyahHighlight]);

  // معالجات تفاعل لوحة نتائج البحث (التوسيع، التحديد الجماعي، الإقصاء، الاسترجاع، الانتقال، وتغيير العرض)
  const handleToggleExpandForm = useCallback((surfaceForm: string) => {
    setExpandedForms(prev => {
      const next = new Set(prev);
      if (next.has(surfaceForm)) {
        next.delete(surfaceForm);
      } else {
        next.add(surfaceForm);
      }
      return next;
    });
  }, []);

  const handleToggleSelectForm = useCallback((surfaceForm: string) => {
    setSelectedForms(prev => {
      const next = new Set(prev);
      if (next.has(surfaceForm)) {
        next.delete(surfaceForm);
      } else {
        next.add(surfaceForm);
      }
      return next;
    });
  }, []);

  const handleSelectAllVisibleForms = useCallback((surfaceForms: string[]) => {
    setSelectedForms(new Set(surfaceForms));
  }, []);

  const handleClearSelectedForms = useCallback(() => {
    setSelectedForms(new Set());
  }, []);

  const handleExcludeForm = useCallback((surfaceForm: string) => {
    setExcludedForms(prev => {
      const next = new Set(prev);
      next.add(surfaceForm);
      return next;
    });
    setSelectedForms(prev => {
      if (!prev.has(surfaceForm)) return prev;
      const next = new Set(prev);
      next.delete(surfaceForm);
      return next;
    });
    setExpandedForms(prev => {
      if (!prev.has(surfaceForm)) return prev;
      const next = new Set(prev);
      next.delete(surfaceForm);
      return next;
    });
  }, []);

  const handleExcludeSelectedForms = useCallback(() => {
    if (selectedForms.size === 0) return;
    setExcludedForms(prev => {
      const next = new Set(prev);
      selectedForms.forEach(form => next.add(form));
      return next;
    });
    setExpandedForms(prev => {
      const next = new Set(prev);
      selectedForms.forEach(form => next.delete(form));
      return next;
    });
    setSelectedForms(new Set());
  }, [selectedForms]);

  const handleExcludeOccurrence = useCallback((occurrenceId: string) => {
    setExcludedOccurrenceIds(prev => {
      const next = new Set(prev);
      next.add(occurrenceId);
      return next;
    });
  }, []);

  const handleRestoreForm = useCallback((surfaceForm: string) => {
    setExcludedForms(prev => {
      const next = new Set(prev);
      next.delete(surfaceForm);
      return next;
    });
  }, []);

  const handleRestoreOccurrence = useCallback((occurrenceId: string) => {
    setExcludedOccurrenceIds(prev => {
      const next = new Set(prev);
      next.delete(occurrenceId);
      return next;
    });
  }, []);

  const handleRestoreAllExclusions = useCallback(() => {
    setExcludedForms(new Set());
    setExcludedOccurrenceIds(new Set());
  }, []);

  const handleScopeToSurah = useCallback(
    (surahNumber: number) => {
      const wasScrolledPastResults =
        (readingLayoutRef.current?.getBoundingClientRect().top ?? 0) < 0;
      setSearchScope('surah');
      if (surahNumber !== selectedReaderSurah) {
        setSelectedReaderSurah(surahNumber);
      }
      setWholeQuranVisibleLimit(WHOLE_QURAN_RESULTS_PAGE_SIZE);
      if (containerRef.current && containerRef.current.scrollTop > 0) {
        containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (wasScrolledPastResults) {
        requestAnimationFrame(() => {
          if (!isMountedRef.current) return;
          readingLayoutRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        });
      }
    },
    [selectedReaderSurah, setSelectedReaderSurah]
  );

  const handleJumpFromResultsPanel = useCallback(
    (surahNumber: number, ayahNumber: number) => {
      // في وضع كامل القرآن، النقر على موضع محدد يحصر العرض في سورة ذلك الموضع
      if (searchScope === 'quran') {
        setSearchScope('surah');
      }
      if (surahNumber !== selectedReaderSurah) {
        setSelectedReaderSurah(surahNumber);
      }
      setResultsDrawerOpen(false);
      setPanelJumpTarget({
        surahNumber,
        ayahNumber,
        nonce: Date.now(),
      });
    },
    [searchScope, selectedReaderSurah, setSelectedReaderSurah]
  );

  const preferredSidebarWidth =
    customSidebarWidth ??
    (hasActiveTextSearch
      ? READER_SIDEBAR_SEARCH_DEFAULT_WIDTH
      : READER_SIDEBAR_DEFAULT_WIDTH);
  const { effectiveSidebarWidth, maxInlineSidebarWidth } = useMemo(
    () =>
      computeReaderSidebarLayout({
        containerWidth: layoutContainerWidth,
        preferredSidebarWidth,
      }),
    [layoutContainerWidth, preferredSidebarWidth]
  );

  const handleStartSidebarResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (resizeCleanupRef.current) {
        resizeCleanupRef.current();
        resizeCleanupRef.current = null;
      }
      const startX = e.clientX;
      const startWidth = effectiveSidebarWidth;
      const maxWidth =
        maxInlineSidebarWidth > 0
          ? maxInlineSidebarWidth
          : READER_SIDEBAR_MAX_WIDTH;

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (!isMountedRef.current) return;
        const delta = startX - moveEvent.clientX;
        const clamped = Math.min(
          maxWidth,
          Math.max(READER_SIDEBAR_MIN_WIDTH, startWidth + delta)
        );
        setCustomSidebarWidth(clamped);
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        if (resizeCleanupRef.current === cleanup) {
          resizeCleanupRef.current = null;
        }
      };

      const onPointerUp = () => {
        cleanup();
      };

      resizeCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    },
    [effectiveSidebarWidth, maxInlineSidebarWidth]
  );

  // Navigate to a specific or prev/next surah while preserving the active search
  const handleSelectSurah = useCallback(
    (surahNumber: number) => {
      if (surahNumber < 1 || surahNumber > 114) return;
      clearHighlightTimer();
      setHighlightedAyah(null);
      setActiveAyahHover(null);
      setTargetAyahInput('');
      setPanelJumpTarget(null);
      if (searchScope === 'quran') {
        setSearchScope('surah');
      }
      setSelectedReaderSurah(surahNumber);
      setWholeQuranVisibleLimit(WHOLE_QURAN_RESULTS_PAGE_SIZE);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearHighlightTimer, searchScope, setSelectedReaderSurah]
  );

  const handlePrevSurah = () => {
    if (selectedReaderSurah > 1) {
      handleSelectSurah(selectedReaderSurah - 1);
    }
  };

  const handleNextSurah = () => {
    if (selectedReaderSurah < 114) {
      handleSelectSurah(selectedReaderSurah + 1);
    }
  };

  const handleJumpToAyah = (e: React.FormEvent) => {
    e.preventDefault();
    const ayahNum = parseInt(targetAyahInput, 10);
    if (!isNaN(ayahNum) && ayahNum >= 1 && ayahNum <= currentCorpusSurah.totalAyahs) {
      const el = document.getElementById(`ayah-${ayahNum}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setActiveAyahHover(ayahNum);
        scheduleAyahHighlight(ayahNum);
      }
      setTargetAyahInput('');
    }
  };

  // Reusable Sidebar & Drawer Content for Contextual Analysis (Compact & Scroll-Free)
  const renderSidebarContent = (showCollapseButton = false) => (
    <div className="space-y-2.5">
      {/* Card 1: بطاقة هوية السورة والبسملة والمعلومات الأساسية */}
      <ResearchCard padding="sm" className="relative space-y-2 overflow-hidden shadow-xs">
        <ManuscriptCorner position="top-right" />
        <ManuscriptCorner position="top-left" />

        {/* Top Meta Line: Number + Classification + Optional Collapse */}
        <div className="flex items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-1.5 text-xs font-sans-arabic">
          <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            السورة رقم {currentCorpusSurah.number}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#B8935F] dark:text-[#C5A16A] text-[11px] font-bold">
              {currentCorpusSurah.isMeccan ? 'مكية' : 'مدنية'}
            </span>
            {showCollapseButton && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                title="طي الشريط الجانبي"
                aria-label="طي الشريط الجانبي"
              >
                <PanelRightClose className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Surah Name in Arabic + English */}
        <div className="text-center space-y-0.5 py-0.5">
          <h2 className="font-heading text-2xl font-bold text-[#0F1419] dark:text-[#F4F0E7] tracking-normal leading-tight">
            {formatSurahName(currentCorpusSurah.name)}
          </h2>
          <p className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] font-sans">
            {currentCorpusSurah.englishName} · {currentCorpusSurah.englishNameTranslation}
          </p>
        </div>

        {/* Noble Basmalah Header (per active Mushaf methodology) */}
        {currentCorpusSurah.number === 1 ? (
          activeMushaf === 'kufi' ? (
            <div className="py-1 px-2 rounded-[5px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#1D2B29] text-center">
              <p className="text-[11px] text-[#1A5C5C] dark:text-[#C5A16A] font-sans-arabic leading-relaxed">
                البسملة هي الآية الأولى من سورة الفاتحة في العد الكوفي
              </p>
            </div>
          ) : (
            <div className="py-1 px-2 rounded-[5px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#1D2B29] text-center space-y-0.5">
              <p className={`font-quran ${quranFontModeClass} text-lg text-[#1A5C5C] dark:text-[#C5A16A] leading-relaxed`}>
                {basmalahDisplayText}
              </p>
              <p className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
                تُفتتح بها التلاوة ولا تُعدّ آية في العد المدني
              </p>
            </div>
          )
        ) : currentCorpusSurah.number === 9 ? (
          <div className="py-1 px-2 rounded-[4px] border border-[#DED8C9]/60 dark:border-[#33433F] bg-[#F7F4EA]/40 dark:bg-[#121C1B]/40 text-center">
            <p className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
              سورة براءة (التوبة) أُنزلت بلا بسملة
            </p>
          </div>
        ) : (
          <div className="py-1 px-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-center">
            <p className={`font-quran ${quranFontModeClass} text-lg text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed`}>
              {basmalahDisplayText}
            </p>
          </div>
        )}

        {/* Stats Grid: Ayahs, Words, Chars, Diversity */}
        <div className="grid grid-cols-2 gap-1.5 text-xs font-sans-arabic pt-0.5">
          <div className="p-1.5 rounded-[5px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center">
            <span className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
              {currentCorpusSurah.totalAyahs}
            </span>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-medium">عدد الآيات</span>
          </div>
          <div className="p-1.5 rounded-[5px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center">
            <span className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
              {currentStatsSurah.totalWords?.toLocaleString() || 0}
            </span>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-medium">كلمة قرآنية</span>
            {isCliticsActive && currentStatsSurah.totalAnalyticalUnits !== undefined && (
              <span className="text-[9px] text-[#1A5C5C] dark:text-[#79A9A0] font-mono tabular-nums mt-0.5">
                {currentStatsSurah.totalAnalyticalUnits.toLocaleString()} وحدة تحليلية
              </span>
            )}
          </div>
          <div className="p-1.5 rounded-[5px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center">
            <span className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
              {currentStatsSurah.totalChars?.toLocaleString() || 0}
            </span>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-medium">عدد الحروف</span>
          </div>
          <div className="p-1.5 rounded-[5px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center">
            <span className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
              {(() => {
                const rawTtr = isCliticsActive
                  ? (currentStatsSurah.analyticalVocabularyDiversity ?? currentStatsSurah.vocabularyDiversity)
                  : currentStatsSurah.vocabularyDiversity;
                return rawTtr
                  ? `${(rawTtr > 1 ? rawTtr : rawTtr * 100).toFixed(1)}%`
                  : '—';
              })()}
            </span>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-medium">التنوع المفرداتي</span>
          </div>
        </div>
      </ResearchCard>

      {/* Card 2: البصمة اللغوية للسورة (الحروف الموجودة والحروف الغائبة مع النسب والأشرطة البصرية) */}
      <ResearchCard padding="sm" className="space-y-2 shadow-xs">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-1.5 text-xs font-sans-arabic gap-1">
          <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 shrink-0">
            <Flame className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <span>البصمة اللغوية للسورة</span>
          </span>
          <span 
            className="font-mono tabular-nums px-1.5 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#1A2625] text-[#8C6B37] dark:text-[#C5A16A] border border-[#DED8C9]/60 dark:border-[#33433F]/60 whitespace-nowrap shrink-0"
            data-text-scale="fingerprint-badge"
            style={{ fontSize: 'calc(10px * var(--app-small-font-scale, 1.2))' }}
          >
            {surahFingerprint.present.length} من {surahFingerprint.allCategoriesCount} حرفاً
          </span>
        </div>

        {/* القسم الأول: الحروف الموجودة */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-sans-arabic gap-1">
            <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0] flex items-center gap-1 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470] shrink-0" />
              <span style={{ fontSize: 'var(--font-small-label)' }}>الحروف الموجودة</span>
              <span 
                className="font-mono font-bold"
                data-text-scale="fingerprint-badge"
                style={{ fontSize: 'calc(10px * var(--app-small-font-scale, 1.2))' }}
              >
                ({surahFingerprint.present.length})
              </span>
            </span>
            <span 
              className="text-[#7B8885] dark:text-[#8B9B96] shrink-0"
              data-text-scale="fingerprint-metric"
              style={{ fontSize: 'calc(9.5px * var(--app-small-font-scale, 1.2))' }}
            >
              مرتبة حسب التكرار
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {surahFingerprint.present.map((item) => {
              const isSelected = selectedFingerprintItem?.id === item.id;
              return (
                <button
                  key={item.symbol}
                  type="button"
                  aria-pressed={isSelected}
                  data-testid={`fingerprint-letter-${item.id}`}
                  data-selected={isSelected ? 'true' : 'false'}
                  onClick={() => handleToggleFingerprintLetter(item.id)}
                  title={
                    isSelected
                      ? `${item.label}: محدد للتدقيق البصري (اضغط لإلغاء التظليل) · ورد ${item.count.toLocaleString()} مرة بنسبة ${item.pct.toFixed(2)}% من إجمالي وحدات السورة (${surahFingerprint.totalUnits.toLocaleString()})`
                      : `${item.label}: ورد ${item.count.toLocaleString()} مرة بنسبة ${item.pct.toFixed(2)}% من إجمالي وحدات السورة (${surahFingerprint.totalUnits.toLocaleString()}) · اضغط لتظليل مواضعه`
                  }
                  className={`flex flex-col justify-center py-1 px-1.5 rounded-[4px] border transition-colors min-h-[22px] w-full text-right cursor-pointer ${
                    isSelected
                      ? 'border-[#B8935F] dark:border-[#C5A16A] bg-[#B8935F]/15 dark:bg-[#C5A16A]/20 ring-1 ring-[#B8935F]/70 dark:ring-[#C5A16A]/70 shadow-2xs'
                      : 'border-[#1A5C5C]/20 dark:border-[#2B7470]/30 bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C]/50 dark:hover:border-[#79A9A0]/60'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-1 leading-tight mb-0.5 min-w-0 w-full">
                    <div className="flex items-baseline gap-1 min-w-0 shrink">
                      <span 
                        className={`font-heading font-bold shrink-0 select-none ${
                          isSelected
                            ? 'text-[#1A5C5C] dark:text-[#C5A16A]'
                            : 'text-[#0F1419] dark:text-[#F4F0E7]'
                        }`}
                        style={{ fontSize: 'var(--font-small-base)' }}
                      >
                        {item.symbol}
                      </span>
                      <span 
                        className="font-mono text-[#53605E] dark:text-[#A8BCB9] tabular-nums whitespace-nowrap"
                        data-text-scale="fingerprint-metric"
                        style={{ fontSize: 'calc(9.5px * var(--app-small-font-scale, 1.2))' }}
                      >
                        {item.count.toLocaleString()}
                      </span>
                    </div>
                    <span 
                      className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums shrink-0 whitespace-nowrap" 
                      dir="ltr"
                      data-text-scale="fingerprint-metric"
                      style={{ fontSize: 'calc(9.5px * var(--app-small-font-scale, 1.2))' }}
                    >
                      {item.pct.toFixed(1)}%
                    </span>
                  </div>
                  {/* الشريط البصري للنسبة المئوية من إجمالي وحدات السورة */}
                  <div className="w-full bg-[#E5DFC9]/60 dark:bg-[#23302D] h-1 rounded-full overflow-hidden mt-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isSelected
                          ? 'bg-[#B8935F] dark:bg-[#C5A16A]'
                          : 'bg-[#1A5C5C] dark:bg-[#2B7470]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(item.count > 0 ? 2.5 : 0, item.pct))}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* القسم الثاني: الحروف الغائبة */}
        <div className="space-y-1 pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
          <div className="flex items-center justify-between font-sans-arabic gap-1">
            <span className="font-bold text-[#7B8885] dark:text-[#8B9B96] flex items-center gap-1 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#7B8885]/60 shrink-0" />
              <span style={{ fontSize: 'var(--font-small-label)' }}>الحروف الغائبة</span>
              <span 
                className="font-mono font-bold"
                data-text-scale="fingerprint-badge"
                style={{ fontSize: 'calc(10px * var(--app-small-font-scale, 1.2))' }}
              >
                ({surahFingerprint.absent.length})
              </span>
            </span>
            <span 
              className="text-[#7B8885] dark:text-[#8B9B96] shrink-0"
              data-text-scale="fingerprint-metric"
              style={{ fontSize: 'calc(9.5px * var(--app-small-font-scale, 1.2))' }}
            >
              لم ترد في السورة
            </span>
          </div>

          {surahFingerprint.absent.length > 0 ? (
            <div className="grid grid-cols-2 gap-1">
              {surahFingerprint.absent.map((item) => (
                <div
                  key={item.symbol}
                  title={`${item.label}: لم يرد في هذه السورة (0 مرة - 0%)`}
                  className="flex flex-col justify-center py-1 px-1.5 rounded-[4px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA]/40 dark:bg-[#121C1B]/40 text-[#7B8885] dark:text-[#8B9B96] transition-colors min-h-[22px]"
                >
                  <div className="flex items-baseline justify-between gap-1 leading-tight mb-0.5 min-w-0">
                    <div className="flex items-baseline gap-1 min-w-0 shrink">
                      <span 
                        className="font-heading font-bold opacity-75 shrink-0 select-none"
                        style={{ fontSize: 'var(--font-small-base)' }}
                      >
                        {item.symbol}
                      </span>
                      <span 
                        className="font-mono opacity-60 tabular-nums whitespace-nowrap"
                        data-text-scale="fingerprint-metric"
                        style={{ fontSize: 'calc(9.5px * var(--app-small-font-scale, 1.2))' }}
                      >
                        0
                      </span>
                    </div>
                    <span 
                      className="font-mono font-bold opacity-60 tabular-nums shrink-0 whitespace-nowrap" 
                      dir="ltr"
                      data-text-scale="fingerprint-metric"
                      style={{ fontSize: 'calc(9.5px * var(--app-small-font-scale, 1.2))' }}
                    >
                      0%
                    </span>
                  </div>
                  {/* شريط فارغ للحروف الغائبة */}
                  <div className="w-full bg-[#E5DFC9]/30 dark:bg-[#23302D]/40 h-1 rounded-full overflow-hidden mt-0.5">
                    <div className="w-0 h-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-1 px-2 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60 text-center text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
              جميع حروف الهجاء واردة في السورة (لا يوجد حرف غائب)
            </div>
          )}
        </div>
      </ResearchCard>
    </div>
  );

  return (
    <div className="space-y-5 pb-16">
      
      {/* 1. Compact Research Control Bar & Scroll Target */}
      <div 
        ref={topTargetRef}
        className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-2.5 sm:p-3 md:p-3.5 shadow-xs scroll-mt-20 overflow-visible"
      >
        {/* =========================================================================
            TIER 1: MOBILE VIEW (< 768px) - 4 STRUCTURED FUNCTIONAL GROUPS
            ========================================================================= */}
        <div className="flex md:hidden flex-col gap-2.5 w-full">
          
          {/* المجموعة الأولى: التنقل (اختيار السورة والتنقل بينها + الانتقال للآية) */}
          <div className="space-y-2 w-full">
            {/* اختيار السورة مع زري السابقة والتالية */}
            <div className="flex items-center gap-1.5 w-full">
              <button
                type="button"
                onClick={handlePrevSurah}
                disabled={selectedReaderSurah <= 1}
                className="p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#A8BCB9] disabled:opacity-30 shrink-0 cursor-pointer hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors"
                title="السورة السابقة"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <select
                value={selectedReaderSurah}
                onChange={(e) => handleSelectSurah(Number(e.target.value))}
                className="flex-1 min-w-0 py-2 px-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] cursor-pointer truncate"
              >
                {corpus.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.isMeccan ? 'مكية' : 'مدنية'} · {s.totalAyahs} آية)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleNextSurah}
                disabled={selectedReaderSurah >= 114}
                className="p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#A8BCB9] disabled:opacity-30 shrink-0 cursor-pointer hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors"
                title="السورة التالية"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* حقل تحديد الآية وزر الانتقال */}
            <form onSubmit={handleJumpToAyah} className="flex items-center gap-1.5 w-full">
              <input
                type="number"
                min="1"
                max={currentCorpusSurah.totalAyahs}
                placeholder={`رقم الآية (1 - ${currentCorpusSurah.totalAyahs})`}
                value={targetAyahInput}
                onChange={(e) => setTargetAyahInput(e.target.value)}
                className="flex-1 min-w-0 py-2 px-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-mono text-center text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470]"
              />
              <button
                type="submit"
                className="py-2 px-4 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] hover:bg-[#144848] dark:hover:bg-[#235F5B] text-white text-xs font-bold font-sans-arabic shrink-0 cursor-pointer shadow-2xs transition-colors"
              >
                انتقال
              </button>
            </form>
          </div>

          {/* المجموعة الثالثة: طريقة العرض (المصحف المتصل / الآيات المفصلة) */}
          <div className="w-full pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[6px] bg-[#EFECE2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] w-full text-xs font-sans-arabic">
              <button
                type="button"
                onClick={() => setReadingMode('verses')}
                className={`py-2 px-3 rounded-[5px] transition-all cursor-pointer flex items-center justify-center gap-1.5 font-bold ${
                  readingMode === 'verses'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white shadow-2xs'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
                title="عرض الآيات المفصلة"
              >
                <List className="w-3.5 h-3.5" />
                <span>الآيات المفصلة</span>
              </button>
              <button
                type="button"
                onClick={() => setReadingMode('mushaf')}
                className={`py-2 px-3 rounded-[5px] transition-all cursor-pointer flex items-center justify-center gap-1.5 font-bold ${
                  readingMode === 'mushaf'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-white shadow-2xs'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
                title="عرض المصحف المتصل"
              >
                <AlignJustify className="w-3.5 h-3.5" />
                <span>المصحف المتصل</span>
              </button>
            </div>
          </div>

          {/* المجموعة الرابعة: الأدوات والإعدادات (الخط، دليل الأداة، تحليلات السورة، بصمة السورة) */}
          <div className="space-y-2 w-full pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
            {/* الصف الأول للأدوات: التحكم بحجم الخط + دليل الأداة */}
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-xs font-mono p-0.5">
                <button
                  type="button"
                  onClick={() => setFontSize((prev) => Math.max(18, prev - 2))}
                  className="w-8 h-8 rounded flex items-center justify-center text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                  title="تصغير خط المصحف"
                >
                  A-
                </button>
                <span className="px-3 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                  {fontSize}
                </span>
                <button
                  type="button"
                  onClick={() => setFontSize((prev) => Math.min(38, prev + 2))}
                  className="w-8 h-8 rounded flex items-center justify-center text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                  title="تكبير خط المصحف"
                >
                  A+
                </button>
              </div>
            </div>

            {/* الصف الثاني للأدوات: تحليلات السورة + بصمة السورة في صف متوازن */}
            <div className="grid grid-cols-2 gap-2 w-full">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-[6px] border border-[#B8935F]/50 bg-[#F7F2E8] dark:bg-[#1D2B29] text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-bold font-sans-arabic transition-all shadow-xs cursor-pointer active:scale-95"
                title="معلومات وتحليلات السورة الإحصائية"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                <span>تحليلات السورة</span>
              </button>

              {onSelectSurahForAnalysis ? (
                <button
                  type="button"
                  onClick={() => onSelectSurahForAnalysis(selectedReaderSurah)}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-[6px] border border-[#1A5C5C] dark:border-[#2B7470] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold font-sans-arabic transition-all shadow-xs cursor-pointer active:scale-95 hover:bg-[#144848]"
                  title="الانتقال إلى تقرير بصمة السورة الكامل"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#C5A16A] shrink-0" />
                  <span>بصمة السورة</span>
                </button>
              ) : (
                <div />
              )}
            </div>
          </div>

        </div>

        {/* =========================================================================
            TIER 2: TABLET VIEW (768px <= width < 1280px) - 2 ORGANIZED ROWS
            ========================================================================= */}
        <div className="hidden md:flex xl:hidden flex-col gap-2.5 w-full">
          
          {/* Tablet Row 1: المجموعة الأولى (التنقل) */}
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 w-full">
            
            {/* المجموعة الأولى: التنقل */}
            <div className="flex items-center justify-between gap-2 min-w-0 w-full">
              {/* اختيار السورة مع زري السابقة والتالية */}
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={handlePrevSurah}
                  disabled={selectedReaderSurah <= 1}
                  className="p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                  title="السورة السابقة"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <select
                  value={selectedReaderSurah}
                  onChange={(e) => handleSelectSurah(Number(e.target.value))}
                  className="py-2 px-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] min-w-0 max-w-[260px] truncate"
                >
                  {corpus.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {formatSurahName(s.name)} ({s.isMeccan ? 'مكية' : 'مدنية'} · {s.totalAyahs} آية)
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleNextSurah}
                  disabled={selectedReaderSurah >= 114}
                  className="p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                  title="السورة التالية"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              {/* حقل تحديد الآية */}
              <form onSubmit={handleJumpToAyah} className="flex items-center gap-1 shrink-0">
                <input
                  type="number"
                  min="1"
                  max={currentCorpusSurah.totalAyahs}
                  placeholder={`الآية (1-${currentCorpusSurah.totalAyahs})`}
                  value={targetAyahInput}
                  onChange={(e) => setTargetAyahInput(e.target.value)}
                  className="w-24 py-2 px-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs text-center font-mono text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                />
                <button
                  type="submit"
                  className="py-2 px-3 rounded-[6px] border border-[#1A5C5C] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] text-xs font-bold font-sans-arabic transition-colors cursor-pointer shrink-0"
                >
                  انتقال
                </button>
              </form>
            </div>

          </div>

          {/* Tablet Row 2: المجموعة الثالثة (طريقة العرض) + المجموعة الرابعة (الأدوات والإعدادات) */}
          <div className="flex items-center justify-between gap-3 w-full pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
            
            {/* المجموعة الثالثة: طريقة العرض */}
            <div className="shrink-0">
              <SegmentedControl
                size="sm"
                value={readingMode}
                onChange={(val) => setReadingMode(val as 'verses' | 'mushaf')}
                options={[
                  { value: 'verses', label: 'الآيات المفصلة', icon: <List className="w-3.5 h-3.5" /> },
                  { value: 'mushaf', label: 'المصحف المتصل', icon: <AlignJustify className="w-3.5 h-3.5" /> },
                ]}
              />
            </div>

            {/* المجموعة الرابعة: الأدوات والإعدادات */}
            <div className="flex items-center gap-2 shrink-0">
              {/* التحكم بحجم الخط */}
              <div className="inline-flex items-center p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-xs font-mono shrink-0">
                <button
                  type="button"
                  onClick={() => setFontSize((prev) => Math.max(18, prev - 2))}
                  className="w-7 h-7 rounded flex items-center justify-center text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                  title="تصغير خط المصحف"
                >
                  A-
                </button>
                <span className="px-2 text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                  {fontSize}
                </span>
                <button
                  type="button"
                  onClick={() => setFontSize((prev) => Math.min(38, prev + 2))}
                  className="w-7 h-7 rounded flex items-center justify-center text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                  title="تكبير خط المصحف"
                >
                  A+
                </button>
              </div>

              {/* تحليلات السورة */}
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="flex items-center gap-1.5 py-1.5 px-3 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#1D2B29] text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 shrink-0"
                title="عرض معلومات وتحليلات السورة"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F]" />
                <span>تحليلات السورة</span>
              </button>

              {/* بصمة السورة */}
              {onSelectSurahForAnalysis && (
                <ResearchButton
                  variant="primary"
                  size="sm"
                  icon={<Sparkles className="w-3.5 h-3.5 text-[#C5A16A]" />}
                  onClick={() => onSelectSurahForAnalysis(selectedReaderSurah)}
                  className="shrink-0"
                >
                  بصمة السورة
                </ResearchButton>
              )}
            </div>

          </div>

        </div>

        {/* =========================================================================
            TIER 3: DESKTOP VIEW (>= 1280px) - PRESERVED EXACTLY AS CANONICAL DESKTOP
            ========================================================================= */}
        <div className="hidden xl:flex flex-row items-center justify-between gap-3 w-full">
          
          {/* Group 1 / Start: Surah Navigator & Picker + Jump to Ayah */}
          <div className="flex items-center gap-2 min-w-0">
            
            {/* Surah Selector with Prev / Next */}
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={handlePrevSurah}
                disabled={selectedReaderSurah <= 1}
                className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                title="السورة السابقة"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <select
                value={selectedReaderSurah}
                onChange={(e) => handleSelectSurah(Number(e.target.value))}
                className="py-1.5 px-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] min-w-0"
              >
                {corpus.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.isMeccan ? 'مكية' : 'مدنية'} · {s.totalAyahs} آية)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleNextSurah}
                disabled={selectedReaderSurah >= 114}
                className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
                title="السورة التالية"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Jump to Ayah Form */}
            <form onSubmit={handleJumpToAyah} className="flex items-center gap-1 shrink-0">
              <input
                type="number"
                min="1"
                max={currentCorpusSurah.totalAyahs}
                placeholder={`الآية (1-${currentCorpusSurah.totalAyahs})`}
                value={targetAyahInput}
                onChange={(e) => setTargetAyahInput(e.target.value)}
                className="w-28 py-1.5 px-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs text-center font-mono text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              />
              <button
                type="submit"
                className="py-1.5 px-3 rounded-[6px] border border-[#1A5C5C] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                انتقال
              </button>
            </form>
          </div>

          {/* Group 2 / End: Reading Mode, Font Adjusters & Analysis */}
          <div className="flex items-center gap-2 justify-end min-w-0">

            {/* Reading Mode Segmented Control */}
            <div className="shrink-0">
              <SegmentedControl
                size="sm"
                value={readingMode}
                onChange={(val) => setReadingMode(val as 'verses' | 'mushaf')}
                options={[
                  { value: 'verses', label: 'الآيات المفصلة', icon: <List className="w-3.5 h-3.5" /> },
                  { value: 'mushaf', label: 'المصحف المتصل', icon: <AlignJustify className="w-3.5 h-3.5" /> },
                ]}
              />
            </div>

            {/* Font Size Adjusters */}
            <div className="inline-flex items-center p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-xs font-mono shrink-0">
              <button
                type="button"
                onClick={() => setFontSize((prev) => Math.max(18, prev - 2))}
                className="w-6 h-6 rounded flex items-center justify-center text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                title="تصغير خط المصحف"
              >
                A-
              </button>
              <span className="px-1.5 text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                {fontSize}
              </span>
              <button
                type="button"
                onClick={() => setFontSize((prev) => Math.min(38, prev + 2))}
                className="w-6 h-6 rounded flex items-center justify-center text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                title="تكبير خط المصحف"
              >
                A+
              </button>
            </div>

            {/* Jump to Deep Surah Analysis Action */}
            {onSelectSurahForAnalysis && (
              <ResearchButton
                variant="primary"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#C5A16A]" />}
                onClick={() => onSelectSurahForAnalysis(selectedReaderSurah)}
                className="shrink-0"
              >
                بصمة السورة
              </ResearchButton>
            )}

          </div>

        </div>
      </div>

      {/* Unified Two-Mode Search Input, Mode Control & Advanced Normalization Rules Panel */}
      <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleExecuteSearch();
          }}
          dir="rtl"
          className="flex items-center gap-2 w-full min-w-0"
        >
          <DotlessSearchCheckbox
            testId="reader-dotless-search-checkbox"
            checked={dotlessSearchPrefs.searchDotsMode === 'dotless'}
            onChange={(checked) => setSearchDotsMode(checked ? 'dotless' : 'dotted')}
          />
          <div
            dir="rtl"
            className="flex items-center flex-1 min-w-0 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] focus-within:border-[#1A5C5C] dark:focus-within:border-[#2B7470] transition-colors overflow-hidden"
          >
            <Search className="w-3.5 h-3.5 text-[#7B8885] mr-3 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleExecuteSearch();
                }
              }}
              placeholder={
                searchScope === 'quran'
                  ? 'بحث في كامل القرآن الكريم (مثال: محمد / عيسى / ذلك الكتاب)'
                  : 'بحث في ألفاظ السورة (مثال: محمد / عيسى / ذلك الكتاب)'
              }
              title="بحث بكلمة مفردة، عبارة متتابعة، أو كلمات مستقلة مفصولة بـ /"
              className="flex-1 min-w-0 bg-transparent py-2 px-2 text-xs text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none"
              dir="rtl"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                title="مسح حقل البحث"
                aria-label="مسح حقل البحث"
                className="px-2 py-1 text-xs text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer shrink-0 transition-colors"
              >
                ✕
              </button>
            )}
            <button
              type="submit"
              className="my-1 ml-1 px-3 sm:px-3.5 py-1.5 rounded-[4px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#225F5C] text-[#F4F0E7] text-xs font-bold font-sans-arabic transition-all cursor-pointer shrink-0 whitespace-nowrap flex items-center gap-1.5 shadow-2xs active:scale-95"
              title="تنفيذ البحث (Enter)"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>بحث</span>
            </button>
          </div>
        </form>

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
          onInsertRasmChar={(ch) => setSearchInput(prev => prev + ch)}
          hideDotlessToggle={true}
          compact={true}
        />

        {isDotlessSearchEnabled && isDotlessStandardActive && (
          <div
            data-testid="reader-dotless-match-mode-control"
            className="flex flex-wrap items-center gap-2 pt-1"
            dir="rtl"
          >
            <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] whitespace-nowrap font-sans-arabic">
              نمط النون:
            </span>
            <SegmentedControl<'reader_dotless' | 'merged_noon' | 'category'>
              size="sm"
              value={dotlessSearchPrefs.dotlessMatchMode}
              onChange={(val) => setDotlessMatchMode(val)}
              options={[
                { value: 'reader_dotless', label: 'رسم القارئ' },
                { value: 'merged_noon', label: 'دمج شامل' },
                { value: 'category', label: 'فئات العد' },
              ]}
            />
          </div>
        )}

        {activeSearchQuery.trim() && (
          <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-2 text-xs text-[#0F1419] dark:text-[#F4F0E7]">
            {readerSearchData.parsedQuery?.kind === 'invalid' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-amber-700 dark:text-amber-300 font-bold">
                <span>{readerSearchData.parsedQuery.error}</span>
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="text-xs underline cursor-pointer"
                >
                  مسح البحث
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F]" />
                    {isDotlessSearchEnabled && (
                      <span
                        data-testid="reader-dotless-status-badge"
                        className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/25 text-[10px] font-bold"
                      >
                        بلا تنقيط · {readerDotlessNoonLabel}
                      </span>
                    )}
                    {readerSearchData.parsedQuery?.kind === 'phrase' && (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/25 text-[10px] font-bold">
                        عبارة متتابعة
                      </span>
                    )}
                    {readerSearchData.parsedQuery?.kind === 'multi_word' && (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 text-[10px] font-bold">
                        بحث متعدد ({readerSearchData.termResults.length} كلمات مستقلة)
                      </span>
                    )}
                    <span>
                      {isWholeQuranSearchActive ? (
                        <>
                          عرض <strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{wholeQuranResults.shownAyahs.toLocaleString()}</strong> من أصل <strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{wholeQuranResults.totalAyahs.toLocaleString()}</strong> آية في <strong className="font-bold tabular-nums">{wholeQuranResults.totalSurahs}</strong> سورة
                          {readerSearchData.scopeActiveUniquePositionsCount < wholeQuranResults.totalOccurrences ? (
                            <>
                              {' '}(<strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{readerSearchData.scopeActiveUniquePositionsCount.toLocaleString()}</strong> موضع فريد · {wholeQuranResults.totalOccurrences.toLocaleString()} تطابق)
                            </>
                          ) : (
                            <>
                              {' '}(<strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{wholeQuranResults.totalOccurrences.toLocaleString()}</strong> موضع نشط)
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          عرض <strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{filteredAyahs.length}</strong> آية في {formatSurahName(currentCorpusSurah.name)}
                          {readerSearchData.currentSurahActiveMatchesCount > 0 && (
                            readerSearchData.currentSurahActiveUniquePositionsCount < readerSearchData.currentSurahActiveMatchesCount ? (
                              <>
                                {' '}(<strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{readerSearchData.currentSurahActiveUniquePositionsCount.toLocaleString()}</strong> موضع فريد · {readerSearchData.currentSurahActiveMatchesCount.toLocaleString()} تطابق)
                              </>
                            ) : (
                              <>
                                {' '}(<strong className="font-bold tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{readerSearchData.currentSurahActiveMatchesCount}</strong> موضع نشط)
                              </>
                            )
                          )}
                        </>
                      )}
                      {' '}لـ «{activeSearchQuery.trim()}»
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {hasActiveTextSearch && (
                      <button
                        type="button"
                        data-testid="results-panel-toggle-btn"
                        onClick={handleToggleOrOpenResultsPanel}
                        aria-expanded={canShowInlineSidebar ? !sidebarCollapsed : resultsDrawerOpen}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] bg-[#1A5C5C] dark:bg-[#2B7470] hover:bg-[#144848] dark:hover:bg-[#235F5B] text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        <ListFilter className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {canShowInlineSidebar && !sidebarCollapsed
                            ? `إخفاء لوحة النتائج (${readerSearchData.groupedSummary.stats.totalFormsAfter})`
                            : `فتح لوحة النتائج (${readerSearchData.groupedSummary.stats.totalFormsAfter})`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="text-xs text-[#8C6B37] dark:text-[#C5A16A] underline font-bold cursor-pointer"
                    >
                      إلغاء التصفية
                    </button>
                  </div>
                </div>

                {readerSearchData.termResults.length > 1 && (() => {
                  const termFreq = new Map<string, number>();
                  for (const item of readerSearchData.termResults) {
                    termFreq.set(item.term, (termFreq.get(item.term) || 0) + 1);
                  }
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {readerSearchData.termResults.map((tr, idx) => {
                        const slotIdx = typeof tr.termIndex === 'number' ? tr.termIndex : idx;
                        const isExcluded = excludedReaderTermIndices.includes(slotIdx);
                        const isFocused = focusedReaderTermIndex === slotIdx;
                        const isDup = (termFreq.get(tr.term) || 0) > 1;
                        const label = isDup ? `${tr.term} (${slotIdx + 1})` : tr.term;
                        return (
                          <div
                            key={`${slotIdx}-${tr.term}`}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] border text-[11px] transition-colors ${
                              isExcluded
                                ? 'opacity-50 line-through bg-[#F1ECE0] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]'
                                : isFocused
                                ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470]'
                                : 'bg-white dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (isExcluded) return;
                                setFocusedReaderTermIndex(prev => (prev === slotIdx ? null : slotIdx));
                              }}
                              title={isFocused ? 'إظهار جميع الكلمات' : `تصفية آيات «${label}» فقط`}
                              className="font-bold cursor-pointer flex items-center gap-1"
                            >
                              <span>{label}</span>
                              <span className="font-mono text-[10px] opacity-80">({tr.totalMatches})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExcludedReaderTermIndices(prev =>
                                  prev.includes(slotIdx) ? prev.filter(x => x !== slotIdx) : [...prev, slotIdx]
                                );
                                if (focusedReaderTermIndex === slotIdx) setFocusedReaderTermIndex(null);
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
              </>
            )}
          </div>
        )}
      </div>

      {/* 2. Main Two-Column Reading Layout: Space-Aware Right Sidebar + Left Reading Canvas */}
      <div
        ref={readingLayoutRef}
        data-testid="reader-layout-container"
        data-sidebar-mode={canShowInlineSidebar ? 'inline' : 'fallback'}
        className={`flex items-start gap-4 sm:gap-5 w-full max-w-full min-w-0 scroll-mt-4 ${
          canShowInlineSidebar ? 'flex-row' : 'flex-col'
        }`}
      >
        
        {/* Right Sidebar (shown automatically whenever actual container space fits) */}
        {canShowInlineSidebar && (sidebarCollapsed ? (
          !hasActiveTextSearch ? (
            <aside
              data-testid="reader-sidebar-rail"
              className="flex flex-col items-center w-11 shrink-0 sticky top-20 self-start bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] py-2.5 gap-2.5"
            >
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#EFECE2] dark:hover:bg-[#1B2A28] cursor-pointer transition-colors"
                title="فتح اللوحة الجانبية"
                aria-label="فتح اللوحة الجانبية"
              >
                <PanelRightOpen className="w-4 h-4" />
              </button>
            </aside>
          ) : null
        ) : (
          <aside
            data-testid="reader-sidebar"
            className={`block shrink-0 self-start relative min-w-0 max-w-full [overflow-anchor:none] ${
              hasActiveTextSearch ? '' : 'sticky top-20'
            }`}
            style={{ width: `${effectiveSidebarWidth}px` }}
          >
            {/* RTL Left-edge Drag Handle for Resizing Panel Width */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="تغيير عرض اللوحة الجانبية"
              onPointerDown={handleStartSidebarResize}
              title="اسحب لتغيير عرض اللوحة"
              className="group absolute top-2 bottom-2 -left-2.5 w-3 cursor-col-resize z-20 flex items-center justify-center select-none"
            >
              <div className="w-[3px] h-12 rounded-full bg-[#DED8C9] dark:bg-[#33433F] group-hover:bg-[#1A5C5C] dark:group-hover:bg-[#C5A16A] transition-colors" />
            </div>

            {hasActiveTextSearch ? (
              <SearchResultsSidebarPanel
                variant="sidebar"
                query={activeSearchQuery}
                parsedQuery={readerSearchData.parsedQuery}
                unifiedSearch={unifiedSearch}
                searchMode={unifiedSearch.searchMode}
                dotlessSearch={readerDotlessSearchOption}
                includeDetachedWaw={visualSplitWaw}
                reading={activeReading}
                searchScope={searchScope}
                onSearchScopeChange={setSearchScope}
                currentSurahNumber={currentCorpusSurah.number}
                currentSurahName={currentCorpusSurah.name}
                summary={filteredGroupedSummary}
                sortBy={resultsSortBy}
                onSortByChange={setResultsSortBy}
                filterText={resultsFilterText}
                onFilterTextChange={setResultsFilterText}
                expandedForms={expandedForms}
                onToggleExpandForm={handleToggleExpandForm}
                selectedForms={selectedForms}
                onToggleSelectForm={handleToggleSelectForm}
                onSelectAllVisibleForms={handleSelectAllVisibleForms}
                onClearSelectedForms={handleClearSelectedForms}
                onExcludeForm={handleExcludeForm}
                onExcludeSelectedForms={handleExcludeSelectedForms}
                onExcludeOccurrence={handleExcludeOccurrence}
                onRestoreForm={handleRestoreForm}
                onRestoreOccurrence={handleRestoreOccurrence}
                onRestoreAllExclusions={handleRestoreAllExclusions}
                onJumpToOccurrence={handleJumpFromResultsPanel}
                onClearSearch={handleClearSearch}
                onCollapsePanel={() => setSidebarCollapsed(true)}
              />
            ) : (
              renderSidebarContent(true)
            )}
          </aside>
        ))}

        {/* Left Column: Quran Reading Canvas (Occupies full width in fallback mode and flexible remaining width when inline sidebar fits) */}
        <main className="flex-1 w-full max-w-full min-w-0 space-y-4">
          
          {/* In space-constrained fallback mode: show Surah Information Card ONLY before search */}
          {!hasActiveTextSearch && !canShowInlineSidebar && (
            <div
              data-testid="reader-surah-fallback-card"
              className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3.5 sm:p-4 space-y-3.5 shadow-xs w-full max-w-full min-w-0"
            >
              {/* 1. Header Row: Surah Name, Classification, Index, English Translation & Letters Drawer Trigger */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 pb-2.5">
                <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap min-w-0">
                  <h2 className="font-heading text-2xl font-bold text-[#0F1419] dark:text-[#F4F0E7] leading-tight">
                    {formatSurahName(currentCorpusSurah.name)}
                  </h2>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-bold shrink-0">
                    {currentCorpusSurah.isMeccan ? 'مكية' : 'مدنية'}
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[#1A5C5C] dark:text-[#4FB7B2] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 border border-[#1A5C5C]/25 px-2 py-0.5 rounded-[4px] shrink-0">
                    #{currentCorpusSurah.number}
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap min-w-0">
                  <div className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic flex items-center gap-1.5 min-w-0">
                    <span>{currentCorpusSurah.englishName}</span>
                    <span className="opacity-50">·</span>
                    <span>{currentCorpusSurah.englishNameTranslation}</span>
                  </div>
                  <button
                    type="button"
                    data-testid="fallback-open-analysis-btn"
                    onClick={() => setMobileDrawerOpen(true)}
                    className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-[6px] border border-[#B8935F]/50 bg-[#F7F2E8] dark:bg-[#1D2B29] text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-bold font-sans-arabic transition-colors shadow-xs cursor-pointer hover:bg-[#EFE8D8] dark:hover:bg-[#233431] shrink-0"
                    title="عرض معلومات وتحليلات السورة والحروف وإحصاءاتها"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] shrink-0" />
                    <span>الحروف والإحصاءات</span>
                  </button>
                </div>
              </div>

              {/* 2. The Three Statistics: Equally Divided (3 Columns), Bold Hero Numbers, Separated Labels */}
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {/* Stat 1: عدد الآيات */}
                <div className="p-2 sm:p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center transition-colors">
                  <span className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
                    {currentCorpusSurah.totalAyahs}
                  </span>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic mt-1 font-medium">
                    عدد الآيات
                  </span>
                </div>

                {/* Stat 2: الكلمات القرآنية (والوحدات التحليلية عند التفعيل) */}
                <div className="p-2 sm:p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center transition-colors">
                  <span className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
                    {currentStatsSurah.totalWords?.toLocaleString() || 0}
                  </span>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic mt-1 font-medium">
                    كلمة قرآنية
                  </span>
                  {isCliticsActive && currentStatsSurah.totalAnalyticalUnits !== undefined && (
                    <span className="text-[10px] text-[#1A5C5C] dark:text-[#79A9A0] font-mono tabular-nums mt-0.5">
                      {currentStatsSurah.totalAnalyticalUnits.toLocaleString()} وحدة تحليلية
                    </span>
                  )}
                </div>

                {/* Stat 3: عدد الحروف */}
                <div className="p-2 sm:p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F] text-center flex flex-col items-center justify-center transition-colors">
                  <span className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] leading-none">
                    {currentStatsSurah.totalChars?.toLocaleString() || 0}
                  </span>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic mt-1 font-medium">
                    عدد الحروف
                  </span>
                </div>
              </div>

              {/* 3. Basmalah Section: Quiet & Faithful to Active Mushaf Methodology */}
              {currentCorpusSurah.number === 9 ? (
                <div className="pt-2 text-center border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                  <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
                    سورة براءة (التوبة) أُنزلت بلا بسملة
                  </p>
                </div>
              ) : currentCorpusSurah.number === 1 ? (
                activeMushaf === 'kufi' ? (
                  <div className="pt-2 text-center border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                    <p className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
                      تُعدّ البسملة الآية الأولى من سورة الفاتحة في المصحف الكوفي (حفص)
                    </p>
                  </div>
                ) : (
                  <div className="pt-2.5 sm:pt-3 text-center border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 space-y-1">
                    <p className={`font-quran ${quranFontModeClass} text-xl text-[#1A5C5C] dark:text-[#C5A16A] leading-relaxed select-text`}>
                      {basmalahDisplayText}
                    </p>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic">
                      تُفتتح بها التلاوة ولا تُعدّ آيةً مستقلة في المصحف المدني (ورش)
                    </p>
                  </div>
                )
              ) : (
                <div className="pt-2.5 sm:pt-3 text-center border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                  <p className={`font-quran ${quranFontModeClass} text-xl text-[#1A5C5C] dark:text-[#C5A16A] leading-relaxed select-text`}>
                    {basmalahDisplayText}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Quran Reader Visual Display Controls Bar (isolated from raw corpus & stats) */}
          <div
            aria-label="خيارات عرض النص القرآني"
            className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] font-sans-arabic"
          >
            <div className="flex flex-wrap items-center gap-3">
              {isDotlessStandardActive && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] whitespace-nowrap">
                    النقط:
                  </span>
                  <SegmentedControl<'dotted' | 'dotless'>
                    size="sm"
                    value={dotlessEnabled ? 'dotless' : 'dotted'}
                    onChange={(val) => setDotlessEnabled(val === 'dotless')}
                    options={[
                      { value: 'dotted', label: 'منقوط' },
                      { value: 'dotless', label: 'غير منقوط' },
                    ]}
                  />
                </div>
              )}
              {(isDotlessSearchEnabled || isDotlessStandardActive) && (
                <span
                  className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#C5A16A] whitespace-nowrap"
                  data-testid="reader-dotless-search-indicator"
                >
                  {isDotlessSearchEnabled
                    ? 'البحث يطابق الرسم غير المنقوط'
                    : 'البحث يطابق الحروف المنقوطة'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="reader-waw-split-toggle"
                aria-pressed={visualSplitWaw}
                onClick={() => setVisualSplitWaw((prev) => !prev)}
                title="فصل الواو البادئة المستقلة بصريًا وتضمينها في نتائج البحث عن «و » دون تغيير النص القرآني أو النسخ"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  visualSplitWaw
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#1A5C5C] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#0F1419] shadow-xs'
                    : 'border-[#DED8C9] dark:border-[#33433F] bg-white/80 dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    visualSplitWaw
                      ? 'bg-[#E5C997] dark:bg-[#1A5C5C]'
                      : 'bg-[#B8B0A0] dark:bg-[#4A5B56]'
                  }`}
                />
                <span>فصل الواو المتصلة</span>
              </button>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] whitespace-nowrap">
                  التشكيل:
                </span>
                <SegmentedControl<'keep' | 'strip'>
                  size="sm"
                  value={stripTashkeel ? 'strip' : 'keep'}
                  onChange={(val) => setStripTashkeel(val === 'strip')}
                  options={[
                    { value: 'keep', label: 'بالتشكيل' },
                    { value: 'strip', label: 'بدون تشكيل' },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Whole-Quran Active Search Summary Banner */}
          {isWholeQuranSearchActive && readerSearchData.parsedQuery?.kind !== 'invalid' && wholeQuranResults.totalAyahs > 0 && (
            <div
              data-testid="whole-quran-results-banner"
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[8px] border border-[#1A5C5C]/30 dark:border-[#4FB7B2]/30 bg-[#1A5C5C]/6 dark:bg-[#1A5C5C]/15 font-sans-arabic"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                <Globe className="w-4 h-4 text-[#1A5C5C] dark:text-[#4FB7B2] shrink-0" />
                <span className="font-bold">نتائج القرآن كاملًا</span>
                <span className="text-[#B8935F]">·</span>
                <span className="tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">{wholeQuranResults.totalAyahs.toLocaleString()}</strong> آية في{' '}
                  <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">{wholeQuranResults.totalSurahs}</strong> سورة
                  {' '}
                  {readerSearchData.scopeActiveUniquePositionsCount < wholeQuranResults.totalOccurrences
                    ? `(${readerSearchData.scopeActiveUniquePositionsCount.toLocaleString()} موضع فريد · ${wholeQuranResults.totalOccurrences.toLocaleString()} تطابق)`
                    : `(${wholeQuranResults.totalOccurrences.toLocaleString()} موضع)`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSearchScope('surah')}
                className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#EFECE2] dark:hover:bg-[#1F302E] cursor-pointer transition-colors"
              >
                حصر في {formatSurahName(currentCorpusSurah.name)}
              </button>
            </div>
          )}

          <div
            ref={containerRef}
            className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] overflow-hidden"
          >
            {(isWholeQuranSearchActive ? wholeQuranResults.totalAyahs === 0 : filteredAyahs.length === 0) ? (
              <div className="p-8 text-center space-y-3 font-sans-arabic">
                {readerSearchData.parsedQuery?.kind === 'invalid' ? (
                  <>
                    <p className="text-sm font-bold text-amber-700 dark:text-amber-300">
                      {readerSearchData.parsedQuery.error}
                    </p>
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      className="px-4 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                    >
                      مسح الاستعلام
                    </button>
                  </>
                ) : isWholeQuranSearchActive ? (
                  readerSearchData.scopeRawMatchesCount > 0 && readerSearchData.scopeActiveMatchesCount === 0 ? (
                    <>
                      <p className="text-sm text-[#53605E] dark:text-[#A8BCB9]">
                        تم إقصاء جميع المواضع المطابقة في القرآن كاملًا حاليًا.
                      </p>
                      <button
                        type="button"
                        onClick={handleRestoreAllExclusions}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استرجاع النتائج المقصاة</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-[#53605E] dark:text-[#A8BCB9]">
                        لا توجد آيات مطابقة لـ «{activeSearchQuery.trim()}» في القرآن كاملًا.
                      </p>
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="px-4 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                      >
                        إلغاء البحث
                      </button>
                    </>
                  )
                ) : hasActiveTextSearch &&
                  readerSearchData.currentSurahRawMatchesCount > 0 &&
                  readerSearchData.currentSurahActiveMatchesCount === 0 ? (
                  <>
                    <p className="text-sm text-[#53605E] dark:text-[#A8BCB9]">
                      تم إقصاء جميع المواضع المطابقة في {formatSurahName(currentCorpusSurah.name)} حاليًا.
                    </p>
                    <button
                      type="button"
                      onClick={handleRestoreAllExclusions}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استرجاع النتائج المقصاة</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-[#53605E] dark:text-[#A8BCB9]">
                      لا توجد آيات مطابقة لـ «{activeSearchQuery.trim()}» في {formatSurahName(currentCorpusSurah.name)}.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {searchScope === 'surah' && (
                        <button
                          type="button"
                          onClick={() => setSearchScope('quran')}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>البحث في القرآن كاملًا</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="px-4 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                      >
                        إلغاء البحث
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
            {/* MODE 1: VERSE BY VERSE (Surah or Whole-Quran grouped by surah) */}
            {readingMode === 'verses' && (
              <div
                data-testid={isWholeQuranSearchActive ? 'whole-quran-verses-list' : undefined}
                className={isWholeQuranSearchActive ? undefined : 'divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]'}
              >
                {(isWholeQuranSearchActive
                  ? wholeQuranResults.visibleGroups
                  : [{
                      surah: currentCorpusSurah,
                      totalMatchingAyahs: filteredAyahs.length,
                      totalMatchingOccurrences: 0,
                      ayahs: filteredAyahs,
                      visibleAyahs: filteredAyahs,
                      isTruncated: false,
                    }]
                ).map((group) => (
                  <React.Fragment key={group.surah.number}>
                    {isWholeQuranSearchActive && (
                      <div
                        data-testid={`whole-quran-surah-group-${group.surah.number}`}
                        className="px-4 sm:px-6 py-2.5 bg-[#EFECE2]/85 dark:bg-[#121C1B] border-y first:border-t-0 border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 font-sans-arabic"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h3 className="font-heading text-base sm:text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {formatSurahName(group.surah.name)}
                          </h3>
                          <span className="text-[11px] font-mono font-bold text-[#1A5C5C] dark:text-[#4FB7B2] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 border border-[#1A5C5C]/25 px-1.5 py-0.5 rounded-[4px]">
                            #{group.surah.number}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-bold">
                            {group.surah.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                          <span className="text-[11px] tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                            {group.isTruncated
                              ? `${group.visibleAyahs.length} من ${group.totalMatchingAyahs} آية`
                              : `${group.totalMatchingAyahs} آية`}{' '}
                            · {group.totalMatchingOccurrences} موضع
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleScopeToSurah(group.surah.number)}
                          className="px-2.5 py-1 rounded-[5px] border border-[#B8935F]/45 bg-[#FBF9F2] dark:bg-[#172322] text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E7E2D4] dark:hover:bg-[#1E2E2C] cursor-pointer transition-colors"
                        >
                          حصر في هذه السورة
                        </button>
                      </div>
                    )}

                    <div className={isWholeQuranSearchActive ? 'divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]' : undefined}>
                      {group.visibleAyahs.map((ayah) => {
                        const ayahKey = makeAyahKey(group.surah.number, ayah.numberInSurah);
                        const isHovered = isWholeQuranSearchActive
                          ? activeWholeQuranHoverKey === ayahKey
                          : activeAyahHover === ayah.numberInSurah;
                        const isHighlighted = !isWholeQuranSearchActive && highlightedAyah === ayah.numberInSurah;
                        const ayahStat = ayahStatsMap.get(ayahKey) || { wordsCount: 0, analyticalUnitsCount: 0, charsCount: 0 };

                        return (
                          <div
                            key={isWholeQuranSearchActive ? ayahKey : ayah.numberInSurah}
                            id={isWholeQuranSearchActive ? `ayah-${group.surah.number}-${ayah.numberInSurah}` : `ayah-${ayah.numberInSurah}`}
                            onMouseEnter={() =>
                              isWholeQuranSearchActive
                                ? setActiveWholeQuranHoverKey(ayahKey)
                                : setActiveAyahHover(ayah.numberInSurah)
                            }
                            onMouseLeave={() =>
                              isWholeQuranSearchActive
                                ? setActiveWholeQuranHoverKey(null)
                                : setActiveAyahHover(null)
                            }
                            className={`p-4 sm:p-6 transition-all duration-300 relative ${
                              isHighlighted
                                ? 'bg-[#B8935F]/15 dark:bg-[#B8935F]/20 ring-2 ring-[#B8935F] shadow-lg rounded-[6px] z-10'
                                : isHovered
                                ? 'bg-[#F4F0E4]/60 dark:bg-[#1E2D2C]/60'
                                : ''
                            }`}
                          >
                            {/* Quiet Verse Annotation Bar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#DED8C9]/40 dark:border-[#33433F]/50 text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                  {isWholeQuranSearchActive
                                    ? `${formatSurahName(group.surah.name)} · الآية ${ayah.numberInSurah}`
                                    : `الآية ${ayah.numberInSurah}`}
                                </span>
                                {isHighlighted && (
                                  <span className="animate-pulse text-[10px] font-bold px-2 py-0.5 rounded bg-[#B8935F] text-white shadow-2xs">
                                    الموضع المستهدف
                                  </span>
                                )}
                                <span className="text-[#B8935F]/60">·</span>
                                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                                  موقعها {ayah.numberInQuran} في المصحف
                                </span>
                                <span className="text-[#B8935F]/60 hidden sm:inline">·</span>
                                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] hidden sm:inline">
                                  جزء {ayah.juz} · صفحة {ayah.page}
                                </span>
                              </div>

                              <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                <span>{ayahStat.wordsCount} كلمة قرآنية</span>
                                {isCliticsActive && (
                                  <>
                                    <span>·</span>
                                    <span className="text-[#1A5C5C] dark:text-[#79A9A0]">{ayahStat.analyticalUnitsCount} وحدة تحليلية</span>
                                  </>
                                )}
                                <span>·</span>
                                <span>{ayahStat.charsCount} حرفاً</span>
                              </div>
                            </div>

                            {/* Quranic Text Display */}
                            <div
                              className={`font-quran ${quranFontModeClass} text-right leading-[2.4] sm:leading-[2.6]`}
                              style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                            >
                              <span className="text-[#0F1419] dark:text-[#F4F0E7]">
                                {renderHighlightedVerseTokens(
                                  ayah.textUthmani || ayah.textSimple || '',
                                  ayah.numberInSurah,
                                  isWholeQuranSearchActive ? group.surah.number : undefined
                                )}
                              </span>

                              {/* Gold Geometric Verse Marker */}
                              <span className="inline-block mx-2 align-middle">
                                <VerseNumberMedallion number={ayah.numberInSurah} isHovered={isHovered} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* MODE 2: CONTINUOUS MUSHAF READING VIEW (Surah or Whole-Quran with surah dividers) */}
            {readingMode === 'mushaf' && (
              <div
                data-testid={isWholeQuranSearchActive ? 'whole-quran-mushaf-list' : undefined}
                className={isWholeQuranSearchActive ? 'divide-y divide-[#DED8C9] dark:divide-[#33433F]' : undefined}
              >
                {(isWholeQuranSearchActive
                  ? wholeQuranResults.visibleGroups
                  : [{
                      surah: currentCorpusSurah,
                      totalMatchingAyahs: filteredAyahs.length,
                      totalMatchingOccurrences: 0,
                      ayahs: filteredAyahs,
                      visibleAyahs: filteredAyahs,
                      isTruncated: false,
                    }]
                ).map((group) => (
                  <section
                    key={group.surah.number}
                    data-testid={isWholeQuranSearchActive ? `whole-quran-mushaf-group-${group.surah.number}` : undefined}
                  >
                    {isWholeQuranSearchActive && (
                      <div className="px-4 sm:px-6 py-2.5 bg-[#EFECE2]/85 dark:bg-[#121C1B] border-b border-[#DED8C9]/80 dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 font-sans-arabic">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h3 className="font-heading text-base sm:text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {formatSurahName(group.surah.name)}
                          </h3>
                          <span className="text-[11px] font-mono font-bold text-[#1A5C5C] dark:text-[#4FB7B2] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 border border-[#1A5C5C]/25 px-1.5 py-0.5 rounded-[4px]">
                            #{group.surah.number}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-bold">
                            {group.surah.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                          <span className="text-[11px] tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                            {group.isTruncated
                              ? `${group.visibleAyahs.length} من ${group.totalMatchingAyahs} آية`
                              : `${group.totalMatchingAyahs} آية`}{' '}
                            · {group.totalMatchingOccurrences} موضع
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleScopeToSurah(group.surah.number)}
                          className="px-2.5 py-1 rounded-[5px] border border-[#B8935F]/45 bg-[#FBF9F2] dark:bg-[#172322] text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E7E2D4] dark:hover:bg-[#1E2E2C] cursor-pointer transition-colors"
                        >
                          حصر في هذه السورة
                        </button>
                      </div>
                    )}

                    <div className={isWholeQuranSearchActive ? 'p-5 sm:p-8' : 'p-5 sm:p-8 md:p-10'}>
                      <div
                        className={`font-quran ${quranFontModeClass} leading-[2.5] sm:leading-[2.8] text-justify text-right text-[#0F1419] dark:text-[#F4F0E7]`}
                        style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                      >
                        {group.visibleAyahs.map((ayah) => {
                          const ayahKey = makeAyahKey(group.surah.number, ayah.numberInSurah);
                          const isHovered = isWholeQuranSearchActive
                            ? activeWholeQuranHoverKey === ayahKey
                            : activeAyahHover === ayah.numberInSurah;
                          const isHighlighted = !isWholeQuranSearchActive && highlightedAyah === ayah.numberInSurah;
                          const stat = ayahStatsMap.get(ayahKey);

                          return (
                            <React.Fragment key={isWholeQuranSearchActive ? ayahKey : ayah.numberInSurah}>
                              <span
                                id={isWholeQuranSearchActive ? `ayah-${group.surah.number}-${ayah.numberInSurah}` : `ayah-${ayah.numberInSurah}`}
                                onMouseEnter={() =>
                                  isWholeQuranSearchActive
                                    ? setActiveWholeQuranHoverKey(ayahKey)
                                    : setActiveAyahHover(ayah.numberInSurah)
                                }
                                onMouseLeave={() =>
                                  isWholeQuranSearchActive
                                    ? setActiveWholeQuranHoverKey(null)
                                    : setActiveAyahHover(null)
                                }
                                className={`transition-all duration-300 px-1 py-0.5 rounded cursor-pointer ${
                                  isHighlighted
                                    ? 'bg-[#B8935F]/35 dark:bg-[#B8935F]/45 ring-2 ring-[#B8935F] shadow-sm font-semibold'
                                    : isHovered
                                    ? 'bg-[#B8935F]/20'
                                    : ''
                                }`}
                                title={`${isWholeQuranSearchActive ? `${formatSurahName(group.surah.name)} · ` : ''}الآية ${ayah.numberInSurah} (${stat?.wordsCount ?? 0} كلمة قرآنية${isCliticsActive ? ` · ${stat?.analyticalUnitsCount ?? 0} وحدة تحليلية` : ''} · ${stat?.charsCount ?? 0} حرفاً)`}
                              >
                                {renderHighlightedVerseTokens(
                                  ayah.textUthmani || ayah.textSimple || '',
                                  ayah.numberInSurah,
                                  isWholeQuranSearchActive ? group.surah.number : undefined
                                )}
                              </span>
                              <span className="inline-block mx-1.5 align-middle">
                                <VerseNumberMedallion number={ayah.numberInSurah} isHovered={isHovered || isHighlighted} />
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                ))}
              </div>
            )}
              </>
            )}
          </div>

          {/* Bottom Bar: Progressive Load More in whole-Quran search OR Surah Paging Bar */}
          {isWholeQuranSearchActive ? (
            wholeQuranResults.totalAyahs > 0 && (
              <div
                data-testid="whole-quran-pagination-bar"
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] font-sans-arabic"
              >
                <span className="text-xs tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  عرض <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">{wholeQuranResults.shownAyahs.toLocaleString()}</strong> من أصل{' '}
                  <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">{wholeQuranResults.totalAyahs.toLocaleString()}</strong> آية في{' '}
                  <strong className="font-mono text-[#1A5C5C] dark:text-[#4FB7B2]">{wholeQuranResults.totalSurahs}</strong> سورة
                </span>

                <div className="flex items-center gap-2">
                  {wholeQuranResults.remainingAyahs > 0 && (
                    <button
                      type="button"
                      data-testid="whole-quran-load-more-btn"
                      onClick={() =>
                        setWholeQuranVisibleLimit((prev) => prev + WHOLE_QURAN_RESULTS_PAGE_SIZE)
                      }
                      className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#348884] text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      عرض المزيد (+{Math.min(WHOLE_QURAN_RESULTS_PAGE_SIZE, wholeQuranResults.remainingAyahs)})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={scrollToTop}
                    className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors"
                  >
                    العودة للأعلى
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="flex items-center justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={handlePrevSurah}
                disabled={selectedReaderSurah <= 1}
                className="py-2 px-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-bold text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السورة السابقة: {selectedReaderSurah > 1 ? formatSurahName(corpus[selectedReaderSurah - 2].name) : ''}</span>
              </button>

              <span className="text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                {selectedReaderSurah} / 114
              </span>

              <button
                type="button"
                onClick={handleNextSurah}
                disabled={selectedReaderSurah >= 114}
                className="py-2 px-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-bold text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 cursor-pointer"
              >
                <span>السورة التالية: {selectedReaderSurah < 114 ? formatSurahName(corpus[selectedReaderSurah].name) : ''}</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}
        </main>

      </div>

      {/* Floating Scroll-To-Top Button */}
      <div
        className={`fixed z-40 transition-all duration-300 ease-in-out ${
          showScrollTop
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        } bottom-6 left-5 lg:bottom-8 lg:left-8`}
      >
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="العودة إلى أعلى الصفحة"
          title="العودة إلى أعلى الصفحة (تغيير السورة)"
          className="group flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#348884] text-[#F4F0E7] border border-[#B8935F]/60 dark:border-[#C5A16A]/60 shadow-md hover:shadow-lg active:scale-90 transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#B8935F]/60 select-none"
        >
          <ArrowUp className="w-5 h-5 text-[#F4F0E7] group-hover:-translate-y-0.5 transition-transform duration-150" />
        </button>
      </div>

      {/* Accessible Analysis Drawer / Sheet (shown when inline sidebar cannot fit) */}
      {mobileDrawerOpen && !canShowInlineSidebar && (
        <div className="fixed inset-0 z-50">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/65 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          {/* Slide-up Sheet */}
          <div 
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-drawer-title"
            className="fixed inset-x-0 bottom-0 max-h-[85vh] bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic border-t border-[#DED8C9] dark:border-[#33433F] rounded-t-[8px] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
          >
            {/* Drawer Header */}
            <div className="p-3.5 border-b border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between bg-[#FBF9F2] dark:bg-[#172322]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/30 border border-[#B8935F]/40 flex items-center justify-center text-[#1A5C5C] dark:text-[#C5A16A]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="mobile-drawer-title" className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    تحليلات {formatSurahName(currentCorpusSurah.name)}
                  </h3>
                  <p className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] font-sans">
                    السورة {currentCorpusSurah.number} · {currentCorpusSurah.isMeccan ? 'مكية' : 'مدنية'} · {currentCorpusSurah.totalAyahs} آية
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
                aria-label="إغلاق اللوحة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {renderSidebarContent(false)}
            </div>
          </div>
        </div>
      )}

      {/* Adaptive Search Results Management Sheet (shown when inline sidebar cannot fit) */}
      {resultsDrawerOpen && hasActiveTextSearch && !canShowInlineSidebar && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs transition-opacity cursor-pointer"
            onClick={() => setResultsDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="لوحة نتائج البحث وإدارتها"
            className="fixed inset-x-0 top-2 bottom-0 sm:top-4 md:inset-4 bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic border-t md:border border-[#DED8C9] dark:border-[#33433F] rounded-t-[8px] md:rounded-[8px] shadow-2xl flex flex-col overflow-hidden p-0"
          >
            <SearchResultsSidebarPanel
              variant="drawer"
              query={activeSearchQuery}
              parsedQuery={readerSearchData.parsedQuery}
              unifiedSearch={unifiedSearch}
              searchMode={unifiedSearch.searchMode}
              dotlessSearch={readerDotlessSearchOption}
              includeDetachedWaw={visualSplitWaw}
              reading={activeReading}
              searchScope={searchScope}
              onSearchScopeChange={setSearchScope}
              currentSurahNumber={currentCorpusSurah.number}
              currentSurahName={currentCorpusSurah.name}
              summary={filteredGroupedSummary}
              sortBy={resultsSortBy}
              onSortByChange={setResultsSortBy}
              filterText={resultsFilterText}
              onFilterTextChange={setResultsFilterText}
              expandedForms={expandedForms}
              onToggleExpandForm={handleToggleExpandForm}
              selectedForms={selectedForms}
              onToggleSelectForm={handleToggleSelectForm}
              onSelectAllVisibleForms={handleSelectAllVisibleForms}
              onClearSelectedForms={handleClearSelectedForms}
              onExcludeForm={handleExcludeForm}
              onExcludeSelectedForms={handleExcludeSelectedForms}
              onExcludeOccurrence={handleExcludeOccurrence}
              onRestoreForm={handleRestoreForm}
              onRestoreOccurrence={handleRestoreOccurrence}
              onRestoreAllExclusions={handleRestoreAllExclusions}
              onJumpToOccurrence={handleJumpFromResultsPanel}
              onClearSearch={handleClearSearch}
              onCloseDrawer={() => setResultsDrawerOpen(false)}
              maxHeightClassName="h-full"
            />
          </div>
        </div>
      )}

    </div>
  );
};

export const QuranReader = React.memo(QuranReaderComponent);
