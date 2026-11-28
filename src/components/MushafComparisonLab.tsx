import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Modal } from './overlay/Modal';
import {
  ArrowRightLeft,
  CheckCircle2,
  Search,
  ChevronLeft,
  ChevronRight,
  Split,
  GitMerge,
  Sparkles,
  X
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { getTerminalCategories, isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';
import { useTheme } from '../context/ThemeContext';
import { QuranAyah } from '../types';
import {
  analyzeSurahDivergence,
  computeSurahProjections,
  DEFAULT_LAYER_VISIBILITY,
  getCategoryVisualMeta,
  getVerificationStatusLabelAr,
  LayerVisibilityConfig,
  resolveAyahSelection,
  SurahDivergenceAnalysis,
  VerseSelectionState,
} from '../utils/mushafVerseDiff';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { MushafShiftRibbon } from './MushafShiftRibbon';
import { 
  MushafDifferenceToolbar, 
  ColoringMode, 
  WordDiffDepth, 
  AyahFilterMode 
} from './MushafDifferenceToolbar';
import { MushafVerseAnalysisCard } from './MushafVerseAnalysisCard';
import { MushafGlobalDiffModal, GlobalDiffItem } from './MushafGlobalDiffModal';
import { exportMushafDiffsToCSV, printFormattedReport, DiffExportRow } from '../utils/exportData';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import { MushafAyahCard, WordClickInfo } from './MushafAyahCard';

export interface MushafComparisonLabProps {
  initialSurahNumber?: number;
  isActive?: boolean;
}

function isElementOrAncestorHidden(el: HTMLElement | null): boolean {
  let current: HTMLElement | null = el;
  while (current) {
    const inlineDisplay =
      current.style?.display ||
      (typeof current.style?.getPropertyValue === 'function'
        ? current.style.getPropertyValue('display')
        : '');
    if (inlineDisplay === 'none') {
      return true;
    }
    if (typeof getComputedStyle === 'function') {
      const computedDisplay = getComputedStyle(current)?.display;
      if (computedDisplay === 'none') {
        return true;
      }
    }
    const parent =
      current.parentElement ||
      (current.parentNode && current.parentNode.nodeType === 1
        ? (current.parentNode as HTMLElement)
        : null);
    current = parent;
  }
  return false;
}

const MushafComparisonLabComponent: React.FC<MushafComparisonLabProps> = ({
  initialSurahNumber,
  isActive = true
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef<boolean>(false);

  const {
    kufiDataset,
    madaniDataset,
    selectedReaderSurah,
    setSelectedReaderSurah
  } = useQuranCorpus();

  // C-01: Both mushafs must be compared under the SAME active statistical standard.
  // We derive effective datasets for each mushaf from the same `activeProfile`, so a
  // researcher's letter-assignment change is applied symmetrically to Kufi and Madani.
  const { activeProfile, isBaselineActive } = useStatisticalStandards();

  const kufiEffective = useMemo(
    () => getEffectiveSurahsAndStats(
      kufiDataset.corpus,
      kufiDataset.surahs,
      kufiDataset.letterStats,
      activeProfile,
      'kufi',
      kufiDataset.macroStats
    ),
    [kufiDataset, activeProfile]
  );

  const madaniEffective = useMemo(
    () => getEffectiveSurahsAndStats(
      madaniDataset.corpus,
      madaniDataset.surahs,
      madaniDataset.letterStats,
      activeProfile,
      'madani',
      madaniDataset.macroStats
    ),
    [madaniDataset, activeProfile]
  );

  // Selected state
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(initialSurahNumber || selectedReaderSurah || 1);
  const [filterMode, setFilterMode] = useState<'all' | 'diff' | 'same'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 280);
  const activeSearchQuery = searchQuery ? debouncedSearchQuery : '';

  const checkLabVisible = useCallback(() => {
    return isActive && !isElementOrAncestorHidden(rootRef.current);
  }, [isActive]);

  // مزامنة السورة المحددة مع سياق المصحف فقط عندما يكون المختبر مرئياً ونشطاً
  useEffect(() => {
    if (!checkLabVisible()) return;
    if (selectedReaderSurah && selectedReaderSurah !== selectedSurahNum) {
      setSelectedSurahNum(selectedReaderSurah);
    }
  }, [selectedReaderSurah, isActive, checkLabVisible]);
  
  // View mode: Simple vs Advanced
  const [viewMode, setViewMode] = useState<'simplified' | 'advanced'>('advanced');

  // Global Diff Search Modal & Local Session Cache
  const [isGlobalSearchModalOpen, setIsGlobalSearchModalOpen] = useState<boolean>(false);
  const [cachedGlobalDiffs, setCachedGlobalDiffs] = useState<GlobalDiffItem[] | null>(null);

  // Invalidate cached diffs if dataset instances or the active standard change
  useEffect(() => {
    setCachedGlobalDiffs(null);
  }, [kufiDataset, madaniDataset, activeProfile]);

  // Synchronized scrolling state
  const [isSyncLocked, setIsSyncLocked] = useState<boolean>(true);
  const [selectionState, setSelectionState] = useState<VerseSelectionState | null>(null);
  const [analyzedSelection, setAnalyzedSelection] = useState<VerseSelectionState | null>(null);
  const [noDiffMessage, setNoDiffMessage] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>('large');

  // Shift & Divergence Highlighting State
  const [coloringMode, setColoringMode] = useState<ColoringMode>('all');
  const [wordDiffDepth, setWordDiffDepth] = useState<WordDiffDepth>('reading_only');
  const [layerVisibility, setLayerVisibility] = useState<LayerVisibilityConfig>(
    DEFAULT_LAYER_VISIBILITY
  );
  const [showCrossVerseStops, setShowCrossVerseStops] = useState<boolean>(true);
  const [ayahFilter, setAyahFilter] = useState<AyahFilterMode>('all');
  const [isRangeActive, setIsRangeActive] = useState<boolean>(false);
  const [rangeStartAyah, setRangeStartAyah] = useState<number>(1);
  const [rangeEndAyah, setRangeEndAyah] = useState<number>(7);
  const [activeWordTooltip, setActiveWordTooltip] = useState<WordClickInfo | null>(null);

  const kufiScrollRef = useRef<HTMLDivElement | null>(null);
  const madaniScrollRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const scrollSourceRef = useRef<'kufi' | 'madani' | null>(null);
  const syncRafIdRef = useRef<number | null>(null);
  const scrollResetTimeoutRef = useRef<number | null>(null);
  const programmaticScrollTimeoutRef = useRef<number | null>(null);
  const pendingSyncRef = useRef<{ target: 'kufi' | 'madani'; ratio: number } | null>(null);
  const [pendingScrollJump, setPendingScrollJump] = useState<{
    surahNum: number;
    sourceMushaf: 'kufi' | 'madani';
    anchorAyah: number;
    nonce: number;
  } | null>(null);
  const jumpNonceRef = useRef<number>(0);

  // Compute 114 surah comparisons between Kufi and Madani under the same active standard
  const comparisonList = useMemo(() => {
    const isSplitActive = isAnalyticalSplitActive(activeProfile);
    return kufiEffective.surahs.map((kSurah, idx) => {
      const mSurah = madaniEffective.surahs[idx];
      const kWords = isSplitActive ? (kSurah.totalAnalyticalUnits ?? kSurah.totalWords) : kSurah.totalWords;
      const mWords = isSplitActive ? (mSurah.totalAnalyticalUnits ?? mSurah.totalWords) : mSurah.totalWords;
      const kDiversity = isSplitActive
        ? (kSurah.analyticalVocabularyDiversity ?? kSurah.vocabularyDiversity)
        : kSurah.vocabularyDiversity;
      const mDiversity = isSplitActive
        ? (mSurah.analyticalVocabularyDiversity ?? mSurah.vocabularyDiversity)
        : mSurah.vocabularyDiversity;
      const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
      const wordDiff = mWords - kWords;
      const charDiff = mSurah.totalChars - kSurah.totalChars;
      const isDifferent = ayahDiff !== 0;

      return {
        number: kSurah.number,
        name: kSurah.name,
        englishName: kSurah.englishName,
        isMeccan: kSurah.isMeccan,
        revelationType: kSurah.revelationType,
        kufi: {
          ayahs: kSurah.totalAyahs,
          words: kWords,
          chars: kSurah.totalChars,
          diversity: kDiversity
        },
        madani: {
          ayahs: mSurah.totalAyahs,
          words: mWords,
          chars: mSurah.totalChars,
          diversity: mDiversity
        },
        diff: {
          ayahs: ayahDiff,
          words: wordDiff,
          chars: charDiff,
          isDifferent
        }
      };
    });
  }, [kufiEffective, madaniEffective, activeProfile]);

  const searchParsed = useMemo(() => parseSearchQuery(searchQuery), [searchQuery]);

  // Filtered comparison items for dropdown
  const filteredList = useMemo(() => {
    return comparisonList.filter(item => {
      if (filterMode === 'diff' && !item.diff.isDifferent) return false;
      if (filterMode === 'same' && item.diff.isDifferent) return false;
      if (activeSearchQuery.trim()) {
        const parsed = parseSearchQuery(activeSearchQuery);
        if (parsed.kind === 'invalid') return false;
        const engine = getSharedSearchEngine();
        const numMatch = parsed.terms.some(t => item.number.toString() === t);
        const nameMatch = engine.isTextMatch(item.name, activeSearchQuery, { mode: 'orthographic' });
        const enMatch = parsed.terms.some(t => item.englishName.toLowerCase().includes(t.toLowerCase()));
        return numMatch || nameMatch || enMatch;
      }
      return true;
    });
  }, [comparisonList, filterMode, activeSearchQuery]);

  // Auto-sync selectedSurahNum if current selection is not in filteredList (only while lab is visible)
  useEffect(() => {
    if (!checkLabVisible()) return;
    if (filteredList.length > 0) {
      const exists = filteredList.some(item => item.number === selectedSurahNum);
      if (!exists) {
        setSelectedSurahNum(filteredList[0].number);
        setSelectedReaderSurah(filteredList[0].number);
      }
    }
  }, [filteredList, selectedSurahNum, setSelectedReaderSurah, isActive, checkLabVisible]);

  const currentFilteredIndex = useMemo(() => {
    return filteredList.findIndex(item => item.number === selectedSurahNum);
  }, [filteredList, selectedSurahNum]);

  const handlePrevSurah = () => {
    if (currentFilteredIndex > 0) {
      const target = filteredList[currentFilteredIndex - 1];
      setSelectedSurahNum(target.number);
      setSelectedReaderSurah(target.number);
    }
  };

  const handleNextSurah = () => {
    if (currentFilteredIndex >= 0 && currentFilteredIndex < filteredList.length - 1) {
      const target = filteredList[currentFilteredIndex + 1];
      setSelectedSurahNum(target.number);
      setSelectedReaderSurah(target.number);
    }
  };

  // Selected surah records
  const currentComparison = comparisonList[selectedSurahNum - 1] || comparisonList[0];
  const kufiCorpusSurah = kufiDataset.corpus[selectedSurahNum - 1];
  const madaniCorpusSurah = madaniDataset.corpus[selectedSurahNum - 1];

  const displayedMadaniAyahs: QuranAyah[] = useMemo(() => {
    return madaniCorpusSurah?.ayahs || [];
  }, [madaniCorpusSurah]);

  const totalDiffSurahs = comparisonList.filter(c => c.diff.isDifferent).length;
  const totalSameSurahs = comparisonList.filter(c => !c.diff.isDifferent).length;
  const totalAyahsInSurah = Math.max(kufiCorpusSurah?.ayahs.length || 0, displayedMadaniAyahs.length);

  const kufiTotalAyahs = useMemo(
    () => comparisonList.reduce((sum, s) => sum + s.kufi.ayahs, 0),
    [comparisonList]
  );
  const madaniTotalAyahs = useMemo(
    () => comparisonList.reduce((sum, s) => sum + s.madani.ayahs, 0),
    [comparisonList]
  );
  const ayahsCountGap = Math.abs(kufiTotalAyahs - madaniTotalAyahs);

  const statisticalStandardLabel = useMemo(() => {
    const unitCount = getTerminalCategories(activeProfile).length;
    const unitWord = /فئة|الفئات|وحد/.test(activeProfile.name) ? 'فئة' : 'حرفًا';
    const shortName =
      isBaselineActive && !kufiEffective.isDynamic && !madaniEffective.isDynamic
        ? 'الكانوني'
        : activeProfile.name
            .replace(/^المعيار\s+المرجعي\s+/, '')
            .replace(/^معيار\s+/, '')
            .replace(/\s*—\s*\d+\s*(?:حرفًا|حرفاً|فئة)\s*$/, '')
            .trim();
    return `${shortName} · ${unitCount} ${unitWord}`;
  }, [activeProfile, isBaselineActive, kufiEffective.isDynamic, madaniEffective.isDynamic]);

  const comparisonStandardLabel = useMemo(() => {
    if (kufiEffective.profile.hash !== madaniEffective.profile.hash) {
      return 'مستقل لكل مصحف';
    }
    if (kufiEffective.isDynamic || madaniEffective.isDynamic) {
      return 'موحّد · ديناميكي';
    }
    return 'موحّد';
  }, [kufiEffective.profile.hash, madaniEffective.profile.hash, kufiEffective.isDynamic, madaniEffective.isDynamic]);

  // Divergence analysis computed once per Surah/dataset (independent of visual filter toggles)
  const divergenceAnalysis: SurahDivergenceAnalysis = useMemo(() => {
    return analyzeSurahDivergence(
      selectedSurahNum,
      kufiCorpusSurah?.ayahs || [],
      displayedMadaniAyahs
    );
  }, [selectedSurahNum, kufiCorpusSurah, displayedMadaniAyahs]);

  // Effective LayerVisibility merging macro ColoringMode + granular LayerVisibilityConfig
  const effectiveLayerVisibility: LayerVisibilityConfig = useMemo(() => {
    if (coloringMode === 'none' || coloringMode === 'shift') {
      return {
        canonical_qiraah: false,
        lexical_variant: false,
        insertion_omission: false,
        rasm_orthography: false,
        diacritic_diff: false,
        encoding_convention: false,
        waqf_and_mushaf_symbols: false,
        daggerAlifOnly: false,
        performanceSilatMeemJam: false,
        performanceMaddBadal: false,
        performanceTajweedMarks: false,
        verificationStatusFilter: layerVisibility.verificationStatusFilter,
      };
    }

    if (coloringMode === 'lexical') {
      return {
        ...layerVisibility,
        canonical_qiraah: false,
        diacritic_diff: false,
        encoding_convention: false,
        waqf_and_mushaf_symbols: false,
        lexical_variant: true,
        insertion_omission: true,
        rasm_orthography: true,
      };
    }

    if (coloringMode === 'farsh') {
      return {
        ...layerVisibility,
        lexical_variant: false,
        insertion_omission: false,
        encoding_convention: false,
        waqf_and_mushaf_symbols: false,
        canonical_qiraah: true,
        rasm_orthography: true,
        diacritic_diff: true,
      };
    }

    return {
      ...layerVisibility,
      encoding_convention: layerVisibility.encoding_convention || wordDiffDepth === 'all',
    };
  }, [coloringMode, wordDiffDepth, layerVisibility]);

  // Lightweight projection recomputation ONLY when visual toggles change
  const projectionMaps = useMemo(() => {
    return computeSurahProjections(divergenceAnalysis.v2Analysis, effectiveLayerVisibility);
  }, [divergenceAnalysis.v2Analysis, effectiveLayerVisibility]);

  const selectionRange = useMemo(
    () => resolveAyahSelection(selectionState, divergenceAnalysis),
    [selectionState, divergenceAnalysis]
  );

  const selectedKufiSet = useMemo(
    () => new Set(selectionRange?.selectedKufiAyahs || []),
    [selectionRange]
  );

  const selectedMadaniSet = useMemo(
    () => new Set(selectionRange?.selectedMadaniAyahs || []),
    [selectionRange]
  );

  const highlightedAyah = selectionRange?.primaryKufiAyah ?? null;

  // Jump to next/previous divergent ayah
  const handleJumpNextDiff = () => {
    const diffs = divergenceAnalysis.divergentAyahNumbers;
    if (diffs.length === 0) return;
    const current = highlightedAyah || 0;
    const next = diffs.find(n => n > current);
    const target = next !== undefined ? next : diffs[0];
    handleJumpToAyah(target, 'kufi');
    if (analyzedSelection !== null) {
      setAnalyzedSelection({ sourceMushaf: 'kufi', anchorAyah: target });
    }
  };

  const handleJumpPrevDiff = () => {
    const diffs = divergenceAnalysis.divergentAyahNumbers;
    if (diffs.length === 0) return;
    const current = highlightedAyah || (totalAyahsInSurah + 1);
    const reversed = [...diffs].reverse();
    const prev = reversed.find(n => n < current);
    const target = prev !== undefined ? prev : diffs[diffs.length - 1];
    handleJumpToAyah(target, 'kufi');
    if (analyzedSelection !== null) {
      setAnalyzedSelection({ sourceMushaf: 'kufi', anchorAyah: target });
    }
  };

  useEffect(() => {
    if (!checkLabVisible()) return;
    setRangeStartAyah(1);
    setRangeEndAyah(totalAyahsInSurah);
  }, [selectedSurahNum, totalAyahsInSurah, isActive, checkLabVisible]);

  // Filtered ayahs according to user selection and custom range
  const filteredKufiAyahs = useMemo(() => {
    let ayahs = kufiCorpusSurah?.ayahs || [];
    
    if (isRangeActive) {
      const min = Math.min(rangeStartAyah, rangeEndAyah);
      const max = Math.max(rangeStartAyah, rangeEndAyah);
      ayahs = ayahs.filter(a => a.numberInSurah >= min && a.numberInSurah <= max);
    }

    if (ayahFilter === 'all') return ayahs;
    return ayahs.filter(a => {
      const shift = divergenceAnalysis.kufiShiftMap.get(a.numberInSurah);
      if (ayahFilter === 'diff_only') return shift && shift.type !== 'exact';
      if (ayahFilter === 'words_only') return shift && shift.hasWordDiff;
      if (ayahFilter === 'lexical_only') return shift && shift.hasLexicalDiff;
      if (ayahFilter === 'farsh_only') return shift && shift.hasReadingDiff;
      return true;
    });
  }, [kufiCorpusSurah, ayahFilter, isRangeActive, rangeStartAyah, rangeEndAyah, divergenceAnalysis]);

  const filteredMadaniAyahs = useMemo(() => {
    let ayahs = displayedMadaniAyahs;

    if (isRangeActive) {
      const min = Math.min(rangeStartAyah, rangeEndAyah);
      const max = Math.max(rangeStartAyah, rangeEndAyah);
      ayahs = ayahs.filter(a => a.numberInSurah >= min && a.numberInSurah <= max);
    }

    if (ayahFilter === 'all') return ayahs;
    return ayahs.filter(a => {
      const shift = divergenceAnalysis.madaniShiftMap.get(a.numberInSurah);
      if (ayahFilter === 'diff_only') return shift && shift.type !== 'exact';
      if (ayahFilter === 'words_only') return shift && shift.hasWordDiff;
      if (ayahFilter === 'lexical_only') return shift && shift.hasLexicalDiff;
      if (ayahFilter === 'farsh_only') return shift && shift.hasReadingDiff;
      return true;
    });
  }, [displayedMadaniAyahs, ayahFilter, isRangeActive, rangeStartAyah, rangeEndAyah, divergenceAnalysis]);

  const lexicalDiffAyahsCount = useMemo(() => {
    return Array.from(divergenceAnalysis.kufiShiftMap.values()).filter(s => s.hasLexicalDiff).length;
  }, [divergenceAnalysis]);

  const farshDiffAyahsCount = useMemo(() => {
    return Array.from(divergenceAnalysis.kufiShiftMap.values()).filter(s => s.hasReadingDiff).length;
  }, [divergenceAnalysis]);

  // Coalesced scroll sync execution inside single animation frame
  const applyScrollSync = useCallback(() => {
    syncRafIdRef.current = null;
    if (!isMountedRef.current || !checkLabVisible() || !isSyncLocked || isProgrammaticScrollRef.current || !pendingSyncRef.current) return;

    const { target, ratio } = pendingSyncRef.current;
    pendingSyncRef.current = null;

    if (target === 'madani' && madaniScrollRef.current) {
      const mEl = madaniScrollRef.current;
      const maxM = mEl.scrollHeight - mEl.clientHeight;
      if (maxM > 0) {
        const nextTop = Math.round(ratio * maxM);
        if (Math.abs(mEl.scrollTop - nextTop) > 1) {
          mEl.scrollTop = nextTop;
        }
      }
    } else if (target === 'kufi' && kufiScrollRef.current) {
      const kEl = kufiScrollRef.current;
      const maxK = kEl.scrollHeight - kEl.clientHeight;
      if (maxK > 0) {
        const nextTop = Math.round(ratio * maxK);
        if (Math.abs(kEl.scrollTop - nextTop) > 1) {
          kEl.scrollTop = nextTop;
        }
      }
    }
  }, [isSyncLocked, checkLabVisible]);

  const cancelPendingScrollTimers = useCallback(() => {
    if (syncRafIdRef.current !== null) {
      cancelAnimationFrame(syncRafIdRef.current);
      syncRafIdRef.current = null;
    }
    if (scrollResetTimeoutRef.current !== null) {
      clearTimeout(scrollResetTimeoutRef.current);
      scrollResetTimeoutRef.current = null;
    }
    if (programmaticScrollTimeoutRef.current !== null) {
      clearTimeout(programmaticScrollTimeoutRef.current);
      programmaticScrollTimeoutRef.current = null;
    }
    scrollSourceRef.current = null;
    pendingSyncRef.current = null;
    isProgrammaticScrollRef.current = false;
  }, []);

  // Synchronized scroll handlers with source isolation and rAF batching
  const handleKufiScroll = () => {
    if (!isMountedRef.current || !checkLabVisible() || !isSyncLocked || isProgrammaticScrollRef.current || !kufiScrollRef.current || !madaniScrollRef.current) return;
    // Suppress echo events if Madani is the active scroll source
    if (scrollSourceRef.current === 'madani') return;

    scrollSourceRef.current = 'kufi';
    const kEl = kufiScrollRef.current;
    const maxK = kEl.scrollHeight - kEl.clientHeight;
    const ratio = maxK > 0 ? Math.min(1, Math.max(0, kEl.scrollTop / maxK)) : 0;
    pendingSyncRef.current = { target: 'madani', ratio };

    if (syncRafIdRef.current === null) {
      syncRafIdRef.current = requestAnimationFrame(applyScrollSync);
    }

    if (scrollResetTimeoutRef.current !== null) {
      clearTimeout(scrollResetTimeoutRef.current);
    }
    scrollResetTimeoutRef.current = window.setTimeout(() => {
      scrollResetTimeoutRef.current = null;
      if (!isMountedRef.current) return;
      scrollSourceRef.current = null;
    }, 50);
  };

  const handleMadaniScroll = () => {
    if (!isMountedRef.current || !checkLabVisible() || !isSyncLocked || isProgrammaticScrollRef.current || !kufiScrollRef.current || !madaniScrollRef.current) return;
    // Suppress echo events if Kufi is the active scroll source
    if (scrollSourceRef.current === 'kufi') return;

    scrollSourceRef.current = 'madani';
    const mEl = madaniScrollRef.current;
    const maxM = mEl.scrollHeight - mEl.clientHeight;
    const ratio = maxM > 0 ? Math.min(1, Math.max(0, mEl.scrollTop / maxM)) : 0;
    pendingSyncRef.current = { target: 'kufi', ratio };

    if (syncRafIdRef.current === null) {
      syncRafIdRef.current = requestAnimationFrame(applyScrollSync);
    }

    if (scrollResetTimeoutRef.current !== null) {
      clearTimeout(scrollResetTimeoutRef.current);
    }
    scrollResetTimeoutRef.current = window.setTimeout(() => {
      scrollResetTimeoutRef.current = null;
      if (!isMountedRef.current) return;
      scrollSourceRef.current = null;
    }, 50);
  };

  // Cancel any in-flight sync frames or timers whenever the lab becomes hidden
  useEffect(() => {
    if (!checkLabVisible()) {
      cancelPendingScrollTimers();
    }
  }, [isActive, checkLabVisible, cancelPendingScrollTimers]);

  // Reset scroll state on Surah change and cancel pending sync frames
  useEffect(() => {
    cancelPendingScrollTimers();
    if (!checkLabVisible()) return;

    // Preserve selection & scroll jump when navigating directly to a surah+ayah (e.g. from Global Diff Modal)
    if (pendingScrollJump && pendingScrollJump.surahNum === selectedSurahNum) {
      return;
    }

    if (kufiScrollRef.current) kufiScrollRef.current.scrollTop = 0;
    if (madaniScrollRef.current) madaniScrollRef.current.scrollTop = 0;
    setSelectionState(null);
    setAnalyzedSelection(null);
    setNoDiffMessage(null);
  }, [selectedSurahNum, isActive, checkLabVisible, cancelPendingScrollTimers]);

  // Clean unmount effect to prevent leaking rAF or timeout handles
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cancelPendingScrollTimers();
    };
  }, [cancelPendingScrollTimers]);

  // Compute exact CSS-layout-pixel offsetTop inside scroll container (immune to documentElement.style.zoom)
  const getLayoutOffsetTopInContainer = useCallback((target: HTMLElement, container: HTMLElement): number => {
    let offsetTop = 0;
    let current: HTMLElement | null = target;
    while (current && current !== container) {
      offsetTop += current.offsetTop;
      current = current.offsetParent as HTMLElement | null;
    }
    if (current === container) {
      return offsetTop;
    }
    const zoomStr = typeof getComputedStyle !== 'undefined' ? getComputedStyle(document.documentElement).zoom : '1';
    const zoom = parseFloat(zoomStr || '1');
    const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
    const tRect = target.getBoundingClientRect();
    const cRect = container.getBoundingClientRect();
    return container.scrollTop + (tRect.top - cRect.top) / safeZoom;
  }, []);

  // Execute queued scroll jump AFTER React commits selection/filter/surah DOM updates (only while visible)
  useEffect(() => {
    if (!checkLabVisible()) return;
    if (!pendingScrollJump || pendingScrollJump.surahNum !== selectedSurahNum) return;

    const { sourceMushaf, anchorAyah } = pendingScrollJump;
    const resolved = resolveAyahSelection({ sourceMushaf, anchorAyah }, divergenceAnalysis);
    const targetKufiNum = resolved?.selectedKufiAyahs[0] ?? (sourceMushaf === 'kufi' ? anchorAyah : null);
    const targetMadaniNum = resolved?.selectedMadaniAyahs[0] ?? (sourceMushaf === 'madani' ? anchorAyah : null);

    // Cancel any active sync frames or pending reset timers before programmatic jump
    cancelPendingScrollTimers();
    isProgrammaticScrollRef.current = true;

    const scrollPanelToAyah = (container: HTMLDivElement | null, targetEl: HTMLElement | null) => {
      if (!container || !targetEl) return;
      const layoutTop = getLayoutOffsetTopInContainer(targetEl, container);
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const targetTop = Math.min(maxScroll, Math.max(0, Math.round(layoutTop - 16)));
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: targetTop, behavior: 'instant' as ScrollBehavior });
      } else {
        container.scrollTop = targetTop;
      }
    };

    const kTarget = targetKufiNum !== null ? document.getElementById(`kufi-ayah-${targetKufiNum}`) : null;
    const mTarget = targetMadaniNum !== null ? document.getElementById(`madani-ayah-${targetMadaniNum}`) : null;

    scrollPanelToAyah(kufiScrollRef.current, kTarget);
    scrollPanelToAyah(madaniScrollRef.current, mTarget);

    // Ensure the dual reading canvas is smoothly in view if below or outside viewport
    const canvas = document.getElementById('mushaf-dual-reading-canvas');
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      if (rect.top > window.innerHeight - 100 || rect.bottom < 150) {
        canvas.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    programmaticScrollTimeoutRef.current = window.setTimeout(() => {
      programmaticScrollTimeoutRef.current = null;
      if (!isMountedRef.current) return;
      isProgrammaticScrollRef.current = false;
    }, 100);

    setPendingScrollJump(null);
  }, [pendingScrollJump, selectedSurahNum, divergenceAnalysis, filteredKufiAyahs, filteredMadaniAyahs, getLayoutOffsetTopInContainer, isActive, checkLabVisible, cancelPendingScrollTimers]);

  // Jump to specific ayah reliably in both panels without opening diffs card automatically
  const handleJumpToAyah = useCallback((ayahNum: number, mushaf: 'kufi' | 'madani' = 'kufi', targetSurahNum?: number) => {
    const effectiveSurah = targetSurahNum ?? selectedSurahNum;
    const nextSelection: VerseSelectionState = { sourceMushaf: mushaf, anchorAyah: ayahNum };
    setSelectionState(nextSelection);
    // When verse selection changes, close any previously opened difference card or message
    setAnalyzedSelection(null);
    setNoDiffMessage(null);

    // If jumping within the current surah, ensure target ayahs are not hidden by active filters or custom range
    if (effectiveSurah === selectedSurahNum) {
      const resolved = resolveAyahSelection(nextSelection, divergenceAnalysis);
      const targetKufiNum = resolved?.selectedKufiAyahs[0] ?? (mushaf === 'kufi' ? ayahNum : null);
      const targetMadaniNum = resolved?.selectedMadaniAyahs[0] ?? (mushaf === 'madani' ? ayahNum : null);

      const kufiVisible = targetKufiNum === null || filteredKufiAyahs.some(a => a.numberInSurah === targetKufiNum);
      const madaniVisible = targetMadaniNum === null || filteredMadaniAyahs.some(a => a.numberInSurah === targetMadaniNum);

      if (!kufiVisible || !madaniVisible) {
        if (ayahFilter !== 'all') setAyahFilter('all');
        if (isRangeActive) setIsRangeActive(false);
      }
    } else {
      if (ayahFilter !== 'all') setAyahFilter('all');
      if (isRangeActive) setIsRangeActive(false);
    }

    jumpNonceRef.current += 1;
    setPendingScrollJump({
      surahNum: effectiveSurah,
      sourceMushaf: mushaf,
      anchorAyah: ayahNum,
      nonce: jumpNonceRef.current,
    });
  }, [selectedSurahNum, divergenceAnalysis, filteredKufiAyahs, filteredMadaniAyahs, ayahFilter, isRangeActive]);

  // Stable word click callback to prevent card re-renders
  const handleWordClick = useCallback((tooltipData: WordClickInfo) => {
    setActiveWordTooltip(tooltipData);
  }, []);

  const isSameSelection = (a: VerseSelectionState | null, b: VerseSelectionState | null) =>
    Boolean(a && b && a.sourceMushaf === b.sourceMushaf && a.anchorAyah === b.anchorAyah);

  const isDiffCardOpenForSelection = isSameSelection(analyzedSelection, selectionState);

  // Check whether current selection (from Kufi or Madani side) has any verse-boundary or word diffs
  const selectedShiftInfo = useMemo(() => {
    if (!selectionState) return undefined;
    return selectionState.sourceMushaf === 'madani'
      ? divergenceAnalysis.madaniShiftMap.get(selectionState.anchorAyah)
      : divergenceAnalysis.kufiShiftMap.get(selectionState.anchorAyah);
  }, [selectionState, divergenceAnalysis]);

  const highlightedHasDiff = Boolean(
    (selectedShiftInfo && selectedShiftInfo.type !== 'exact') || selectedShiftInfo?.hasWordDiff
  );

  const handleCloseDiffModal = useCallback(() => {
    setAnalyzedSelection(null);
    setNoDiffMessage(null);
  }, []);

  // Dedicated handler to open/toggle differences modal on demand
  const handleToggleShowDiffs = () => {
    if (noDiffMessage !== null || isSameSelection(analyzedSelection, selectionState)) {
      setAnalyzedSelection(null);
      setNoDiffMessage(null);
      return;
    }

    if (!selectionState) {
      setAnalyzedSelection(null);
      setNoDiffMessage('يرجى تحديد آية من الخريطة أو المتن أولاً لعرض فروقها.');
      return;
    }

    const hasWordDiffs = Boolean(selectedShiftInfo?.hasWordDiff);
    const hasShiftDiffs = Boolean(selectedShiftInfo && selectedShiftInfo.type !== 'exact');

    if (!hasWordDiffs && !hasShiftDiffs) {
      setAnalyzedSelection(null);
      const label =
        selectionState.sourceMushaf === 'madani'
          ? `آية ورش (${selectionState.anchorAyah})`
          : `الآية (${selectionState.anchorAyah})`;
      setNoDiffMessage(`${label}: لا توجد فروق لفظية أو قرائية أو فواصل بين المصحفين (تطابق تام).`);
    } else {
      setNoDiffMessage(null);
      setAnalyzedSelection(selectionState);
    }
  };

  // Active analyzed ayah range (only populated when user clicks "عرض الفروق")
  const analyzedRange = useMemo(
    () => resolveAyahSelection(analyzedSelection, divergenceAnalysis),
    [analyzedSelection, divergenceAnalysis]
  );
  const activeKufiAyahs = (analyzedRange?.selectedKufiAyahs || [])
    .map(num => kufiCorpusSurah?.ayahs[num - 1])
    .filter(Boolean) as QuranAyah[];
  const activeMadaniAyahs = (analyzedRange?.selectedMadaniAyahs || [])
    .map(num => displayedMadaniAyahs.find(a => a.numberInSurah === num))
    .filter(Boolean) as QuranAyah[];
  const activeKufiShiftInfo =
    analyzedRange && analyzedRange.selectedKufiAyahs.length === 1
      ? divergenceAnalysis.kufiShiftMap.get(analyzedRange.selectedKufiAyahs[0])
      : undefined;
  const activeMadaniShiftInfo =
    analyzedRange && analyzedRange.selectedMadaniAyahs.length === 1
      ? divergenceAnalysis.madaniShiftMap.get(analyzedRange.selectedMadaniAyahs[0])
      : undefined;
  const activeKufiTokens =
    analyzedRange && analyzedRange.selectedKufiAyahs.length === 1
      ? divergenceAnalysis.kufiWordDiffs.get(analyzedRange.selectedKufiAyahs[0])
      : undefined;
  const activeMadaniTokens =
    analyzedRange && analyzedRange.selectedMadaniAyahs.length === 1
      ? divergenceAnalysis.madaniWordDiffs.get(analyzedRange.selectedMadaniAyahs[0])
      : undefined;

  // Export surah differences to CSV using unique V2 DifferenceUnits (no double counting)
  const handleExportSurahDiffsCSV = () => {
    const diffRows: DiffExportRow[] = [];
    divergenceAnalysis.kufiShiftMap.forEach((shift, ayahNum) => {
      const uniqueSubstantiveUnits = shift.differenceUnits.filter(
        u => !u.facets.isPerformanceOnly && u.verificationStatus !== 'non_substantive' && u.primaryCategory !== 'verse_boundary'
      );
      const mAyahNums = shift.mappedNumbers || [ayahNum];
      const kText = kufiCorpusSurah?.ayahs[ayahNum - 1]?.textUthmani || '';
      const mText = mAyahNums.map(n => madaniCorpusSurah?.ayahs[n - 1]?.textUthmani || '').join(' ');

      if (uniqueSubstantiveUnits.length > 0 || shift.type !== 'exact') {
        diffRows.push({
          surahNumber: selectedSurahNum,
          surahName: currentComparison.name,
          ayahNumber: ayahNum,
          diffType:
            shift.type === 'split'
              ? 'انقسام فواصل'
              : shift.type === 'merged'
              ? 'دمج فواصل'
              : shift.type === 'shifted'
              ? 'زحزحة ترقيم'
              : 'فروق قراءات ورسم',
          kufiText: kText,
          madaniText: mText,
          details:
            uniqueSubstantiveUnits
              .map(u => `${u.kufiText || '—'} ⟵ ${u.madaniText || '—'} (${u.verificationMeta.explanationAr})`)
              .join(' ؛ ') || shift.description || '',
        });
      }
    });

    exportMushafDiffsToCSV(diffRows, `Surah_${selectedSurahNum}_${currentComparison.name}_Differences.csv`);
  };

  // Printable report
  const handlePrintSurahComparison = () => {
    const rowsHtml = divergenceAnalysis.divergentAyahNumbers.map((ayahNum, idx) => {
      const kAyah = kufiCorpusSurah?.ayahs[ayahNum - 1];
      const shift = divergenceAnalysis.kufiShiftMap.get(ayahNum);
      const mAyahNums = shift?.mappedNumbers || [ayahNum];
      const mText = mAyahNums.map(n => madaniCorpusSurah?.ayahs[n - 1]?.textUthmani || '').join(' ');
      const uniqueSubstantiveUnits = (shift?.differenceUnits || []).filter(
        u => !u.facets.isPerformanceOnly && u.verificationStatus !== 'non_substantive' && u.primaryCategory !== 'verse_boundary'
      );

      return `
        <tr>
          <td>${idx + 1}</td>
          <td>آية ${ayahNum} (حفص)<br><span style="font-size:10px;color:#6F7F7B;">تقابل آية ${mAyahNums.join('، ')} (ورش)</span></td>
          <td><span class="badge" style="background:#DCE9E5;color:#164B4B;">${shift?.badgeLabel || 'فروق فرش'}</span></td>
          <td class="font-quran-hafs" style="color:#121C1B;">${kAyah?.textUthmani || ''}</td>
          <td class="font-quran-warsh" style="color:#047857;">${mText}</td>
          <td style="font-size:11px;color:#53605E;">${uniqueSubstantiveUnits.map(u => u.verificationMeta.explanationAr).filter(Boolean).join(' ؛ ') || shift?.description || ''}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div style="margin-bottom:15px;padding:12px;background:#F8F6EF;border-radius:8px;border:1px solid #E2DDCF;font-size:13px;line-height:1.6;">
        <strong>تقرير مقارنة ${formatSurahName(currentComparison.name)} (${currentComparison.isMeccan ? 'مكية' : 'مدنية'}):</strong><br>
        • عدد الآيات: الكوفي (حفص) ${currentComparison.kufi.ayahs} آية | المدني (ورش) ${currentComparison.madani.ayahs} آية (الفارق: ${currentComparison.diff.ayahs} آية).<br>
        • مواضع الاختلاف الكلية بالسورة: ${divergenceAnalysis.divergentAyahNumbers.length} موضع | فروق الكلمات والفرش: ${divergenceAnalysis.totalWordDifferences} كلمة.
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:30px;">#</th>
            <th style="width:130px;">الآية والترقيم</th>
            <th style="width:130px;">نوع الاختلاف</th>
            <th>نص مصحف الكوفة (حفص)</th>
            <th>نص مصحف المدينة (ورش)</th>
            <th style="width:180px;">البيان والإيضاح</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="6" style="text-align:center;">لا توجد فروق في هذه السورة، تطابق تام في فواصل الآي والفرش.</td></tr>'}
        </tbody>
      </table>
    `;

    printFormattedReport(
      `مقارنة ${formatSurahName(currentComparison.name)} بين مصحفي الكوفة والمدينة`,
      `حفص عن عاصم مقابل ورش عن نافع`,
      html
    );
  };

  return (
    <div ref={rootRef} className="space-y-4 pb-12 animate-in fade-in duration-200">
      
      {/* 1. Master Header: Compact, Academic, Dynamic Metrics */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#C5A16A] rounded-xs shrink-0" />
            <h2 className="text-xl font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
              مقارنة المصحفين: الكوفي والمدني
            </h2>
            <ToolGuideButton
              toolId="mushaf-direct"
              label="دليل الأداة"
              size="sm"
              variant="outline"
              tooltipText="دليل وشرح أداة مقارنة المصاحف"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsGlobalSearchModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] text-xs font-bold hover:bg-[#B8935F]/20 cursor-pointer transition-colors shadow-2xs shrink-0"
            title={`استعراض سجل الفروق الشامل والبحث في مواضع الاختلاف في الـ ${comparisonList.length} سورة`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>سجل الفروق الشامل · {comparisonList.length} سورة</span>
          </button>
        </div>

        <div className="mt-2.5 pt-2.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">الكوفي (حفص):</span>
              <span className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                {kufiTotalAyahs.toLocaleString('en-US')}
              </span>
            </div>
            <span className="text-[#DED8C9] dark:text-[#33433F]" aria-hidden="true">|</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">المدني (ورش):</span>
              <span className="text-sm font-bold font-mono tabular-nums text-[#2E7D5A] dark:text-[#52B788]">
                {madaniTotalAyahs.toLocaleString('en-US')}
              </span>
            </div>
            <span className="text-[#DED8C9] dark:text-[#33433F]" aria-hidden="true">|</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">فرق الآيات:</span>
              <span className="text-sm font-bold font-mono tabular-nums text-[#A84B4B] dark:text-[#E07A7A]">
                {ayahsCountGap.toLocaleString('en-US')}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-0.5 text-xs leading-snug">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-[#7B8885] dark:text-[#8B9B96]">المعيار الإحصائي:</span>
              <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                {statisticalStandardLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-[#7B8885] dark:text-[#8B9B96]">معيار المقارنة:</span>
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                {comparisonStandardLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* المقابلة المتزامنة المباشرة للسور والآيات */}
      <div className="space-y-4">
          
          {/* Surah Selector & Overview Bar */}
          <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-3 sm:p-3.5 shadow-xs space-y-3">
            
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              
              {/* Surah Scope & Nav */}
              <div className="flex flex-wrap items-center gap-2">
                
                {/* Prev / Selector / Next */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handlePrevSurah}
                    disabled={currentFilteredIndex <= 0}
                    className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] disabled:opacity-30 cursor-pointer"
                    title="السورة السابقة"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <select
                    value={selectedSurahNum}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      setSelectedSurahNum(num);
                      setSelectedReaderSurah(num);
                    }}
                    className="py-1.5 px-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer focus:outline-none focus:border-[#1A5C5C]"
                  >
                    {filteredList.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {formatSurahName(s.name)} ({s.isMeccan ? 'مكية' : 'مدنية'} · {s.kufi.ayahs} كوفي / {s.madani.ayahs} مدني)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleNextSurah}
                    disabled={currentFilteredIndex >= filteredList.length - 1}
                    className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] disabled:opacity-30 cursor-pointer"
                    title="السورة التالية"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                {/* Filter Scope Pills */}
                <div className="inline-flex p-0.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-2 py-0.5 rounded-[4px] font-bold cursor-pointer transition-colors ${
                      filterMode === 'all'
                        ? 'bg-[#1A5C5C] text-white'
                        : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
                    }`}
                  >
                    الكل (114)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('diff')}
                    className={`px-2 py-0.5 rounded-[4px] font-bold cursor-pointer transition-colors ${
                      filterMode === 'diff'
                        ? 'bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A]'
                        : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
                    }`}
                  >
                    المختلفة ({totalDiffSurahs})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('same')}
                    className={`px-2 py-0.5 rounded-[4px] font-bold cursor-pointer transition-colors ${
                      filterMode === 'same'
                        ? 'bg-[#2E7D5A]/20 text-[#2E7D5A] dark:text-[#52B788]'
                        : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
                    }`}
                  >
                    المتطابقة ({totalSameSurahs})
                  </button>
                </div>

              </div>

              {/* Quick Surah Search Input */}
              <div className="flex flex-col gap-1 w-full md:w-52">
                <div className="relative w-full">
                  <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="بحث باسم السورة أو رقمها..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full py-1 pr-8 pl-6 text-xs rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-[#7B8885]"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {searchQuery.trim() && searchParsed.kind === 'invalid' && (
                  <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                    {searchParsed.error}
                  </p>
                )}
              </div>

            </div>

            {/* Concise Surah Comparison Tile */}
            <div className="pt-2.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
              
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-heading text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {formatSurahName(currentComparison.name)} ({currentComparison.isMeccan ? 'مكية' : 'مدنية'})
                </span>

                <div className="flex items-center gap-2 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  <span>الكوفي: <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">{currentComparison.kufi.ayahs}</strong> آية</span>
                  <span>·</span>
                  <span>المدني: <strong className="text-[#2E7D5A] dark:text-[#52B788]">{currentComparison.madani.ayahs}</strong> آية</span>
                </div>

                <span className={`px-2 py-0.5 rounded-[4px] text-[11px] font-bold ${
                  currentComparison.diff.isDifferent
                    ? 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A]'
                    : 'bg-[#2E7D5A]/15 text-[#2E7D5A] dark:text-[#52B788]'
                }`}>
                  {currentComparison.diff.isDifferent
                    ? `فارق: ${currentComparison.diff.ayahs > 0 ? `+${currentComparison.diff.ayahs}` : currentComparison.diff.ayahs} آية`
                    : 'تطابق في العد'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-[#7B8885]">
                  {divergenceAnalysis.divergentAyahNumbers.length} موضع فواصل · {divergenceAnalysis.totalWordDifferences} فرق لفظي
                </span>

                {divergenceAnalysis.divergentAyahNumbers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleJumpNextDiff}
                    className="px-2.5 py-1 rounded-[4px] border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-bold hover:bg-[#1A5C5C]/20 cursor-pointer transition-colors"
                  >
                    استعراض أول اختلاف ↓
                  </button>
                )}
              </div>

            </div>

          </div>

          {/* Minimap Verse Shift Ribbon */}
          <MushafShiftRibbon
            analysis={divergenceAnalysis}
            highlightedAyah={highlightedAyah}
            highlightedMushaf={selectionState?.sourceMushaf}
            highlightedAnchorAyah={selectionState?.anchorAyah ?? null}
            onSelectAyah={handleJumpToAyah}
            onJumpNextDiff={handleJumpNextDiff}
            onJumpPrevDiff={handleJumpPrevDiff}
          />

          {/* Simplified Toolbar */}
          <MushafDifferenceToolbar
            coloringMode={coloringMode}
            setColoringMode={setColoringMode}
            wordDiffDepth={wordDiffDepth}
            setWordDiffDepth={setWordDiffDepth}
            showCrossVerseStops={showCrossVerseStops}
            setShowCrossVerseStops={setShowCrossVerseStops}
            layerVisibility={layerVisibility}
            setLayerVisibility={setLayerVisibility}
            ayahFilter={ayahFilter}
            setAyahFilter={setAyahFilter}
            isRangeActive={isRangeActive}
            setIsRangeActive={setIsRangeActive}
            rangeStartAyah={rangeStartAyah}
            setRangeStartAyah={setRangeStartAyah}
            rangeEndAyah={rangeEndAyah}
            setRangeEndAyah={setRangeEndAyah}
            divergentCount={divergenceAnalysis.divergentAyahNumbers.length}
            wordDiffCount={divergenceAnalysis.totalWordDifferences}
            lexicalDiffCount={divergenceAnalysis.totalLexicalDifferences}
            readingDiffCount={divergenceAnalysis.totalReadingDifferences}
            lexicalDiffAyahsCount={lexicalDiffAyahsCount}
            farshDiffAyahsCount={farshDiffAyahsCount}
            totalVersesCount={totalAyahsInSurah}
            highlightedAyah={highlightedAyah}
            onJumpToAyah={handleJumpToAyah}
            onJumpNextDiff={handleJumpNextDiff}
            onJumpPrevDiff={handleJumpPrevDiff}
            divergentAyahNumbers={divergenceAnalysis.divergentAyahNumbers}
            isSyncLocked={isSyncLocked}
            setIsSyncLocked={setIsSyncLocked}
            fontSize={fontSize}
            setFontSize={setFontSize}
            viewMode={viewMode}
            setViewMode={setViewMode}
            onOpenGlobalSearch={() => setIsGlobalSearchModalOpen(true)}
            onExportCSV={handleExportSurahDiffsCSV}
            onPrint={handlePrintSurahComparison}
          />

          {/* Active Selected Ayah Bar with Dedicated Differences Action Button */}
          <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-2.5 sm:p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                الآية المحددة:
              </span>
              {selectionRange ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-[5px] bg-[#1A5C5C]/10 border border-[#1A5C5C]/30 text-[#1A5C5C] dark:text-[#C5A16A] text-xs font-mono font-bold">
                    {selectionRange.selectedKufiAyahs.length > 0
                      ? `حفص: ${selectionRange.selectedKufiAyahs.join('، ')}`
                      : 'حفص: —'}
                    {' ↔ '}
                    {selectionRange.selectedMadaniAyahs.length > 0
                      ? `ورش: ${selectionRange.selectedMadaniAyahs.join('، ')}`
                      : 'ورش: غير معدودة'}
                  </span>
                  {highlightedHasDiff ? (
                    <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/30 text-[#8C6B37] dark:text-[#C5A16A] font-medium">
                      يوجد اختلاف فواصل أو فرش
                    </span>
                  ) : (
                    <span className="text-[11px] px-2 py-0.5 rounded-[4px] bg-[#2E7D5A]/15 border border-[#2E7D5A]/30 text-[#2E7D5A] dark:text-[#52B788] font-medium">
                      تطابق تام في الفواصل والرسم
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-xs text-[#7B8885] italic">
                  (انقر على أي آية في خريطة الفواصل أو المتن لتحديدها)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleShowDiffs}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-xs font-bold cursor-pointer transition-all ${
                  isDiffCardOpenForSelection || Boolean(noDiffMessage)
                    ? 'border-[#1A5C5C] dark:border-[#2B7470] bg-[#1A5C5C] text-white shadow-xs dark:bg-[#2B7470]'
                    : selectionRange
                    ? 'border-[#1A5C5C]/40 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20'
                    : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#7B8885] hover:text-[#0F1419]'
                }`}
                title="عرض الفروق اللفظية والقرائية والفواصل للآية المحددة"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isDiffCardOpenForSelection || Boolean(noDiffMessage) ? 'إخفاء الفروق' : 'عرض الفروق'}
                </span>
                {selectionState ? (
                  <span className="font-mono text-[11px] opacity-80">
                    ({selectionState.anchorAyah})
                  </span>
                ) : null}
              </button>

              {selectionState && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectionState(null);
                    setAnalyzedSelection(null);
                    setNoDiffMessage(null);
                  }}
                  className="p-1.5 text-xs text-[#7B8885] hover:text-[#A84B4B] rounded-[4px] cursor-pointer"
                  title="إلغاء تحديد الآية"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Independent Modal for Ayah Differences Analysis & Guidance */}
          <Modal
            id="mushaf-verse-diffs-modal"
            isOpen={Boolean(noDiffMessage || (analyzedSelection && activeKufiAyahs.length > 0))}
            onClose={handleCloseDiffModal}
            maxWidth={analyzedSelection && activeKufiAyahs.length > 0 ? '4xl' : 'md'}
            ariaLabel="تحليل الفروق للآية المحددة"
          >
            {noDiffMessage && (
              <div className="p-4 flex items-center justify-between gap-3 text-xs font-sans-arabic text-[#53605E] dark:text-[#D5DDD9] bg-[#FBF9F2] dark:bg-[#172322]">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D5A] shrink-0" />
                  <span className="leading-relaxed">{noDiffMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCloseDiffModal}
                  className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer shrink-0"
                  title="إغلاق الرسالة"
                  aria-label="إغلاق"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {analyzedSelection && activeKufiAyahs.length > 0 && (
              <div className="overflow-y-auto [&>div]:border-0 [&>div]:shadow-none [&>div]:rounded-none">
                <MushafVerseAnalysisCard
                  kufiAyahNum={activeKufiAyahs[0].numberInSurah}
                  kufiAyah={activeKufiAyahs[0]}
                  kufiAyahs={activeKufiAyahs}
                  madaniAyahs={activeMadaniAyahs}
                  kufiShiftInfo={activeKufiShiftInfo}
                  madaniShiftInfo={activeMadaniShiftInfo}
                  sourceMushaf={analyzedSelection.sourceMushaf}
                  kufiWordTokens={activeKufiTokens}
                  madaniWordTokens={activeMadaniTokens}
                  onClose={handleCloseDiffModal}
                  onNextDiff={handleJumpNextDiff}
                  onPrevDiff={handleJumpPrevDiff}
                  hasDivergences={divergenceAnalysis.divergentAyahNumbers.length > 0}
                />
              </div>
            )}
          </Modal>

          {/* Side-by-Side Dual Synchronized Reading Canvas */}
          <div id="mushaf-dual-reading-canvas" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* COLUMN 1 (Right in RTL): KUFI MUSHAF (HAFS) */}
            <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] flex flex-col overflow-hidden shadow-xs">
              
              {/* Pinned Column Header */}
              <div className="p-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1A5C5C]" />
                  <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    المصحف الكوفي (رواية حفص عن عاصم)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#7B8885] tabular-nums">
                  {filteredKufiAyahs.length} آية معروضة
                </span>
              </div>

              {/* Scrollable Container */}
              <div
                ref={kufiScrollRef}
                onScroll={handleKufiScroll}
                className="relative p-3.5 space-y-2.5 overflow-y-auto max-h-[640px]"
              >
                {filteredKufiAyahs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#7B8885]">
                    لا توجد آيات مطابقة لشرط التصفية في هذه السورة
                  </div>
                ) : (
                  filteredKufiAyahs.map((ayah) => {
                    const ayahNum = ayah.numberInSurah;
                    const isSelected = selectedKufiSet.has(ayahNum);
                    const shiftInfo = divergenceAnalysis.kufiShiftMap.get(ayahNum);
                    const wordTokens = divergenceAnalysis.kufiWordDiffs.get(ayahNum);
                    const wordProjections = projectionMaps.kufiProjections.get(ayahNum);

                    return (
                      <MushafAyahCard
                        key={`kufi-${ayahNum}`}
                        id={`kufi-ayah-${ayahNum}`}
                        mushaf="kufi"
                        ayah={ayah}
                        ayahNum={ayahNum}
                        isSelected={isSelected}
                        shiftInfo={shiftInfo}
                        wordTokens={wordTokens}
                        wordProjections={wordProjections}
                        coloringMode={coloringMode}
                        wordDiffDepth={wordDiffDepth}
                        showCrossVerseStops={showCrossVerseStops}
                        fontSize={fontSize}
                        onSelectAyah={handleJumpToAyah}
                        onWordClick={handleWordClick}
                      />
                    );
                  })
                )}
              </div>

            </div>

            {/* COLUMN 2 (Left in RTL): MADANI MUSHAF (WARSH) */}
            <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] flex flex-col overflow-hidden shadow-xs">
              
              {/* Pinned Column Header */}
              <div className="p-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2E7D5A]" />
                  <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    المصحف المدني (رواية ورش عن نافع)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#7B8885] tabular-nums">
                  {filteredMadaniAyahs.length} آية معروضة
                </span>
              </div>

              {/* Scrollable Container */}
              <div
                ref={madaniScrollRef}
                onScroll={handleMadaniScroll}
                className="relative p-3.5 space-y-2.5 overflow-y-auto max-h-[640px]"
              >
                {filteredMadaniAyahs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#7B8885]">
                    لا توجد آيات مطابقة لشرط التصفية في هذه السورة
                  </div>
                ) : (
                  filteredMadaniAyahs.map((ayah, index) => {
                    const ayahNum = ayah.numberInSurah ?? (index + 1);
                    const isSelected = selectedMadaniSet.has(ayahNum);
                    const shiftInfo = divergenceAnalysis.madaniShiftMap.get(ayahNum);
                    const wordTokens = divergenceAnalysis.madaniWordDiffs.get(ayahNum);
                    const wordProjections = projectionMaps.madaniProjections.get(ayahNum);

                    return (
                      <MushafAyahCard
                        key={`madani-${ayahNum}-${index}`}
                        id={`madani-ayah-${ayahNum}`}
                        mushaf="madani"
                        ayah={ayah}
                        ayahNum={ayahNum}
                        isSelected={isSelected}
                        shiftInfo={shiftInfo}
                        wordTokens={wordTokens}
                        wordProjections={wordProjections}
                        coloringMode={coloringMode}
                        wordDiffDepth={wordDiffDepth}
                        showCrossVerseStops={showCrossVerseStops}
                        fontSize={fontSize}
                        onSelectAyah={handleJumpToAyah}
                        onWordClick={handleWordClick}
                      />
                    );
                  })
                )}
              </div>

            </div>

          </div>

          {/* Word Difference Explanation Modal */}
          <Modal
            isOpen={Boolean(activeWordTooltip)}
            onClose={() => setActiveWordTooltip(null)}
            maxWidth="md"
            ariaLabel="تفصيل الفرق اللفظي والقرائي"
          >
            {activeWordTooltip && (
              <>
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0">
                  <div className="flex items-center gap-2 text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    <Sparkles className="w-4 h-4 text-[#B8935F]" />
                    <span>تفصيل الفرق اللفظي والقرائي</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveWordTooltip(null)}
                    aria-label="إغلاق"
                    className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
                  <div className="flex items-center justify-around py-3 px-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0">
                    <div className="text-center">
                      <div className="text-[10px] font-mono text-[#7B8885] mb-1 font-bold">المصحف الكوفي (حفص)</div>
                      <div className="font-quran-hafs text-2xl font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        {activeWordTooltip.kufiText || activeWordTooltip.word || '—'}
                      </div>
                    </div>

                    <ArrowRightLeft className="w-4 h-4 text-[#B8935F] shrink-0" />

                    <div className="text-center">
                      <div className="text-[10px] font-mono text-[#7B8885] mb-1 font-bold">المصحف المدني (ورش)</div>
                      <div className="font-quran-warsh text-2xl font-bold text-[#2E7D5A] dark:text-[#52B788]">
                        {activeWordTooltip.madaniText || activeWordTooltip.partner || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs font-sans-arabic">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[#7B8885]">التصنيف الأساسي: </span>
                      <span
                        className={`px-2 py-0.5 rounded-[4px] font-bold ${
                          activeWordTooltip.primaryCategory
                            ? getCategoryVisualMeta(
                                activeWordTooltip.primaryCategory,
                                activeWordTooltip.verificationStatus ?? 'verified'
                              ).chipClass
                            : 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A]'
                        }`}
                      >
                        {activeWordTooltip.type}
                      </span>

                      {activeWordTooltip.verificationStatus && (
                        <span className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] font-bold">
                          {getVerificationStatusLabelAr(activeWordTooltip.verificationStatus)}
                        </span>
                      )}

                      {activeWordTooltip.secondaryTags?.map(tag => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]"
                        >
                          +{getCategoryVisualMeta(tag, activeWordTooltip.verificationStatus ?? 'verified').labelAr}
                        </span>
                      ))}
                    </div>

                    {activeWordTooltip.explanation && (
                      <p className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] leading-relaxed text-[#53605E] dark:text-[#B7C1BC]">
                        <strong className="text-[#0F1419] dark:text-[#F4F0E7]">التوجيه: </strong>
                        {activeWordTooltip.explanation}
                      </p>
                    )}

                    {activeWordTooltip.sourceRef && (
                      <p className="p-2 rounded-[6px] border border-[#1A5C5C]/25 bg-[#1A5C5C]/5 text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
                        <strong>المرجع العلمي: </strong>
                        {activeWordTooltip.sourceRef}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3 flex justify-end shrink-0 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                  <button
                    type="button"
                    onClick={() => setActiveWordTooltip(null)}
                    className="px-4 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </>
            )}
          </Modal>

        </div>

      {/* 6. GLOBAL MUSHAF DIFFS SEARCH MODAL (114 SURAHS) */}
      {isGlobalSearchModalOpen && (
        <MushafGlobalDiffModal
          isOpen={isGlobalSearchModalOpen}
          onClose={() => setIsGlobalSearchModalOpen(false)}
          kufiDataset={kufiDataset}
          madaniDataset={madaniDataset}
          cachedDiffs={cachedGlobalDiffs}
          onDiffsComputed={setCachedGlobalDiffs}
          onJumpToSurahAyah={(surahNum, ayahNum) => {
            setSearchQuery('');
            setFilterMode('all');
            setSelectedSurahNum(surahNum);
            setSelectedReaderSurah(surahNum);
            handleJumpToAyah(ayahNum, 'kufi', surahNum);
          }}
        />
      )}

    </div>
  );
};

export const MushafComparisonLab = React.memo(MushafComparisonLabComponent);
