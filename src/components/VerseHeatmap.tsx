import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  SlidersHorizontal,
  ArrowUpDown,
  Info,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  Eye,
  GitMerge,
  RotateCcw,
  Check
} from 'lucide-react';
import { QuranAyah, SurahData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { VerseWordBreakdownModal } from './VerseWordBreakdownModal';
import { formatSurahName } from '../utils/arabic';
import {
  analyzeSurahVerseHeatmap,
  HeatmapMetricKey,
  VerseHeatmapItem
} from '../utils/verseHeatmapAnalysis';
import {
  isAnalyticalSplitActive,
  isWawConjunctionActive
} from '../utils/statisticalStandardsEngine';
import {
  buildBreakdownGroupId,
  deriveDefaultQueryForWord,
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
  normalizeTokenForBreakdown,
  WordBreakdownExclusionState,
  WordBreakdownGroupingMode
} from '../utils/verseWordBreakdownEngine';
import { ResearchCard } from './ui/ResearchCard';
import { SectionHeader } from './ui/SectionHeader';
import { SegmentedControl } from './ui/SegmentedControl';
import { ResearchButton } from './ui/ResearchButton';
import { VerseNumberMedallion } from './ui/VerseNumberMedallion';
import type { SurahVerseHeatmapExportSnapshot } from '../export';

export interface VerseHeatmapProps {
  surah?: SurahData;
  surahNumber?: number;
  ayahs?: QuranAyah[];
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  onSelectSurah?: (surah: SurahData) => void;
  allSurahs?: SurahData[];
  hideSurahSelector?: boolean;
  onExportStateChange?: (snapshot: SurahVerseHeatmapExportSnapshot) => void;
}

export interface HeatmapPaletteStop {
  bg: string;
  color: string;
  borderColor: string;
}

export interface HeatmapPaletteDefinition {
  id: 'emerald' | 'ocean' | 'flame';
  name: string;
  description: string;
  light: HeatmapPaletteStop[];
  dark: HeatmapPaletteStop[];
}

// Unified 7-Stop Design Tokens Color Palettes for the Verse Heatmap:
// 1. emerald: Official 7-stop palette derived from LettersLab (الهوية الأساسية للتطبيق)
// 2. ocean: 7-stop palette with gold illumination peak (الزمردي التراثي مع ذروة مذهبة)
// 3. flame: Scholarly Gold / Antique Amber 7-stop palette (التذهيب الأكاديمي الرصين)
const HEATMAP_PALETTES: Record<'emerald' | 'ocean' | 'flame', HeatmapPaletteDefinition> = {
  emerald: {
    id: 'emerald',
    name: 'زمردي',
    description: 'طيف زمردي تراثي رصين يتدرج بهدوء عبر 7 مستويات وفق مرجع خريطة الحروف',
    light: [
      { bg: '#F1ECE0', color: '#7B8885', borderColor: '#DED8C9' },
      { bg: '#EDF5F4', color: '#1A5C5C', borderColor: '#D8E7E4' },
      { bg: '#DCEAE7', color: '#1A5C5C', borderColor: '#CADED9' },
      { bg: '#BBD9D2', color: '#164D4D', borderColor: '#A8CCC4' },
      { bg: '#76B0A5', color: '#0A2626', borderColor: '#629E92' },
      { bg: '#2E756C', color: '#F4F0E7', borderColor: '#205851' },
      { bg: '#1A5C5C', color: '#F4F0E7', borderColor: '#B8935F' }
    ],
    dark: [
      { bg: '#131F1E', color: '#556965', borderColor: '#1E2E2C' },
      { bg: '#152827', color: '#86A8A4', borderColor: '#1D3A38' },
      { bg: '#183937', color: '#A6C9C4', borderColor: '#204947' },
      { bg: '#1D4E4A', color: '#C2E3DF', borderColor: '#245D58' },
      { bg: '#23635E', color: '#F4F0E7', borderColor: '#2E7A74' },
      { bg: '#2B7470', color: '#F4F0E7', borderColor: '#38918C' },
      { bg: '#358A85', color: '#F4F0E7', borderColor: '#C5A16A' }
    ]
  },
  ocean: {
    id: 'ocean',
    name: 'مُذهّب',
    description: 'تدرج زمردي سباعي يتوج ذروة الكثافة بلون التذهيب القرآني',
    light: [
      { bg: '#F1ECE0', color: '#7B8885', borderColor: '#DED8C9' },
      { bg: '#EDF5F4', color: '#1A5C5C', borderColor: '#D8E7E4' },
      { bg: '#DCEAE7', color: '#1A5C5C', borderColor: '#CADED9' },
      { bg: '#BBD9D2', color: '#164D4D', borderColor: '#A8CCC4' },
      { bg: '#76B0A5', color: '#0A2626', borderColor: '#629E92' },
      { bg: '#1A5C5C', color: '#F4F0E7', borderColor: '#205851' },
      { bg: '#B8935F', color: '#FFFFFF', borderColor: '#8C6B37' }
    ],
    dark: [
      { bg: '#131F1E', color: '#556965', borderColor: '#1E2E2C' },
      { bg: '#152827', color: '#86A8A4', borderColor: '#1D3A38' },
      { bg: '#183937', color: '#A6C9C4', borderColor: '#204947' },
      { bg: '#1D4E4A', color: '#C2E3DF', borderColor: '#245D58' },
      { bg: '#23635E', color: '#F4F0E7', borderColor: '#2E7A74' },
      { bg: '#2B7470', color: '#F4F0E7', borderColor: '#38918C' },
      { bg: '#C5A16A', color: '#101817', borderColor: '#D3B17B' }
    ]
  },
  flame: {
    id: 'flame',
    name: 'تذهيبي',
    description: 'طيف ذهبي مخطوطاتي هادئ مستوحى من تذهيب المصاحف القديمة عبر 7 درجات',
    light: [
      { bg: '#FBF7EF', color: '#7B8885', borderColor: '#EFE7DA' },
      { bg: '#F7F2E8', color: '#8C6B37', borderColor: '#E0CFAE' },
      { bg: '#EFE7DA', color: '#8C6B37', borderColor: '#D5C09B' },
      { bg: '#E3D2BA', color: '#6B5333', borderColor: '#C5A16A' },
      { bg: '#D5BE98', color: '#4A371F', borderColor: '#B8935F' },
      { bg: '#C5A16A', color: '#FFFFFF', borderColor: '#A07E4D' },
      { bg: '#B8935F', color: '#FFFFFF', borderColor: '#8C6B37' }
    ],
    dark: [
      { bg: '#17140E', color: '#556965', borderColor: '#282117' },
      { bg: '#1E1912', color: '#A08865', borderColor: '#332A1D' },
      { bg: '#2A2216', color: '#C5A16A', borderColor: '#453825' },
      { bg: '#3D311F', color: '#D3B17B', borderColor: '#5C4A30' },
      { bg: '#54432A', color: '#F4F0E7', borderColor: '#7A623F' },
      { bg: '#8C6B37', color: '#F4F0E7', borderColor: '#A07E4D' },
      { bg: '#C5A16A', color: '#101817', borderColor: '#D3B17B' }
    ]
  }
};


export const VerseHeatmap: React.FC<VerseHeatmapProps> = ({
  surah: propSurah,
  surahNumber: propSurahNumber,
  ayahs: propAyahs,
  onOpenInReader,
  onSelectSurah,
  allSurahs: propAllSurahs,
  hideSurahSelector = false,
  onExportStateChange,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { corpus, surahs: contextSurahs } = useQuranCorpus();

  const allSurahsList = propAllSurahs || contextSurahs;

  // Resolve current active Surah
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(() => {
    return propSurah?.number || propSurahNumber || 1;
  });

  // Keep synced if prop changes
  useEffect(() => {
    if (propSurah?.number) {
      setSelectedSurahNumber(propSurah.number);
    } else if (propSurahNumber) {
      setSelectedSurahNumber(propSurahNumber);
    }
  }, [propSurah?.number, propSurahNumber]);

  const currentSurahData = useMemo(() => {
    return allSurahsList.find(s => s.number === selectedSurahNumber) || allSurahsList[0];
  }, [allSurahsList, selectedSurahNumber]);

  const currentAyahs = useMemo(() => {
    if (propAyahs && propAyahs.length > 0 && (!propSurah || propSurah.number === selectedSurahNumber)) {
      return propAyahs;
    }
    const foundCorpus = corpus.find(c => c.number === selectedSurahNumber);
    return foundCorpus?.ayahs || [];
  }, [propAyahs, propSurah, corpus, selectedSurahNumber]);

  // Heatmap Configuration States
  const [metricKey, setMetricKey] = useState<HeatmapMetricKey>('wordCount');
  const [palette, setPalette] = useState<'flame' | 'ocean' | 'emerald'>('emerald');
  const [cellDensity, setCellDensity] = useState<'compact' | 'standard' | 'detailed'>('standard');
  const [filterTier, setFilterTier] = useState<'all' | 'peak' | 'high' | 'moderate' | 'low'>('all');
  const [sortOrder, setSortOrder] = useState<'verse-order' | 'intensity-desc' | 'intensity-asc'>('verse-order');
  
  // Selected verse for deep inspection
  const [selectedVerseNumber, setSelectedVerseNumber] = useState<number>(1);
  const [hoveredVerse, setHoveredVerse] = useState<VerseHeatmapItem | null>(null);

  const { activeProfile } = useStatisticalStandards();
  const unifiedSearch = useUnifiedSearchState('orthographic');

  // Word Breakdown interactive controls & exclusions (scoped to active Surah)
  const [breakdownGroupingMode, setBreakdownGroupingMode] = useState<WordBreakdownGroupingMode>('exact');
  const [showBreakdownSearchRules, setShowBreakdownSearchRules] = useState<boolean>(false);
  const [isMergeSelectMode, setIsMergeSelectMode] = useState<boolean>(false);
  const [selectedMergeTerms, setSelectedMergeTerms] = useState<string[]>([]);
  const [exclusionsByGroupId, setExclusionsByGroupId] = useState<Record<string, WordBreakdownExclusionState>>({});
  const [breakdownModalQuery, setBreakdownModalQuery] = useState<string | null>(null);

  useEffect(() => {
    setExclusionsByGroupId({});
    setSelectedMergeTerms([]);
    setIsMergeSelectMode(false);
    setBreakdownModalQuery(null);
  }, [selectedSurahNumber]);

  const emptyExclusionState = useMemo<WordBreakdownExclusionState>(
    () => ({
      excludedFormKeys: new Set<string>(),
      excludedOccurrenceIds: new Set<string>(),
      excludedRawForms: new Set<string>(),
    }),
    []
  );

  const getExclusionsForGroup = useCallback(
    (groupId: string): WordBreakdownExclusionState => exclusionsByGroupId[groupId] ?? emptyExclusionState,
    [exclusionsByGroupId, emptyExclusionState]
  );

  const handleUpdateExclusions = useCallback(
    (
      groupId: string,
      updater: (prev: WordBreakdownExclusionState) => WordBreakdownExclusionState
    ) => {
      setExclusionsByGroupId(prev => {
        const current = prev[groupId] ?? emptyExclusionState;
        const next = updater(current);
        return { ...prev, [groupId]: next };
      });
    },
    [emptyExclusionState]
  );

  const hasSurahBreakdownExclusions = useMemo(() => {
    return Object.values<WordBreakdownExclusionState>(exclusionsByGroupId).some(
      st =>
        st.excludedFormKeys.size > 0 ||
        st.excludedOccurrenceIds.size > 0 ||
        (st.excludedRawForms?.size ?? 0) > 0
    );
  }, [exclusionsByGroupId]);

  const surahBreakdownIndex = useMemo(() => {
    return indexSurahForWordBreakdown(currentAyahs, {
      searchMode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
      profile: activeProfile,
    });
  }, [
    currentAyahs,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    activeProfile,
  ]);

  // Perform Analysis
  const analysis = useMemo(() => {
    return analyzeSurahVerseHeatmap(currentAyahs, metricKey, activeProfile);
  }, [currentAyahs, metricKey, activeProfile]);

  // Selected verse object
  const activeVerseItem = useMemo(() => {
    return analysis.items.find(it => it.verseNumber === selectedVerseNumber) || analysis.items[0] || null;
  }, [analysis.items, selectedVerseNumber]);

  // Live recalculated counts & stems for every non-detached word in the active verse
  const activeVerseBreakdown = useMemo(() => {
    if (!activeVerseItem) {
      return {
        byWordIdx: [] as Array<{ term: string; activeCount: number; totalCount: number; formsCount: number } | null>,
        mergeCandidates: [] as Array<{ raw: string; normalized: string }>,
      };
    }

    const evalCache = new Map<string, { activeCount: number; totalCount: number; formsCount: number }>();
    const seenCandidates = new Set<string>();
    const mergeCandidates: Array<{ raw: string; normalized: string }> = [];

    const byWordIdx = activeVerseItem.words.map(w => {
      if (w.isDetachedPrefix) return null;

      const normToken = normalizeTokenForBreakdown(
        w.raw,
        unifiedSearch.searchMode,
        unifiedSearch.orthographicRules,
        unifiedSearch.mushafRasmRules
      );
      if (normToken && !seenCandidates.has(normToken)) {
        seenCandidates.add(normToken);
        mergeCandidates.push({ raw: w.raw, normalized: normToken });
      }

      const term =
        deriveDefaultQueryForWord(
          w.raw,
          breakdownGroupingMode,
          unifiedSearch.searchMode,
          unifiedSearch.orthographicRules,
          unifiedSearch.mushafRasmRules
        ) || normToken;

      if (!term) {
        return { term: w.clean, activeCount: w.countInSurah, totalCount: w.countInSurah, formsCount: 1 };
      }

      const groupId = buildBreakdownGroupId(
        breakdownGroupingMode,
        term,
        unifiedSearch.searchMode
      );
      let cached = evalCache.get(groupId);
      if (!cached) {
        const res = evaluateWordBreakdownQuery(
          surahBreakdownIndex,
          term,
          breakdownGroupingMode,
          getExclusionsForGroup(groupId)
        );
        cached = {
          activeCount: res.activeCount,
          totalCount: res.totalCount,
          formsCount: res.totalFormsCount,
        };
        evalCache.set(groupId, cached);
      }
      return { term, ...cached };
    });

    return { byWordIdx, mergeCandidates };
  }, [
    activeVerseItem,
    breakdownGroupingMode,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    surahBreakdownIndex,
    getExclusionsForGroup,
  ]);

  // Filtered & Sorted items for grid display
  const displayedItems = useMemo(() => {
    let list = [...analysis.items];

    // Filter tier
    if (filterTier === 'peak') {
      list = list.filter(item => item.intensityTier === 'peak');
    } else if (filterTier === 'high') {
      list = list.filter(item => item.intensityTier === 'high' || item.intensityTier === 'peak');
    } else if (filterTier === 'moderate') {
      list = list.filter(item => item.intensityTier === 'moderate');
    } else if (filterTier === 'low') {
      list = list.filter(item => item.intensityTier === 'low');
    }

    // Sort order
    if (sortOrder === 'intensity-desc') {
      list.sort((a, b) => b.metricValue - a.metricValue || a.verseNumber - b.verseNumber);
    } else if (sortOrder === 'intensity-asc') {
      list.sort((a, b) => a.metricValue - b.metricValue || a.verseNumber - b.verseNumber);
    } else {
      list.sort((a, b) => a.verseNumber - b.verseNumber);
    }

    return list;
  }, [analysis.items, filterTier, sortOrder]);

  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const isWawConjunction = isWawConjunctionActive(activeProfile);
  const unitSingularLabel = isWawConjunction ? 'وحدة (فصل الواو المتصلة)' : 'وحدة تحليلية';

  // Metric Labels and Definitions
  const METRIC_OPTIONS: Array<{ key: HeatmapMetricKey; label: string; unit: string; description: string }> = [
    {
      key: 'wordCount',
      label: isWawConjunction
        ? 'كثافة الوحدات (فصل الواو المتصلة)'
        : isSplitActive
        ? 'كثافة الوحدات التحليلية'
        : 'كثافة الكلمات القرآنية',
      unit: isSplitActive ? unitSingularLabel : 'كلمة قرآنية',
      description: isWawConjunction
        ? 'كثافة حجم الآية بعدد الوحدات الإحصائية (تُحسب الواو المتصلة المفصولة بنيوياً وحدةً مستقلة دون حسم وظيفتها النحوية، مع بقاء سائر السوابق متصلة)'
        : isSplitActive
        ? 'كثافة حجم الآية بعدد الوحدات التحليلية (شاملةً السوابق الوظيفية المفصولة ومستبعدةً علامات الوقف)'
        : 'كثافة حجم الآية بعدد كلماتها القرآنية الأصلية لفرز المقاطع المطولة مقابل الآيات الإيقاعية الموجزة'
    },
    {
      key: 'frequencyScore',
      label: 'ثقل التكرار المعجمي',
      unit: 'نقطة',
      description: isWawConjunction
        ? 'مجموع تكرار كافة الوحدات المعجمية للآية في عموم السورة (بما فيها الواو المتصلة المفصولة)'
        : 'مجموع تكرار كافة المفردات المعجمية المستقلة للآية في عموم السورة (دون السوابق المفصولة)'
    },
    {
      key: 'avgFrequencyScore',
      label: 'معدل شيوع المفردات',
      unit: 'معدل',
      description: 'متوسط تردد المفردات المعجمية في الآية مستقلاً عن طولها لتمييز الآيات ذات المفردات الجارية مقابل النادرة'
    },
    {
      key: 'topKeywordsCount',
      label: 'تركيز الألفاظ المحورية',
      unit: 'لفظة',
      description: 'عدد المفردات المعجمية في الآية التي تنتمي لأكثر 10 كلمات محورية تكراراً في السورة'
    },
    {
      key: 'lexicalDensity',
      label: 'الكثافة الحرفية',
      unit: 'ح/ك',
      description: isSplitActive
        ? 'متوسط عدد الحروف في كل وحدة إحصائية من وحدات الآية'
        : 'متوسط عدد الحروف في كل كلمة قرآنية من كلمات الآية لقياس التركيب المعجمي'
    },
    {
      key: 'charCount',
      label: 'كثافة الحروف الكلية',
      unit: 'حرف',
      description: 'العدد الإجمالي للحروف المجردة في كل آية'
    }
  ];

  const currentMetricDef = useMemo(() => {
    return METRIC_OPTIONS.find(m => m.key === metricKey) || METRIC_OPTIONS[0];
  }, [metricKey, isSplitActive, isWawConjunction]);

  useEffect(() => {
    if (!onExportStateChange) return;
    const mapItem = (it: VerseHeatmapItem) => ({
      verseNumber: it.verseNumber,
      juz: it.juz,
      page: it.page,
      metricValue: it.metricValue,
      normalizedScore: it.normalizedScore,
      intensityTier: it.intensityTier,
      rankInSurah: it.rankInSurah,
      percentile: it.percentile,
      wordCount: it.wordCount,
      analyticalUnitCount: it.analyticalUnitCount,
      charCount: it.charCount,
      lexicalDensity: it.lexicalDensity,
      frequencyScore: it.frequencyScore,
      avgFrequencyScore: it.avgFrequencyScore,
      uniqueWordsCount: it.uniqueWordsCount,
      topKeywordsCount: it.topKeywordsCount,
      rareWordsCount: it.rareWordsCount,
      textUthmani: it.textUthmani,
    });
    onExportStateChange({
      metricKey,
      metricLabel: currentMetricDef.label,
      filterTier,
      sortOrder,
      totalVerses: analysis.totalVerses,
      totalWords: analysis.totalWords,
      totalAnalyticalUnits: analysis.totalAnalyticalUnits,
      uniqueVocabularyCount: analysis.uniqueVocabularyCount,
      minVal: analysis.minVal,
      maxVal: analysis.maxVal,
      avgVal: analysis.avgVal,
      stdDev: analysis.stdDev,
      peakVerseNumber: analysis.peakVerseNumber,
      lowestVerseNumber: analysis.lowestVerseNumber,
      topKeywords: analysis.topKeywords,
      allItems: analysis.items.map(mapItem),
      displayedItems: displayedItems.map(mapItem),
    });
  }, [onExportStateChange, analysis, displayedItems, metricKey, currentMetricDef.label, filterTier, sortOrder]);

  const activePaletteDef = useMemo(() => {
    return HEATMAP_PALETTES[palette] || HEATMAP_PALETTES.emerald;
  }, [palette]);

  const activePaletteStops = useMemo(() => {
    return isLight ? activePaletteDef.light : activePaletteDef.dark;
  }, [isLight, activePaletteDef]);

  const getCellColorStyle = (score: number, tier: 'low' | 'moderate' | 'high' | 'peak') => {
    const t = Math.max(0, Math.min(1, score));
    const stops = activePaletteStops;
    const n = stops.length;

    let stopIdx = 0;
    if (t === 0) {
      stopIdx = 0;
    } else if (tier === 'peak' || t >= 0.85) {
      stopIdx = n - 1;
    } else if (t >= 0.68 || tier === 'high') {
      stopIdx = Math.min(n - 2, 5);
    } else if (t >= 0.51) {
      stopIdx = 4;
    } else if (t >= 0.34 || tier === 'moderate') {
      stopIdx = 3;
    } else if (t >= 0.17) {
      stopIdx = 2;
    } else {
      stopIdx = 1;
    }

    const stop = stops[stopIdx] || stops[0];

    return {
      backgroundColor: stop.bg,
      color: stop.color,
      borderColor: stop.borderColor
    };
  };

  const handlePrevVerse = () => {
    if (selectedVerseNumber > 1) {
      setSelectedVerseNumber(prev => prev - 1);
    }
  };

  const handleNextVerse = () => {
    if (selectedVerseNumber < analysis.totalVerses) {
      setSelectedVerseNumber(prev => prev + 1);
    }
  };

  return (
    <div className="space-y-4 select-none" id="verse-heatmap-container">
      {/* 1. HEADER & STATISTICAL BENCHMARKS */}
      <ResearchCard withCorners padding="md" className="space-y-4">
        <SectionHeader
          title="خريطة الكثافة المعجمية للآيات"
          subtitle={`${formatSurahName(currentSurahData.name)} · ${currentSurahData.isMeccan ? 'مكية' : 'مدنية'} · ${currentSurahData.totalAyahs} آية`}
          className="mb-0"
          action={
            !hideSurahSelector ? (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                  السورة:
                </span>
                <select
                  id="select-heatmap-surah"
                  aria-label="اختر السورة لعرض خريطة الكثافة المعجمية"
                  value={selectedSurahNumber}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setSelectedSurahNumber(num);
                    setSelectedVerseNumber(1);
                    const s = allSurahsList.find(item => item.number === num);
                    if (s && onSelectSurah) onSelectSurah(s);
                  }}
                  className="w-full sm:w-52 font-heading font-bold text-sm px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] cursor-pointer"
                >
                  {allSurahsList.map(s => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.name} ({s.totalAyahs} آية)
                    </option>
                  ))}
                </select>
              </div>
            ) : undefined
          }
        />

        {/* 6 Unified Statistical Benchmark Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">إجمالي الآيات</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {analysis.totalVerses} آية
            </div>
            <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5 truncate">
              {analysis.totalWords.toLocaleString('en-US')} كلمة
              {isSplitActive && ` · ${analysis.totalAnalyticalUnits.toLocaleString('en-US')} ${unitSingularLabel}`}
            </div>
          </div>

          <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">المفردات المستقلة</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
              {analysis.uniqueVocabularyCount.toLocaleString('en-US')}
            </div>
            <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
              لفظة فريدة
            </div>
          </div>

          <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
            <div className="text-[11px] font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">ذروة الكثافة</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
              {analysis.maxVal} <span className="text-[11px] font-sans-arabic font-normal">{currentMetricDef.unit}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedVerseNumber(analysis.peakVerseNumber)}
              className="text-[10px] font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A] hover:underline cursor-pointer mt-0.5 block truncate"
            >
              الآية {analysis.peakVerseNumber}
            </button>
          </div>

          <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">المتوسط الحسابي</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {analysis.avgVal} <span className="text-[11px] font-sans-arabic font-normal">{currentMetricDef.unit}</span>
            </div>
            <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">لكل آية</div>
          </div>

          <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">الانحراف المعياري (σ)</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
              ±{analysis.stdDev}
            </div>
            <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">تفاوت الأطوال</div>
          </div>

          <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
            <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">أدنى كثافة</div>
            <div className="text-base font-bold font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              {analysis.minVal} <span className="text-[11px] font-sans-arabic font-normal">{currentMetricDef.unit}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedVerseNumber(analysis.lowestVerseNumber)}
              className="text-[10px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer mt-0.5 block truncate"
            >
              الآية {analysis.lowestVerseNumber}
            </button>
          </div>
        </div>
      </ResearchCard>

      {/* 2. CONTROLS BAR */}
      <ResearchCard padding="sm" className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3 text-xs">
        {/* Metric Selector Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 w-full xl:w-auto">
          <span className="text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC] ml-1 inline-flex items-center gap-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
            <span>عدسة الكثافة:</span>
          </span>
          {METRIC_OPTIONS.map(opt => {
            const active = metricKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setMetricKey(opt.key)}
                className={`px-2.5 py-1.5 rounded-[6px] font-sans-arabic transition-colors cursor-pointer whitespace-nowrap text-[11px] ${
                  active
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs'
                    : 'bg-[#F7F4EA] dark:bg-[#101817] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] border border-[#DED8C9] dark:border-[#33433F]'
                }`}
                title={opt.description}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* View Options: Palette, Filter Tier, Sort, Density */}
        <div className="flex flex-wrap items-center gap-2 self-stretch xl:self-auto justify-between xl:justify-end">
          <SegmentedControl
            size="sm"
            value={palette}
            onChange={(val) => setPalette(val)}
            options={(['emerald', 'ocean', 'flame'] as const).map(pKey => ({
              value: pKey,
              label: HEATMAP_PALETTES[pKey].name
            }))}
          />

          <select
            id="select-heatmap-filter-tier"
            aria-label="تصفية حسب مستوى الكثافة"
            value={filterTier}
            onChange={(e) => setFilterTier(e.target.value as any)}
            className="text-[11px] font-sans-arabic px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] cursor-pointer"
          >
            <option value="all">كافة الآيات ({analysis.totalVerses})</option>
            <option value="peak">الذروة فقط (&gt;85%)</option>
            <option value="high">مرتفعة الكثافة (&gt;60%)</option>
            <option value="moderate">متوسطة (30%-60%)</option>
            <option value="low">موجزة (&lt;30%)</option>
          </select>

          <button
            type="button"
            onClick={() => {
              if (sortOrder === 'verse-order') setSortOrder('intensity-desc');
              else if (sortOrder === 'intensity-desc') setSortOrder('intensity-asc');
              else setSortOrder('verse-order');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border font-sans-arabic text-[11px] cursor-pointer transition-colors ${
              sortOrder !== 'verse-order'
                ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/60 font-bold'
                : 'bg-[#F7F4EA] dark:bg-[#101817] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title="تغيير نظام ترتيب الخلايا"
          >
            <ArrowUpDown className="w-3 h-3 shrink-0" />
            <span>
              {sortOrder === 'verse-order' && 'ترتيب المصحف'}
              {sortOrder === 'intensity-desc' && 'الأعلى كثافة'}
              {sortOrder === 'intensity-asc' && 'الأقل كثافة'}
            </span>
          </button>

          <SegmentedControl
            size="sm"
            value={cellDensity}
            onChange={(val) => setCellDensity(val)}
            options={[
              { value: 'compact', label: 'مدمج' },
              { value: 'standard', label: 'قياسي' },
              { value: 'detailed', label: 'مفصل' },
            ]}
          />
        </div>
      </ResearchCard>

      {/* 3. MAIN HEATMAP GRID & LEGEND */}
      <ResearchCard padding="md" className="space-y-3">
        {/* Heatmap Legend Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-[#DED8C9] dark:border-[#33433F] text-xs">
          <div className="flex items-center gap-2 font-sans-arabic">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">مقياس التدرج اللوني</span>
            <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
            <span className="text-[#53605E] dark:text-[#B7C1BC]">{currentMetricDef.label}</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="text-[#53605E] dark:text-[#B7C1BC]">أدنى ({analysis.minVal})</span>
            <div className="w-36 sm:w-44 h-2.5 rounded-[3px] overflow-hidden flex border border-[#DED8C9] dark:border-[#33433F]">
              {activePaletteStops.map((stop, sIdx) => (
                <div
                  key={sIdx}
                  className="flex-1 h-full transition-colors"
                  style={{ backgroundColor: stop.bg }}
                  title={`المستوى ${sIdx + 1}`}
                />
              ))}
            </div>
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">ذروة ({analysis.maxVal})</span>
          </div>
        </div>

        {/* Heatmap Interactive Grid */}
        <div className="relative">
          {displayedItems.length === 0 ? (
            <div className="py-12 text-center font-sans-arabic space-y-2 text-[#53605E] dark:text-[#B7C1BC]">
              <Info className="w-6 h-6 mx-auto text-[#7B8885] dark:text-[#8B9B96]" />
              <p className="text-sm">لا توجد آيات مطابقة للتصفية المختارة.</p>
              <button
                type="button"
                onClick={() => setFilterTier('all')}
                className="text-xs text-[#1A5C5C] dark:text-[#C5A16A] underline cursor-pointer"
              >
                إعادة ضبط التصفية لعرض الكل
              </button>
            </div>
          ) : cellDensity === 'compact' ? (
            /* COMPACT GRID */
            <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-14 lg:grid-cols-18 xl:grid-cols-24 gap-1.5 max-h-[500px] overflow-y-auto p-1">
              {displayedItems.map(item => {
                const isSelected = item.verseNumber === selectedVerseNumber;
                const style = getCellColorStyle(item.normalizedScore, item.intensityTier);
                return (
                  <button
                    key={item.verseNumber}
                    type="button"
                    onClick={() => setSelectedVerseNumber(item.verseNumber)}
                    onMouseEnter={() => setHoveredVerse(item)}
                    onMouseLeave={() => setHoveredVerse(null)}
                    style={style}
                    className={`h-9 rounded-[4px] border flex items-center justify-center font-mono tabular-nums text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] ring-offset-1 font-bold z-10'
                        : 'hover:opacity-90'
                    }`}
                    title={`الآية ${item.verseNumber}: ${item.metricValue} ${currentMetricDef.unit}`}
                  >
                    {item.verseNumber}
                  </button>
                );
              })}
            </div>
          ) : cellDensity === 'standard' ? (
            /* STANDARD GRID */
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2.5 max-h-[560px] overflow-y-auto p-1">
              {displayedItems.map(item => {
                const isSelected = item.verseNumber === selectedVerseNumber;
                const style = getCellColorStyle(item.normalizedScore, item.intensityTier);
                return (
                  <button
                    key={item.verseNumber}
                    type="button"
                    onClick={() => setSelectedVerseNumber(item.verseNumber)}
                    onMouseEnter={() => setHoveredVerse(item)}
                    onMouseLeave={() => setHoveredVerse(null)}
                    style={style}
                    className={`p-2.5 min-h-[76px] rounded-[6px] border flex flex-col justify-between gap-2 text-right transition-colors cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] ring-offset-1 font-bold z-10'
                        : 'hover:opacity-90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full text-xs leading-none">
                      <span className="font-sans-arabic font-bold">آية {item.verseNumber}</span>
                      <span className="text-[11px] font-mono tabular-nums opacity-80">#{item.rankInSurah}</span>
                    </div>

                    <div className="flex items-baseline justify-between gap-1.5 w-full">
                      <span className="text-sm font-bold font-mono tabular-nums leading-tight">
                        {item.metricValue}
                      </span>
                      <span className="text-[11px] font-sans-arabic opacity-85 truncate">
                        {currentMetricDef.unit}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* DETAILED GRID */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[560px] overflow-y-auto p-1">
              {displayedItems.map(item => {
                const isSelected = item.verseNumber === selectedVerseNumber;
                const style = getCellColorStyle(item.normalizedScore, item.intensityTier);
                return (
                  <button
                    key={item.verseNumber}
                    type="button"
                    onClick={() => setSelectedVerseNumber(item.verseNumber)}
                    onMouseEnter={() => setHoveredVerse(item)}
                    onMouseLeave={() => setHoveredVerse(null)}
                    style={style}
                    className={`p-3 rounded-[8px] border text-right transition-colors cursor-pointer flex flex-col justify-between space-y-2 ${
                      isSelected
                        ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] ring-offset-1 font-bold z-10'
                        : 'hover:opacity-95'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-xs border-b border-current/20 pb-1.5">
                      <span className="font-bold font-sans-arabic">آية {item.verseNumber}</span>
                      <div className="flex items-center gap-2 tabular-nums text-[11px]">
                        <span className="opacity-80">#{item.rankInSurah}</span>
                        <span className="font-bold">
                          {item.metricValue} {currentMetricDef.unit}
                        </span>
                      </div>
                    </div>

                    <div className="font-quran text-xs line-clamp-2 leading-relaxed opacity-95">
                      {item.textUthmani || item.textSimple}
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums opacity-85 pt-1 border-t border-current/15">
                      <span>
                        {item.wordCount} كلمة
                        {isSplitActive && ` · ${item.analyticalUnitCount} ${unitSingularLabel}`}
                        {' · '}{item.charCount} حرف
                      </span>
                      <span>شيوع: {item.frequencyScore}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Hovered cell quick bar */}
        <div className="pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex items-center gap-2 font-sans-arabic">
            <Eye className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
            {hoveredVerse ? (
              <span>
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">الآية {hoveredVerse.verseNumber}</strong>
                {' · '}
                <span className="font-mono tabular-nums">
                  {hoveredVerse.wordCount} كلمة قرآنية
                  {isSplitActive ? ` · ${hoveredVerse.analyticalUnitCount} ${unitSingularLabel}` : ''}
                  {` (${hoveredVerse.metricValue} ${currentMetricDef.unit})`}
                </span>
                {' · '}
                المرتبة {hoveredVerse.rankInSurah} من {analysis.totalVerses}
              </span>
            ) : (
              <span>مرر فوق أي خلية لمعاينة مؤشراتها، أو انقر لفحص مفرداتها بالتفصيل.</span>
            )}
          </div>
          <div className="font-mono tabular-nums text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
            المعروض: {displayedItems.length} من {analysis.totalVerses} آية
          </div>
        </div>
      </ResearchCard>

      {/* 4. ACTIVE VERSE INSPECTOR */}
      {activeVerseItem && (
        <ResearchCard withCorners padding="md" className="space-y-4">
          {/* Header & Stepper */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
            <div className="flex items-center gap-3">
              <VerseNumberMedallion number={activeVerseItem.verseNumber} size="md" />
              <div>
                <h3 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  فحص الآية رقم {activeVerseItem.verseNumber} من {formatSurahName(currentSurahData.name)}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  <span className="font-mono tabular-nums">الجزء {activeVerseItem.juz}</span>
                  <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">الصفحة {activeVerseItem.page}</span>
                  <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                  <span>
                    المرتبة {activeVerseItem.rankInSurah} من {analysis.totalVerses} في {currentMetricDef.label}
                  </span>
                  {activeVerseItem.intensityTier === 'peak' && (
                    <>
                      <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                      <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">ذروة الكثافة</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-center font-sans-arabic">
              <button
                type="button"
                onClick={handlePrevVerse}
                disabled={selectedVerseNumber <= 1}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#192826] text-[#0F1419] dark:text-[#F4F0E7] transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1 text-xs"
                title="الآية السابقة"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">السابقة</span>
              </button>

              <button
                type="button"
                onClick={handleNextVerse}
                disabled={selectedVerseNumber >= analysis.totalVerses}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#192826] text-[#0F1419] dark:text-[#F4F0E7] transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1 text-xs"
                title="الآية التالية"
              >
                <span className="hidden sm:inline">التالية</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {onOpenInReader && (
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenInReader(selectedSurahNumber, activeVerseItem.verseNumber)}
                  icon={<BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />}
                >
                  <span>فتح في المصحف</span>
                </ResearchButton>
              )}
            </div>
          </div>

          {/* Full Quranic Verse Display */}
          <div
            className="quran-ayah-container p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] text-center font-quran text-xl leading-[2.2] sm:leading-[2.5] text-[#0F1419] dark:text-[#F4F0E7] select-text"
            dir="rtl"
          >
            {activeVerseItem.textUthmani || activeVerseItem.textSimple}{' '}
            <span className="inline-block mr-1 text-[#8C6B37] dark:text-[#C5A16A] text-sm font-mono font-bold select-none" dir="ltr">
              ﴿{activeVerseItem.verseNumber}﴾
            </span>
          </div>

          {/* Active Verse 4 Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
              <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                {isSplitActive ? 'الكلمات والوحدات' : 'حجم الكلمات'}
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
                {activeVerseItem.wordCount} كلمة قرآنية
              </div>
              <div className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                {isSplitActive ? `${activeVerseItem.analyticalUnitCount} ${unitSingularLabel} · ` : ''}
                {activeVerseItem.uniqueWordsCount} مفردة معجمية
              </div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
              <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                ثقل التكرار بالسورة
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
                {activeVerseItem.frequencyScore} نقطة
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                معدل الشيوع: {activeVerseItem.avgFrequencyScore}
              </div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
              <div className="text-[11px] font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                الألفاظ المحورية
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
                {activeVerseItem.topKeywordsCount} مفردة
              </div>
              <div className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                ضمن أعلى 10 كلمات بالسورة
              </div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
              <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                الحروف والكثافة
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
                {activeVerseItem.charCount} حرف
              </div>
              <div className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                معدل {activeVerseItem.lexicalDensity} {isSplitActive ? `حرف/${unitSingularLabel}` : 'حرف/كلمة'}
              </div>
            </div>
          </div>

          {/* Interactive Word-by-Word Frequency Breakdown */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                مفردات الآية وترددها بالسورة
              </span>
              <span className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                انقر على أي كلمة لفحص صيغها ومواضعها بالسورة
              </span>
            </div>

            <div className="p-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                    احتساب الكلمة:
                  </span>
                  <SegmentedControl
                    size="sm"
                    value={breakdownGroupingMode}
                    onChange={(val) => {
                      setBreakdownGroupingMode(val);
                      setSelectedMergeTerms([]);
                    }}
                    options={[
                      { value: 'exact', label: 'صيغة مطابقة' },
                      { value: 'affixes', label: 'بلواصقها وضمائرها' },
                      { value: 'partial', label: 'احتواء جزئي' },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-sans-arabic">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMergeSelectMode(v => !v);
                      setSelectedMergeTerms([]);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      isMergeSelectMode
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/60'
                    }`}
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>{isMergeSelectMode ? 'إلغاء وضع الدمج' : 'دمج عدة كلمات'}</span>
                  </button>

                  {isMergeSelectMode && selectedMergeTerms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBreakdownModalQuery(selectedMergeTerms.join('/'))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#B8935F] hover:bg-[#9E7B4A] text-[#FFFFFF] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      <span>فحص المدمج ({selectedMergeTerms.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowBreakdownSearchRules(v => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      showBreakdownSearchRules
                        ? 'bg-[#F7F2E8] dark:bg-[#262118] border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]/60'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>قواعد الإملاء والرسم</span>
                  </button>

                  {hasSurahBreakdownExclusions && (
                    <button
                      type="button"
                      onClick={() => setExclusionsByGroupId({})}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#1A5C5C]/40 dark:border-[#C5A16A]/40 text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>استعادة الإقصاءات</span>
                    </button>
                  )}
                </div>
              </div>

              {showBreakdownSearchRules && (
                <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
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
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
              {activeVerseItem.words.map((w, wIdx) => {
                if (w.isDetachedPrefix) {
                  return (
                    <div
                      key={wIdx}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-[#7B8885] dark:text-[#8B9B96] text-xs select-none"
                      title={`سابقة وظيفية مفصولة: «${w.raw}» — تُحتسب ضمن الوحدات التحليلية ولا تدخل ضمن المفردات المعجمية`}
                    >
                      <span className="font-heading font-bold text-sm">{w.raw}</span>
                      <span className="text-[10px] font-sans-arabic opacity-80">سابقة</span>
                    </div>
                  );
                }

                const breakdownStats = activeVerseBreakdown.byWordIdx[wIdx];
                const effectiveTerm = breakdownStats?.term || w.clean;
                const effectiveCount = breakdownStats ? breakdownStats.activeCount : w.countInSurah;
                const rawTotalCount = breakdownStats ? breakdownStats.totalCount : w.countInSurah;
                const hasExcludedItems = effectiveCount < rawTotalCount;
                const isSelectedForMerge = isMergeSelectMode && selectedMergeTerms.includes(effectiveTerm);

                const isHighFreq = effectiveCount > 10;
                const isEffectiveHapax = effectiveCount === 1;

                return (
                  <button
                    key={wIdx}
                    type="button"
                    onClick={() => {
                      if (isMergeSelectMode) {
                        setSelectedMergeTerms(prev =>
                          prev.includes(effectiveTerm)
                            ? prev.filter(t => t !== effectiveTerm)
                            : [...prev, effectiveTerm]
                        );
                      } else {
                        setBreakdownModalQuery(effectiveTerm);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5C5C] ${
                      isSelectedForMerge
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                        : hasExcludedItems
                        ? 'border-dashed border-[#B8935F] bg-[#F7F2E8]/80 dark:bg-[#262118]/80 text-[#8C6B37] dark:text-[#C5A16A]'
                        : w.isTopKeyword
                        ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border-[#C5A16A]/50 font-bold hover:border-[#B8935F]'
                        : isHighFreq
                        ? 'bg-[#E8F1EF] dark:bg-[#163331] text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/35 font-medium hover:border-[#1A5C5C]'
                        : isEffectiveHapax
                        ? 'bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
                    }`}
                    title={
                      isMergeSelectMode
                        ? `تحديد «${effectiveTerm}» للدمج (${effectiveCount} مرة في ${formatSurahName(currentSurahData.name)})`
                        : `انقر لفحص «${effectiveTerm}» وإقصاء خيارات منها — ${effectiveCount}${hasExcludedItems ? ` من أصل ${rawTotalCount}` : ''} مرة في ${formatSurahName(currentSurahData.name)}`
                    }
                  >
                    {isSelectedForMerge && <Check className="w-3 h-3 shrink-0" />}
                    <span
                      className={`font-heading font-bold text-sm ${
                        isSelectedForMerge
                          ? 'text-[#F4F0E7]'
                          : 'text-[#0F1419] dark:text-[#F4F0E7]'
                      }`}
                    >
                      {w.raw}
                    </span>
                    <span
                      className={`text-[10px] px-1 py-0.2 rounded-[3px] font-mono tabular-nums ${
                        isSelectedForMerge
                          ? 'bg-black/20 text-[#F4F0E7]'
                          : w.isTopKeyword
                          ? 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A]'
                          : 'bg-[#DED8C9]/60 dark:bg-[#101817] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      ×{effectiveCount}{hasExcludedItems ? `/${rawTotalCount}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </ResearchCard>
      )}

      {/* 5. SURAH HOTSPOTS VS SPARSE REGIONS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {/* Top 5 Hotspots */}
        <ResearchCard padding="sm" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-2 font-sans-arabic">
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
              أعلى 5 آيات في {currentMetricDef.label}
            </span>
            <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">ذروة الكثافة</span>
          </div>
          <div className="space-y-1.5">
            {analysis.topVerses.map((v, i) => (
              <button
                key={v.verseNumber}
                type="button"
                onClick={() => setSelectedVerseNumber(v.verseNumber)}
                className={`w-full p-2.5 rounded-[6px] border text-right transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  v.verseNumber === selectedVerseNumber
                    ? 'bg-[#F7F2E8] dark:bg-[#262118] border-[#B8935F] dark:border-[#C5A16A] text-[#0F1419] dark:text-[#F4F0E7] font-bold'
                    : 'bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#B8935F]/60'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <span className="w-5 h-5 mt-1 rounded-[4px] bg-[#EFE7DA] dark:bg-[#332A1D] text-[#8C6B37] dark:text-[#C5A16A] font-mono font-bold tabular-nums flex items-center justify-center text-[10px] shrink-0">
                    {i + 1}
                  </span>
                  <span className="font-sans-arabic font-bold whitespace-nowrap pt-1">آية {v.verseNumber}:</span>
                  <span className="font-quran text-base leading-[2.3] py-0.5 min-w-0 flex-1 text-[#0F1419] dark:text-[#F4F0E7]">
                    {v.snippet}
                  </span>
                </div>
                <div className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                  {v.metricValue} <span className="text-[10px] font-sans-arabic font-normal">{currentMetricDef.unit}</span>
                </div>
              </button>
            ))}
          </div>
        </ResearchCard>

        {/* Top 5 Briefest */}
        <ResearchCard padding="sm" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-2 font-sans-arabic">
            <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              أوجز 5 آيات في {currentMetricDef.label}
            </span>
            <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">الأكثر إيجازاً</span>
          </div>
          <div className="space-y-1.5">
            {analysis.bottomVerses.map((v, i) => (
              <button
                key={v.verseNumber}
                type="button"
                onClick={() => setSelectedVerseNumber(v.verseNumber)}
                className={`w-full p-2.5 rounded-[6px] border text-right transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                  v.verseNumber === selectedVerseNumber
                    ? 'bg-[#E8F1EF] dark:bg-[#163331] border-[#1A5C5C] dark:border-[#2B7470] text-[#0F1419] dark:text-[#F4F0E7] font-bold'
                    : 'bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <span className="w-5 h-5 mt-1 rounded-[4px] bg-[#E8F1EF] dark:bg-[#163331] text-[#1A5C5C] dark:text-[#79A9A0] font-mono font-bold tabular-nums flex items-center justify-center text-[10px] shrink-0">
                    {i + 1}
                  </span>
                  <span className="font-sans-arabic font-bold whitespace-nowrap pt-1">آية {v.verseNumber}:</span>
                  <span className="font-quran text-base leading-[2.3] py-0.5 min-w-0 flex-1 text-[#0F1419] dark:text-[#F4F0E7]">
                    {v.snippet}
                  </span>
                </div>
                <div className="font-mono tabular-nums font-bold text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                  {v.metricValue} <span className="text-[10px] font-sans-arabic font-normal">{currentMetricDef.unit}</span>
                </div>
              </button>
            ))}
          </div>
        </ResearchCard>
      </div>

      {breakdownModalQuery !== null && activeVerseItem && (
        <VerseWordBreakdownModal
          isOpen={true}
          onClose={() => setBreakdownModalQuery(null)}
          surahName={formatSurahName(currentSurahData.name)}
          surahNumber={selectedSurahNumber}
          surahIndex={surahBreakdownIndex}
          initialQuery={breakdownModalQuery}
          activeVerseNumber={activeVerseItem.verseNumber}
          activeVerseWords={activeVerseBreakdown.mergeCandidates}
          groupingMode={breakdownGroupingMode}
          onChangeGroupingMode={setBreakdownGroupingMode}
          searchState={unifiedSearch}
          getExclusionsForGroup={getExclusionsForGroup}
          onUpdateExclusions={handleUpdateExclusions}
          onOpenInReader={onOpenInReader}
        />
      )}
    </div>
  );
};

