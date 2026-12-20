import React, { useState, useMemo } from 'react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import {
  analyzeSurahVerseEndings,
  analyzeCorpusVerseEndings,
  SurahVerseEndingsAnalysis,
  VerseEndingLevel
} from '../utils/verseEndings';
import {
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
  LEVEL1_GROUPING_LABELS,
  Level1GroupingCriterion,
  Level1StandardConfig,
  Level1StandardProfile,
  Level1StandardsStorage
} from '../types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  cloneLevel1Config,
  compareLevel1Standards,
  computeLevel1SimilarityMatrix,
  createCustomLevel1Profile,
  getLevel1ConfigHash,
  getTopLevel1SimilarSurahs,
  loadLevel1StandardsStorage,
  matchesRibbonVerseItem,
  matchesVerseEndingText,
  saveLevel1StandardsStorage
} from '../utils/verseEndingsLevel1Engine';
import { ExportMenu } from './export/ExportMenu';
import {
  buildVerseEndingsExportPayload,
  type ExportScopeOption,
} from '../export';
import { formatSurahName } from '../utils/arabic';
import { parseSearchQuery } from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { getHeatmapColorByPercentage, getHeatmapColorByRatio } from '../design/heatmapPalette';
import { RhymeVersesModal } from './RhymeVersesModal';
import {
  VerseEndingsLevel1Studio,
  Level1ComparisonPanel,
  Level1SimilarityPanel
} from './VerseEndingsLevel1Studio';
import {
  Spectrum7LegendBar,
  CategorySpectrumTrack,
  SurahVerseFlowStrip,
  Atlas114SpectrumStrip,
  CategorySpectrumItem
} from './VerseEndingsSpectrumTrack';
import { Modal } from './overlay/Modal';
import {
  Music,
  Search,
  Sparkles,
  BarChart3,
  List,
  Layers,
  Info,
  TrendingUp,
  Volume2,
  Eye,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  GitCompare,
  Grid,
  SlidersHorizontal,
  LayoutGrid,
  LayoutList,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  X
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';

interface VerseEndingsLabProps {
  onSelectSurah?: (surahNumber: number) => void;
  onOpenInReader?: (surahNumber: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
}

type VerseEndingsSubTab =
  | 'ribbon'
  | 'distribution'
  | 'corpus-index'
  | 'atlas'
  | 'level1-similarity'
  | 'level1-compare';

const VerseEndingsLabComponent: React.FC<VerseEndingsLabProps> = ({
  onOpenInReader,
  unifiedSearch: externalUnifiedSearch
}) => {
  const { corpus, surahs, activeMushaf, activeMeta } = useQuranCorpus();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const isLight = !isDark;

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [showSearchOptions, setShowSearchOptions] = useState<boolean>(false);

  const activeSearchOptions = useMemo(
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

  const [analysisLevel, setAnalysisLevel] = useState<VerseEndingLevel>('phonetic');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [activeSubTab, setActiveSubTab] = useState<VerseEndingsSubTab>('ribbon');

  // On-demand Calibration Modal for Level 1 Studio
  const [isCalibrationModalOpen, setIsCalibrationModalOpen] = useState<boolean>(false);

  // Lifted panel controls so exports match visible A/B comparison & similarity limit exactly
  const [compareProfileAId, setCompareProfileAId] = useState<string>('preset_classic_rawiy');
  const [compareProfileBId, setCompareProfileBId] = useState<string>('preset_rawiy_prev_segment');
  const [similarityLimit, setSimilarityLimit] = useState<10 | 20>(10);

  // View modes (Cards vs Table) inspired by Maximum Letter Values Room
  const [ribbonViewMode, setRibbonViewMode] = useState<'cards' | 'table'>('cards');
  const [corpusViewMode, setCorpusViewMode] = useState<'table' | 'cards'>('table');
  const [atlasViewMode, setAtlasViewMode] = useState<'table' | 'cards'>('table');

  // Spectrum & category filters
  const [ribbonTierFilter, setRibbonTierFilter] = useState<number | null>(null);
  const [ribbonCategoryFilter, setRibbonCategoryFilter] = useState<string | null>(null);
  const [ribbonVerseSearch, setRibbonVerseSearch] = useState<string>('');
  const [corpusTierFilter, setCorpusTierFilter] = useState<number | null>(null);
  const [atlasTierFilter, setAtlasTierFilter] = useState<number | null>(null);

  // Atlas filters & sorting
  const [atlasFilter, setAtlasFilter] = useState<'all' | 'monorhyme' | 'birhyme' | 'multirhyme'>('all');
  const [atlasSearch, setAtlasSearch] = useState<string>('');
  const [atlasSort, setAtlasSort] = useState<'surah' | 'dominant_pct' | 'uniformity' | 'ayahs'>('surah');

  // Level 1 Configurable Statistical Criteria State (strictly scoped to Level 1)
  const [level1Storage, setLevel1Storage] = useState<Level1StandardsStorage>(() =>
    loadLevel1StandardsStorage()
  );
  const level1Config = level1Storage.activeConfig;

  const updateLevel1Storage = (updater: (prev: Level1StandardsStorage) => Level1StandardsStorage) => {
    setLevel1Storage(prev => {
      const next = updater(prev);
      saveLevel1StandardsStorage(next);
      return next;
    });
  };

  const handleChangeLevel1Config = (nextConfig: Level1StandardConfig, profileId = 'custom_unsaved') => {
    updateLevel1Storage(prev => ({
      ...prev,
      activeProfileId: profileId,
      activeConfig: cloneLevel1Config(nextConfig)
    }));
  };

  const handleSelectGroupingCriterion = (groupingCriterion: Level1GroupingCriterion) => {
    const next = cloneLevel1Config(level1Config);
    const wasOrthographic =
      level1Config.groupingCriterion === 'last_2_chars' ||
      level1Config.groupingCriterion === 'last_3_chars' ||
      level1Config.groupingCriterion === 'last_4_chars' ||
      level1Config.groupingCriterion === 'full_word_ending';
    const isNowOrthographic =
      groupingCriterion === 'last_2_chars' ||
      groupingCriterion === 'last_3_chars' ||
      groupingCriterion === 'last_4_chars' ||
      groupingCriterion === 'full_word_ending';
    if ((!wasOrthographic && isNowOrthographic) || groupingCriterion === 'full_word_ending') {
      next.normalization.collapseMaddAndLeen = false;
    }
    next.groupingCriterion = groupingCriterion;
    handleChangeLevel1Config(next, 'custom_unsaved');
  };

  const handleSelectLevel1Profile = (profile: Level1StandardProfile) => {
    updateLevel1Storage(prev => ({
      ...prev,
      activeProfileId: profile.id,
      activeConfig: cloneLevel1Config(profile.config)
    }));
  };

  const handleSaveLevel1Profile = (name: string, description: string) => {
    const newProfile = createCustomLevel1Profile(name, description, level1Config);
    updateLevel1Storage(prev => ({
      ...prev,
      activeProfileId: newProfile.id,
      customProfiles: [...prev.customProfiles, newProfile]
    }));
  };

  const handleDeleteLevel1Profile = (profileId: string) => {
    updateLevel1Storage(prev => {
      const remaining = prev.customProfiles.filter(p => p.id !== profileId);
      const resetNeeded = prev.activeProfileId === profileId;
      return {
        ...prev,
        activeProfileId: resetNeeded ? BUILT_IN_LEVEL1_PRESETS[0].id : prev.activeProfileId,
        activeConfig: resetNeeded ? cloneLevel1Config(DEFAULT_LEVEL1_CONFIG) : prev.activeConfig,
        customProfiles: remaining
      };
    });
  };

  const handleResetLevel1Default = () => {
    updateLevel1Storage(prev => ({
      ...prev,
      activeProfileId: BUILT_IN_LEVEL1_PRESETS[0].id,
      activeConfig: cloneLevel1Config(DEFAULT_LEVEL1_CONFIG)
    }));
  };

  const handleSwitchAnalysisLevel = (level: VerseEndingLevel) => {
    setAnalysisLevel(level);
    setRibbonCategoryFilter(null);
    setRibbonTierFilter(null);
    setCorpusTierFilter(null);
    setAtlasTierFilter(null);
    if (level === 'phonetic' && (activeSubTab === 'level1-similarity' || activeSubTab === 'level1-compare')) {
      setActiveSubTab('ribbon');
    }
  };

  const handleSelectSurahNumber = (num: number) => {
    const clamped = Math.max(1, Math.min(114, num));
    setSelectedSurahNumber(clamped);
    setRibbonCategoryFilter(null);
    setRibbonTierFilter(null);
    setRibbonVerseSearch('');
  };

  // Corpus-wide independent index state
  const [corpusSearch, setCorpusSearch] = useState<string>('');
  const [corpusSort, setCorpusSort] = useState<'count_desc' | 'count_asc' | 'pattern_asc'>('count_desc');

  // Interactive Rhyme Verses Modal State
  const [rhymeModal, setRhymeModal] = useState<{
    isOpen: boolean;
    rhymeTitle: string;
    rhymeValue: string;
    rhymeType: 'letter' | 'pattern' | 'ending' | 'level1_custom' | 'level1_subkey';
    scope: 'surah' | 'corpus';
    surahNumber: number;
    surahName?: string;
    expectedCount?: number;
    expectedPercentage?: number;
    level1Config?: Level1StandardConfig;
  }>({
    isOpen: false,
    rhymeTitle: '',
    rhymeValue: '',
    rhymeType: 'pattern',
    scope: 'surah',
    surahNumber: 1
  });

  const openRhymeModal = (
    rhymeTitle: string,
    rhymeValue: string,
    rhymeType: 'letter' | 'pattern' | 'ending' | 'level1_custom' | 'level1_subkey',
    surahNumber: number,
    surahName?: string,
    expectedCount?: number,
    expectedPercentage?: number,
    scope: 'surah' | 'corpus' = 'surah',
    modalLevel1Config?: Level1StandardConfig
  ) => {
    setRhymeModal({
      isOpen: true,
      rhymeTitle,
      rhymeValue,
      rhymeType,
      scope,
      surahNumber,
      surahName,
      expectedCount,
      expectedPercentage,
      level1Config:
        modalLevel1Config !== undefined
          ? modalLevel1Config
          : rhymeType === 'level1_custom' || rhymeType === 'level1_subkey'
            ? level1Config
            : undefined
    });
  };

  // Selected surah corpus (strictly from active Mushaf)
  const currentSurahCorpus = useMemo(() => {
    return corpus.find(c => c.number === selectedSurahNumber) || corpus[0];
  }, [corpus, selectedSurahNumber]);

  // Current surah endings analysis
  const analysis: SurahVerseEndingsAnalysis = useMemo(() => {
    if (!currentSurahCorpus) {
      return {
        surahNumber: 1,
        surahName: 'الفاتحة',
        totalVerses: 7,
        totalClassified: 7,
        totalUnclassified: 0,
        unclassifiedAyahs: [],
        percentagesSum: 100,
        roundedPercentagesSum: 100,
        dominantEnding: 'ـِين',
        dominantEndingPercentage: 57.1,
        dominantLetter: 'ن',
        dominantLetterName: 'نون',
        dominantPercentage: 57.1,
        uniformityScore: 51,
        rawiyUniformityScore: 51,
        rawiyPercentagesSum: 100,
        rawiyRoundedPercentagesSum: 100,
        rhymeType: 'birhyme',
        rhymeTypeLabel: 'ثنائية الفاصلة (ـِين و ـِيم)',
        rawiyRhymeType: 'birhyme',
        rawiyRhymeTypeLabel: 'ثنائية الروي (ن و م)',
        exactEndings: [],
        letterFrequencies: [],
        shiftPoints: [],
        rawiyShiftPoints: [],
        verseEndings: []
      };
    }
    return analyzeSurahVerseEndings(currentSurahCorpus);
  }, [currentSurahCorpus]);

  // Full-corpus Level 2 fixed analysis (invariant)
  const corpusAnalysis = useMemo(() => {
    return analyzeCorpusVerseEndings(corpus);
  }, [corpus]);

  // Dynamic Level 1 analyses governed by level1Config
  const level1SurahAnalysis = useMemo(() => {
    if (!currentSurahCorpus) return null;
    return analyzeSurahLevel1WithConfig(currentSurahCorpus, level1Config);
  }, [currentSurahCorpus, level1Config, activeMushaf, selectedSurahNumber]);

  const parallelSubCategories = useMemo(() => {
    if (!level1SurahAnalysis) return [];
    const total = level1SurahAnalysis.totalVerses || 1;
    const counts = new Map<string, number>();
    for (const item of level1SurahAnalysis.items) {
      counts.set(item.subKey, (counts.get(item.subKey) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([subKey, count]) => {
        const exactPercentage = (count / total) * 100;
        return {
          subKey,
          count,
          exactPercentage,
          percentage: Number(exactPercentage.toFixed(1))
        };
      })
      .sort((a, b) => b.count - a.count || a.subKey.localeCompare(b.subKey, 'ar'));
  }, [level1SurahAnalysis, currentSurahCorpus, level1Config, activeMushaf, selectedSurahNumber]);

  const level1CorpusAnalysis = useMemo(() => {
    return analyzeCorpusLevel1WithConfig(corpus, level1Config);
  }, [corpus, level1Config, activeMushaf]);

  // Corpus tier counts for 7-stop spectrum legend
  const corpusTierCounts = useMemo(() => {
    const counts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    const cats = analysisLevel === 'rawiy' ? level1CorpusAnalysis.categories : corpusAnalysis.categories;
    cats.forEach(c => {
      const stop = getHeatmapColorByPercentage(c.percentage, isLight);
      counts[stop.level] = (counts[stop.level] || 0) + 1;
    });
    return counts;
  }, [analysisLevel, level1CorpusAnalysis.categories, corpusAnalysis.categories, isLight]);

  const corpusSearchParsed = useMemo(
    () => parseSearchQuery(corpusSearch, { mode: unifiedSearch.searchMode }),
    [corpusSearch, unifiedSearch.searchMode]
  );

  // Active level filtered corpus categories (Level 1 Dynamic OR Level 2 Phonetic)
  const filteredPhoneticCategories = useMemo(() => {
    const q = corpusSearch.trim();
    if (q && corpusSearchParsed.kind === 'invalid') return [];
    const effectiveQ = corpusSearch;
    const list = corpusAnalysis.categories.filter(cat => {
      if (corpusTierFilter !== null) {
        const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
        if (stop.level !== corpusTierFilter) return false;
      }
      if (!q) return true;
      return (
        matchesVerseEndingText(cat.pattern, effectiveQ, activeSearchOptions) ||
        matchesVerseEndingText(cat.rawiy, effectiveQ, activeSearchOptions)
      );
    });

    const sorted = [...list];
    if (corpusSort === 'count_desc') {
      sorted.sort((a, b) => b.count - a.count || a.pattern.localeCompare(b.pattern, 'ar'));
    } else if (corpusSort === 'count_asc') {
      sorted.sort((a, b) => a.count - b.count || a.pattern.localeCompare(b.pattern, 'ar'));
    } else if (corpusSort === 'pattern_asc') {
      sorted.sort((a, b) => a.pattern.localeCompare(b.pattern, 'ar'));
    }
    return sorted;
  }, [corpusAnalysis.categories, corpusSearch, corpusSearchParsed, activeSearchOptions, corpusSort, corpusTierFilter, isLight]);

  const filteredLevel1CorpusCategories = useMemo(() => {
    const q = corpusSearch.trim();
    if (q && corpusSearchParsed.kind === 'invalid') return [];
    const effectiveQ = corpusSearch;
    const list = level1CorpusAnalysis.categories.filter(cat => {
      if (corpusTierFilter !== null) {
        const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
        if (stop.level !== corpusTierFilter) return false;
      }
      if (!q) return true;
      return (
        matchesVerseEndingText(cat.key, effectiveQ, activeSearchOptions) ||
        matchesVerseEndingText(cat.label, effectiveQ, activeSearchOptions) ||
        matchesVerseEndingText(cat.parentGroup, effectiveQ, activeSearchOptions) ||
        cat.subSegments.some(s => matchesVerseEndingText(s.subKey, effectiveQ, activeSearchOptions))
      );
    });

    const sorted = [...list];
    if (corpusSort === 'count_desc') {
      sorted.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'ar'));
    } else if (corpusSort === 'count_asc') {
      sorted.sort((a, b) => a.count - b.count || a.key.localeCompare(b.key, 'ar'));
    } else if (corpusSort === 'pattern_asc') {
      sorted.sort((a, b) => a.key.localeCompare(b.key, 'ar'));
    }
    return sorted;
  }, [level1CorpusAnalysis.categories, corpusSearch, corpusSearchParsed, activeSearchOptions, corpusSort, corpusTierFilter, isLight]);

  // Global Quran Atlas analysis for all 114 surahs (Level 2 static OR Level 1 dynamic)
  const globalAtlas = useMemo(() => {
    return corpus.map(s => analyzeSurahVerseEndings(s));
  }, [corpus]);

  const level1GlobalAtlas = useMemo(() => {
    return corpus.map(s => analyzeSurahLevel1WithConfig(s, level1Config));
  }, [corpus, level1Config]);

  // Atlas global summary stats & 7-stop tier distribution
  const atlasStats = useMemo(() => {
    const isRawiy = analysisLevel === 'rawiy';
    const tierCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

    if (isRawiy) {
      const total = level1GlobalAtlas.length;
      const monorhymeCount = level1GlobalAtlas.filter(s => s.rhymeType === 'monorhyme').length;
      const birhymeCount = level1GlobalAtlas.filter(s => s.rhymeType === 'birhyme').length;
      const multirhymeCount = level1GlobalAtlas.filter(s => s.rhymeType === 'multirhyme').length;

      const domSurahCounts: Record<string, number> = {};
      level1GlobalAtlas.forEach(s => {
        domSurahCounts[s.dominantKey] = (domSurahCounts[s.dominantKey] || 0) + 1;
        const stop = getHeatmapColorByRatio(s.dominantPercentage / 100, isLight, s.dominantPercentage <= 0);
        tierCounts[stop.level] = (tierCounts[stop.level] || 0) + 1;
      });
      const sortedDominant = Object.entries(domSurahCounts).sort((a, b) => b[1] - a[1]);
      return {
        total,
        monorhymeCount,
        birhymeCount,
        multirhymeCount,
        topEnding: sortedDominant[0]?.[0] || '-',
        topEndingCount: sortedDominant[0]?.[1] || 0,
        tierCounts
      };
    }

    const total = globalAtlas.length;
    const monorhymeCount = globalAtlas.filter(s => s.rhymeType === 'monorhyme').length;
    const birhymeCount = globalAtlas.filter(s => s.rhymeType === 'birhyme').length;
    const multirhymeCount = globalAtlas.filter(s => s.rhymeType === 'multirhyme').length;

    const domSurahCounts: Record<string, number> = {};
    globalAtlas.forEach(s => {
      domSurahCounts[s.dominantEnding] = (domSurahCounts[s.dominantEnding] || 0) + 1;
      const stop = getHeatmapColorByRatio(s.dominantEndingPercentage / 100, isLight, s.dominantEndingPercentage <= 0);
      tierCounts[stop.level] = (tierCounts[stop.level] || 0) + 1;
    });
    const sortedDominant = Object.entries(domSurahCounts).sort((a, b) => b[1] - a[1]);
    return {
      total,
      monorhymeCount,
      birhymeCount,
      multirhymeCount,
      topEnding: sortedDominant[0]?.[0] || 'ـُون',
      topEndingCount: sortedDominant[0]?.[1] || 0,
      tierCounts
    };
  }, [globalAtlas, level1GlobalAtlas, analysisLevel, isLight]);

  const atlasBaseRows = useMemo(() => {
    const isRawiy = analysisLevel === 'rawiy';
    return isRawiy
      ? level1GlobalAtlas.map(s => ({
          surahNumber: s.surahNumber,
          surahName: s.surahName,
          totalVerses: s.totalVerses,
          dominantLabel: s.dominantLabel,
          dominantKey: s.dominantKey,
          dominantRuleBadge: s.dominantRuleBadge,
          dominantCount: s.dominantCount,
          dominantPct: s.dominantPercentage,
          categoriesCount: s.categories.length,
          uniformity: s.uniformityScore,
          rhymeType: s.rhymeType
        }))
      : globalAtlas.map(s => ({
          surahNumber: s.surahNumber,
          surahName: s.surahName,
          totalVerses: s.totalVerses,
          dominantLabel: s.dominantEnding,
          dominantKey: s.dominantEnding,
          dominantRuleBadge: undefined as string | undefined,
          dominantCount: s.exactEndings[0]?.count || 0,
          dominantPct: s.dominantEndingPercentage,
          categoriesCount: s.exactEndings.length,
          uniformity: s.uniformityScore,
          rhymeType: s.rhymeType
        }));
  }, [analysisLevel, level1GlobalAtlas, globalAtlas]);

  const atlasSearchParsed = useMemo(
    () => parseSearchQuery(atlasSearch, { mode: unifiedSearch.searchMode }),
    [atlasSearch, unifiedSearch.searchMode]
  );

  const filteredAtlas = useMemo(() => {
    const q = atlasSearch.trim();
    if (q && atlasSearchParsed.kind === 'invalid') return [];
    const effectiveQ = atlasSearch;
    const filtered = atlasBaseRows.filter(item => {
      if (atlasTierFilter !== null) {
        const stop = getHeatmapColorByRatio(item.dominantPct / 100, isLight, item.dominantPct <= 0);
        if (stop.level !== atlasTierFilter) return false;
      }
      const matchSearch =
        q === '' ||
        matchesVerseEndingText(item.surahName, effectiveQ, activeSearchOptions) ||
        matchesVerseEndingText(item.dominantLabel, effectiveQ, activeSearchOptions) ||
        matchesVerseEndingText(item.dominantKey, effectiveQ, activeSearchOptions) ||
        atlasSearchParsed.terms.some(t => item.surahNumber.toString() === t);
      const matchFilter = atlasFilter === 'all' || item.rhymeType === atlasFilter;
      return matchSearch && matchFilter;
    });

    const sorted = [...filtered];
    if (atlasSort === 'surah') sorted.sort((a, b) => a.surahNumber - b.surahNumber);
    else if (atlasSort === 'dominant_pct') sorted.sort((a, b) => b.dominantPct - a.dominantPct);
    else if (atlasSort === 'uniformity') sorted.sort((a, b) => b.uniformity - a.uniformity);
    else if (atlasSort === 'ayahs') sorted.sort((a, b) => b.totalVerses - a.totalVerses);
    return sorted;
  }, [atlasBaseRows, atlasSearch, atlasSearchParsed, activeSearchOptions, atlasFilter, atlasSort, atlasTierFilter, isLight]);

  const isRawiyLevel = analysisLevel === 'rawiy';
  const mushafLabel = activeMushaf === 'madani'
    ? 'مصحف ورش (العد المدني — 6,214 آية)'
    : 'مصحف حفص (العد الكوفي — 6,236 آية)';

  // Active level surah values
  const activeDominantLabel = isRawiyLevel
    ? (level1SurahAnalysis?.dominantLabel || analysis.dominantLetter)
    : analysis.dominantEnding;
  const activeDominantPct = isRawiyLevel
    ? (level1SurahAnalysis?.dominantPercentage ?? analysis.dominantPercentage)
    : analysis.dominantEndingPercentage;
  const activeDominantCount = isRawiyLevel
    ? (level1SurahAnalysis?.dominantCount ?? (analysis.letterFrequencies[0]?.count || 0))
    : (analysis.exactEndings[0]?.count || 0);
  const activeUniformity = isRawiyLevel
    ? (level1SurahAnalysis?.uniformityScore ?? analysis.rawiyUniformityScore)
    : analysis.uniformityScore;
  const activeCategoriesInSurah = isRawiyLevel
    ? (level1SurahAnalysis?.categories.length ?? analysis.letterFrequencies.length)
    : analysis.exactEndings.length;
  const activeRhymeType = isRawiyLevel
    ? (level1SurahAnalysis?.rhymeType ?? analysis.rawiyRhymeType)
    : analysis.rhymeType;
  const activeRhymeTypeLabel = isRawiyLevel
    ? (level1SurahAnalysis?.rhymeTypeLabel ?? analysis.rawiyRhymeTypeLabel)
    : analysis.rhymeTypeLabel;
  const activeShiftPoints = isRawiyLevel
    ? (level1SurahAnalysis?.shiftPoints || [])
    : analysis.shiftPoints;
  const activeSurahRoundedSum = isRawiyLevel
    ? (level1SurahAnalysis?.roundedPercentagesSum ?? analysis.rawiyRoundedPercentagesSum)
    : analysis.roundedPercentagesSum;
  const activeSurahExactSum = isRawiyLevel
    ? (level1SurahAnalysis?.percentagesSum ?? analysis.rawiyPercentagesSum)
    : analysis.percentagesSum;
  const activeCorpusRoundedSum = isRawiyLevel
    ? level1CorpusAnalysis.roundedPercentagesSum
    : corpusAnalysis.roundedPercentagesSum;
  const activeCorpusExactSum = isRawiyLevel
    ? level1CorpusAnalysis.percentagesSum
    : corpusAnalysis.percentagesSum;

  const activeGroupingMeta = LEVEL1_GROUPING_LABELS[level1Config.groupingCriterion];
  const allLevel1Profiles = useMemo(
    () => [...BUILT_IN_LEVEL1_PRESETS, ...level1Storage.customProfiles],
    [level1Storage.customProfiles]
  );
  const activeLevel1ProfileName = useMemo(() => {
    const found = allLevel1Profiles.find(p => p.id === level1Storage.activeProfileId);
    if (found) return found.name;
    if (level1Config.groupingCriterion === 'full_word_ending') {
      return LEVEL1_GROUPING_LABELS.full_word_ending.title;
    }
    return 'معيار مخصص (غير محفوظ)';
  }, [allLevel1Profiles, level1Storage.activeProfileId, level1Config.groupingCriterion]);
  const quickSelectorValue =
    !allLevel1Profiles.some(p => p.id === level1Storage.activeProfileId) &&
    level1Config.groupingCriterion === 'full_word_ending'
      ? 'full_word_ending'
      : level1Storage.activeProfileId;
  const activeLevel1Hash = useMemo(() => getLevel1ConfigHash(level1Config), [level1Config]);

  const activeLevelMeta = isRawiyLevel
    ? {
        badge: `المستوى الأول: ${activeGroupingMeta.title}`,
        title: `المعيار الإحصائي النشط للمستوى الأول — ${activeGroupingMeta.title} (${activeGroupingMeta.streamLabel})`,
        description: activeGroupingMeta.subtitle
      }
    : {
        badge: 'المستوى الثاني: تصنيف النهاية الصوتية الدقيقة',
        title: 'تحليل النهايات الصوتية الدقيقة (البنية المقطعية للفاصلة)',
        description: 'يحافظ على الفروق الصوتية الفعلية بين الحركات القصيرة والمدود وحروف اللين والتنوين والتشديد وهاء السكت والتاء المربوطة (ثابت لا يتأثر بإعدادات المستوى الأول).'
      };

  // Current surah categories normalized for spectrum & 7-stop tier legend
  const surahCategoriesMeta = useMemo(() => {
    const tierCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    const categoryPctMap = new Map<string, number>();
    const items: CategorySpectrumItem[] = [];

    if (isRawiyLevel && level1SurahAnalysis) {
      level1SurahAnalysis.categories.forEach(cat => {
        const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
        tierCounts[stop.level] = (tierCounts[stop.level] || 0) + 1;
        categoryPctMap.set(cat.key, cat.percentage);
        items.push({
          key: cat.key,
          label: cat.label,
          count: cat.count,
          percentage: cat.percentage,
          exactPercentage: cat.exactPercentage,
          subLabel: [
            cat.ruleBadge,
            cat.subSegments.length > 1 ? `${cat.subSegments.length} تفريعات فرعية` : undefined
          ].filter(Boolean).join(' · ') || undefined
        });
      });
    } else {
      analysis.exactEndings.forEach(ef => {
        const stop = getHeatmapColorByPercentage(ef.percentage, isLight);
        tierCounts[stop.level] = (tierCounts[stop.level] || 0) + 1;
        categoryPctMap.set(ef.ending, ef.percentage);
        items.push({
          key: ef.ending,
          label: ef.ending,
          count: ef.count,
          percentage: ef.percentage,
          exactPercentage: ef.exactPercentage,
          subLabel: ef.rawiy ? `حرف الروي: ${ef.rawiy}` : ef.unclassifiedReason
        });
      });
    }

    return { tierCounts, categoryPctMap, items };
  }, [isRawiyLevel, level1SurahAnalysis, analysis.exactEndings, isLight]);

  const visibleSpectrumItems = useMemo(() => {
    if (ribbonTierFilter === null) return surahCategoriesMeta.items;
    return surahCategoriesMeta.items.filter(item => {
      const stop = getHeatmapColorByPercentage(item.percentage, isLight);
      return stop.level === ribbonTierFilter;
    });
  }, [surahCategoriesMeta.items, ribbonTierFilter, isLight]);

  const shiftVerseSet = useMemo(() => {
    return new Set(activeShiftPoints.map(s => s.verseNumber));
  }, [activeShiftPoints]);

  const surahFlowSegments = useMemo(() => {
    if (isRawiyLevel && level1SurahAnalysis) {
      return level1SurahAnalysis.items.map(item => ({
        verseNumber: item.verseNumber,
        categoryKey: item.key,
        categoryLabel: item.label,
        percentage: surahCategoriesMeta.categoryPctMap.get(item.key) ?? 0,
        lastWord: item.lastWord,
        isShift: shiftVerseSet.has(item.verseNumber)
      }));
    }
    return analysis.verseEndings.map(item => ({
      verseNumber: item.verseNumber,
      categoryKey: item.pattern,
      categoryLabel: item.pattern,
      percentage: surahCategoriesMeta.categoryPctMap.get(item.pattern) ?? 0,
      lastWord: item.lastWord,
      isShift: shiftVerseSet.has(item.verseNumber)
    }));
  }, [isRawiyLevel, level1SurahAnalysis, analysis.verseEndings, surahCategoriesMeta.categoryPctMap, shiftVerseSet]);

  const ribbonSearchParsed = useMemo(
    () => parseSearchQuery(ribbonVerseSearch, { mode: unifiedSearch.searchMode }),
    [ribbonVerseSearch, unifiedSearch.searchMode]
  );

  const filteredSurahVerses = useMemo(() => {
    const base = isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.items : analysis.verseEndings;
    const q = ribbonVerseSearch.trim();
    if (q && ribbonSearchParsed.kind === 'invalid') return [];
    const effectiveQ = ribbonVerseSearch;
    return base.filter(item => {
      const key = isRawiyLevel ? (item as { key: string }).key : (item as { pattern: string }).pattern;
      const pct = surahCategoriesMeta.categoryPctMap.get(key) ?? 0;

      if (ribbonTierFilter !== null) {
        const stop = getHeatmapColorByPercentage(pct, isLight);
        if (stop.level !== ribbonTierFilter) return false;
      }
      if (ribbonCategoryFilter && key !== ribbonCategoryFilter) {
        return false;
      }
      if (q && !matchesRibbonVerseItem(item, effectiveQ, activeSearchOptions)) {
        return false;
      }
      return true;
    });
  }, [
    isRawiyLevel,
    level1SurahAnalysis,
    analysis.verseEndings,
    surahCategoriesMeta.categoryPctMap,
    ribbonTierFilter,
    ribbonCategoryFilter,
    ribbonVerseSearch,
    ribbonSearchParsed,
    activeSearchOptions,
    isLight
  ]);

  const chartData = useMemo(() => {
    if (isRawiyLevel && level1SurahAnalysis) {
      return level1SurahAnalysis.categories.map(cat => ({
        label: cat.label,
        count: cat.count,
        color: getHeatmapColorByPercentage(cat.percentage, isLight).bg
      }));
    }
    return analysis.exactEndings.map(ef => ({
      label: ef.ending,
      count: ef.count,
      color: getHeatmapColorByPercentage(ef.percentage, isLight).bg
    }));
  }, [isRawiyLevel, level1SurahAnalysis, analysis, isLight]);

  const openCategoryVerses = (catKey: string, catLabel: string, count?: number, pct?: number) => {
    if (isRawiyLevel) {
      openRhymeModal(
        `${activeGroupingMeta.title}: ${catLabel}`,
        catKey,
        'level1_custom',
        analysis.surahNumber,
        analysis.surahName,
        count,
        pct,
        'surah'
      );
    } else {
      openRhymeModal(
        catLabel,
        catKey,
        'pattern',
        analysis.surahNumber,
        analysis.surahName,
        count,
        pct,
        'surah'
      );
    }
  };

  const navItems: {
    id: VerseEndingsSubTab;
    label: string;
    meta: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'ribbon',
      label: 'شريط الآيات والفواصل',
      meta: `${analysis.totalVerses} آية`,
      icon: List
    },
    {
      id: 'distribution',
      label: 'توزيع السورة والمخطط',
      meta: `${activeCategoriesInSurah} فئة`,
      icon: BarChart3
    },
    {
      id: 'corpus-index',
      label: 'فهرس المصحف الشامل',
      meta: isRawiyLevel ? `${level1CorpusAnalysis.totalCategories} فئة` : `${corpusAnalysis.totalCategories} فئة`,
      icon: BookOpen
    },
    {
      id: 'atlas',
      label: 'أطلس فواصل السور الـ 114',
      meta: '114 سورة',
      icon: Sparkles
    },
    ...(isRawiyLevel
      ? [
          {
            id: 'level1-compare' as const,
            label: 'مقارنة المعايير (أ مقابل ب)',
            meta: 'مقارنة',
            icon: GitCompare
          },
          {
            id: 'level1-similarity' as const,
            label: 'تشابه السور بالمستوى ١',
            meta: '114×114',
            icon: Grid
          }
        ]
      : [])
  ];

  const classifiedCount = isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.totalClassified : analysis.totalClassified;
  const totalCount = isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.totalVerses : analysis.totalVerses;
  const unclassifiedCount = isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.totalUnclassified : analysis.totalUnclassified;

  const exportMushafMeta = useMemo(
    () => ({
      id: activeMushaf,
      name: activeMeta?.name || (activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: activeMeta?.riwayah,
    }),
    [activeMushaf, activeMeta?.name, activeMeta?.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: isRawiyLevel ? level1Storage.activeProfileId : 'level2_phonetic_fixed',
      name: isRawiyLevel ? activeLevel1ProfileName : 'التصنيف الصوتي الدقيق الثابت',
      hash: isRawiyLevel ? activeLevel1Hash : undefined,
    }),
    [isRawiyLevel, level1Storage.activeProfileId, activeLevel1ProfileName, activeLevel1Hash]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const buildForScope = (scope: 'all' | 'filtered') => {
      let level1ComparisonData:
        | {
            profileAName: string;
            profileBName: string;
            comparison: ReturnType<typeof compareLevel1Standards>;
            isCrossStream: boolean;
          }
        | undefined;
      let level1SimilarityData:
        | {
            limit: 10 | 20;
            topSimilar: ReturnType<typeof getTopLevel1SimilarSurahs>;
            matrixBundle: ReturnType<typeof computeLevel1SimilarityMatrix>;
          }
        | undefined;

      if (activeSubTab === 'level1-compare' && isRawiyLevel) {
        const allCompareProfiles = [
          ...BUILT_IN_LEVEL1_PRESETS,
          ...level1Storage.customProfiles,
          {
            id: '__active_studio__',
            name: 'الإعداد النشط الحالي في المختبر',
            config: level1Config,
          },
        ];
        const pA = allCompareProfiles.find((p) => p.id === compareProfileAId) || BUILT_IN_LEVEL1_PRESETS[0];
        const pB = allCompareProfiles.find((p) => p.id === compareProfileBId) || BUILT_IN_LEVEL1_PRESETS[1];
        const getBasis = (cfg: Level1StandardConfig) =>
          cfg.groupingCriterion === 'last_2_chars' ||
          cfg.groupingCriterion === 'last_3_chars' ||
          cfg.groupingCriterion === 'last_4_chars' ||
          cfg.groupingCriterion === 'full_word_ending' ||
          (cfg.groupingCriterion === 'custom' && cfg.customParams.basis === 'orthographic')
            ? 'orthographic'
            : 'phonological';

        level1ComparisonData = {
          profileAName: pA.name,
          profileBName: pB.name,
          comparison: compareLevel1Standards(corpus, pA.config, pB.config),
          isCrossStream: getBasis(pA.config) !== getBasis(pB.config),
        };
      }

      if (activeSubTab === 'level1-similarity' && isRawiyLevel) {
        level1SimilarityData = {
          limit: similarityLimit,
          topSimilar: getTopLevel1SimilarSurahs(corpus, selectedSurahNumber, level1Config, similarityLimit),
          matrixBundle: computeLevel1SimilarityMatrix(corpus, level1Config),
        };
      }

      return buildVerseEndingsExportPayload({
        activeSubTab,
        analysisLevel,
        scope,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
        selectedSurahNumber,
        level1Config,
        level1ProfileName: activeLevel1ProfileName,
        level1ConfigHash: activeLevel1Hash,
        surahPhoneticAnalysis: analysis,
        level1SurahAnalysis,
        corpusPhoneticAnalysis: corpusAnalysis,
        level1CorpusAnalysis,
        filteredSurahVerses,
        filteredPhoneticCorpusCategories: filteredPhoneticCategories,
        filteredLevel1CorpusCategories,
        atlasBaseRows,
        filteredAtlasRows: filteredAtlas,
        level1ComparisonData,
        level1SimilarityData,
        searchMode: unifiedSearch.searchMode,
        ribbonTierFilter,
        ribbonCategoryFilter,
        ribbonVerseSearch,
        corpusTierFilter,
        corpusSearch,
        corpusSort,
        atlasTierFilter,
        atlasFilter,
        atlasSearch,
        atlasSort,
        corpusSurahs: corpus,
      });
    };

    if (activeSubTab === 'ribbon') {
      const fullCount =
        isRawiyLevel && level1SurahAnalysis
          ? level1SurahAnalysis.items.length
          : analysis.verseEndings.length;
      const isFiltered =
        filteredSurahVerses.length < fullCount ||
        ribbonTierFilter !== null ||
        Boolean(ribbonCategoryFilter) ||
        ribbonVerseSearch.trim().length > 0;
      const opts: ExportScopeOption[] = [];
      if (isFiltered) {
        opts.push({
          scope: 'filtered',
          label: `الآيات المطابقة للتصفية (${formatSurahName(analysis.surahName)})`,
          count: filteredSurahVerses.length,
          totalAvailableCount: fullCount,
          description: 'يتضمن جميع الآيات المطابقة للبحث/الفئة مع النص القرآني الكامل.',
          buildPayload: () => buildForScope('filtered'),
        });
      }
      opts.push({
        scope: 'all',
        label: `جميع آيات ${formatSurahName(analysis.surahName)}`,
        count: fullCount,
        totalAvailableCount: fullCount,
        description: 'يشمل جميع فواصل السورة مع النص القرآني الحرفي والآيات غير المصنّفة إن وجدت.',
        buildPayload: () => buildForScope('all'),
      });
      return opts;
    }

    if (activeSubTab === 'distribution') {
      const count = isRawiyLevel && level1SurahAnalysis
        ? level1SurahAnalysis.categories.length
        : analysis.exactEndings.length;
      return [
        {
          scope: 'all',
          label: `توزيع الفئات في ${formatSurahName(analysis.surahName)}`,
          count,
          totalAvailableCount: count,
          description: 'يشمل جميع الفئات ونقاط التحول والآيات غير المصنّفة إن وجدت.',
          buildPayload: () => buildForScope('all'),
        },
      ];
    }

    if (activeSubTab === 'corpus-index') {
      const fullCount = isRawiyLevel ? level1CorpusAnalysis.totalCategories : corpusAnalysis.totalCategories;
      const filteredCount = isRawiyLevel
        ? filteredLevel1CorpusCategories.length
        : filteredPhoneticCategories.length;
      const isFiltered =
        filteredCount < fullCount ||
        corpusTierFilter !== null ||
        corpusSearch.trim().length > 0;
      const opts: ExportScopeOption[] = [];
      if (isFiltered) {
        opts.push({
          scope: 'filtered',
          label: 'الفئات المطابقة للتصفية في المصحف',
          count: filteredCount,
          totalAvailableCount: fullCount,
          description: 'فئات الفهرس المطابقة للبحث والتصفية اللونية النشطة.',
          buildPayload: () => buildForScope('filtered'),
        });
      }
      opts.push({
        scope: 'all',
        label: 'كامل فهرس الفواصل في المصحف',
        count: fullCount,
        totalAvailableCount: fullCount,
        description: 'جميع الفئات في المصحف مع الآيات غير المصنّفة في جدول مستقل.',
        buildPayload: () => buildForScope('all'),
      });
      return opts;
    }

    if (activeSubTab === 'atlas') {
      const fullCount = atlasBaseRows.length;
      const isFiltered =
        filteredAtlas.length < fullCount ||
        atlasTierFilter !== null ||
        atlasFilter !== 'all' ||
        atlasSearch.trim().length > 0;
      const opts: ExportScopeOption[] = [];
      if (isFiltered) {
        opts.push({
          scope: 'filtered',
          label: 'السور المطابقة للتصفية في الأطلس',
          count: filteredAtlas.length,
          totalAvailableCount: fullCount,
          buildPayload: () => buildForScope('filtered'),
        });
      }
      opts.push({
        scope: 'all',
        label: `أطلس فواصل السور كاملاً (${fullCount} سورة)`,
        count: fullCount,
        totalAvailableCount: fullCount,
        buildPayload: () => buildForScope('all'),
      });
      return opts;
    }

    if (activeSubTab === 'level1-compare') {
      const count = level1CorpusAnalysis.totalCategories;
      return [
        {
          scope: 'all',
          label: 'تقرير مقارنة المعيارين (أ مقابل ب)',
          count,
          totalAvailableCount: count,
          description: 'يصدّر جدول انقسام الفئات بالكامل مع حفظ عدد الآيات.',
          buildPayload: () => buildForScope('all'),
        },
      ];
    }

    // level1-similarity
    return [
      {
        scope: 'all',
        label: `أقرب ${similarityLimit} سور وأعلى الأزواج تشابهاً`,
        count: similarityLimit,
        totalAvailableCount: Math.max(similarityLimit, corpus.length - 1),
        description: `يتضمن أقرب ${similarityLimit} سور إلى ${formatSurahName(analysis.surahName)} وكافة الأزواج ≥ 50%.`,
        buildPayload: () => buildForScope('all'),
      },
    ];
  }, [
    activeSubTab,
    analysisLevel,
    isRawiyLevel,
    exportMushafMeta,
    exportStandardMeta,
    selectedSurahNumber,
    level1Config,
    level1Storage.customProfiles,
    activeLevel1ProfileName,
    activeLevel1Hash,
    analysis,
    level1SurahAnalysis,
    corpusAnalysis,
    level1CorpusAnalysis,
    filteredSurahVerses,
    filteredPhoneticCategories,
    filteredLevel1CorpusCategories,
    atlasBaseRows,
    filteredAtlas,
    unifiedSearch.searchMode,
    ribbonTierFilter,
    ribbonCategoryFilter,
    ribbonVerseSearch,
    corpusTierFilter,
    corpusSearch,
    corpusSort,
    atlasTierFilter,
    atlasFilter,
    atlasSearch,
    atlasSort,
    corpus,
    compareProfileAId,
    compareProfileBId,
    similarityLimit,
  ]);

  return (
    <div className="w-full max-w-full min-w-0 animate-fadeIn">
      <div className="flex flex-col xl:flex-row items-start gap-4 w-full max-w-full min-w-0">
        {/* ═══════════════════════════════════════════════════════════════════
            1. PERSISTENT RESEARCH SIDEBAR RAIL
           ═══════════════════════════════════════════════════════════════════ */}
        <aside
          aria-label="أدوات التحكم والتنقل في مختبر فواصل الآيات"
          className="w-full xl:w-[310px] xl:sticky xl:top-20 shrink-0 space-y-3"
        >
          {/* Lab Identity & Mushaf Context */}
          <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 border border-[#1A5C5C]/30 flex items-center justify-center text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                <Music className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                  مختبر فواصل الآيات
                </h1>
                <div className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  {mushafLabel}
                </div>
              </div>
            </div>

            {/* Surah Selector + Step Navigation */}
            <div className="pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                <label htmlFor="verse-endings-surah-select">السورة محل الدراسة</label>
                <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  {selectedSurahNumber} / 114
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectSurahNumber(selectedSurahNumber - 1)}
                  disabled={selectedSurahNumber <= 1}
                  aria-label="السورة السابقة"
                  title="السورة السابقة"
                  className="p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] disabled:opacity-35 cursor-pointer hover:border-[#1A5C5C] transition-colors shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <select
                  id="verse-endings-surah-select"
                  value={selectedSurahNumber}
                  onChange={(e) => handleSelectSurahNumber(Number(e.target.value))}
                  aria-label="اختر السورة لتحليل فواصل الآيات"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer transition-colors truncate"
                >
                  {surahs.map(s => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {formatSurahName(s.name)} ({s.totalAyahs} آية)
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => handleSelectSurahNumber(selectedSurahNumber + 1)}
                  disabled={selectedSurahNumber >= 114}
                  aria-label="السورة التالية"
                  title="السورة التالية"
                  className="p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] disabled:opacity-35 cursor-pointer hover:border-[#1A5C5C] transition-colors shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              {onOpenInReader && (
                <button
                  type="button"
                  onClick={() => onOpenInReader(selectedSurahNumber)}
                  className="w-full px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-[#1A5C5C] dark:text-[#79A9A0] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>فتح {formatSurahName(analysis.surahName)} في القارئ القرآني</span>
                </button>
              )}
            </div>
          </div>

          {/* Two Independent Analytical Lenses Switcher */}
          <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2">
            <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
              عدسة التحليل الصوتي / الإحصائي
            </div>

            <button
              type="button"
              onClick={() => handleSwitchAnalysisLevel('rawiy')}
              aria-pressed={isRawiyLevel}
              className={`w-full p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer space-y-1 ${
                isRawiyLevel
                  ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25'
                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${isRawiyLevel ? 'text-[#1A5C5C] dark:text-[#79A9A0]' : 'text-[#0F1419] dark:text-[#F4F0E7]'}`}>
                  المستوى ١: المعايير المرنة
                </span>
                <span className={`text-[11px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-[4px] whitespace-nowrap shrink-0 ${
                  isRawiyLevel ? 'bg-[#1A5C5C] text-[#F4F0E7]' : 'bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#B7C1BC]'
                }`}>
                  {level1SurahAnalysis?.categories.length ?? analysis.letterFrequencies.length} / {level1CorpusAnalysis.totalCategories}
                </span>
              </div>
              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] truncate">
                {activeGroupingMeta.title} · {activeGroupingMeta.streamLabel}
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchAnalysisLevel('phonetic')}
              aria-pressed={!isRawiyLevel}
              className={`w-full p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer space-y-1 ${
                !isRawiyLevel
                  ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25'
                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${!isRawiyLevel ? 'text-[#1A5C5C] dark:text-[#79A9A0]' : 'text-[#0F1419] dark:text-[#F4F0E7]'}`}>
                  المستوى ٢: النهايات الصوتية الدقيقة
                </span>
                <span className={`text-[11px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-[4px] whitespace-nowrap shrink-0 ${
                  !isRawiyLevel ? 'bg-[#1A5C5C] text-[#F4F0E7]' : 'bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#B7C1BC]'
                }`}>
                  {analysis.exactEndings.length} / {corpusAnalysis.totalCategories}
                </span>
              </div>
              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] truncate">
                معيار ثابت للحركات والمدود والتشديد
              </div>
            </button>

            {/* Quick Level 1 Profile Selector + On-Demand Calibration Trigger */}
            {isRawiyLevel && (
              <div className="pt-2 mt-1 border-t border-[#DED8C9] dark:border-[#33433F] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">المعيار النشط:</span>
                  <span className="font-mono text-[#7B8885] dark:text-[#8B9B96]">{activeLevel1Hash}</span>
                </div>

                <select
                  value={quickSelectorValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'full_word_ending') {
                      handleSelectGroupingCriterion('full_word_ending');
                      return;
                    }
                    const found = allLevel1Profiles.find(p => p.id === val);
                    if (found) handleSelectLevel1Profile(found);
                  }}
                  aria-label="تبديل المعيار القياسي للمستوى الأول"
                  className="w-full px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer truncate"
                >
                  {BUILT_IN_LEVEL1_PRESETS.map(p => (
                    <option key={p.id} value={p.id}>
                      [قياسي] {p.name}
                    </option>
                  ))}
                  <option value="full_word_ending">
                    [معيار] {LEVEL1_GROUPING_LABELS.full_word_ending.title}
                  </option>
                  {level1Storage.customProfiles.map(p => (
                    <option key={p.id} value={p.id}>
                      [محفوظ] {p.name}
                    </option>
                  ))}
                  {!allLevel1Profiles.some(p => p.id === level1Storage.activeProfileId) &&
                    level1Config.groupingCriterion !== 'full_word_ending' && (
                      <option value="custom_unsaved">تعديل مخصص (غير محفوظ)</option>
                    )}
                </select>

                <button
                  type="button"
                  onClick={() => setIsCalibrationModalOpen(true)}
                  className="w-full px-3 py-2 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-[#F4F0E7] border border-[#B8935F]/60 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#C5A16A] shrink-0" />
                  <span>ضبط معايير المستوى الأول</span>
                </button>
              </div>
            )}
          </div>

          {/* Workspace Sections Navigation */}
          <nav
            aria-label="أقسام التحليل في مختبر الفواصل"
            className="p-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]"
          >
            <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] px-1.5 pb-2">
              أقسام المختبر
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5">
              {navItems.map(item => {
                const Icon = item.icon;
                const isActive = activeSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSubTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full px-3 py-2 rounded-[6px] text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer border ${
                      isActive
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C]'
                        : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono tabular-nums shrink-0 ${
                        isActive ? 'text-[#F4F0E7]/85' : 'text-[#7B8885] dark:text-[#8B9B96]'
                      }`}
                    >
                      {item.meta}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </aside>

        {/* ═══════════════════════════════════════════════════════════════════
            2. WIDE MAIN ANALYTICAL WORKSPACE
           ═══════════════════════════════════════════════════════════════════ */}
        <section aria-label="مساحة تحليل فواصل الآيات" className="flex-1 min-w-0 w-full space-y-4">
          {/* Top Workspace Header Banner */}
          <div className="p-4 sm:p-5 rounded-[8px] border transition-all bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F]">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-cat-large-h2-resp font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                    {formatSurahName(analysis.surahName)} — {activeLevelMeta.badge}
                  </h2>
                  <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                    · {isRawiyLevel ? activeLevel1ProfileName : 'التصنيف الصوتي الدقيق الثابت'}
                  </span>
                </div>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  {activeLevelMeta.description}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <ExportMenu
                  scopes={exportScopes}
                  variant="secondary"
                  size="sm"
                />
                {isRawiyLevel && (
                  <button
                    type="button"
                    onClick={() => setIsCalibrationModalOpen(true)}
                    className="px-3 py-1.5 rounded-[6px] text-xs font-bold border border-[#1A5C5C]/40 bg-[#1A5C5C]/10 hover:bg-[#1A5C5C] text-[#1A5C5C] hover:text-[#F4F0E7] dark:text-[#79A9A0] dark:hover:text-[#F4F0E7] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>تخصيص المعيار ({activeLevel1Hash})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Macro Summary Strip (4 KPI Cards — Maximum Letter Values Room Identity) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4">
              {/* Card 1: Focal Anchor Card (Deep Teal + Gold Border) */}
              <button
                type="button"
                onClick={() => {
                  if (isRawiyLevel && level1SurahAnalysis && level1SurahAnalysis.dominantKey !== '-') {
                    openRhymeModal(
                      `${activeGroupingMeta.title}: ${level1SurahAnalysis.dominantLabel}`,
                      level1SurahAnalysis.dominantKey,
                      'level1_custom',
                      analysis.surahNumber,
                      analysis.surahName,
                      activeDominantCount,
                      activeDominantPct,
                      'surah'
                    );
                  } else if (!isRawiyLevel && analysis.dominantEnding && analysis.dominantEnding !== '-') {
                    openRhymeModal(
                      analysis.dominantEnding,
                      analysis.dominantEnding,
                      'pattern',
                      analysis.surahNumber,
                      analysis.surahName,
                      activeDominantCount,
                      activeDominantPct,
                      'surah'
                    );
                  }
                }}
                style={{
                  backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
                  borderColor: isLight ? '#B8935F' : '#C5A16A',
                  color: '#F4F0E7'
                }}
                className="p-3.5 rounded-[8px] border text-right transition-transform hover:scale-[1.01] cursor-pointer flex flex-col justify-between group"
                title="انقر لعرض آيات الفئة السائدة"
              >
                <div className="text-[11px] font-bold text-[#F4F0E7]/85 flex items-center justify-between w-full">
                  <span>{isRawiyLevel ? 'حرف الروي السائد' : 'نمط الفاصلة السائد'}</span>
                  <Volume2 className="w-3.5 h-3.5 text-[#C5A16A] shrink-0" />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl font-bold font-heading text-[#F4F0E7] truncate group-hover:underline">
                      {activeDominantLabel}
                    </span>
                    {isRawiyLevel && level1SurahAnalysis?.dominantRuleBadge && (
                      <span className="text-[10px] font-sans-arabic font-bold px-1.5 py-0.5 rounded-[4px] bg-[#C5A16A]/20 border border-[#C5A16A]/50 text-[#F4E3C2] shrink-0">
                        {level1SurahAnalysis.dominantRuleBadge}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-mono tabular-nums font-bold text-[#C5A16A] shrink-0">
                    {activeDominantPct}%
                  </span>
                </div>
                <div className="mt-1 text-[10px] font-mono text-[#F4F0E7]/90 flex items-center gap-1">
                  <Eye className="w-3 h-3 text-[#C5A16A]" />
                  <span>عرض {activeDominantCount} آية من {totalCount}</span>
                </div>
              </button>

              {/* Card 2: Uniformity Score */}
              <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col justify-between">
                <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
                  <span>{isRawiyLevel ? 'مؤشر تجانس الروي' : 'مؤشر التجانس البنيوي'}</span>
                  <Sparkles className="w-3.5 h-3.5 text-[#8C6B37] dark:text-[#C5A16A] shrink-0" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                    {activeUniformity}%
                  </span>
                  <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    {activeUniformity >= 80 ? 'عالي التجانس' : activeUniformity >= 50 ? 'متوسط' : 'متنوع'}
                  </span>
                </div>
                <div className="mt-1 text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                  {activeCategoriesInSurah} {isRawiyLevel ? 'فئة روي' : 'نهاية صوتية'} في السورة
                </div>
              </div>

              {/* Card 3: Rhyme Cadence Type */}
              <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col justify-between">
                <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
                  <span>طبيعة الفاصلة</span>
                  <TrendingUp className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                </div>
                <div className="mt-1.5">
                  <div className="text-sm font-bold text-[#1A5C5C] dark:text-[#79A9A0] truncate">
                    {activeRhymeType === 'monorhyme'
                      ? (isRawiyLevel ? 'أحادية الفئة' : 'أحادية الفاصلة')
                      : activeRhymeType === 'birhyme'
                        ? (isRawiyLevel ? 'ثنائية الفئات' : 'ثنائية الفاصلة')
                        : 'متعددة الأنماط'}
                  </div>
                  <div className="text-[10px] truncate mt-1 text-[#53605E] dark:text-[#B7C1BC]" title={activeRhymeTypeLabel}>
                    {activeRhymeTypeLabel}
                  </div>
                </div>
              </div>

              {/* Card 4: Shift Points & Statistical Conservation */}
              <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col justify-between">
                <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between">
                  <span>التحولات والحفظ العددي</span>
                  <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {activeShiftPoints.length}
                  </span>
                  <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">نقطة تحول</span>
                </div>
                <div className="mt-1 text-[10px] font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  مصنّف {classifiedCount}/{totalCount} · غير مصنف {unclassifiedCount}
                </div>
              </div>
            </div>
          </div>

          {/* ═════════════════════════════════════════════════════════════════
              SUB-TAB 1: RIBBON & VERSE BY VERSE DETAILS
             ═════════════════════════════════════════════════════════════════ */}
          {activeSubTab === 'ribbon' && (
            <div className="space-y-4">
              {/* 7-Stop Graded Spectrum Legend & Tier Filter */}
              <Spectrum7LegendBar
                isLight={isLight}
                mode="percentage"
                tierCounts={surahCategoriesMeta.tierCounts}
                selectedTier={ribbonTierFilter}
                onSelectTier={(tier) => {
                  setRibbonTierFilter(tier);
                  setRibbonCategoryFilter(null);
                }}
                title={`مقياس التدرج السباعي لكثافة الفواصل في ${formatSurahName(analysis.surahName)}`}
                subtitle="يعكس اللون نسبة حضور كل فاصلة داخل السورة؛ انقر على أي مستوى لتصفية الأنماط والآيات ضمن هذا النطاق:"
                unitLabel="فئة"
              />

              {/* Visual Category Spectrum Track */}
              <CategorySpectrumTrack
                isLight={isLight}
                title={`الطيف المقارن لفواصل ${formatSurahName(analysis.surahName)} (${visibleSpectrumItems.length} فئة)`}
                subtitle="انقر على عمود أي فاصلة لتصفية الآيات أدناه، ثم استعرض الشواهد القرآنية الكاملة:"
                items={visibleSpectrumItems}
                activeKey={ribbonCategoryFilter}
                onSelectCategory={(item) =>
                  setRibbonCategoryFilter(prev => (prev === item.key ? null : item.key))
                }
                onOpenVerses={(item) => openCategoryVerses(item.key, item.label, item.count, item.percentage)}
              />

              {/* Sequential Surah Verse Flow Strip */}
              <SurahVerseFlowStrip
                isLight={isLight}
                surahName={analysis.surahName}
                segments={surahFlowSegments}
                activeCategoryKey={ribbonCategoryFilter}
                onSelectCategoryKey={setRibbonCategoryFilter}
              />

              {/* Controls, Quick Category Ribbon, & Cards/Table Switcher */}
              <div className="p-4 sm:p-5 rounded-[8px] border bg-[#FBF9F2] border-[#DED8C9] dark:bg-[#172322] dark:border-[#33433F] space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2 flex-wrap">
                      <span>
                        {isRawiyLevel
                          ? `مسار المستوى الأول (${activeGroupingMeta.title}) في ${formatSurahName(analysis.surahName)}`
                          : `مسار النهايات الصوتية الدقيقة في ${formatSurahName(analysis.surahName)}`}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                        ({filteredSurahVerses.length} / {analysis.totalVerses} آية)
                      </span>
                    </h3>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      {activeLevelMeta.title} — انقر على أي بطاقة أو صف لعرض شواهد الفاصلة كاملة.
                    </p>
                  </div>

                  {/* Verse Search + View Mode Switcher */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <div className="flex flex-col gap-1">
                      <div className="relative">
                        <input
                          type="text"
                          value={ribbonVerseSearch}
                          onChange={(e) => setRibbonVerseSearch(e.target.value)}
                          placeholder="تصفية برقم الآية أو الكلمة..."
                          aria-label="تصفية آيات السورة"
                          className="px-3 py-1.5 pl-8 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] placeholder-[#7B8885] dark:placeholder-[#8B9B96] outline-none focus:border-[#1A5C5C]"
                        />
                        <Search className="w-3.5 h-3.5 text-[#7B8885] absolute left-2.5 top-2" />
                      </div>
                      {ribbonVerseSearch.trim() && ribbonSearchParsed.kind === 'invalid' && (
                        <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                          {ribbonSearchParsed.error}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSearchOptions(v => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        showSearchOptions
                          ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                          : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>خيارات البحث</span>
                    </button>

                    <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                      <button
                        type="button"
                        onClick={() => setRibbonViewMode('cards')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                          ribbonViewMode === 'cards'
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>البطاقات</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRibbonViewMode('table')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                          ribbonViewMode === 'table'
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                        }`}
                      >
                        <LayoutList className="w-3.5 h-3.5" />
                        <span>الجدول</span>
                      </button>
                    </div>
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
                      onInsertRasmChar={ch => setRibbonVerseSearch(prev => prev + ch)}
                    />
                  </div>
                )}

                {/* Interactive Category Quick Ribbon */}
                <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-[#DED8C9] dark:border-[#33433F]">
                  <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] ml-1">
                    شواهد الفئات:
                  </span>
                  {surahCategoriesMeta.items.map(cat => {
                    const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
                    const isFiltered = ribbonCategoryFilter === cat.key;
                    const catRuleBadge = isRawiyLevel
                      ? level1SurahAnalysis?.categories.find(c => c.key === cat.key)?.ruleBadge
                      : undefined;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => openCategoryVerses(cat.key, cat.label, cat.count, cat.percentage)}
                        style={{
                          borderBottomColor: stop.bg,
                          borderBottomWidth: '3px'
                        }}
                        className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-[6px] border font-mono tabular-nums cursor-pointer transition-colors ${
                          isFiltered
                            ? 'bg-[#1A5C5C]/15 border-[#1A5C5C] text-[#1A5C5C] dark:text-[#79A9A0]'
                            : 'bg-[#F7F4EA] hover:bg-[#EFECE2] dark:bg-[#121C1B] dark:hover:bg-[#1D2D2B] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]'
                        }`}
                        title={`انقر لعرض آيات «${cat.label}» (${cat.count} آية)`}
                      >
                        <span className="font-bold">{cat.label}</span>
                        {catRuleBadge && (
                          <span className="text-[9px] font-sans-arabic px-1 py-0.2 rounded bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30">
                            {catRuleBadge}
                          </span>
                        )}
                        <span className="text-[#8C6B37] dark:text-[#C5A16A] font-semibold">{cat.percentage}%</span>
                        <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">({cat.count})</span>
                      </button>
                    );
                  })}
                  {(ribbonCategoryFilter || ribbonTierFilter !== null || ribbonVerseSearch.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRibbonCategoryFilter(null);
                        setRibbonTierFilter(null);
                        setRibbonVerseSearch('');
                      }}
                      className="text-[11px] px-2 py-1 rounded-[6px] border border-[#8C6B37]/40 text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>إعادة ضبط التصفية</span>
                    </button>
                  )}
                </div>

                {/* Verses Presentation: Cards OR Table */}
                {ribbonVerseSearch.trim() && ribbonSearchParsed.kind === 'invalid' ? (
                  <div className="py-10 text-center text-xs space-y-2">
                    <p className="font-bold text-sm text-amber-700 dark:text-amber-300">
                      {ribbonSearchParsed.error || 'صيغة البحث غير صالحة.'}
                    </p>
                  </div>
                ) : filteredSurahVerses.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#7B8885] dark:text-[#8B9B96] space-y-2">
                    <p className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      لا توجد نتائج مطابقة للتصفية الحالية
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setRibbonCategoryFilter(null);
                        setRibbonTierFilter(null);
                        setRibbonVerseSearch('');
                      }}
                      className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] text-xs font-bold cursor-pointer"
                    >
                      عرض كل آيات السورة
                    </button>
                  </div>
                ) : ribbonViewMode === 'cards' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredSurahVerses.map((item) => {
                      const isL1 = isRawiyLevel && level1SurahAnalysis;
                      const catKey = isL1 ? (item as { key: string }).key : (item as { pattern: string }).pattern;
                      const badgeValue = isL1 ? (item as { label: string }).label : (item as { pattern: string }).pattern;
                      const isDominant = isL1
                        ? catKey === level1SurahAnalysis?.dominantKey
                        : catKey === analysis.dominantEnding;
                      const pct = surahCategoriesMeta.categoryPctMap.get(catKey) ?? 0;
                      const stop = getHeatmapColorByPercentage(pct, isLight);
                      const isShift = shiftVerseSet.has(item.verseNumber);

                      return (
                        <button
                          key={item.verseNumber}
                          type="button"
                          onClick={() => {
                            const catInfo = surahCategoriesMeta.items.find(c => c.key === catKey);
                            openCategoryVerses(catKey, badgeValue, catInfo?.count, catInfo?.percentage);
                          }}
                          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#79A9A0] flex items-center justify-between gap-2.5 text-right transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              style={{
                                backgroundColor: stop.bg,
                                color: stop.text,
                                borderColor: stop.border
                              }}
                              className="w-7 h-7 rounded-[6px] border text-xs font-mono tabular-nums font-bold flex items-center justify-center shrink-0"
                            >
                              {item.verseNumber}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold truncate font-serif text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors">
                                ... {item.lastWord}
                              </div>
                              <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5 flex-wrap">
                                {isL1 ? (
                                  <>
                                    <span>المعيار: {badgeValue}</span>
                                    {(item as { ruleBadge?: string }).ruleBadge && (
                                      <span className="text-[9px] font-sans-arabic px-1.5 py-0.2 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                        {(item as { ruleBadge?: string }).ruleBadge}
                                      </span>
                                    )}
                                    {level1Config.granularity === 'subdivided' && (item as { subKey?: string }).subKey !== catKey && (
                                      <>
                                        <span>·</span>
                                        <span>فرعي: {(item as { subKey?: string }).subKey}</span>
                                      </>
                                    )}
                                    <span>·</span>
                                    <span>{item.harakah}</span>
                                  </>
                                ) : (
                                  <>
                                    <span>الروي: {item.rhymeLetter}</span>
                                    <span>·</span>
                                    <span>{item.harakah}</span>
                                  </>
                                )}
                                {isShift && (
                                  <>
                                    <span>·</span>
                                    <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold">تحول</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            style={isDominant ? {
                              backgroundColor: isLight ? '#1A5C5C' : '#2B7470',
                              color: '#F4F0E7',
                              borderColor: isLight ? '#B8935F' : '#C5A16A'
                            } : {
                              backgroundColor: stop.bg,
                              color: stop.text,
                              borderColor: stop.border
                            }}
                            className="px-2.5 py-1 rounded-[4px] border text-xs font-bold font-mono shrink-0 min-w-[40px] text-center"
                          >
                            {badgeValue}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    <table className="w-full text-right text-xs border-collapse">
                      <thead className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] font-mono">
                        <tr>
                          <th className="py-2.5 px-3 w-14 text-center">الآية</th>
                          <th className="py-2.5 px-3">خاتمة الآية</th>
                          <th className="py-2.5 px-3">{isRawiyLevel ? 'فئة المعيار النشط' : 'النهاية الصوتية'}</th>
                          <th className="py-2.5 px-3">حرف الروي</th>
                          <th className="py-2.5 px-3">الضبط</th>
                          <th className="py-2.5 px-3 text-center">نسبة الفئة بالسورة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70 font-mono">
                        {filteredSurahVerses.map((item) => {
                          const isL1 = isRawiyLevel && level1SurahAnalysis;
                          const catKey = isL1 ? (item as { key: string }).key : (item as { pattern: string }).pattern;
                          const badgeValue = isL1 ? (item as { label: string }).label : (item as { pattern: string }).pattern;
                          const pct = surahCategoriesMeta.categoryPctMap.get(catKey) ?? 0;
                          const stop = getHeatmapColorByPercentage(pct, isLight);
                          const isShift = shiftVerseSet.has(item.verseNumber);

                          return (
                            <tr
                              key={item.verseNumber}
                              onClick={() => {
                                const catInfo = surahCategoriesMeta.items.find(c => c.key === catKey);
                                openCategoryVerses(catKey, badgeValue, catInfo?.count, catInfo?.percentage);
                              }}
                              className="cursor-pointer transition-colors hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]"
                            >
                              <td className="py-2 px-3 text-center font-bold tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                                {item.verseNumber}
                                {isShift && <span className="text-[#8C6B37] dark:text-[#C5A16A] mr-1">*</span>}
                              </td>
                              <td className="py-2 px-3 font-serif font-semibold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                ... {item.lastWord}
                              </td>
                              <td className="py-2 px-3">
                                <div className="inline-flex items-center gap-1.5 flex-wrap">
                                  <span
                                    style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                    className="px-2 py-0.5 rounded-[4px] border font-bold inline-block"
                                  >
                                    {badgeValue}
                                  </span>
                                  {isL1 && (item as { ruleBadge?: string }).ruleBadge && (
                                    <span className="text-[10px] font-sans-arabic px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                      {(item as { ruleBadge?: string }).ruleBadge}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-[#53605E] dark:text-[#B7C1BC]">
                                {isL1
                                  ? ((item as { canonicalRawiy?: string }).canonicalRawiy || '-')
                                  : ((item as { rhymeLetter?: string }).rhymeLetter || '-')}
                              </td>
                              <td className="py-2 px-3 font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">{item.harakah}</td>
                              <td className="py-2 px-3 text-center tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                                {pct}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeShiftPoints.length > 0 && (
                  <div className="p-3 rounded-[6px] bg-[#F7F2E8] dark:bg-[#262118]/70 border border-[#B8935F]/40 text-[#8C6B37] dark:text-[#E2C391] text-xs flex items-start gap-2.5">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      {isRawiyLevel ? 'تحولات فئة المستوى الأول عند الآيات: ' : 'تحولات النهاية الصوتية عند الآيات: '}
                      {activeShiftPoints
                        .map(p =>
                          isRawiyLevel
                            ? `[الآية ${p.verseNumber}: من ${(p as { fromKey: string }).fromKey} إلى ${(p as { toKey: string }).toKey}]`
                            : `[الآية ${p.verseNumber}: من ${(p as { fromEnding: string }).fromEnding} إلى ${(p as { toEnding: string }).toEnding}]`
                        )
                        .join('، ')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════
              SUB-TAB 2: DISTRIBUTION & INDEPENDENT PATTERNS TABLE + BAR CHART
             ═════════════════════════════════════════════════════════════════ */}
          {activeSubTab === 'distribution' && (
            <div className="space-y-4">
              {/* BarChart for Active Level */}
              <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                      <span>
                        {isRawiyLevel
                          ? `مخطط تكرار فئات المستوى الأول في ${formatSurahName(analysis.surahName)}`
                          : `مخطط تكرار النهايات الصوتية الدقيقة في ${formatSurahName(analysis.surahName)}`}
                      </span>
                    </h3>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      {activeLevelMeta.title} — التوزيع الكامل لإجمالي {analysis.totalVerses} آية دون دمج أو إسقاط.
                    </p>
                  </div>
                </div>

                <div className="h-[280px] w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 24 }}>
                      <XAxis dataKey="label" stroke="#6F7F7B" fontSize={11} tickLine={false} />
                      <YAxis stroke="#6F7F7B" fontSize={11} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#172322' : '#FBF9F2',
                          borderColor: isDark ? '#33433F' : '#DED8C9',
                          borderRadius: '8px',
                          fontSize: 'var(--font-small-base)',
                          direction: 'rtl',
                          color: isDark ? '#F4F0E7' : '#0F1419'
                        }}
                        formatter={(val: number) => [`${val} آية`, 'التكرار']}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {chartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Complementary Level Cross-Reference Strip */}
                <div className="pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
                  <div className="text-xs font-bold mb-2 text-[#53605E] dark:text-[#B7C1BC] flex items-center justify-between gap-2 flex-wrap">
                    <span>
                      {isRawiyLevel
                        ? `المستوى الموازي (النهايات الصوتية الدقيقة في السورة — ${parallelSubCategories.length}):`
                        : `المستوى الموازي (${activeGroupingMeta.title} في السورة — ${level1SurahAnalysis?.categories.length ?? 0}):`}
                    </span>
                    <span className="text-[11px] font-normal text-[#7B8885] dark:text-[#8B9B96]">
                      وفق المعيار النشط: {activeLevel1ProfileName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isRawiyLevel
                      ? parallelSubCategories.map(sub => (
                          <button
                            key={sub.subKey}
                            type="button"
                            onClick={() => openRhymeModal(
                              `${activeGroupingMeta.title} — ${sub.subKey}`,
                              sub.subKey,
                              'level1_subkey',
                              analysis.surahNumber,
                              analysis.surahName,
                              sub.count,
                              sub.percentage,
                              'surah',
                              level1Config
                            )}
                            className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-[11px] font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer transition-colors"
                          >
                            <span className="font-bold">{sub.subKey}</span> ({sub.count} · {sub.percentage}%)
                          </button>
                        ))
                      : (level1SurahAnalysis?.categories || []).map(cat => (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => openRhymeModal(
                              `${activeGroupingMeta.title}: ${cat.label}`,
                              cat.key,
                              'level1_custom',
                              analysis.surahNumber,
                              analysis.surahName,
                              cat.count,
                              cat.percentage,
                              'surah',
                              level1Config
                            )}
                            className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-[11px] font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer transition-colors"
                          >
                            <span className="font-bold">{cat.label}</span> ({cat.count} · {cat.percentage}%)
                          </button>
                        ))}
                  </div>
                </div>
              </div>

              {/* Complete Active-Level Categories Breakdown (Zero Threshold) */}
              <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                    <span>
                      {isRawiyLevel
                        ? 'جدول فئات المستوى الأول المكتشفة في السورة'
                        : 'جدول النهايات الصوتية الدقيقة في السورة'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    يُظهر هذا الجدول كل فئة مستقلة بلا حد أدنى للتكرار (حتى الفئات ذات الآية الواحدة).
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {isRawiyLevel && level1SurahAnalysis
                    ? level1SurahAnalysis.categories.map(cat => {
                        const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
                        return (
                          <button
                            key={cat.key}
                            type="button"
                            onClick={() => openRhymeModal(
                              `${activeGroupingMeta.title}: ${cat.label}`,
                              cat.key,
                              'level1_custom',
                              analysis.surahNumber,
                              analysis.surahName,
                              cat.count,
                              cat.percentage,
                              'surah'
                            )}
                            className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-right transition-colors cursor-pointer space-y-2 group"
                            title={`انقر لعرض آيات «${cat.label}» (${cat.count} آية)`}
                          >
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-mono font-bold flex items-center gap-2 min-w-0 flex-wrap">
                                <span
                                  style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                  className="px-2 py-0.5 rounded-[4px] border text-sm shrink-0"
                                >
                                  {cat.label}
                                </span>
                                {cat.ruleBadge && (
                                  <span className="text-[10px] font-sans-arabic px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                                    {cat.ruleBadge}
                                  </span>
                                )}
                                {cat.subSegments.length > 1 && (
                                  <span className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] truncate">
                                    {cat.subSegments.length} تفريعات
                                  </span>
                                )}
                              </span>
                              <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] font-bold shrink-0">
                                {cat.count} آية ({cat.percentage}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#DED8C9] dark:bg-[#33433F] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${cat.exactPercentage}%`, backgroundColor: stop.bg }}
                              />
                            </div>
                            {level1Config.granularity === 'subdivided' && cat.subSegments.length > 1 && (
                              <div className="text-[10px] font-mono text-[#53605E] dark:text-[#A8BCB9] flex flex-wrap gap-x-2.5 gap-y-0.5">
                                {cat.subSegments.map(sub => (
                                  <span key={sub.subKey}>
                                    {sub.subKey}: {sub.count} ({sub.percentage}%)
                                  </span>
                                ))}
                              </div>
                            )}
                          </button>
                        );
                      })
                    : analysis.exactEndings.map(ef => {
                        const stop = getHeatmapColorByPercentage(ef.percentage, isLight);
                        return (
                          <button
                            key={ef.ending}
                            type="button"
                            onClick={() => openRhymeModal(
                              ef.ending,
                              ef.ending,
                              'pattern',
                              analysis.surahNumber,
                              analysis.surahName,
                              ef.count,
                              ef.percentage,
                              'surah'
                            )}
                            className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-right transition-colors cursor-pointer space-y-2 group"
                            title={`انقر لعرض آيات «${ef.ending}» (${ef.count} آية)`}
                          >
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-mono font-bold flex items-center gap-2 min-w-0 flex-wrap">
                                <span
                                  style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                  className="px-2 py-0.5 rounded-[4px] border text-sm shrink-0"
                                >
                                  {ef.ending}
                                </span>
                                {ef.rawiy && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0]">
                                    الروي: {ef.rawiy}
                                  </span>
                                )}
                                {ef.isUnclassified && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                    {ef.unclassifiedReason}
                                  </span>
                                )}
                              </span>
                              <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] font-bold shrink-0">
                                {ef.count} آية ({ef.percentage}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#DED8C9] dark:bg-[#33433F] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${ef.exactPercentage}%`, backgroundColor: stop.bg }}
                              />
                            </div>
                          </button>
                        );
                      })}
                </div>

                {/* Mathematical Integrity Verification Bar */}
                <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-xs font-mono tabular-nums space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>التحقق الرياضي للسورة:</span>
                    </span>
                    <span className="text-[#0F1419] dark:text-[#F4F0E7]">
                      مصنّف ({classifiedCount}) + غير مصنف ({unclassifiedCount}) = {totalCount} آية
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                    <span>المجموع الرياضي الدقيق للنسب:</span>
                    <span>
                      {activeSurahExactSum}%
                      {activeSurahRoundedSum !== 100 && (
                        <span className="opacity-80 mr-1.5">(مجموع القيم المقرّبة: {activeSurahRoundedSum}%)</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════
              SUB-TAB 3: FULL-MUSHAF TWO-LEVEL INDEX
             ═════════════════════════════════════════════════════════════════ */}
          {activeSubTab === 'corpus-index' && (
            <div className="space-y-4">
              {/* 4 Conservation & Integrity Macro Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono tabular-nums">
                <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                  <div className="text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    إجمالي الآيات المصنّفة
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                    {(isRawiyLevel ? level1CorpusAnalysis.totalClassified : corpusAnalysis.totalClassified).toLocaleString('en-US')} / {(isRawiyLevel ? level1CorpusAnalysis.totalVerses : corpusAnalysis.totalVerses).toLocaleString('en-US')}
                  </div>
                </div>

                <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                  <div className="text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    فئة «غير مصنف»
                  </div>
                  <div
                    className={`mt-1 text-lg font-bold flex items-center gap-1.5 ${
                      (isRawiyLevel ? level1CorpusAnalysis.totalUnclassified : corpusAnalysis.totalUnclassified) === 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {(isRawiyLevel ? level1CorpusAnalysis.totalUnclassified : corpusAnalysis.totalUnclassified) === 0 ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{isRawiyLevel ? level1CorpusAnalysis.totalUnclassified : corpusAnalysis.totalUnclassified} آية</span>
                  </div>
                </div>

                <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                  <div className="text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    {isRawiyLevel ? `فئات المعيار (${activeGroupingMeta.title})` : 'النهايات الصوتية الدقيقة'}
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {isRawiyLevel ? `${level1CorpusAnalysis.totalCategories} فئة` : `${corpusAnalysis.totalCategories} فئة`}
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
                    borderColor: isLight ? '#B8935F' : '#C5A16A',
                    color: '#F4F0E7'
                  }}
                  className="p-3 rounded-[8px] border"
                >
                  <div className="text-[11px] font-sans-arabic font-bold text-[#F4F0E7]/85">
                    المجموع الرياضي الدقيق
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#C5A16A]">
                    {activeCorpusExactSum}%
                  </div>
                  {activeCorpusRoundedSum !== 100 && (
                    <div className="text-[10px] text-[#F4F0E7]/80">
                      مجموع المقرّب: {activeCorpusRoundedSum}%
                    </div>
                  )}
                </div>
              </div>

              {/* 7-Stop Graded Spectrum Filter for Corpus Categories */}
              <Spectrum7LegendBar
                isLight={isLight}
                mode="percentage"
                tierCounts={corpusTierCounts}
                selectedTier={corpusTierFilter}
                onSelectTier={setCorpusTierFilter}
                title="مقياس الكثافة السباعي لفئات المصحف الكامل"
                subtitle="انقر على أي شريحة نسبة مئوية لتصفية فئات المصحف ذات الثقل الإحصائي الموافق:"
                unitLabel="فئة"
              />

              {/* Corpus Index Workspace Panel */}
              <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7] flex-wrap">
                      <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                      <span>
                        {isRawiyLevel
                          ? 'فهرس فئات المستوى الأول في المصحف الكامل'
                          : 'فهرس النهايات الصوتية الدقيقة في المصحف الكامل'}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                        {isRawiyLevel
                          ? `${filteredLevel1CorpusCategories.length} / ${level1CorpusAnalysis.totalCategories} فئة`
                          : `${filteredPhoneticCategories.length} / ${corpusAnalysis.totalCategories} فئة`}
                      </span>
                    </h3>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                      {activeLevelMeta.title} · مستخلص من المتن القرآني الكامل ({mushafLabel}) بلا دمج وبلا حد أدنى.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <div className="flex flex-col gap-1">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder={isRawiyLevel ? 'ابحث بفئة أو مقطع فرعي...' : 'ابحث بنمط صوتي (مثل: ـُون، ـِف)...'}
                          value={corpusSearch}
                          onChange={(e) => setCorpusSearch(e.target.value)}
                          aria-label="بحث في فهرس المصحف الشامل"
                          className="px-3 py-1.5 pl-8 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] placeholder-[#7B8885] dark:placeholder-[#8B9B96] outline-none focus:border-[#1A5C5C]"
                        />
                        <Search className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96] absolute left-2.5 top-2" />
                      </div>
                      {corpusSearch.trim() && corpusSearchParsed.kind === 'invalid' && (
                        <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                          {corpusSearchParsed.error}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSearchOptions(v => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        showSearchOptions
                          ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                          : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>خيارات البحث</span>
                    </button>

                    <select
                      value={corpusSort}
                      onChange={(e) => setCorpusSort(e.target.value as 'count_desc' | 'count_asc' | 'pattern_asc')}
                      aria-label="ترتيب فئات المصحف"
                      className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer"
                    >
                      <option value="count_desc">الأكثر تكراراً (تنازلي)</option>
                      <option value="count_asc">الأقل تكراراً (تصاعدي)</option>
                      <option value="pattern_asc">الترتيب الهجائي</option>
                    </select>

                    <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                      <button
                        type="button"
                        onClick={() => setCorpusViewMode('table')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                          corpusViewMode === 'table'
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        <LayoutList className="w-3.5 h-3.5" />
                        <span>الجدول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCorpusViewMode('cards')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                          corpusViewMode === 'cards'
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>البطاقات</span>
                      </button>
                    </div>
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
                      onInsertRasmChar={ch => setCorpusSearch(prev => prev + ch)}
                    />
                  </div>
                )}

                {/* Table or Cards presentation for Corpus Categories */}
                {corpusSearch.trim() && corpusSearchParsed.kind === 'invalid' ? (
                  <div className="py-10 px-4 text-center text-xs border rounded-[6px] border-amber-300/60 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20">
                    <p className="font-bold text-sm text-amber-700 dark:text-amber-300">
                      {corpusSearchParsed.error || 'صيغة البحث غير صالحة.'}
                    </p>
                  </div>
                ) : (isRawiyLevel ? filteredLevel1CorpusCategories.length : filteredPhoneticCategories.length) === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-[#7B8885] dark:text-[#8B9B96] border rounded-[6px] border-[#DED8C9] dark:border-[#33433F] space-y-2">
                    <p className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      لا توجد نتائج مطابقة
                    </p>
                    {(corpusSearch.trim() || corpusTierFilter !== null) && (
                      <button
                        type="button"
                        onClick={() => {
                          setCorpusSearch('');
                          setCorpusTierFilter(null);
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] text-xs font-bold cursor-pointer"
                      >
                        عرض كل الفئات
                      </button>
                    )}
                  </div>
                ) : corpusViewMode === 'cards' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {isRawiyLevel
                      ? filteredLevel1CorpusCategories.map((cat) => {
                          const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
                          return (
                            <div
                              key={cat.key}
                              className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col justify-between space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                    className="px-2.5 py-1 rounded-[6px] border font-heading font-bold text-base shrink-0"
                                  >
                                    {cat.label}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-mono font-bold tabular-nums text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5 flex-wrap">
                                      <span>{cat.count.toLocaleString('en-US')} آية</span>
                                      {cat.ruleBadge && (
                                        <span className="text-[10px] font-sans-arabic px-1.5 py-0.2 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A]">
                                          {cat.ruleBadge}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                                      {cat.basisType === 'orthographic' ? 'حرفي' : 'صوتي'} · {cat.surahsCount} سورة
                                    </div>
                                  </div>
                                </div>
                                <span
                                  style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                  className="px-2 py-0.5 rounded-[4px] border text-[11px] font-mono tabular-nums font-bold shrink-0"
                                >
                                  {cat.percentage}%
                                </span>
                              </div>

                              <div className="text-[11px] font-mono text-[#53605E] dark:text-[#B7C1BC] flex flex-wrap gap-x-2 gap-y-1">
                                {cat.subSegments.slice(0, 4).map(sub => (
                                  <span key={sub.subKey}>
                                    {sub.subKey} ({sub.count})
                                  </span>
                                ))}
                                {cat.subSegments.length > 4 && (
                                  <span className="text-[#7B8885]">+{cat.subSegments.length - 4} تفريعات</span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => openRhymeModal(
                                  `${activeGroupingMeta.title}: ${cat.label}`,
                                  cat.key,
                                  'level1_custom',
                                  0,
                                  'المصحف الكامل',
                                  cat.count,
                                  cat.percentage,
                                  'corpus'
                                )}
                                className="w-full py-1.5 px-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#1A5C5C] hover:text-[#F4F0E7] text-[#1A5C5C] dark:text-[#79A9A0] text-xs font-bold transition-colors cursor-pointer"
                              >
                                عرض {cat.count.toLocaleString('en-US')} آية
                              </button>
                            </div>
                          );
                        })
                      : filteredPhoneticCategories.map((cat) => {
                          const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
                          return (
                            <div
                              key={cat.pattern}
                              className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col justify-between space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                    className="px-2.5 py-1 rounded-[6px] border font-heading font-bold text-base shrink-0"
                                  >
                                    {cat.pattern}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-mono font-bold tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                                      {cat.count.toLocaleString('en-US')} آية
                                    </div>
                                    <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC]">
                                      الروي: {cat.rawiy} · {cat.surahsCount} سورة
                                    </div>
                                  </div>
                                </div>
                                <span
                                  style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                  className="px-2 py-0.5 rounded-[4px] border text-[11px] font-mono tabular-nums font-bold shrink-0"
                                >
                                  {cat.percentage}%
                                </span>
                              </div>

                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] truncate">
                                {cat.sampleOccurrences.slice(0, 2).map(o => `${formatSurahName(o.surahName)} (${o.surahNumber}:${o.verseNumber})`).join(' · ')}
                              </div>

                              <button
                                type="button"
                                onClick={() => openRhymeModal(
                                  cat.pattern,
                                  cat.pattern,
                                  'pattern',
                                  0,
                                  'المصحف الكامل',
                                  cat.count,
                                  cat.percentage,
                                  'corpus'
                                )}
                                className="w-full py-1.5 px-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#1A5C5C] hover:text-[#F4F0E7] text-[#1A5C5C] dark:text-[#79A9A0] text-xs font-bold transition-colors cursor-pointer"
                              >
                                عرض {cat.count.toLocaleString('en-US')} آية
                              </button>
                            </div>
                          );
                        })}
                  </div>
                ) : (
                  <div className="overflow-x-auto border rounded-[6px] border-[#DED8C9] dark:border-[#33433F]">
                    {isRawiyLevel ? (
                      <table className="w-full text-right text-xs border-collapse">
                        <thead className="sticky top-0 border-b text-[11px] z-10 font-mono bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#A8BCB9]">
                          <tr>
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">الفئة</th>
                            <th className="py-2.5 px-3">الأساس</th>
                            <th className="py-2.5 px-3">عدد الآيات</th>
                            <th className="py-2.5 px-3">النسبة المئوية</th>
                            <th className="py-2.5 px-3">عدد السور</th>
                            <th className="py-2.5 px-3">التفريعات / الشواهد الفرعية</th>
                            <th className="py-2.5 px-3 text-center">المواضع</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y font-mono divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                          {filteredLevel1CorpusCategories.map((cat, idx) => {
                            const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
                            return (
                              <tr
                                key={cat.key}
                                onClick={() => openRhymeModal(
                                  `${activeGroupingMeta.title}: ${cat.label}`,
                                  cat.key,
                                  'level1_custom',
                                  0,
                                  'المصحف الكامل',
                                  cat.count,
                                  cat.percentage,
                                  'corpus'
                                )}
                                className="transition-colors cursor-pointer hover:bg-[#F7F4EA] dark:hover:bg-[#0E201E]"
                              >
                                <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                                    <span
                                      style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                      className="inline-flex items-center px-2 py-0.5 rounded-[4px] border font-bold text-sm"
                                    >
                                      {cat.label}
                                    </span>
                                    {cat.ruleBadge && (
                                      <span className="text-[10px] font-sans-arabic px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                        {cat.ruleBadge}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                                  {cat.basisType === 'orthographic' ? 'حرفي' : 'صوتي'}
                                </td>
                                <td className="py-2.5 px-3 font-bold tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                                  {cat.count.toLocaleString('en-US')}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                  {cat.percentage}%
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                  {cat.surahsCount}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[11px] text-[#53605E] dark:text-[#B7C1BC] max-w-[340px]">
                                  <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap">
                                    {cat.subSegments.slice(0, 5).map(sub => (
                                      <span key={sub.subKey} className="text-[11px]">
                                        {sub.subKey} ({sub.count})
                                      </span>
                                    ))}
                                    {cat.subSegments.length > 5 && (
                                      <span className="text-[10px] text-[#7B8885]">
                                        +{cat.subSegments.length - 5} تفريعات أخرى
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openRhymeModal(
                                        `${activeGroupingMeta.title}: ${cat.label}`,
                                        cat.key,
                                        'level1_custom',
                                        0,
                                        'المصحف الكامل',
                                        cat.count,
                                        cat.percentage,
                                        'corpus'
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-[#F4F0E7] dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                                  >
                                    عرض {cat.count} آية
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-right text-xs border-collapse">
                        <thead className="sticky top-0 border-b text-[11px] z-10 font-mono bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#A8BCB9]">
                          <tr>
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">النهاية الصوتية</th>
                            <th className="py-2.5 px-3">حرف الروي</th>
                            <th className="py-2.5 px-3">عدد الآيات</th>
                            <th className="py-2.5 px-3">النسبة المئوية</th>
                            <th className="py-2.5 px-3">عدد السور</th>
                            <th className="py-2.5 px-3">شواهد سريعة (سورة:آية)</th>
                            <th className="py-2.5 px-3 text-center">المواضع</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y font-mono divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                          {filteredPhoneticCategories.map((cat, idx) => {
                            const stop = getHeatmapColorByPercentage(cat.percentage, isLight);
                            return (
                              <tr
                                key={cat.pattern}
                                onClick={() => openRhymeModal(
                                  cat.pattern,
                                  cat.pattern,
                                  'pattern',
                                  0,
                                  'المصحف الكامل',
                                  cat.count,
                                  cat.percentage,
                                  'corpus'
                                )}
                                className="transition-colors cursor-pointer hover:bg-[#F7F4EA] dark:hover:bg-[#0E201E]"
                              >
                                <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <span
                                    style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                    className="inline-flex items-center px-2 py-0.5 rounded-[4px] border font-bold text-sm"
                                  >
                                    {cat.pattern}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="px-2 py-0.5 rounded-[4px] bg-[#F7F4EA] dark:bg-[#1E2D2C] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-bold">
                                    {cat.rawiy}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-bold tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                                  {cat.count.toLocaleString('en-US')}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                  {cat.percentage}%
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                  {cat.surahsCount}
                                </td>
                                <td className="py-2.5 px-3 font-sans-arabic text-[11px] text-[#53605E] dark:text-[#B7C1BC] max-w-[260px] truncate">
                                  {cat.sampleOccurrences.slice(0, 3).map(o => `${formatSurahName(o.surahName)} (${o.surahNumber}:${o.verseNumber})`).join(' · ')}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openRhymeModal(
                                        cat.pattern,
                                        cat.pattern,
                                        'pattern',
                                        0,
                                        'المصحف الكامل',
                                        cat.count,
                                        cat.percentage,
                                        'corpus'
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-[#F4F0E7] dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                                  >
                                    عرض {cat.count} آية
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════
              SUB-TAB 4: QURAN 114 SURAHS ATLAS
             ═════════════════════════════════════════════════════════════════ */}
          {activeSubTab === 'atlas' && (
            <div className="space-y-4">
              {/* 4 Summary KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
                  <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">إجمالي السور</span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {atlasStats.total}
                    </span>
                    <span className="text-[10px] text-[#7B8885] font-mono">سورة</span>
                  </div>
                </div>

                <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
                  <span className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                    {isRawiyLevel ? 'أحادية الفئة' : 'أحادية الفاصلة'}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      {atlasStats.monorhymeCount}
                    </span>
                    <span className="text-[10px] text-[#1A5C5C] dark:text-[#79A9A0] font-mono">سورة (≥85%)</span>
                  </div>
                </div>

                <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between">
                  <span className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    {isRawiyLevel ? 'ثنائية الفئات' : 'ثنائية الفاصلة'}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      {atlasStats.birhymeCount}
                    </span>
                    <span className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] font-mono">سورة</span>
                  </div>
                </div>

                <div
                  style={{
                    backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
                    borderColor: isLight ? '#B8935F' : '#C5A16A',
                    color: '#F4F0E7'
                  }}
                  className="p-3 rounded-[8px] border flex flex-col justify-between"
                >
                  <span className="text-[11px] font-bold text-[#F4F0E7]/85">
                    {isRawiyLevel ? 'الفئة الأكثر هيمنة' : 'النمط الأكثر هيمنة'}
                  </span>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-xl font-bold font-heading text-[#F4F0E7]">
                      «{atlasStats.topEnding}»
                    </span>
                    <span className="text-[10px] text-[#C5A16A] font-mono tabular-nums">
                      سائد في {atlasStats.topEndingCount} سورة
                    </span>
                  </div>
                </div>
              </div>

              {/* 7-Stop Uniformity Spectrum Filter */}
              <Spectrum7LegendBar
                isLight={isLight}
                mode="uniformity"
                tierCounts={atlasStats.tierCounts}
                selectedTier={atlasTierFilter}
                onSelectTier={setAtlasTierFilter}
                title="مقياس التدرج السباعي لهيمنة الفواصل عبر السور الـ 114"
                subtitle="تتدرج الشرائح من التنوع الواسع حتى الأحادية الصريحة (≥ 85٪)؛ انقر لتصفية سور الأطلس:"
                unitLabel="سورة"
              />

              {/* 114 Surahs Spectrum Strip */}
              <Atlas114SpectrumStrip
                isLight={isLight}
                surahs={atlasBaseRows}
                selectedSurahNumber={selectedSurahNumber}
                onSelectSurah={(num) => {
                  handleSelectSurahNumber(num);
                  setActiveSubTab('ribbon');
                }}
              />

              {/* Atlas Table / Cards Panel */}
              <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7] flex-wrap">
                      <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                      <span>أطلس فواصل القرآن الكريم كاملاً</span>
                      <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                        {filteredAtlas.length} سورة
                      </span>
                    </h3>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                      {activeLevelMeta.title} عبر سور القرآن الـ 114 ({mushafLabel})
                    </p>
                  </div>

                  {/* Filters & View Mode Toolbar */}
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <div className="flex flex-col gap-1">
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="ابحث بسورة أو نمط..."
                          value={atlasSearch}
                          onChange={(e) => setAtlasSearch(e.target.value)}
                          aria-label="بحث في أطلس السور"
                          className="px-3 py-1.5 pl-8 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] placeholder-[#7B8885] dark:placeholder-[#8B9B96] outline-none focus:border-[#1A5C5C]"
                        />
                        <Search className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96] absolute left-2.5 top-2" />
                      </div>
                      {atlasSearch.trim() && atlasSearchParsed.kind === 'invalid' && (
                        <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                          {atlasSearchParsed.error}
                        </p>
                      )}
                    </div>

                    <select
                      value={atlasFilter}
                      onChange={(e) => setAtlasFilter(e.target.value as 'all' | 'monorhyme' | 'birhyme' | 'multirhyme')}
                      aria-label="تصفية فواصل السور حسب النمط"
                      className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer"
                    >
                      <option value="all">كل التصنيفات ({atlasStats.total})</option>
                      <option value="monorhyme">{isRawiyLevel ? `أحادية الفئة (${atlasStats.monorhymeCount})` : `أحادية الفاصلة (${atlasStats.monorhymeCount})`}</option>
                      <option value="birhyme">{isRawiyLevel ? `ثنائية الفئات (${atlasStats.birhymeCount})` : `ثنائية الفاصلة (${atlasStats.birhymeCount})`}</option>
                      <option value="multirhyme">متعددة الأنماط ({atlasStats.multirhymeCount})</option>
                    </select>

                    <select
                      value={atlasSort}
                      onChange={(e) => setAtlasSort(e.target.value as 'surah' | 'dominant_pct' | 'uniformity' | 'ayahs')}
                      aria-label="ترتيب جدول الفواصل"
                      className="px-2.5 py-1.5 rounded-[6px] text-xs font-bold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer"
                    >
                      <option value="surah">الترتيب المصحفي (1 ← 114)</option>
                      <option value="dominant_pct">الأعلى نسبة هيمنة</option>
                      <option value="uniformity">الأعلى تجانساً</option>
                      <option value="ayahs">الأكثر آيات</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowSearchOptions(v => !v)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        showSearchOptions
                          ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                          : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>خيارات البحث</span>
                    </button>

                    <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                      <button
                        type="button"
                        onClick={() => setAtlasViewMode('table')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                          atlasViewMode === 'table'
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        <LayoutList className="w-3.5 h-3.5" />
                        <span>الجدول</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAtlasViewMode('cards')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                          atlasViewMode === 'cards'
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>البطاقات</span>
                      </button>
                    </div>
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
                      onInsertRasmChar={ch => setAtlasSearch(prev => prev + ch)}
                    />
                  </div>
                )}

                {atlasSearch.trim() && atlasSearchParsed.kind === 'invalid' ? (
                  <div className="py-10 px-4 text-center text-xs border rounded-[6px] border-amber-300/60 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20">
                    <p className="font-bold text-sm text-amber-700 dark:text-amber-300">
                      {atlasSearchParsed.error || 'صيغة البحث غير صالحة.'}
                    </p>
                  </div>
                ) : filteredAtlas.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-[#7B8885] dark:text-[#8B9B96] border rounded-[6px] border-[#DED8C9] dark:border-[#33433F] space-y-2">
                    <p className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      لا توجد نتائج مطابقة
                    </p>
                    {(atlasSearch.trim() || atlasFilter !== 'all' || atlasTierFilter !== null) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAtlasSearch('');
                          setAtlasFilter('all');
                          setAtlasTierFilter(null);
                        }}
                        className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] text-xs font-bold cursor-pointer"
                      >
                        عرض كل السور
                      </button>
                    )}
                  </div>
                ) : atlasViewMode === 'cards' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredAtlas.map((item) => {
                      const stop = getHeatmapColorByRatio(item.dominantPct / 100, isLight, item.dominantPct <= 0);
                      const isCurrent = item.surahNumber === selectedSurahNumber;
                      return (
                        <div
                          key={item.surahNumber}
                          className={`p-3.5 rounded-[8px] border flex flex-col justify-between space-y-3 transition-colors ${
                            isCurrent
                              ? 'border-[#1A5C5C] bg-[#1A5C5C]/5 dark:bg-[#1A5C5C]/15'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-mono tabular-nums font-bold text-[#7B8885] dark:text-[#8B9B96]">
                                  {item.surahNumber}.
                                </span>
                                <span className="font-heading font-bold text-base text-[#0F1419] dark:text-[#F4F0E7] truncate">
                                  {formatSurahName(item.surahName)}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                                {item.totalVerses} آية · {item.categoriesCount} فئة
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {item.dominantRuleBadge && (
                                <span className="text-[10px] font-sans-arabic px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                  {item.dominantRuleBadge}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => openRhymeModal(
                                  isRawiyLevel ? `${activeGroupingMeta.title}: ${item.dominantLabel}` : item.dominantLabel,
                                  item.dominantKey,
                                  isRawiyLevel ? 'level1_custom' : 'pattern',
                                  item.surahNumber,
                                  item.surahName,
                                  item.dominantCount,
                                  item.dominantPct,
                                  'surah'
                                )}
                                style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                className="px-2.5 py-1 rounded-[4px] border text-xs font-mono font-bold cursor-pointer shrink-0"
                                title={`عرض آيات «${item.dominantLabel}»`}
                              >
                                {item.dominantLabel} · {item.dominantPct}%
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-mono">
                              <span className="text-[#53605E] dark:text-[#B7C1BC]">التجانس البنيوي:</span>
                              <span className="font-bold tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{item.uniformity}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#DED8C9] dark:bg-[#33433F] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${item.uniformity}%`, backgroundColor: stop.bg }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectSurahNumber(item.surahNumber);
                                setActiveSubTab('ribbon');
                              }}
                              className="flex-1 py-1.5 px-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-[#F4F0E7] text-xs font-bold cursor-pointer transition-colors"
                            >
                              تحليل الفواصل
                            </button>
                            {onOpenInReader && (
                              <button
                                type="button"
                                onClick={() => onOpenInReader(item.surahNumber)}
                                title="فتح في القارئ القرآني"
                                className="py-1.5 px-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#1A5C5C] dark:text-[#79A9A0] text-xs font-bold cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto border rounded-[6px] border-[#DED8C9] dark:border-[#33433F]">
                    <table className="w-full text-right text-xs border-collapse">
                      <thead className="sticky top-0 border-b text-[11px] z-10 font-mono bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#A8BCB9]">
                        <tr>
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">السورة</th>
                          <th className="py-2.5 px-3">عدد الآيات</th>
                          <th className="py-2.5 px-3 text-[#1A5C5C] dark:text-[#79A9A0]">
                            {isRawiyLevel ? 'الفئة السائدة' : 'النمط السائد'}
                          </th>
                          <th className="py-2.5 px-3 text-[#1A5C5C] dark:text-[#79A9A0]">نسبة الهيمنة</th>
                          <th className="py-2.5 px-3">عدد الفئات</th>
                          <th className="py-2.5 px-3">التجانس</th>
                          <th className="py-2.5 px-3">التصنيف</th>
                          <th className="py-2.5 px-3 text-center">الإجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-mono divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                        {filteredAtlas.map((item) => {
                          const stop = getHeatmapColorByRatio(item.dominantPct / 100, isLight, item.dominantPct <= 0);
                          return (
                            <tr
                              key={item.surahNumber}
                              className={`transition-colors cursor-pointer ${
                                item.surahNumber === selectedSurahNumber
                                  ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/20'
                                  : 'hover:bg-[#F7F4EA] dark:hover:bg-[#0E201E]'
                              }`}
                              onClick={() => {
                                handleSelectSurahNumber(item.surahNumber);
                                setActiveSubTab('ribbon');
                              }}
                            >
                              <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{item.surahNumber}</td>
                              <td className="py-2.5 px-3 font-serif font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                {formatSurahName(item.surahName)}
                              </td>
                              <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{item.totalVerses}</td>
                              <td className="py-2.5 px-3">
                                <div className="inline-flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openRhymeModal(
                                        isRawiyLevel ? `${activeGroupingMeta.title}: ${item.dominantLabel}` : item.dominantLabel,
                                        item.dominantKey,
                                        isRawiyLevel ? 'level1_custom' : 'pattern',
                                        item.surahNumber,
                                        item.surahName,
                                        item.dominantCount,
                                        item.dominantPct,
                                        'surah'
                                      );
                                    }}
                                    style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                                    className="px-2 py-0.5 rounded-[4px] border font-bold text-xs font-mono cursor-pointer"
                                    title={`عرض آيات «${item.dominantLabel}» في ${formatSurahName(item.surahName)}`}
                                  >
                                    {item.dominantLabel}
                                  </button>
                                  {item.dominantRuleBadge && (
                                    <span className="text-[10px] font-sans-arabic px-1.5 py-0.5 rounded-[4px] bg-[#B8935F]/15 border border-[#B8935F]/35 text-[#8C6B37] dark:text-[#C5A16A] font-semibold">
                                      {item.dominantRuleBadge}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-[#1A5C5C] dark:text-[#79A9A0] font-bold tabular-nums">
                                {item.dominantPct}%
                              </td>
                              <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">
                                {item.categoriesCount}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-1.5 rounded-full bg-[#DED8C9] dark:bg-[#33433F] overflow-hidden">
                                    <div
                                      className="h-full rounded-full"
                                      style={{ width: `${item.uniformity}%`, backgroundColor: stop.bg }}
                                    />
                                  </div>
                                  <span className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] font-semibold">
                                    {item.uniformity}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-sans-arabic text-xs">
                                {item.rhymeType === 'monorhyme' ? (
                                  <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[10px] font-bold">
                                    أحادية صريحة
                                  </span>
                                ) : item.rhymeType === 'birhyme' ? (
                                  <span className="px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 text-[10px] font-bold">
                                    {isRawiyLevel ? 'ثنائية الفئات' : 'ثنائية الفاصلة'}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#7B8885] dark:text-[#8B9B96] border border-[#DED8C9] dark:border-[#33433F] text-[10px]">
                                    متعددة الأنماط
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSelectSurahNumber(item.surahNumber);
                                      setActiveSubTab('ribbon');
                                    }}
                                    className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-[#F4F0E7] dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    تحليل الفواصل
                                  </button>
                                  {onOpenInReader && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenInReader(item.surahNumber);
                                      }}
                                      title="فتح السورة في القارئ القرآني"
                                      className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#1A5C5C] cursor-pointer"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════
              SUB-TAB 5: DIRECT LEVEL 1 CRITERION COMPARATOR (A vs B)
             ═════════════════════════════════════════════════════════════════ */}
          {isRawiyLevel && activeSubTab === 'level1-compare' && (
            <Level1ComparisonPanel
              corpus={corpus}
              currentConfig={level1Config}
              customProfiles={level1Storage.customProfiles}
              isDark={isDark}
              profileAId={compareProfileAId}
              profileBId={compareProfileBId}
              onProfileAChange={setCompareProfileAId}
              onProfileBChange={setCompareProfileBId}
            />
          )}

          {/* ═════════════════════════════════════════════════════════════════
              SUB-TAB 6: LEVEL 1 REACTIVE SURAH SIMILARITY MATRIX
             ═════════════════════════════════════════════════════════════════ */}
          {isRawiyLevel && activeSubTab === 'level1-similarity' && (
            <Level1SimilarityPanel
              corpus={corpus}
              selectedSurahNumber={selectedSurahNumber}
              config={level1Config}
              isDark={isDark}
              onSelectSurah={handleSelectSurahNumber}
              limit={similarityLimit}
              onLimitChange={setSimilarityLimit}
            />
          )}
        </section>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          ON-DEMAND LEVEL 1 CALIBRATION MODAL
         ═════════════════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={isCalibrationModalOpen}
        onClose={() => setIsCalibrationModalOpen(false)}
        maxWidth="5xl"
        ariaLabel="ضبط معايير المستوى الأول لمختبر فواصل الآيات"
      >
        <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <h2 className="text-sm font-bold truncate">
              استوديو معايرة المستوى الأول — المعايير الإحصائية المرنة
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCalibrationModalOpen(false)}
            className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            title="إغلاق نافذة المعايرة (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <VerseEndingsLevel1Studio
            config={level1Config}
            activeProfileId={level1Storage.activeProfileId}
            customProfiles={level1Storage.customProfiles}
            corpusAnalysis={level1CorpusAnalysis}
            isDark={isDark}
            onChangeConfig={handleChangeLevel1Config}
            onSelectProfile={handleSelectLevel1Profile}
            onSaveProfile={handleSaveLevel1Profile}
            onDeleteProfile={handleDeleteLevel1Profile}
            onResetDefault={handleResetLevel1Default}
            embeddedInModal
          />
        </div>

        <div className="px-4 py-2.5 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-2 text-xs shrink-0">
          <span className="font-mono text-[#53605E] dark:text-[#B7C1BC]">
            البصمة النشطة: {activeLevel1Hash} · {level1CorpusAnalysis.totalCategories} فئة في المصحف
          </span>
          <button
            type="button"
            onClick={() => setIsCalibrationModalOpen(false)}
            className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-[#F4F0E7] font-bold cursor-pointer"
          >
            اعتماد وعرض النتائج
          </button>
        </div>
      </Modal>

      {/* Dedicated Interactive Rhyme Verses Modal */}
      <RhymeVersesModal
        isOpen={rhymeModal.isOpen}
        onClose={() => setRhymeModal(prev => ({ ...prev, isOpen: false }))}
        rhymeTitle={rhymeModal.rhymeTitle}
        rhymeValue={rhymeModal.rhymeValue}
        rhymeType={rhymeModal.rhymeType}
        level1Config={rhymeModal.level1Config}
        scope={rhymeModal.scope}
        surahNumber={rhymeModal.surahNumber}
        surahName={rhymeModal.surahName}
        expectedCount={rhymeModal.expectedCount}
        expectedPercentage={rhymeModal.expectedPercentage}
        onOpenInReader={onOpenInReader}
        unifiedSearch={unifiedSearch}
      />
    </div>
  );
};

export const VerseEndingsLab = React.memo(VerseEndingsLabComponent);
export default VerseEndingsLab;
