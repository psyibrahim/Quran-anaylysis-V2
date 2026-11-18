import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { 
  Flame, 
  Sparkles, 
  Layers, 
  SlidersHorizontal, 
  ArrowUpDown, 
  Info, 
  BookOpen, 
  ChevronRight, 
  ChevronLeft, 
  Eye, 
  Compass,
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

export interface VerseHeatmapProps {
  surah?: SurahData;
  surahNumber?: number;
  ayahs?: QuranAyah[];
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  onSelectSurah?: (surah: SurahData) => void;
  allSurahs?: SurahData[];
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
  allSurahs: propAllSurahs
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

      const groupId = buildBreakdownGroupId(breakdownGroupingMode, term);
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
  const unitSingularLabel = isWawConjunction ? 'وحدة (فصل الواو)' : 'وحدة تحليلية';

  // Metric Labels and Definitions
  const METRIC_OPTIONS: Array<{ key: HeatmapMetricKey; label: string; unit: string; description: string }> = [
    { 
      key: 'wordCount', 
      label: isWawConjunction
        ? 'كثافة الوحدات (فصل واو العطف)'
        : isSplitActive
        ? 'كثافة الوحدات التحليلية (Analytical Units)'
        : 'كثافة الكلمات القرآنية (Word Count)', 
      unit: isSplitActive ? unitSingularLabel : 'كلمة قرآنية', 
      description: isWawConjunction
        ? 'كثافة حجم الآية بعدد الوحدات الإحصائية (تُحسب واو العطف المفصولة وحدةً مستقلة مع بقاء سائر السوابق متصلة)'
        : isSplitActive
        ? 'كثافة حجم الآية بعدد الوحدات التحليلية (شاملةً السوابق الوظيفية المفصولة ومستبعدةً علامات الوقف)'
        : 'كثافة حجم الآية بعدد كلماتها القرآنية الأصلية لفرز المقاطع المطولة مقابل الآيات الإيقاعية الموجزة'
    },
    { 
      key: 'frequencyScore', 
      label: 'ثقل التكرار المعجمي (Frequency Weight)', 
      unit: 'نقطة', 
      description: isWawConjunction
        ? 'مجموع تكرار كافة الوحدات المعجمية للآية في عموم السورة (بما فيها واو العطف المفصولة)'
        : 'مجموع تكرار كافة المفردات المعجمية المستقلة للآية في عموم السورة (دون السوابق المفصولة)' 
    },
    { 
      key: 'avgFrequencyScore', 
      label: 'معدل شيوع المفردات (Commonality Rate)', 
      unit: 'معدل', 
      description: 'متوسط تردد المفردات المعجمية في الآية مستقلاً عن طولها لتمييز الآيات ذات المفردات الجارية مقابل النادرة' 
    },
    { 
      key: 'topKeywordsCount', 
      label: 'تركيز الألفاظ المحورية (Top Keywords)', 
      unit: 'لفظة', 
      description: 'عدد المفردات المعجمية في الآية التي تنتمي لأكثر 10 كلمات محورية تكراراً في السورة' 
    },
    { 
      key: 'lexicalDensity', 
      label: isSplitActive ? 'الكثافة الحرفية (Chars per Unit)' : 'الكثافة الحرفية (Chars per Word)', 
      unit: isSplitActive ? `حرف/${unitSingularLabel}` : 'حرف/كلمة قرآنية', 
      description: isSplitActive
        ? 'متوسط عدد الحروف في كل وحدة إحصائية من وحدات الآية'
        : 'متوسط عدد الحروف في كل كلمة قرآنية من كلمات الآية لقياس التركيب المعجمي' 
    },
    { 
      key: 'charCount', 
      label: 'كثافة الحروف الكلية (Character Count)', 
      unit: 'حرف', 
      description: 'العدد الإجمالي للحروف المجردة في كل آية' 
    }
  ];

  const currentMetricDef = useMemo(() => {
    return METRIC_OPTIONS.find(m => m.key === metricKey) || METRIC_OPTIONS[0];
  }, [metricKey, isSplitActive, isWawConjunction]);

  // Active palette definition & stops for both light & dark modes
  const activePaletteDef = useMemo(() => {
    return HEATMAP_PALETTES[palette] || HEATMAP_PALETTES.emerald;
  }, [palette]);

  const activePaletteStops = useMemo(() => {
    return isLight ? activePaletteDef.light : activePaletteDef.dark;
  }, [isLight, activePaletteDef]);

  // Color interpolation helper for heatmaps using the unified 7-stop design tokens
  const getCellColorStyle = (score: number, tier: 'low' | 'moderate' | 'high' | 'peak') => {
    const t = Math.max(0, Math.min(1, score));
    const stops = activePaletteStops;
    const n = stops.length; // 7 stops

    let stopIdx = 0;
    if (t === 0) {
      stopIdx = 0;
    } else if (tier === 'peak' || t >= 0.85) {
      stopIdx = n - 1; // 6 (Max / Peak)
    } else if (t >= 0.68 || tier === 'high') {
      stopIdx = Math.min(n - 2, 5); // 5 (12-16% band)
    } else if (t >= 0.51) {
      stopIdx = 4; // 4 (8-12% band)
    } else if (t >= 0.34 || tier === 'moderate') {
      stopIdx = 3; // 3 (5-8% band)
    } else if (t >= 0.17) {
      stopIdx = 2; // 2 (2-5% band)
    } else {
      stopIdx = 1; // 1 (< 2% band)
    }

    const stop = stops[stopIdx] || stops[0];

    return {
      backgroundColor: stop.bg,
      color: stop.color,
      borderColor: stop.borderColor
    };
  };


  // Step through verses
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
    <div className="space-y-4 font-sans select-none" id="verse-heatmap-container">
      
      {/* 1. HEADER & SURAH SELECTOR */}
      <div className={`p-4 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs' : 'bg-[#172322] border-[#33433F]'
      }`}>
        <div className={`flex flex-col md:flex-row items-start md:items-center justify-between gap-3 border-b pb-3 mb-3 ${
          isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-[8px] flex items-center justify-center font-bold shrink-0 transition-colors ${
              palette === 'flame'
                ? 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30'
                : 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#4FB7B2] border border-[#1A5C5C]/30'
            }`}>
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className={`text-lg font-bold font-heading flex items-center gap-2 ${
                  isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                }`}>
                  <span>خريطة الكثافة المعجمية للآيات (Verse Word Frequency Heatmap)</span>
                </h2>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  currentSurahData.isMeccan
                    ? 'bg-[#F7F2E8] text-[#8C6B37] dark:bg-[#262118] dark:text-[#C5A16A] border-[#C5A16A]/40'
                    : 'bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#163331] dark:text-[#4FB7B2] border-[#1A5C5C]/30'
                }`}>
                  {currentSurahData.isMeccan ? 'مكية' : 'مدنية'}
                </span>
              </div>
              <p className={`text-xs font-mono mt-0.5 ${
                isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
              }`}>
                مصفوفة حرارية شبكية ترصد تدرج وتوزيع الكثافة المعجمية عبر آيات {formatSurahName(currentSurahData.name)} الـ {currentSurahData.totalAyahs}
              </p>
            </div>
          </div>

          {/* Quick Surah Selector */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <span className={`text-xs font-mono shrink-0 ${
              isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
            }`}>السورة:</span>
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
              className={`w-full md:w-56 font-heading font-bold text-sm px-3 py-1.5 rounded-lg border focus:outline-none transition-colors cursor-pointer ${
                isLight 
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                  : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
              }`}
            >
              {allSurahsList.map(s => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.name} ({s.totalAyahs} آية)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 2. STATISTICAL BENCHMARKS STRIP */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-xs">
          <div className={`p-2.5 rounded-lg border ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>إجمالي الآيات</div>
            <div className={`text-base font-bold mt-0.5 ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>{analysis.totalVerses} آية</div>
            <div className={`text-[10px] mt-0.5 ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
              {analysis.totalWords.toLocaleString('en-US')} كلمة قرآنية
              {isSplitActive && ` · ${analysis.totalAnalyticalUnits.toLocaleString('en-US')} ${unitSingularLabel}`}
            </div>
          </div>

          <div className={`p-2.5 rounded-lg border ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>المفردات المعجمية المستقلة</div>
            <div className="text-base font-bold text-[#1A5C5C] dark:text-[#4FB7B2] mt-0.5">{analysis.uniqueVocabularyCount.toLocaleString('en-US')}</div>
            <div className={`text-[10px] mt-0.5 ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>لفظة فريدة</div>
          </div>

          <div className={`p-2.5 rounded-lg border ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] uppercase font-bold flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#B8935F] dark:text-[#C5A16A]" />
              <span>ذروة الكثافة (Max)</span>
            </div>
            <div className="text-base font-bold text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
              {analysis.maxVal} {currentMetricDef.unit}
            </div>
            <button
              type="button"
              onClick={() => setSelectedVerseNumber(analysis.peakVerseNumber)}
              className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] hover:underline cursor-pointer mt-0.5 block truncate"
            >
              الآية رقم {analysis.peakVerseNumber} (انقر للفحص)
            </button>
          </div>

          <div className={`p-2.5 rounded-lg border ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>المتوسط الحسابي (Mean)</div>
            <div className={`text-base font-bold mt-0.5 ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>{analysis.avgVal} {currentMetricDef.unit}</div>
            <div className={`text-[10px] mt-0.5 ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>لكل آية</div>
          </div>

          <div className={`p-2.5 rounded-lg border ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>الانحراف المعياري (σ)</div>
            <div className="text-base font-bold text-[#1A5C5C] dark:text-[#4FB7B2] mt-0.5">±{analysis.stdDev}</div>
            <div className={`text-[10px] mt-0.5 ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>مدى التفاوت الهيكلي</div>
          </div>

          <div className={`p-2.5 rounded-lg border ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>أدنى كثافة (Min)</div>
            <div className={`text-base font-bold mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>{analysis.minVal} {currentMetricDef.unit}</div>
            <button
              type="button"
              onClick={() => setSelectedVerseNumber(analysis.lowestVerseNumber)}
              className={`text-[10px] hover:underline cursor-pointer mt-0.5 block truncate ${
                isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
              }`}
            >
              الآية رقم {analysis.lowestVerseNumber} (إيجاز)
            </button>
          </div>
        </div>

      </div>

      {/* 3. CONTROLS BAR: METRIC LENS, PALETTE, TIER FILTERS & DENSITY */}
      <div className={`p-3 rounded-[8px] border flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-xs font-mono transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs' : 'bg-[#172322] border-[#33433F]'
      }`}>
        
        {/* Metric Selector Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
          <span className={`text-[11px] ml-1 flex items-center gap-1 font-bold ${
            isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
          }`}>
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#4FB7B2]" />
            <span>عدسة الكثافة:</span>
          </span>
          {METRIC_OPTIONS.map(opt => {
            const active = metricKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setMetricKey(opt.key)}
                className={`px-2.5 py-1.5 rounded-md transition-all cursor-pointer whitespace-nowrap text-[11px] ${
                  active
                    ? isLight 
                      ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs' 
                      : 'bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs border border-[#358A85]'
                    : isLight
                    ? 'bg-[#F7F4EA] text-[#53605E] hover:bg-[#EDE8D8] border border-[#DED8C9]'
                    : 'bg-[#121C1B] text-[#A8BCB9] hover:bg-[#183431] border border-[#33433F]'
                }`}
                title={opt.description}
              >
                {opt.label.split('(')[0]}
              </button>
            );
          })}
        </div>

        {/* View Options: Palette, Filter Tier, Density */}
        <div className="flex flex-wrap items-center gap-2 self-stretch lg:self-auto justify-between lg:justify-end">
          
          {/* Palette Selector */}
          <div className="flex items-center gap-1">
            <span className={`text-[10px] font-bold ${
              isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
            }`}>الطيف:</span>
            <div className={`flex items-center gap-1 p-0.5 rounded border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              {(['emerald', 'ocean', 'flame'] as const).map(pKey => {
                const pDef = HEATMAP_PALETTES[pKey];
                const active = palette === pKey;
                return (
                  <button
                    key={pKey}
                    type="button"
                    onClick={() => setPalette(pKey)}
                    className={`px-2 py-0.5 rounded text-[10px] cursor-pointer transition-all ${
                      active
                        ? isLight
                          ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs'
                          : 'bg-[#2B7470] text-white font-bold'
                        : isLight
                        ? 'text-[#53605E] hover:text-[#0F1419]'
                        : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                    }`}
                    title={pDef.description}
                  >
                    {pDef.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter Tier */}
          <div className="flex items-center gap-1">
            <span className={`text-[10px] font-bold ${
              isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
            }`}>تصفية:</span>
            <select
              id="select-heatmap-filter-tier"
              aria-label="تصفية حسب مستوى الكثافة"
              value={filterTier}
              onChange={(e) => setFilterTier(e.target.value as any)}
              className={`text-[11px] px-2 py-1 rounded border focus:outline-none cursor-pointer transition-colors ${
                isLight 
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                  : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
              }`}
            >
              <option value="all">كافة الآيات ({analysis.totalVerses})</option>
              <option value="peak">مناطق الذروة فقط (Peak &gt;85%)</option>
              <option value="high">مرتفعة الكثافة (&gt;60%)</option>
              <option value="moderate">متوسطة الكثافة (30%-60%)</option>
              <option value="low">منخفضة / موجزة (&lt;30%)</option>
            </select>
          </div>

          {/* Sort Order */}
          <div className="flex items-center gap-1">
            <span className={`text-[10px] font-bold ${
              isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
            }`}>الترتيب:</span>
            <button
              type="button"
              onClick={() => {
                if (sortOrder === 'verse-order') setSortOrder('intensity-desc');
                else if (sortOrder === 'intensity-desc') setSortOrder('intensity-asc');
                else setSortOrder('verse-order');
              }}
              className={`flex items-center gap-1 px-2 py-1 rounded border cursor-pointer transition-all ${
                sortOrder !== 'verse-order'
                  ? isLight
                    ? 'bg-[#F7F2E8] text-[#8C6B37] border-[#C5A16A] font-bold'
                    : 'bg-[#262118] text-[#C5A16A] border-[#8C6B37] font-bold'
                  : isLight
                  ? 'bg-[#F7F4EA] text-[#53605E] border-[#DED8C9]'
                  : 'bg-[#121C1B] text-[#A8BCB9] border-[#33433F]'
              }`}
              title="تغيير نظام ترتيب الخلايا"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span>
                {sortOrder === 'verse-order' && 'المصحف (1..ن)'}
                {sortOrder === 'intensity-desc' && 'الأعلى كثافة أولاً'}
                {sortOrder === 'intensity-asc' && 'الأقل كثافة أولاً'}
              </span>
            </button>
          </div>

          {/* Density Mode */}
          <div className="flex items-center gap-1">
            <div className={`flex items-center gap-0.5 p-0.5 rounded border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <button
                type="button"
                onClick={() => setCellDensity('compact')}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-all ${
                  cellDensity === 'compact'
                    ? isLight ? 'bg-[#1A5C5C] text-white font-bold' : 'bg-[#2B7470] text-white font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="خلايا مدمجة وصغيرة"
              >
                مدمج
              </button>
              <button
                type="button"
                onClick={() => setCellDensity('standard')}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-all ${
                  cellDensity === 'standard'
                    ? isLight ? 'bg-[#1A5C5C] text-white font-bold' : 'bg-[#2B7470] text-white font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="خلايا قياسية مع الأرقام"
              >
                قياسي
              </button>
              <button
                type="button"
                onClick={() => setCellDensity('detailed')}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-all ${
                  cellDensity === 'detailed'
                    ? isLight ? 'bg-[#1A5C5C] text-white font-bold' : 'bg-[#2B7470] text-white font-bold'
                    : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
                title="بطاقات موسعة"
              >
                مفصل
              </button>
            </div>
          </div>

        </div>

      </div>

      {/* 4. THE MAIN HEATMAP GRID & LEGEND */}
      <div className={`p-4 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs' : 'bg-[#172322] border-[#33433F]'
      }`}>
        
        {/* Heatmap Legend Bar */}
        <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 mb-3 border-b font-mono text-xs ${
          isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
        }`}>
          <div className="flex items-center gap-2">
            <span className={`font-bold ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>مقياس التدرج اللوني (Intensity Spectrum):</span>
            <span className={`text-[11px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>({currentMetricDef.label})</span>
          </div>

          {/* Synchronized Color Ramp Bar using the exact active palette stops */}
          <div className="flex items-center gap-2">
            <span className={`text-[10px] ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>أدنى ({analysis.minVal})</span>
            <div className={`w-36 sm:w-48 h-3 rounded-full overflow-hidden flex border ${
              isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
            }`}>
              {activePaletteStops.map((stop, sIdx) => (
                <div 
                  key={sIdx} 
                  className="flex-1 h-full transition-colors" 
                  style={{ backgroundColor: stop.bg }} 
                  title={`المستوى ${sIdx + 1}`} 
                />
              ))}

            </div>
            <span className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">ذروة ({analysis.maxVal})</span>
          </div>
        </div>

        {/* Heatmap Interactive Grid */}
        <div className="relative">
          {displayedItems.length === 0 ? (
            <div className={`py-12 text-center font-mono space-y-2 ${
              isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
            }`}>
              <Info className={`w-6 h-6 mx-auto ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`} />
              <p>لا توجد آيات مطابقة للتصفية المختارة.</p>
              <button
                type="button"
                onClick={() => setFilterTier('all')}
                className="text-xs text-[#1A5C5C] dark:text-[#4FB7B2] underline cursor-pointer"
              >
                إعادة ضبط التصفية لعرض الكل
              </button>
            </div>
          ) : cellDensity === 'compact' ? (
            /* COMPACT GRID: Micro tiles */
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
                    className={`h-9 rounded-md border flex flex-col items-center justify-center font-mono text-[10px] transition-all cursor-pointer relative group ${
                      isSelected
                        ? 'ring-2 ring-[#1A5C5C] dark:ring-[#4FB7B2] ring-offset-2 ring-offset-[var(--color-surface)] scale-105 z-10 font-bold shadow-md'
                        : 'hover:scale-105 hover:z-10'
                    }`}
                    title={`الآية ${item.verseNumber}: ${item.metricValue} ${currentMetricDef.unit}`}
                  >
                    <span className="leading-none">{item.verseNumber}</span>
                    {item.intensityTier === 'peak' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F] dark:bg-[#C5A16A] absolute -top-0.5 -right-0.5 shadow-2xs" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : cellDensity === 'standard' ? (
            /* STANDARD GRID: Tiles with Verse Number & Metric Value */
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 xl:grid-cols-16 gap-2 max-h-[540px] overflow-y-auto p-1">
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
                    className={`p-1.5 h-14 rounded-lg border flex flex-col justify-between font-mono text-right transition-all cursor-pointer relative ${
                      isSelected
                        ? 'ring-2 ring-[#1A5C5C] dark:ring-[#4FB7B2] ring-offset-2 ring-offset-[var(--color-surface)] scale-105 z-10 font-bold shadow-md'
                        : 'hover:scale-102 hover:shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full text-[10px] opacity-80 leading-none">
                      <span className="font-bold">آية {item.verseNumber}</span>
                      {item.intensityTier === 'peak' ? (
                        <Sparkles className="w-2.5 h-2.5 text-[#B8935F] dark:text-[#C5A16A]" />
                      ) : (
                        <span className="text-[9px]">#{item.rankInSurah}</span>
                      )}
                    </div>
                    
                    <div className="flex items-baseline justify-between w-full mt-0.5">
                      <span className="text-xs font-bold leading-tight">
                        {item.metricValue}
                      </span>
                      <span className="text-[8px] opacity-75">
                        {currentMetricDef.unit}
                      </span>
                    </div>

                    {/* Micro bar representing intensity */}
                    <div className="w-full bg-black/15 dark:bg-white/10 h-1 rounded-full overflow-hidden mt-0.5">
                      <div 
                        className="h-full bg-current opacity-75 rounded-full" 
                        style={{ width: `${Math.max(8, item.normalizedScore * 100)}%` }} 
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* DETAILED GRID: Expanded Cards with text snippet */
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
                    className={`p-3 rounded-[8px] border text-right transition-all cursor-pointer flex flex-col justify-between space-y-2 ${
                      isSelected
                        ? 'ring-2 ring-[#1A5C5C] dark:ring-[#4FB7B2] ring-offset-2 ring-offset-[var(--color-surface)] scale-101 z-10 font-bold shadow-md'
                        : 'hover:shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-xs border-b border-current/20 pb-1.5">
                      <span className="font-bold">آية رقم {item.verseNumber}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/15 dark:bg-white/10">
                          المرتبة {item.rankInSurah}
                        </span>
                        <span className="font-bold">
                          {item.metricValue} {currentMetricDef.unit}
                        </span>
                      </div>
                    </div>

                    <div className="font-quran text-xs line-clamp-2 leading-relaxed opacity-95">
                      « {item.textUthmani || item.textSimple} »
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono opacity-80 pt-1 border-t border-current/15">
                      <span>
                        {item.wordCount} كلمة قرآنية
                        {isSplitActive && ` · ${item.analyticalUnitCount} ${unitSingularLabel}`}
                        {' • '}{item.charCount} حرف
                      </span>
                      <span>تكرار معجمي: {item.frequencyScore}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Hovered cell quick tooltip bar */}
        <div className={`mt-3 pt-2.5 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 font-mono text-[11px] ${
          isLight ? 'border-[#DED8C9] text-[#53605E]' : 'border-[#33433F] text-[#A8BCB9]'
        }`}>
          <div className="flex items-center gap-2">
            <Eye className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#4FB7B2]" />
            {hoveredVerse ? (
              <span>
                معاينة مؤشر الفأرة: <strong className="text-[#1A5C5C] dark:text-[#4FB7B2]">الآية {hoveredVerse.verseNumber}</strong> — {hoveredVerse.wordCount} كلمة قرآنية{isSplitActive ? ` · ${hoveredVerse.analyticalUnitCount} ${unitSingularLabel}` : ''} ({hoveredVerse.metricValue} {currentMetricDef.unit}) — المرتبة {hoveredVerse.rankInSurah} من {analysis.totalVerses}
              </span>
            ) : (
              <span>مرر الفأرة فوق أي خلية لمعاينة مؤشراتها، وانقر عليها لفحص مفرداتها بالتفصيل.</span>
            )}
          </div>
          <div className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
            المعروض: {displayedItems.length} من {analysis.totalVerses} آية
          </div>
        </div>

      </div>

      {/* 5. ACTIVE VERSE INSPECTOR CARD (فحص الآية المحددة بالتفصيل وسحابة المفردات) */}
      {activeVerseItem && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-all ${
          isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs' : 'bg-[#172322] border-[#33433F]'
        }`}>
          
          {/* Header & Navigation */}
          <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b pb-3 mb-3 font-mono ${
            isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 border border-[#1A5C5C]/30 flex items-center justify-center text-[#1A5C5C] dark:text-[#4FB7B2] font-bold shrink-0">
                {activeVerseItem.verseNumber}
              </div>
              <div>
                <h3 className={`text-sm font-bold flex items-center gap-2 font-heading ${
                  isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                }`}>
                  <span>فحص الآية رقم {activeVerseItem.verseNumber} من {formatSurahName(currentSurahData.name)}</span>
                  {activeVerseItem.intensityTier === 'peak' && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#F7F2E8] text-[#8C6B37] dark:bg-[#262118] dark:text-[#C5A16A] border border-[#C5A16A]/40">
                      ذروة الكثافة ⚡
                    </span>
                  )}
                </h3>
                <div className={`text-[11px] flex items-center gap-2 mt-0.5 ${
                  isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
                }`}>
                  <span>الجزء {activeVerseItem.juz}</span>
                  <span>•</span>
                  <span>الصفحة {activeVerseItem.page}</span>
                  <span>•</span>
                  <span>المرتبة {activeVerseItem.rankInSurah} من أصل {analysis.totalVerses} آية في مقياس {currentMetricDef.label.split('(')[0]}</span>
                </div>
              </div>
            </div>

            {/* Stepper buttons */}
            <div className="flex items-center gap-1.5 self-end sm:self-center">
              <button
                type="button"
                onClick={handlePrevVerse}
                disabled={selectedVerseNumber <= 1}
                className={`p-1.5 rounded-lg border transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 text-xs ${
                  isLight 
                    ? 'border-[#DED8C9] hover:bg-[#F7F4EA] text-[#0F1419]' 
                    : 'border-[#33433F] hover:bg-[#121C1B] text-[#F4F0E7]'
                }`}
                title="الآية السابقة"
              >
                <ChevronRight className="w-4 h-4" />
                <span className="hidden sm:inline">السابقة</span>
              </button>

              <button
                type="button"
                onClick={handleNextVerse}
                disabled={selectedVerseNumber >= analysis.totalVerses}
                className={`p-1.5 rounded-lg border transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1 text-xs ${
                  isLight 
                    ? 'border-[#DED8C9] hover:bg-[#F7F4EA] text-[#0F1419]' 
                    : 'border-[#33433F] hover:bg-[#121C1B] text-[#F4F0E7]'
                }`}
                title="الآية التالية"
              >
                <span className="hidden sm:inline">التالية</span>
                <ChevronLeft className="w-4 h-4" />
              </button>

              {onOpenInReader && (
                <button
                  type="button"
                  onClick={() => onOpenInReader(selectedSurahNumber, activeVerseItem.verseNumber)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:bg-[#1A5C5C]/25 dark:text-[#4FB7B2] border border-[#1A5C5C]/30 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ml-1"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>فتح في المصحف</span>
                </button>
              )}
            </div>
          </div>

          {/* Full Quranic Verse Display */}
          <div 
            className={`quran-ayah-container p-4 sm:p-5 rounded-[8px] border text-center font-quran text-xl leading-[2.2] sm:leading-[2.5] select-text shadow-2xs ${
              isLight 
                ? 'bg-white border-[#DED8C9] text-[#0F1419]' 
                : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
            }`}
            dir="rtl"
          >
            <span className="opacity-60 select-none">« </span>
            {activeVerseItem.textUthmani || activeVerseItem.textSimple}
            <span className="opacity-60 select-none"> »</span>
            {' '}
            <span className="inline-block mr-1 text-[#B8935F] dark:text-[#C5A16A] text-sm font-mono font-bold select-none" dir="ltr">
              ﴿{activeVerseItem.verseNumber}﴾
            </span>
          </div>

          {/* Metric Badges for the Active Verse */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-3 font-mono text-xs">
            <div className={`p-2.5 rounded-lg border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                {isSplitActive ? 'الكلمات والوحدات الإحصائية' : 'حجم الكلمات'}
              </span>
              <div className="text-base font-bold text-[#1A5C5C] dark:text-[#4FB7B2] mt-0.5">
                {activeVerseItem.wordCount} كلمة قرآنية
              </div>
              <div className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
                {isSplitActive ? `${activeVerseItem.analyticalUnitCount} ${unitSingularLabel} · ` : ''}
                {activeVerseItem.uniqueWordsCount} مفردة معجمية بالآية
              </div>
            </div>

            <div className={`p-2.5 rounded-lg border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>مجموع تكرار الألفاظ بالسورة</span>
              <div className="text-base font-bold text-[#1A5C5C] dark:text-[#4FB7B2] mt-0.5">{activeVerseItem.frequencyScore} نقطة</div>
              <div className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>معدل الشيوع: {activeVerseItem.avgFrequencyScore}</div>
            </div>

            <div className={`p-2.5 rounded-lg border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <span className="text-[10px] uppercase font-bold text-[#8C6B37] dark:text-[#C5A16A]">الألفاظ المحورية بالآية</span>
              <div className="text-base font-bold text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">{activeVerseItem.topKeywordsCount} مفردة</div>
              <div className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>من أكثر 10 كلمات بالسورة</div>
            </div>

            <div className={`p-2.5 rounded-lg border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>الحروف والكثافة</span>
              <div className="text-base font-bold text-[#1A5C5C] dark:text-[#4FB7B2] mt-0.5">{activeVerseItem.charCount} حرف</div>
              <div className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>
                معدل {activeVerseItem.lexicalDensity} {isSplitActive ? `حرف/${unitSingularLabel}` : 'حرف/كلمة قرآنية'}
              </div>
            </div>
          </div>

          {/* Interactive Word-by-Word Frequency Breakdown */}
          <div className="space-y-2.5 pt-1 font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={`font-bold flex items-center gap-1.5 ${
                isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
              }`}>
                <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#4FB7B2]" />
                <span>سحابة مفردات الآية وترددها بالسورة (Word Breakdown):</span>
              </span>
              <span className={`text-[10px] ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                انقر على أي كلمة لفحص صيغها ومواضعها في السورة أو إقصاء خيارات منها
              </span>
            </div>

            {/* شريط التحكم بطريقة الاحتساب والدمج وقواعد الإملاء والرسم */}
            <div className={`p-2.5 rounded-[8px] border space-y-2 ${
              isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-[11px] font-bold font-sans-arabic ${isLight ? 'text-[#53605E]' : 'text-[#B7C1BC]'}`}>
                    احتساب الكلمة:
                  </span>
                  <div className={`inline-flex p-0.5 rounded-[6px] border ${
                    isLight ? 'bg-[#F1ECE0] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                  }`}>
                    {(
                      [
                        { key: 'exact', label: 'صيغة مطابقة' },
                        { key: 'affixes', label: 'بلواصقها وضمائرها' },
                        { key: 'partial', label: 'احتواء جزئي' },
                      ] as const
                    ).map(opt => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setBreakdownGroupingMode(opt.key);
                          setSelectedMergeTerms([]);
                        }}
                        className={`px-2.5 py-1 rounded-[4px] text-[11px] font-sans-arabic font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          breakdownGroupingMode === opt.key
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                            : isLight
                            ? 'text-[#53605E] hover:text-[#0F1419]'
                            : 'text-[#B7C1BC] hover:text-[#F4F0E7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-sans-arabic">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMergeSelectMode(v => !v);
                      setSelectedMergeTerms([]);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      isMergeSelectMode
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                        : isLight
                        ? 'bg-white border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]'
                        : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC] hover:border-[#4FB7B2]'
                    }`}
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>{isMergeSelectMode ? 'إلغاء وضع الدمج' : 'دمج عدة كلمات'}</span>
                  </button>

                  {isMergeSelectMode && selectedMergeTerms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBreakdownModalQuery(selectedMergeTerms.join(' / '))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#B8935F] hover:bg-[#9E7B4A] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      <span>فحص المدمج ({selectedMergeTerms.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowBreakdownSearchRules(v => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      showBreakdownSearchRules
                        ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                        : isLight
                        ? 'bg-white border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]'
                        : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC] hover:border-[#4FB7B2]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>قواعد الإملاء والرسم</span>
                  </button>

                  {hasSurahBreakdownExclusions && (
                    <button
                      type="button"
                      onClick={() => setExclusionsByGroupId({})}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#1A5C5C]/40 dark:border-[#C5A16A]/40 text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>استعادة الإقصاءات</span>
                    </button>
                  )}
                </div>
              </div>

              {showBreakdownSearchRules && (
                <div className={`pt-2 border-t ${isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'}`}>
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

            <div className={`flex flex-wrap items-center gap-1.5 p-3 rounded-[8px] border ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
            }`}>
              {activeVerseItem.words.map((w, wIdx) => {
                if (w.isDetachedPrefix) {
                  return (
                    <div
                      key={wIdx}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-dashed text-xs font-mono transition-all select-none ${
                        isLight
                          ? 'bg-[#F4F0E4] text-[#7B8885] border-[#C7CEC9]'
                          : 'bg-[#172322] text-[#8D9E9B] border-[#33433F]'
                      }`}
                      title={`سابقة وظيفية مفصولة: «${w.raw}» — تُحتسب ضمن الوحدات التحليلية ولا تدخل ضمن المفردات المعجمية`}
                    >
                      <span className="font-heading font-bold text-sm">{w.raw}</span>
                      <span className="text-[9px] px-1 py-0.2 rounded bg-black/5 dark:bg-white/5">سابقة</span>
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
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-mono transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5C5C] ${
                      isSelectedForMerge
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#4FB7B2] shadow-2xs'
                        : hasExcludedItems
                        ? 'border-dashed border-[#B8935F] bg-[#F7F2E8]/70 dark:bg-[#262118]/70 text-[#8C6B37] dark:text-[#C5A16A]'
                        : w.isTopKeyword
                        ? 'bg-[#F7F2E8] text-[#8C6B37] dark:bg-[#262118] dark:text-[#C5A16A] border-[#C5A16A]/50 font-bold shadow-2xs hover:border-[#B8935F]'
                        : isHighFreq
                        ? 'bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#163331] dark:text-[#4FB7B2] border-[#1A5C5C]/35 font-medium hover:border-[#1A5C5C]'
                        : isEffectiveHapax
                        ? isLight ? 'bg-[#EDE8D8] text-[#53605E] border-[#DED8C9] hover:border-[#1A5C5C]' : 'bg-[#172322] text-[#A8BCB9] border-[#33433F] hover:border-[#4FB7B2]'
                        : isLight ? 'bg-white text-[#0F1419] border-[#DED8C9] shadow-2xs hover:border-[#1A5C5C]' : 'bg-[#172322] text-[#F4F0E7] border-[#33433F] hover:border-[#4FB7B2]'
                    }`}
                    title={
                      isMergeSelectMode
                        ? `تحديد «${effectiveTerm}» للدمج (${effectiveCount} مرة في ${formatSurahName(currentSurahData.name)})`
                        : `انقر لفحص «${effectiveTerm}» وإقصاء خيارات منها — ${effectiveCount}${hasExcludedItems ? ` من أصل ${rawTotalCount}` : ''} مرة في ${formatSurahName(currentSurahData.name)}`
                    }
                  >
                    {isSelectedForMerge && <Check className="w-3 h-3 shrink-0" />}
                    <span className={`font-heading font-bold text-sm ${
                      isSelectedForMerge
                        ? 'text-white'
                        : isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                    }`}>{w.raw}</span>
                    <span className={`text-[10px] px-1 py-0.2 rounded font-mono tabular-nums ${
                      isSelectedForMerge
                        ? 'bg-white/20 text-white'
                        : w.isTopKeyword
                        ? 'bg-[#C5A16A]/20 text-[#8C6B37] dark:text-[#C5A16A]'
                        : isLight ? 'bg-[#DED8C9]/70 text-[#0F1419]' : 'bg-[#101817] text-[#F4F0E7]'
                    }`}>
                      ×{effectiveCount}{hasExcludedItems ? `/${rawTotalCount}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* 6. SURAH HOTSPOTS VS SPARSE REGIONS OVERVIEW */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
        
        {/* Top 5 Hotspots */}
        <div className={`p-3.5 rounded-[8px] border space-y-2.5 transition-colors ${
          isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs' : 'bg-[#172322] border-[#33433F]'
        }`}>
          <div className={`flex items-center justify-between gap-2 border-b pb-2 ${
            isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A]" />
              <span>أعلى 5 آيات في مؤشر {currentMetricDef.label.split('(')[0]}</span>
            </span>
            <span className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>مناطق الذروة المعجمية</span>
          </div>
          <div className="space-y-1.5">
            {analysis.topVerses.map((v, i) => (
              <button
                key={v.verseNumber}
                type="button"
                onClick={() => setSelectedVerseNumber(v.verseNumber)}
                className={`w-full p-2.5 rounded-lg border text-right transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  v.verseNumber === selectedVerseNumber
                    ? isLight
                      ? 'bg-[#F7F2E8] border-[#C5A16A] text-[#574429] font-bold shadow-2xs'
                      : 'bg-[#262118] border-[#8C6B37] text-[#C5A16A] font-bold'
                    : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:bg-[#EDE8D8]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:bg-[#183431]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <span className={`w-5 h-5 mt-1.5 rounded font-bold flex items-center justify-center text-[10px] shrink-0 ${
                    isLight ? 'bg-[#EFE7DA] text-[#8C6B37]' : 'bg-[#332A1D] text-[#C5A16A]'
                  }`}>
                    {i + 1}
                  </span>
                  <span className="font-bold whitespace-nowrap pt-1">آية {v.verseNumber}:</span>
                  <span className={`font-quran text-base leading-[2.4] py-1 min-w-0 flex-1 ${
                    isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                  }`}>« {v.snippet} »</span>
                </div>
                <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                  {v.metricValue} {currentMetricDef.unit}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Top 5 Lowest */}
        <div className={`p-3.5 rounded-[8px] border space-y-2.5 transition-colors ${
          isLight ? 'bg-[#FBF9F2] border-[#DED8C9] shadow-2xs' : 'bg-[#172322] border-[#33433F]'
        }`}>
          <div className={`flex items-center justify-between gap-2 border-b pb-2 ${
            isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <span className="font-bold text-[#1A5C5C] dark:text-[#4FB7B2] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#4FB7B2]" />
              <span>أوجز 5 آيات في مؤشر {currentMetricDef.label.split('(')[0]}</span>
            </span>
            <span className={`text-[10px] ${isLight ? 'text-[#7B8885]' : 'text-[#7D8C87]'}`}>الآيات الأكثر إيجازاً</span>
          </div>
          <div className="space-y-1.5">
            {analysis.bottomVerses.map((v, i) => (
              <button
                key={v.verseNumber}
                type="button"
                onClick={() => setSelectedVerseNumber(v.verseNumber)}
                className={`w-full p-2.5 rounded-lg border text-right transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  v.verseNumber === selectedVerseNumber
                    ? isLight
                      ? 'bg-[#E8F1EF] border-[#1A5C5C] text-[#134747] font-bold shadow-2xs'
                      : 'bg-[#163331] border-[#2B7470] text-[#4FB7B2] font-bold'
                    : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:bg-[#EDE8D8]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:bg-[#183431]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <span className={`w-5 h-5 mt-1.5 rounded font-bold flex items-center justify-center text-[10px] shrink-0 ${
                    isLight ? 'bg-[#DCE9E5] text-[#1A5C5C]' : 'bg-[#122523] text-[#4FB7B2]'
                  }`}>
                    {i + 1}
                  </span>
                  <span className="font-bold whitespace-nowrap pt-1">آية {v.verseNumber}:</span>
                  <span className={`font-quran text-base leading-[2.4] py-1 min-w-0 flex-1 ${
                    isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
                  }`}>« {v.snippet} »</span>
                </div>
                <div className={`font-bold shrink-0 ${
                  isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
                }`}>
                  {v.metricValue} {currentMetricDef.unit}
                </div>
              </button>
            ))}
          </div>
        </div>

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
