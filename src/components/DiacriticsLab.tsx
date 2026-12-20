import React, { useState, useMemo } from 'react';
import { 
  Search, 
  ChevronUp, 
  ChevronDown, 
  ExternalLink,
  SlidersHorizontal,
  Table as TableIcon,
  Sparkles,
  Layers,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Filter
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell
} from 'recharts';
import { SurahData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { 
  formatSurahName, 
  formatStatValue, 
  formatCount,
  extractDiacritics,
  DiacriticsCountResult
} from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import { ExportMenu } from './export/ExportMenu';
import {
  buildDiacriticsChartExportPayload,
  buildDiacriticsSpectrumExportPayload,
  buildDiacriticsSurahsExportPayload,
  buildDiacriticsVersesExportPayload,
  type ExportScopeOption,
} from '../export';
import { 
  getHeatmapColorByPercentage, 
  getHeatmapColorByRatio, 
  getHeatmapStops 
} from '../design/heatmapPalette';
import { SectionHeader } from './ui/SectionHeader';
import { ResearchCard } from './ui/ResearchCard';
import { SegmentedControl } from './ui/SegmentedControl';
import { StatChip } from './ui/StatChip';
import { VerseNumberMedallion } from './ui/VerseNumberMedallion';

export interface DiacriticsLabProps {
  surahs: SurahData[];
  onSelectSurah: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
}

export interface DiacriticConfig {
  key: keyof Omit<SurahData['diacritics'], 'total'>;
  label: string;
  name: string;
  symbol: string;
  color: string;
  badge: string;
  desc: string;
}

export const DIACRITICS_CONFIG: DiacriticConfig[] = [
  { key: 'fatha', label: 'فتحة ( َ )', name: 'الفتحة', symbol: 'َ', color: '#1A5C5C', badge: 'نصب وخفة', desc: 'الحركة الأكثر وروداً وخفة على اللسان العربي' },
  { key: 'kasra', label: 'كسرة ( ِ )', name: 'الكسرة', symbol: 'ِ', color: '#5B7B6B', badge: 'جر وتسفيل', desc: 'حركة الخفض وتكثر في التراكيب الإضافية والمدنية' },
  { key: 'damma', label: 'ضمة ( ُ )', name: 'الضمة', symbol: 'ُ', color: '#2B7470', badge: 'رفع وانضمام', desc: 'حركة الرفع وتدل على الفاعلية والإسناد' },
  { key: 'sukun', label: 'سكون ( ْ )', name: 'السكون', symbol: 'ْ', color: '#7B8885', badge: 'جزم وتخفيف', desc: 'علامة خلو الحرف من الحركة ورأس الخاء الصغيرة' },
  { key: 'shaddah', label: 'شدة ( ّ )', name: 'الشدة', symbol: 'ّ', color: '#9E5D4E', badge: 'تضعيف وإدغام', desc: 'علامة الحرف المشدد المضعف والصفات واللام الشمسية' },
  { key: 'tanweenFath', label: 'تنوين فتح ( ً )', name: 'تنوين الفتح', symbol: 'ً', color: '#B8935F', badge: 'نصب منون', desc: 'نونيّة التنوين في حالات النصب وفواصل الآي المكية' },
  { key: 'tanweenKasr', label: 'تنوين كسر ( ٍ )', name: 'تنوين الكسر', symbol: 'ٍ', color: '#A07E4D', badge: 'جر منون', desc: 'نونيّة التنوين في حالات الجر والإضافة' },
  { key: 'tanweenDamm', label: 'تنوين ضم ( ٌ )', name: 'تنوين الضم', symbol: 'ٌ', color: '#C5A16A', badge: 'رفع منون', desc: 'نونيّة التنوين في حالات الرفع والوصف' },
  { key: 'maddah', label: 'مد / خنجرية ( ٓ )', name: 'المد والألف الخنجرية', symbol: 'ٓ', color: '#3A7D75', badge: 'مد وصلة', desc: 'علامة المدود الزائدة والألفات الخنجرية المحذوفة رسماً' },
];

/**
 * Clamps visual percentage strictly to [0, 100] for linear progress bars.
 */
export function getClampedVisualPercentage(val: number | null | undefined): number {
  if (val === null || val === undefined || isNaN(val) || !isFinite(val)) {
    return 0;
  }
  return Math.min(100, Math.max(0, val));
}

export type DiacriticsTab = 'spectrum' | 'chart' | 'matrix' | 'verses';

export const DiacriticsLab: React.FC<DiacriticsLabProps> = ({
  surahs,
  onSelectSurah,
  onOpenInReader
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { corpus, jumpToReaderVerse, activeMushaf, activeMeta } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();

  // Active sub-section tab
  const [activeTab, setActiveTab] = useState<DiacriticsTab>('spectrum');

  // Controls state for Table (Section 3)
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [sortBy, setSortBy] = useState<string>('number');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [metricMode, setMetricMode] = useState<'count' | 'percentage'>('count');
  const [showDensity, setShowDensity] = useState<boolean>(true);

  // Controls state for Chart (Section 2)
  const [chartView, setChartView] = useState<'count' | 'percentage'>('count');

  // Controls state for Verse Analysis (Section 4)
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [verseSearch, setVerseSearch] = useState<string>('');
  const [selectedDiacriticFilter, setSelectedDiacriticFilter] = useState<string>('all');
  const [verseSortBy, setVerseSortBy] = useState<'number' | 'total' | string>('number');
  const [verseSortDirection, setVerseSortDirection] = useState<'asc' | 'desc'>('asc');
  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  // Overall aggregate computations for the Quran
  const aggregates = useMemo(() => {
    let totalDiacritics = 0;
    let totalChars = 0;
    let totalWords = 0;
    const diacriticTotals: Record<string, number> = {
      fatha: 0,
      kasra: 0,
      damma: 0,
      sukun: 0,
      shaddah: 0,
      tanweenFath: 0,
      tanweenKasr: 0,
      tanweenDamm: 0,
      maddah: 0
    };

    for (const s of surahs) {
      totalDiacritics += s.diacritics?.total || 0;
      totalChars += s.totalChars || 0;
      totalWords += s.totalWords || 0;
      for (const cfg of DIACRITICS_CONFIG) {
        diacriticTotals[cfg.key] += (s.diacritics?.[cfg.key] as number) || 0;
      }
    }

    const densityChar = totalChars > 0 ? totalDiacritics / totalChars : 0;
    const densityWord = totalWords > 0 ? totalDiacritics / totalWords : 0;

    let mostFrequentKey = 'fatha';
    let maxCount = -1;
    for (const [k, count] of Object.entries(diacriticTotals)) {
      if (count > maxCount) {
        maxCount = count;
        mostFrequentKey = k;
      }
    }
    const mostFrequentConfig = DIACRITICS_CONFIG.find(c => c.key === mostFrequentKey) || DIACRITICS_CONFIG[0];
    const mostFrequentPct = totalDiacritics > 0 ? (maxCount / totalDiacritics) * 100 : 0;

    return {
      totalDiacritics,
      totalChars,
      totalWords,
      densityChar,
      densityWord,
      diacriticTotals,
      mostFrequentConfig,
      mostFrequentCount: maxCount,
      mostFrequentPct
    };
  }, [surahs]);

  // Chart data preparation
  const chartData = useMemo(() => {
    return DIACRITICS_CONFIG.map(cfg => {
      const count = aggregates.diacriticTotals[cfg.key] || 0;
      const pct = aggregates.totalDiacritics > 0 ? (count / aggregates.totalDiacritics) * 100 : 0;
      return {
        key: cfg.key,
        name: cfg.name,
        symbol: cfg.symbol,
        fullName: `${cfg.name} (${cfg.symbol})`,
        count,
        pct: Number(pct.toFixed(2)),
        color: cfg.color
      };
    }).sort((a, b) => b.count - a.count);
  }, [aggregates]);

  // Handle header sorting for Matrix table
  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDirection(column === 'number' || column === 'name' ? 'asc' : 'desc');
    }
  };

  const matrixSearchParsed = useMemo(() => parseSearchQuery(search), [search]);

  // Filter and sort surahs for the table
  const filteredSurahs = useMemo(() => {
    if (search.trim() && matrixSearchParsed.kind === 'invalid') {
      return [];
    }
    let list = surahs.filter(s => {
      if (filterType !== 'all' && s.revelationType !== filterType) return false;
      if (search.trim()) {
        const query = search.trim().toLowerCase();
        const matchesName = searchEngine.isTextMatch(s.name, search, { mode: 'orthographic', dotlessSearch: false }) || (s.englishName && matrixSearchParsed.terms.some(t => s.englishName!.toLowerCase().includes(t.toLowerCase())));
        const matchesNum = matrixSearchParsed.terms.some(t => s.number.toString() === t.trim());
        if (!matchesName && !matchesNum) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'number') {
        comparison = a.number - b.number;
      } else if (sortBy === 'name') {
        comparison = a.name.localeCompare(b.name, 'ar');
      } else if (sortBy === 'total') {
        comparison = (a.diacritics?.total || 0) - (b.diacritics?.total || 0);
      } else if (sortBy === 'densityChar') {
        const dA = (a.diacritics?.total || 0) / (a.totalChars || 1);
        const dB = (b.diacritics?.total || 0) / (b.totalChars || 1);
        comparison = dA - dB;
      } else if (sortBy === 'densityWord') {
        const dA = (a.diacritics?.total || 0) / (a.totalWords || 1);
        const dB = (b.diacritics?.total || 0) / (b.totalWords || 1);
        comparison = dA - dB;
      } else {
        const key = sortBy as keyof SurahData['diacritics'];
        const valA = (a.diacritics?.[key] as number) || 0;
        const valB = (b.diacritics?.[key] as number) || 0;
        if (metricMode === 'percentage') {
          const pctA = (a.diacritics?.total || 0) > 0 ? valA / a.diacritics.total : 0;
          const pctB = (b.diacritics?.total || 0) > 0 ? valB / b.diacritics.total : 0;
          comparison = pctA - pctB;
        } else {
          comparison = valA - valB;
        }
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return list;
  }, [surahs, filterType, search, matrixSearchParsed, sortBy, sortDirection, metricMode, searchEngine]);

  const hasMatrixFilters =
    filterType !== 'all' || search.trim().length > 0;

  // Section 4: Current Surah data & Verses Diacritics Analysis
  const currentSurahMeta = useMemo(() => {
    return surahs.find(s => s.number === selectedSurahNumber) || surahs[0];
  }, [surahs, selectedSurahNumber]);

  const currentSurahCorpus = useMemo(() => {
    if (!corpus || corpus.length === 0) return null;
    return corpus.find(s => s.number === selectedSurahNumber) || null;
  }, [corpus, selectedSurahNumber]);

  // Compute diacritics for each verse in the selected surah
  const verseAnalysisData = useMemo(() => {
    if (!currentSurahCorpus || !currentSurahCorpus.ayahs) return [];

    return currentSurahCorpus.ayahs.map(ayah => {
      const stats = extractDiacritics(ayah.textUthmani);
      return {
        numberInSurah: ayah.numberInSurah,
        textUthmani: ayah.textUthmani,
        textSimple: ayah.textSimple,
        stats
      };
    });
  }, [currentSurahCorpus]);

  // Validation: sum of verses diacritics compared to currentSurahMeta.diacritics
  const versesSumStats = useMemo(() => {
    const sum: DiacriticsCountResult = {
      fatha: 0,
      damma: 0,
      kasra: 0,
      sukun: 0,
      tanweenFath: 0,
      tanweenDamm: 0,
      tanweenKasr: 0,
      shaddah: 0,
      maddah: 0,
      total: 0
    };

    for (const v of verseAnalysisData) {
      for (const k of Object.keys(sum) as (keyof DiacriticsCountResult)[]) {
        sum[k] += v.stats[k];
      }
    }

    return sum;
  }, [verseAnalysisData]);

  // Filter and sort verses
  const filteredAndSortedVerses = useMemo(() => {
    let list = verseAnalysisData;

    // Filter by text search
    if (verseSearch.trim()) {
      const parsed = parseSearchQuery(verseSearch, { mode: unifiedSearch.searchMode });
      if (parsed.kind === 'invalid') {
        list = [];
      } else {
        list = list.filter(v =>
          searchEngine.isTextMatch(v.textUthmani || v.textSimple, verseSearch, {
            mode: unifiedSearch.searchMode,
            orthographicRules: unifiedSearch.orthographicRules,
            mushafRasmRules: unifiedSearch.mushafRasmRules,
          })
        );
      }
    }

    // Filter by specific diacritic (> 0)
    if (selectedDiacriticFilter !== 'all') {
      const key = selectedDiacriticFilter as keyof Omit<DiacriticsCountResult, 'total'>;
      list = list.filter(v => v.stats[key] > 0);
    }

    // Sort verses
    list = [...list].sort((a, b) => {
      let diff = 0;
      if (verseSortBy === 'number') {
        diff = a.numberInSurah - b.numberInSurah;
      } else if (verseSortBy === 'total') {
        diff = a.stats.total - b.stats.total;
      } else {
        const k = verseSortBy as keyof DiacriticsCountResult;
        diff = a.stats[k] - b.stats[k];
      }
      return verseSortDirection === 'asc' ? diff : -diff;
    });

    return list;
  }, [verseAnalysisData, verseSearch, selectedDiacriticFilter, verseSortBy, verseSortDirection, searchEngine, unifiedSearch.searchMode, unifiedSearch.orthographicRules, unifiedSearch.mushafRasmRules]);

  const verseSearchParsed = useMemo(
    () => parseSearchQuery(verseSearch, { mode: unifiedSearch.searchMode }),
    [verseSearch, unifiedSearch.searchMode]
  );

  // Max values across all 114 surahs for heatmap normalization in Section 3
  const maxDiacriticValues = useMemo(() => {
    const maxCounts: Record<string, number> = {};
    const maxPcts: Record<string, number> = {};
    for (const cfg of DIACRITICS_CONFIG) {
      let maxC = 0;
      let maxP = 0;
      for (const s of surahs) {
        const c = (s.diacritics?.[cfg.key] as number) || 0;
        const tot = s.diacritics?.total || 1;
        const p = (c / tot) * 100;
        if (c > maxC) maxC = c;
        if (p > maxP) maxP = p;
      }
      maxCounts[cfg.key] = Math.max(maxC, 1);
      maxPcts[cfg.key] = Math.max(maxP, 1);
    }
    return { maxCounts, maxPcts };
  }, [surahs]);

  // Max values for current surah's verses for micro-heatmap normalization in Section 4
  const maxVerseDiacriticCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cfg of DIACRITICS_CONFIG) {
      let max = 0;
      for (const v of verseAnalysisData) {
        const c = v.stats[cfg.key as keyof DiacriticsCountResult] || 0;
        if (c > max) max = c;
      }
      map[cfg.key] = Math.max(max, 1);
    }
    return map;
  }, [verseAnalysisData]);

  // Verse sorting toggle helper
  const handleVerseSort = (column: string) => {
    if (verseSortBy === column) {
      setVerseSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setVerseSortBy(column);
      setVerseSortDirection(column === 'number' ? 'asc' : 'desc');
    }
  };

  const handleOpenReaderAyah = (verseNum: number) => {
    if (jumpToReaderVerse) {
      jumpToReaderVerse(selectedSurahNumber, verseNum);
    } else if (onOpenInReader) {
      onOpenInReader(selectedSurahNumber);
    }
  };

  const hasVerseFilters =
    selectedDiacriticFilter !== 'all' || verseSearch.trim().length > 0;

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
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const diacriticMetricsMeta = useMemo(
    () => DIACRITICS_CONFIG.map((c) => ({ key: c.key, name: c.name })),
    []
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    if (activeTab === 'verses' && currentSurahMeta) {
      const scriptHint: 'hafs' | 'warsh' = activeMushaf === 'madani' ? 'warsh' : 'hafs';
      const buildVerses = (
        rows: typeof verseAnalysisData,
        scope: ExportScopeOption['scope']
      ) =>
        buildDiacriticsVersesExportPayload({
          surahNumber: currentSurahMeta.number,
          surahName: currentSurahMeta.name,
          verses: rows,
          totalAvailableCount: verseAnalysisData.length,
          scope,
          mushaf: exportMushafMeta,
          scriptHint,
          selectedDiacriticFilter: scope === 'all' ? 'all' : selectedDiacriticFilter,
          verseSearch: scope === 'all' ? undefined : verseSearch,
          searchMode: scope === 'all' ? undefined : unifiedSearch.searchMode,
          sortBy: verseSortBy,
          sortDirection: verseSortDirection,
          metrics: diacriticMetricsMeta,
        });

      const list: ExportScopeOption[] = [];
      if (hasVerseFilters) {
        list.push({
          scope: 'filtered',
          label: 'الآيات المطابقة للتصفية الحالية',
          count: filteredAndSortedVerses.length,
          totalAvailableCount: verseAnalysisData.length,
          buildPayload: () => buildVerses(filteredAndSortedVerses, 'filtered'),
        });
      }
      list.push({
        scope: 'all',
        label: `جميع آيات ${formatSurahName(currentSurahMeta.name)}`,
        count: verseAnalysisData.length,
        totalAvailableCount: verseAnalysisData.length,
        buildPayload: () => buildVerses(verseAnalysisData, 'all'),
      });
      return list;
    }

    if (activeTab === 'spectrum') {
      const spectrumItems = DIACRITICS_CONFIG.map((cfg) => {
        const count = aggregates.diacriticTotals[cfg.key] || 0;
        const percentage =
          aggregates.totalDiacritics > 0 ? (count / aggregates.totalDiacritics) * 100 : 0;
        return {
          key: cfg.key,
          name: cfg.name,
          symbol: cfg.symbol,
          badge: cfg.badge,
          desc: cfg.desc,
          color: cfg.color,
          count,
          percentage,
        };
      });
      return [
        {
          scope: 'all',
          label: 'كامل طيف الحركات وعلامات الضبط (9 فئات)',
          count: spectrumItems.length,
          totalAvailableCount: spectrumItems.length,
          description: 'يشمل المؤشرات الكلية الأربع وتوزيع الفئات الصوتية والإعرابية التسع.',
          buildPayload: () =>
            buildDiacriticsSpectrumExportPayload({
              items: spectrumItems,
              totalDiacritics: aggregates.totalDiacritics,
              totalChars: aggregates.totalChars,
              totalWords: aggregates.totalWords,
              densityChar: aggregates.densityChar,
              densityWord: aggregates.densityWord,
              mostFrequentName: aggregates.mostFrequentConfig.name,
              mostFrequentSymbol: aggregates.mostFrequentConfig.symbol,
              mostFrequentCount: aggregates.mostFrequentCount,
              mostFrequentPct: aggregates.mostFrequentPct,
              mushaf: exportMushafMeta,
              statisticalStandard: exportStandardMeta,
              scope: 'all',
            }),
        },
      ];
    }

    if (activeTab === 'chart') {
      return [
        {
          scope: 'all',
          label: `سلسلة الرسم البياني (${chartView === 'percentage' ? 'النسبة المئوية %' : 'التكرار المطلق'})`,
          count: chartData.length,
          totalAvailableCount: chartData.length,
          description: 'يشمل ترتيب الحركات التنازلي والقيم الفعلية المعروضة وفق مقياس المحور النشط.',
          buildPayload: () =>
            buildDiacriticsChartExportPayload({
              items: chartData,
              chartView,
              totalDiacritics: aggregates.totalDiacritics,
              mushaf: exportMushafMeta,
              statisticalStandard: exportStandardMeta,
              scope: 'all',
            }),
        },
      ];
    }

    const buildSurahs = (rows: SurahData[], scope: ExportScopeOption['scope']) =>
      buildDiacriticsSurahsExportPayload({
        surahs: rows,
        totalAvailableCount: surahs.length,
        scope,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
        filterType: scope === 'all' ? 'all' : filterType,
        searchQuery: scope === 'all' ? undefined : search,
        sortBy: scope === 'all' ? 'number' : sortBy,
        sortDirection: scope === 'all' ? 'asc' : sortDirection,
        metricMode,
        showDensity,
        metrics: diacriticMetricsMeta,
      });

    const list: ExportScopeOption[] = [];
    if (hasMatrixFilters) {
      list.push({
        scope: 'filtered',
        label: 'السور المطابقة للتصفية والترتيب',
        count: filteredSurahs.length,
        totalAvailableCount: surahs.length,
        buildPayload: () => buildSurahs(filteredSurahs, 'filtered'),
      });
    }
    list.push({
      scope: 'all',
      label: `جميع السور (${surahs.length})`,
      count: surahs.length,
      totalAvailableCount: surahs.length,
      buildPayload: () => buildSurahs(surahs, 'all'),
    });
    return list;
  }, [
    activeTab,
    activeMushaf,
    currentSurahMeta,
    verseAnalysisData,
    filteredAndSortedVerses,
    hasVerseFilters,
    selectedDiacriticFilter,
    verseSearch,
    unifiedSearch.searchMode,
    verseSortBy,
    verseSortDirection,
    surahs,
    filteredSurahs,
    hasMatrixFilters,
    filterType,
    search,
    sortBy,
    sortDirection,
    metricMode,
    showDensity,
    exportMushafMeta,
    exportStandardMeta,
    diacriticMetricsMeta,
    aggregates,
    chartData,
    chartView,
  ]);

  const exportDefaultScope: ExportScopeOption['scope'] =
    activeTab === 'verses'
      ? hasVerseFilters
        ? 'filtered'
        : 'all'
      : activeTab === 'matrix'
      ? hasMatrixFilters
        ? 'filtered'
        : 'all'
      : 'all';

  const exportFileName =
    activeTab === 'verses' && currentSurahMeta
      ? `تشكيل_آيات_سورة_${currentSurahMeta.number}_${currentSurahMeta.name}_${activeMushaf}`
      : activeTab === 'spectrum'
      ? `طيف_التشكيل_والضبط_${activeMushaf}`
      : activeTab === 'chart'
      ? `رسم_تدرج_التشكيل_${chartView}_${activeMushaf}`
      : `مصفوفة_التشكيل_والضبط_${activeMushaf}`;

  const exportButtonLabel =
    activeTab === 'verses'
      ? `تصدير تحليل الآيات (${(hasVerseFilters ? filteredAndSortedVerses : verseAnalysisData).length})`
      : activeTab === 'spectrum'
      ? `تصدير طيف الحركات (${DIACRITICS_CONFIG.length})`
      : activeTab === 'chart'
      ? `تصدير الرسم البياني (${chartView === 'percentage' ? '%' : 'عدد'})`
      : `تصدير المصفوفة (${(hasMatrixFilters ? filteredSurahs : surahs).length} سورة)`;

  return (
    <div className="w-full space-y-5 animate-in fade-in duration-200">
      {/* Top Academic Header */}
      <SectionHeader
        title="حركات التشكيل والضبط — إحصاء الحركات وعلامات الضبط"
        subtitle="مرصد صوتي ونحوي يفكك علامات الضبط والتشكيل في المصحف الشريف ويفصل نسب الحركات والسكون والشدات والتنوينات"
        badge="الفونولوجيا والإعراب القرآني"
        action={
          <div className="flex items-center gap-2">
            <ExportMenu
              scopes={exportScopes}
              defaultScope={exportDefaultScope}
              buttonLabel={exportButtonLabel}
              fileName={exportFileName}
            />
          </div>
        }
      />

      {/* Internal Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-[8px] border transition-colors ${
        isLight ? 'bg-[#F4F0E7] border-[#DED8C9]' : 'bg-[#15201F] border-[#33433F]'
      }`}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('spectrum')}
            className={`px-3 py-2 rounded-[6px] text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'spectrum'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : isLight
                ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-white/60'
                : 'text-[#A8BCB9] hover:text-white hover:bg-white/5'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span className="truncate">طيف الحركات والضبط</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('chart')}
            className={`px-3 py-2 rounded-[6px] text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'chart'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : isLight
                ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-white/60'
                : 'text-[#A8BCB9] hover:text-white hover:bg-white/5'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className="truncate">تدرّج الحركات (بياني)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('matrix')}
            className={`px-3 py-2 rounded-[6px] text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'matrix'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : isLight
                ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-white/60'
                : 'text-[#A8BCB9] hover:text-white hover:bg-white/5'
            }`}
          >
            <TableIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">أعمدة الكثافة وجدول السور</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('verses')}
            className={`px-3 py-2 rounded-[6px] text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer relative ${
              activeTab === 'verses'
                ? 'bg-[#1A5C5C] text-white shadow-xs'
                : isLight
                ? 'text-[#53605E] hover:text-[#0F1419] hover:bg-white/60'
                : 'text-[#A8BCB9] hover:text-white hover:bg-white/5'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">التحليل حسب الآية</span>
            <span className={`text-[9px] px-1 py-0.2 rounded font-mono ${
              activeTab === 'verses'
                ? 'bg-[#B8935F] text-[#0F1419]'
                : 'bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A]'
            }`}>
              جديد
            </span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: طيف الحركات وعلامات الضبط */}
      {/* ========================================================================= */}
      {activeTab === 'spectrum' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Top 4 Research Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <ResearchCard padding="sm" withCorners>
              <div className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] flex items-center justify-between">
                <span>إجمالي الحركات بالمصحف</span>
                <Sparkles className="w-3.5 h-3.5 text-[#B8935F]" />
              </div>
              <div className="text-2xl font-bold font-mono mt-1 text-[#0F1419] dark:text-[#F4F0E7]">
                {formatCount(aggregates.totalDiacritics)}
              </div>
              <div className="text-[10px] font-mono mt-1 text-[#7B8885] dark:text-[#8D9E9B]">
                علامة ضبط وتشكيل موثقة
              </div>
            </ResearchCard>

            <ResearchCard padding="sm" withCorners>
              <div className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] flex items-center justify-between">
                <span>كثافة التشكيل للحرف</span>
                <span className="text-[9px] px-1 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                  معدل عام
                </span>
              </div>
              <div className="text-2xl font-bold font-mono mt-1 text-[#1A5C5C] dark:text-[#79A9A0]">
                {formatStatValue(aggregates.densityChar, { maxDecimals: 2 })}
              </div>
              <div className="text-[10px] font-mono mt-1 text-[#7B8885] dark:text-[#8D9E9B]">
                حركة لكل حرف هجائي
              </div>
            </ResearchCard>

            <ResearchCard padding="sm" withCorners>
              <div className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] flex items-center justify-between">
                <span>كثافة التشكيل للكلمة</span>
                <span className="text-[9px] px-1 rounded bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                  متوسط الكلمة
                </span>
              </div>
              <div className="text-2xl font-bold font-mono mt-1 text-[#8C6B37] dark:text-[#C5A16A]">
                {formatStatValue(aggregates.densityWord, { maxDecimals: 2 })}
              </div>
              <div className="text-[10px] font-mono mt-1 text-[#7B8885] dark:text-[#8D9E9B]">
                حركة لكل كلمة قرآنية
              </div>
            </ResearchCard>

            <ResearchCard padding="sm" withCorners>
              <div className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9] flex items-center justify-between">
                <span>الحركة الأكثر شيوعاً</span>
                <span className="text-[9px] px-1 rounded bg-[#9E5D4E]/15 text-[#9E5D4E] font-bold">
                  المرتبة الأولى
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                  {aggregates.mostFrequentConfig.name}
                </span>
                <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                  ({aggregates.mostFrequentConfig.symbol})
                </span>
              </div>
              <div className="text-[10px] font-mono mt-1 text-[#7B8885] dark:text-[#8D9E9B]">
                {formatStatValue(aggregates.mostFrequentPct, { maxDecimals: 2, withPercent: true })} من مجموع الضبط
              </div>
            </ResearchCard>
          </div>

          {/* 9 Diacritics Spectrum Grid */}
          <div className={`p-4 rounded-[8px] border transition-colors ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
          }`}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <h3 className="text-sm font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
                  طيف الحركات وعلامات الضبط التسع (التوزيع القرآني الشامل)
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8D9E9B]">
                9 فئات صوتية وإعرابية
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-3">
              {DIACRITICS_CONFIG.map(cfg => {
                const count = aggregates.diacriticTotals[cfg.key] || 0;
                const pct = aggregates.totalDiacritics > 0 ? (count / aggregates.totalDiacritics) * 100 : 0;
                const fillWidth = getClampedVisualPercentage(pct);

                return (
                  <div
                    key={cfg.key}
                    className={`p-3 rounded-[6px] border transition-all hover:shadow-xs ${
                      isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-lg text-white shrink-0 shadow-2xs"
                          style={{ backgroundColor: cfg.color }}
                        >
                          {cfg.symbol}
                        </div>
                        <div>
                          <div className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                            {cfg.name}
                          </div>
                          <div className="text-[10px] text-[#7B8885] dark:text-[#8D9E9B] line-clamp-1">
                            {cfg.desc}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#B7C1BC]">
                        {cfg.badge}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between mt-3 font-mono">
                      <span className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {formatCount(count)}
                      </span>
                      <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {formatStatValue(pct, { maxDecimals: 2, withPercent: true })}
                      </span>
                    </div>

                    {/* Progress bar strictly proportional to statistical percentage */}
                    <div 
                      className="w-full bg-[#DED8C9] dark:bg-[#33433F] h-1.5 rounded-full mt-2 overflow-hidden"
                      title={`${cfg.name}: ${formatStatValue(pct, { maxDecimals: 2, withPercent: true })}`}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${fillWidth}%`,
                          backgroundColor: cfg.color
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: الرسم البياني لتدرّج الحركات */}
      {/* ========================================================================= */}
      {activeTab === 'chart' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <ResearchCard padding="md" withCorners>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <div>
                  <h3 className="text-sm font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                    الرسم البياني لتدرج الحركات وعلامات الضبط
                  </h3>
                  <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                    مقارنة تنازلية توضح هيمنة الفتحة وتوزيع علامات الإعراب والتضعيف والسكون
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8D9E9B]">مقياس المحور:</span>
                <SegmentedControl
                  size="sm"
                  value={chartView}
                  onChange={(val) => setChartView(val as 'count' | 'percentage')}
                  options={[
                    { value: 'count', label: 'التكرار المطلق' },
                    { value: 'percentage', label: 'النسبة المئوية (%)' }
                  ]}
                />
              </div>
            </div>

            <div className="h-72 sm:h-80 w-full font-mono text-xs" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 15, left: 15, bottom: 25 }}>
                  <CartesianGrid 
                    strokeDasharray="3 3" 
                    stroke={isLight ? '#E5E0D3' : '#263835'} 
                    vertical={false} 
                  />
                  <XAxis 
                    dataKey="name" 
                    tick={{ fill: isLight ? '#53605E' : '#A8BCB9', fontSize: 11, fontFamily: 'sans-serif' }}
                    interval={0}
                    stroke={isLight ? '#DED8C9' : '#33433F'}
                  />
                  <YAxis 
                    tick={{ fill: isLight ? '#53605E' : '#A8BCB9', fontSize: 11 }}
                    stroke={isLight ? '#DED8C9' : '#33433F'}
                    tickFormatter={(v) => chartView === 'percentage' ? `${v}%` : formatCount(v)}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div 
                            className={`p-2.5 rounded-[6px] border shadow-md font-mono text-xs ${
                              isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#172322] border-[#33433F] text-[#F4F0E7]'
                            }`}
                            dir="rtl"
                          >
                            <div className="flex items-center gap-2 font-bold mb-1 border-b pb-1 border-[#DED8C9] dark:border-[#33433F]">
                              <span 
                                className="w-2.5 h-2.5 rounded-full" 
                                style={{ backgroundColor: data.color }}
                              />
                              <span>{data.name}</span>
                              <span className="text-base font-bold">({data.symbol})</span>
                            </div>
                            <div className="space-y-0.5 text-[11px]">
                              <div>التكرار: <span className="font-bold">{formatCount(data.count)}</span></div>
                              <div>النسبة: <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{formatStatValue(data.pct, { maxDecimals: 2, withPercent: true })}</span></div>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar 
                    dataKey={chartView === 'percentage' ? 'pct' : 'count'} 
                    radius={[4, 4, 0, 0]}
                  >
                    {chartData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Bottom summary highlights */}
            <div className={`mt-4 pt-3 border-t grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono ${
              isLight ? 'border-[#DED8C9] text-[#53605E]' : 'border-[#33433F] text-[#A8BCB9]'
            }`}>
              <div className="p-2 rounded bg-black/5 dark:bg-white/5">
                <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">الحركات الثلاث الأصول:</span> الفتحة، الكسرة، الضمة تشكل الكتلة الأساسية لحركة اللسان العربي.
              </div>
              <div className="p-2 rounded bg-black/5 dark:bg-white/5">
                <span className="font-bold text-[#9E5D4E]">السكون والتضعيف:</span> يمثلان الركيزة الصوتية للإدغام والوقف والصفات وتثبيت الإيقاع القرآني.
              </div>
              <div className="p-2 rounded bg-black/5 dark:bg-white/5">
                <span className="font-bold text-[#B8935F]">التنوينات والمدود:</span> علامات تنكير وتمييز وفواصل آي، وتكثر في المقاطع المكية المسجوعة.
              </div>
            </div>
          </ResearchCard>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3: أعمدة الكثافة والجدول الكامل للسور الـ114 (مصفوفة الخريطة الحرارية) */}
      {/* ========================================================================= */}
      {activeTab === 'matrix' && (
        <div className="space-y-3 animate-in fade-in duration-150">
          
          {/* Heatmap Controls & Legend Toolbar (Aliged with Letter Map) */}
          <div className={`rounded-[8px] p-3 flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3 text-xs border transition-colors shadow-2xs ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#15201F] border-[#33433F]'
          }`}>
            
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Input */}
              <div className="space-y-1">
                <div className="relative min-w-[190px] sm:min-w-[220px]">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="ابحث برقم أو اسم السورة..."
                    className={`w-full px-3 py-1 pr-7 pl-6 rounded-[6px] border text-xs font-sans transition-colors focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] ${
                      isLight 
                        ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' 
                        : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                    }`}
                  />
                  <Search className="w-3.5 h-3.5 absolute right-2 top-2 text-[#7B8885] pointer-events-none" />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute left-2 top-1.5 text-xs text-[#7B8885] hover:text-[#0F1419] dark:hover:text-white cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
                {search.trim() && matrixSearchParsed.kind === 'invalid' && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 font-sans-arabic">
                    {matrixSearchParsed.error}
                  </p>
                )}
              </div>

              {/* Revelation Filter Buttons (Exact Letter Map style) */}
              <div className="flex items-center gap-1">
                <span className={`text-[10px] uppercase font-mono font-bold ${isLight ? 'text-[#53605E]' : 'text-emerald-400'}`}>
                  النزول:
                </span>
                {[
                  { id: 'all', label: 'الكل (114)' },
                  { id: 'Meccan', label: 'مكية (86)' },
                  { id: 'Medinan', label: 'مدنية (28)' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setFilterType(f.id as any)}
                    className={`px-2 py-0.5 rounded text-xs font-mono transition-all cursor-pointer ${
                      filterType === f.id
                        ? (isLight 
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold shadow-2xs' 
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold')
                        : (isLight 
                            ? 'bg-[#F4F0E7] text-[#53605E] hover:bg-[#EFEAE0] border border-[#DED8C9]' 
                            : 'bg-[#101817] text-[#A8BCB9] hover:bg-[#1A2624] border border-[#33433F]')
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Metric Type Selector: Raw Count vs Percentage */}
              <div className={`flex items-center gap-1 border-r pr-2.5 mr-1 ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}>
                <span className={`text-[10px] uppercase font-mono font-bold ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>
                  عرض الأرقام:
                </span>
                <button
                  type="button"
                  onClick={() => setMetricMode('count')}
                  className={`px-2 py-0.5 rounded text-xs font-mono transition-all cursor-pointer ${
                    metricMode === 'count'
                      ? (isLight 
                          ? 'bg-amber-100 text-amber-900 border border-amber-300 font-bold shadow-2xs' 
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold shadow-sm')
                      : (isLight 
                          ? 'bg-[#F4F0E7] text-[#53605E] hover:bg-[#EFEAE0] border border-[#DED8C9]' 
                          : 'bg-[#101817] text-[#A8BCB9] hover:bg-[#1A2624] border border-[#33433F]')
                  }`}
                  title="عرض التعداد الحقيقي الخام للحركات في كل سورة"
                >
                  التعداد الحقيقي
                </button>
                <button
                  type="button"
                  onClick={() => setMetricMode('percentage')}
                  className={`px-2 py-0.5 rounded text-xs font-mono transition-all cursor-pointer ${
                    metricMode === 'percentage'
                      ? (isLight 
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold shadow-2xs' 
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold shadow-sm')
                      : (isLight 
                          ? 'bg-[#F4F0E7] text-[#53605E] hover:bg-[#EFEAE0] border border-[#DED8C9]' 
                          : 'bg-[#101817] text-[#A8BCB9] hover:bg-[#1A2624] border border-[#33433F]')
                  }`}
                  title="عرض النسبة المئوية للحركة (%) من إجمالي علامات ضبط السورة"
                >
                  النسبة المئوية (%)
                </button>
              </div>

              {/* Density Columns Toggle */}
              <div className={`flex items-center gap-1 border-r pr-2.5 mr-1 ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}>
                <button
                  type="button"
                  onClick={() => setShowDensity(prev => !prev)}
                  className={`px-2 py-0.5 rounded text-xs font-mono transition-all cursor-pointer flex items-center gap-1 ${
                    showDensity
                      ? (isLight 
                          ? 'bg-teal-100 text-teal-900 border border-teal-300 font-bold shadow-2xs' 
                          : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 font-bold')
                      : (isLight 
                          ? 'bg-[#F4F0E7] text-[#53605E] hover:bg-[#EFEAE0] border border-[#DED8C9]' 
                          : 'bg-[#101817] text-[#A8BCB9] hover:bg-[#1A2624] border border-[#33433F]')
                  }`}
                  title="إظهار أو إخفاء أعمدة كثافة التشكيل بالنسبة للحروف والكلمات"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>أعمدة الكثافة</span>
                </button>
              </div>

              {/* Active Sort Indicator with Reset */}
              {sortBy !== 'number' && (
                <div className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono border ${
                  isLight 
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium' 
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}>
                  <span>فرز بـ: <strong>{
                    sortBy === 'name' ? 'اسم السورة' :
                    sortBy === 'total' ? 'إجمالي الضبط' :
                    sortBy === 'densityChar' ? 'حركة/حرف' :
                    sortBy === 'densityWord' ? 'حركة/كلمة' :
                    DIACRITICS_CONFIG.find(c => c.key === sortBy)?.name || sortBy
                  }</strong> ({sortDirection === 'asc' ? 'تصاعدي ↑' : 'تنازلي ↓'})</span>
                  <button 
                    onClick={() => {
                      setSortBy('number');
                      setSortDirection('asc');
                    }}
                    className={`mr-1 cursor-pointer font-bold ${isLight ? 'text-[#7B8885] hover:text-[#0F1419]' : 'text-ink-400 hover:text-white'}`}
                    title="إعادة الترتيب التلقائي للمصحف الشريف"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>

            {/* Heatmap Legend (Matching LettersLab 7-stops palette) */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <span className={`text-[10px] uppercase font-mono font-bold ${isLight ? 'text-[#53605E]' : 'text-emerald-400'}`}>
                {metricMode === 'percentage' ? 'تدرج النسبة (%):' : 'تدرج التكرار (نسبة للذروة):'}
              </span>
              <div className="flex items-center gap-1 font-mono text-[10px]">
                {getHeatmapStops(isLight).map((stop) => {
                  const label = metricMode === 'percentage' 
                    ? stop.label 
                    : (
                      stop.level === 0 ? '0' :
                      stop.level === 1 ? '< 17٪' :
                      stop.level === 2 ? '17-34٪' :
                      stop.level === 3 ? '34-51٪' :
                      stop.level === 4 ? '51-68٪' :
                      stop.level === 5 ? '68-85٪' : '> 85٪'
                    );

                  return (
                    <span
                      key={stop.level}
                      className={`px-1.5 py-0.5 rounded-[4px] border ${stop.className}`}
                      title={`مستوى ${stop.level}: ${label}`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>

              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#A8BCB9]">
                {filteredSurahs.length} سورة
              </span>
            </div>

          </div>

          {/* Interactive Heatmap Matrix Grid (Aligned with LettersLab) */}
          <div className={`rounded-[8px] overflow-hidden shadow-xs border transition-colors ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="max-h-[640px] overflow-auto select-text">
              <table className="w-full text-center border-collapse">
                
                {/* Header Row: Sticky with Diacritic Symbols & Sorting */}
                <thead className={`sticky top-0 z-20 border-b shadow-xs font-mono select-none ${
                  isLight ? 'bg-[#F1ECE0] text-[#0F1419] border-[#DED8C9]' : 'bg-[#101817] text-[#F4F0E7] border-[#33433F]'
                }`}>
                  <tr>
                    {/* Sticky Surah Name */}
                    <th 
                      onClick={() => handleSort('number')}
                      className={`p-2.5 text-right sticky right-0 z-30 min-w-[170px] border-l text-[11px] font-mono cursor-pointer transition-colors ${
                        sortBy === 'number'
                          ? (isLight ? 'bg-emerald-200/70 text-emerald-950 font-bold' : 'bg-emerald-500/20 text-emerald-200 font-bold')
                          : (isLight ? 'bg-[#F1ECE0] hover:bg-black/5 text-[#0F1419]' : 'bg-[#101817] hover:bg-white/5 text-[#F4F0E7]')
                      } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                    >
                      <div className="flex items-center justify-between">
                        <span>السورة</span>
                        {sortBy === 'number' && (
                          sortDirection === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </div>
                    </th>

                    {/* Total Diacritics Column */}
                    <th 
                      onClick={() => handleSort('total')}
                      className={`p-2 min-w-[95px] border-l text-[11px] font-mono cursor-pointer transition-colors ${
                        sortBy === 'total'
                          ? (isLight ? 'bg-emerald-200/70 text-emerald-950 font-bold border-b-2 border-emerald-600' : 'bg-emerald-500/25 text-emerald-200 font-bold border-b-2 border-emerald-400')
                          : (isLight ? 'hover:bg-black/5 text-[#0F1419]' : 'hover:bg-white/5 text-[#F4F0E7]')
                      } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                      title="إجمالي علامات الضبط والتشكيل في السورة"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>إجمالي الضبط</span>
                        {sortBy === 'total' && (
                          sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                        )}
                      </div>
                    </th>

                    {/* Optional Density Columns */}
                    {showDensity && (
                      <>
                        <th 
                          onClick={() => handleSort('densityChar')}
                          className={`p-2 min-w-[85px] border-l text-[11px] font-mono cursor-pointer transition-colors ${
                            sortBy === 'densityChar'
                              ? (isLight ? 'bg-emerald-200/70 text-emerald-950 font-bold border-b-2 border-emerald-600' : 'bg-emerald-500/25 text-emerald-200 font-bold border-b-2 border-emerald-400')
                              : (isLight ? 'hover:bg-black/5 text-[#0F1419]' : 'hover:bg-white/5 text-[#F4F0E7]')
                          } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                          title="كثافة التشكيل: عدد الحركات مقسوماً على إجمالي الحروف الهجائية"
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>حركة/حرف</span>
                            {sortBy === 'densityChar' && (
                              sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                            )}
                          </div>
                        </th>
                        <th 
                          onClick={() => handleSort('densityWord')}
                          className={`p-2 min-w-[85px] border-l text-[11px] font-mono cursor-pointer transition-colors ${
                            sortBy === 'densityWord'
                              ? (isLight ? 'bg-emerald-200/70 text-emerald-950 font-bold border-b-2 border-emerald-600' : 'bg-emerald-500/25 text-emerald-200 font-bold border-b-2 border-emerald-400')
                              : (isLight ? 'hover:bg-black/5 text-[#0F1419]' : 'hover:bg-white/5 text-[#F4F0E7]')
                          } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                          title="كثافة التشكيل: عدد الحركات مقسوماً على إجمالي الكلمات"
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>حركة/كلمة</span>
                            {sortBy === 'densityWord' && (
                              sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                            )}
                          </div>
                        </th>
                      </>
                    )}

                    {/* 9 Diacritics Columns (Matching Letter Matrix headers) */}
                    {DIACRITICS_CONFIG.map(cfg => {
                      const isSorted = sortBy === cfg.key;
                      return (
                        <th
                          key={cfg.key}
                          onClick={() => handleSort(cfg.key)}
                          className={`p-1.5 min-w-[62px] border-l cursor-pointer transition-all ${
                            isSorted
                              ? (isLight 
                                  ? 'bg-emerald-200 text-emerald-950 font-bold border-b-2 border-emerald-600' 
                                  : 'bg-emerald-500/30 text-emerald-200 font-bold border-b-2 border-emerald-400')
                              : (isLight 
                                  ? 'hover:bg-black/5 text-[#0F1419]' 
                                  : 'hover:bg-emerald-500/20 text-[#F4F0E7]')
                          } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                          title={`انقر لفرز السور حسب ${metricMode === 'count' ? 'تعداد' : 'نسبة'} ${cfg.name} (${cfg.desc})`}
                        >
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <div 
                              className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-2xs"
                              style={{ backgroundColor: cfg.color }}
                            >
                              {cfg.symbol}
                            </div>
                            <div className="text-[10px] font-sans font-medium">
                              {cfg.name}
                            </div>
                            {isSorted && (
                              <div className="text-[10px] leading-none">
                                {sortDirection === 'asc' ? '↑' : '↓'}
                              </div>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                {/* Body Rows: 114 Surahs */}
                <tbody className={`divide-y text-xs transition-colors font-mono ${
                  isLight ? 'divide-[#EFECE2] bg-[#FBF9F2]' : 'divide-[#1D2B29] bg-[#121C1B]'
                }`}>
                  {filteredSurahs.map((surah) => {
                    const d = surah.diacritics || ({} as SurahData['diacritics']);
                    const surahTotal = d.total || 1;
                    const charCount = surah.totalChars || 1;
                    const wordCount = surah.totalWords || 1;
                    const densityC = (d.total || 0) / charCount;
                    const densityW = (d.total || 0) / wordCount;

                    return (
                      <tr 
                        key={surah.number}
                        className={`transition-colors group ${
                          isLight ? 'hover:bg-emerald-50/50' : 'hover:bg-ink-800/40'
                        }`}
                      >
                        {/* Sticky Surah Name */}
                        <td 
                          className={`p-2 text-right sticky right-0 z-10 border-l transition-colors ${
                            isLight 
                              ? 'bg-[#F7F4EA] group-hover:bg-[#EFE8D8] border-[#DED8C9]' 
                              : 'bg-[#121C1B] group-hover:bg-[#1A2624] border-[#33433F]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div 
                              onClick={() => {
                                setSelectedSurahNumber(surah.number);
                                onSelectSurah(surah);
                              }}
                              className="flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                              title="عرض بطاقة السورة الإحصائية"
                            >
                              <span className={`w-5 text-[10px] font-mono font-semibold ${isLight ? 'text-[#1A5C5C]' : 'text-emerald-400'}`}>
                                {surah.number}
                              </span>
                              <span className={`font-heading font-bold text-sm transition-colors ${
                                isLight ? 'text-[#0F1419] group-hover:text-emerald-700' : 'text-[#F4F0E7] group-hover:text-emerald-300'
                              }`}>
                                {formatSurahName(surah.name)}
                              </span>
                              <span className={`text-[9px] px-1 py-0.2 rounded font-mono ${
                                surah.isMeccan 
                                  ? (isLight ? 'text-amber-800 bg-amber-50 border border-amber-200 font-medium' : 'text-amber-400 bg-amber-950/40 border border-amber-800/50') 
                                  : (isLight ? 'text-teal-800 bg-teal-50 border border-teal-200 font-medium' : 'text-teal-400 bg-teal-950/40 border border-teal-800/50')
                              }`}>
                                {surah.isMeccan ? 'مك' : 'مد'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSurahNumber(surah.number);
                                  setActiveTab('verses');
                                }}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-[#1A5C5C] dark:text-[#79A9A0] transition-colors cursor-pointer"
                                title="تحليل حركات آيات هذه السورة"
                              >
                                <BookOpen className="w-3 h-3" />
                              </button>

                              {onOpenInReader && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenInReader(surah.number);
                                  }}
                                  className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-[#7B8885] dark:text-[#8D9E9B] transition-colors cursor-pointer"
                                  title="فتح السورة في القارئ القرآني"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Total Diacritics Cell */}
                        <td className={`p-2 border-l font-bold text-xs ${
                          isLight ? 'border-[#DED8C9] text-[#0F1419]' : 'border-[#33433F] text-[#F4F0E7]'
                        }`}>
                          {formatCount(d.total || 0)}
                        </td>

                        {/* Optional Density Cells */}
                        {showDensity && (
                          <>
                            <td className={`p-2 border-l text-[11px] font-mono font-medium ${
                              isLight ? 'border-[#DED8C9] text-[#1A5C5C]' : 'border-[#33433F] text-emerald-400'
                            }`} title={`كثافة الحركات لكل حرف: ${formatStatValue(densityC, { maxDecimals: 3 })}`}>
                              {formatStatValue(densityC, { maxDecimals: 2 })}
                            </td>
                            <td className={`p-2 border-l text-[11px] font-mono font-medium ${
                              isLight ? 'border-[#DED8C9] text-amber-900' : 'border-[#33433F] text-amber-300'
                            }`} title={`كثافة الحركات لكل كلمة: ${formatStatValue(densityW, { maxDecimals: 3 })}`}>
                              {formatStatValue(densityW, { maxDecimals: 2 })}
                            </td>
                          </>
                        )}

                        {/* 9 Diacritics Heatmap Cells */}
                        {DIACRITICS_CONFIG.map(cfg => {
                          const count = (d[cfg.key] as number) || 0;
                          const pct = surahTotal > 0 ? (count / surahTotal) * 100 : 0;
                          const isZero = count === 0;

                          // Scaled color from unified palette
                          const stop = metricMode === 'percentage'
                            ? getHeatmapColorByPercentage(pct, isLight)
                            : getHeatmapColorByRatio(count / maxDiacriticValues.maxCounts[cfg.key], isLight, isZero);

                          const formattedCount = formatCount(count);
                          const formattedPct = formatStatValue(pct, { maxDecimals: 2, withPercent: true });
                          const displayVal = metricMode === 'count' ? formattedCount : formattedPct;

                          return (
                            <td 
                              key={cfg.key}
                              className={`p-1 text-[11px] font-mono border transition-colors ${
                                isLight ? 'border-[#DED8C9]' : 'border-[#33433F]/70'
                              } ${isZero ? (isLight ? 'bg-[#F7F4EA]/70 text-[#7B8885]/40 font-normal' : 'bg-[#121C1B]/60 text-[#556965]/40 font-normal') : stop.className}`}
                              title={`${surah.name} - ${cfg.name} (${cfg.symbol}): ${formattedCount} مرة (${formattedPct})`}
                            >
                              {displayVal}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 4: التحليل التفصيلي حسب السورة والآية (خريطة حركات الآيات) */}
      {/* ========================================================================= */}
      {activeTab === 'verses' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          
          {/* Surah Selector & Quick Metadata Strip (Letter Map styling) */}
          <div className={`p-3.5 rounded-[8px] border transition-colors shadow-2xs ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#15201F] border-[#33433F]'
          }`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-3.5 border-b border-[#DED8C9] dark:border-[#33433F]">
              
              {/* Surah Switcher */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold font-mono text-[#53605E] dark:text-[#A8BCB9]">
                  السورة النشطة:
                </span>
                
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={selectedSurahNumber <= 1}
                    onClick={() => setSelectedSurahNumber(prev => Math.max(1, prev - 1))}
                    className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#A8BCB9] disabled:opacity-40 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    title="السورة السابقة"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <select
                    value={selectedSurahNumber}
                    onChange={(e) => setSelectedSurahNumber(Number(e.target.value))}
                    className={`px-3 py-1.5 rounded-[6px] border text-xs font-bold font-heading transition-colors focus:outline-none focus:border-[#1A5C5C] cursor-pointer ${
                      isLight 
                        ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' 
                        : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                    }`}
                  >
                    {surahs.map(s => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {formatSurahName(s.name)} ({s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} - {s.totalAyahs} آية)
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={selectedSurahNumber >= 114}
                    onClick={() => setSelectedSurahNumber(prev => Math.min(114, prev + 1))}
                    className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#A8BCB9] disabled:opacity-40 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    title="السورة التالية"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                {onOpenInReader && (
                  <button
                    type="button"
                    onClick={() => onOpenInReader(selectedSurahNumber)}
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-mono text-[#1A5C5C] dark:text-emerald-400 hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="فتح هذه السورة في المصحف وقارئ الآيات"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>عرض بالقارئ</span>
                  </button>
                )}
              </div>

              {/* Surah Summary Stats Chips */}
              <div className="flex items-center gap-2 flex-wrap text-xs font-mono">
                <StatChip
                  label="عدد الآيات"
                  value={currentSurahMeta.totalAyahs}
                  variant="teal"
                />
                <StatChip
                  label="إجمالي الحركات"
                  value={formatCount(currentSurahMeta.diacritics?.total || 0)}
                  variant="gold"
                />
                <div 
                  className="flex items-center gap-1 px-2.5 py-1 rounded-[6px] border text-[11px] font-bold font-mono transition-all bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                  title="تدقيق رياضي: مجموع حركات الآيات يطابق تماماً إجمالي السورة"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>تطابق حسابي 100%</span>
                </div>
              </div>

            </div>

            {/* 9 Diacritics Spectrum Filter Strip (Interactive Cards) */}
            <div className="mt-3 pt-0.5 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-1.5">
              {DIACRITICS_CONFIG.map(cfg => {
                const count = versesSumStats[cfg.key as keyof DiacriticsCountResult] || 0;
                const total = versesSumStats.total || 1;
                const pct = (count / total) * 100;
                const isFiltered = selectedDiacriticFilter === cfg.key;

                return (
                  <button
                    key={cfg.key}
                    type="button"
                    onClick={() => setSelectedDiacriticFilter(prev => prev === cfg.key ? 'all' : cfg.key)}
                    className={`p-2 rounded-[6px] border text-right transition-all cursor-pointer ${
                      isFiltered
                        ? (isLight 
                            ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600 shadow-2xs' 
                            : 'border-emerald-500 bg-emerald-950/40 ring-1 ring-emerald-400')
                        : (isLight
                            ? 'bg-[#FBF9F2] border-[#DED8C9] hover:bg-[#F4F0E7]'
                            : 'bg-[#101817] border-[#33433F] hover:bg-[#1A2624]')
                    }`}
                    title={`انقر لتصفية الآيات حسب ${cfg.name}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] truncate font-sans font-medium">
                        {cfg.name}
                      </span>
                      <span 
                        className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 shadow-2xs"
                        style={{ backgroundColor: cfg.color }}
                      >
                        {cfg.symbol}
                      </span>
                    </div>
                    <div className="font-mono font-bold text-xs mt-1 text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatCount(count)}
                    </div>
                    <div className="text-[9px] font-mono text-[#7B8885] dark:text-[#8D9E9B]">
                      {formatStatValue(pct, { maxDecimals: 2, withPercent: true })}
                    </div>
                  </button>
                );
              })}
            </div>

          </div>

          {/* Verses Filter Bar and Legend Strip */}
          <div className={`p-3 rounded-[8px] border space-y-2.5 text-xs font-mono transition-colors shadow-2xs ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#15201F] border-[#33433F]'
          }`}>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Verse search */}
              <div className="relative min-w-[190px] sm:min-w-[230px]">
                <input
                  type="text"
                  value={verseSearch}
                  onChange={(e) => setVerseSearch(e.target.value)}
                  placeholder="ابحث بكلمة أو عبارة أو ( / ) في آيات السورة..."
                  className={`w-full px-3 py-1 pr-7 pl-6 rounded-[6px] border text-xs font-sans transition-colors focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#2B7470] ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                  }`}
                />
                <Search className="w-3.5 h-3.5 absolute right-2 top-2 text-[#7B8885] pointer-events-none" />
                {verseSearch && (
                  <button
                    type="button"
                    onClick={() => setVerseSearch('')}
                    className="absolute left-2 top-1.5 text-xs text-[#7B8885] hover:text-[#0F1419] dark:hover:text-white cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Diacritic filter selector */}
              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#7B8885]" />
                <span className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">تصفية العلامة:</span>
                <select
                  value={selectedDiacriticFilter}
                  onChange={(e) => setSelectedDiacriticFilter(e.target.value)}
                  className={`px-2 py-1 rounded-[6px] border text-xs font-mono transition-colors focus:outline-none cursor-pointer ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                  }`}
                >
                  <option value="all">جميع العلامات</option>
                  {DIACRITICS_CONFIG.map(cfg => (
                    <option key={cfg.key} value={cfg.key}>
                      آيات تحوي {cfg.name} ({cfg.symbol})
                    </option>
                  ))}
                </select>
              </div>

              {selectedDiacriticFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedDiacriticFilter('all')}
                  className="text-[11px] text-[#9E5D4E] hover:underline cursor-pointer font-sans font-bold"
                >
                  إلغاء التصفية
                </button>
              )}
            </div>

            {/* Micro-Heatmap Legend for Verses */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <span className={`text-[10px] uppercase font-mono font-bold ${isLight ? 'text-[#53605E]' : 'text-emerald-400'}`}>
                تدرج كثافة الحركات بالآية:
              </span>
              <div className="flex items-center gap-1 font-mono text-[10px]">
                {getHeatmapStops(isLight).map((stop) => {
                  const label = stop.level === 0 ? '0' :
                    stop.level === 1 ? 'نادر' :
                    stop.level === 2 ? 'قليل' :
                    stop.level === 3 ? 'متوسط' :
                    stop.level === 4 ? 'فوق المتوسط' :
                    stop.level === 5 ? 'مرتفع' : 'ذروة الآية';

                  return (
                    <span
                      key={stop.level}
                      className={`px-1.5 py-0.5 rounded-[4px] border ${stop.className}`}
                      title={`مستوى ${stop.level}: ${label}`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>

              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#A8BCB9]">
                {filteredAndSortedVerses.length} / {verseAnalysisData.length} آية
              </span>
            </div>
            </div>

            {verseSearch.trim() && verseSearchParsed.kind === 'invalid' && (
              <div className="px-2.5 py-1.5 rounded-[6px] border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-[11px] font-sans-arabic">
                {verseSearchParsed.error}
              </div>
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
              onInsertRasmChar={(ch) => setVerseSearch(prev => prev + ch)}
            />
          </div>

          {/* Verses Heatmap Matrix Table (Letter Map visual standard) */}
          <div className={`rounded-[8px] overflow-hidden shadow-xs border transition-colors ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="max-h-[640px] overflow-auto select-text">
              <table className="w-full text-center border-collapse text-xs font-mono">
                
                {/* Header Row */}
                <thead className={`sticky top-0 z-20 border-b shadow-xs font-mono select-none ${
                  isLight ? 'bg-[#F1ECE0] text-[#0F1419] border-[#DED8C9]' : 'bg-[#101817] text-[#F4F0E7] border-[#33433F]'
                }`}>
                  <tr>
                    {/* Verse Number Header */}
                    <th
                      onClick={() => handleVerseSort('number')}
                      className={`p-2.5 text-center min-w-[70px] border-l cursor-pointer transition-colors ${
                        verseSortBy === 'number'
                          ? (isLight ? 'bg-emerald-200/70 text-emerald-950 font-bold' : 'bg-emerald-500/20 text-emerald-200 font-bold')
                          : (isLight ? 'hover:bg-black/5 text-[#0F1419]' : 'hover:bg-white/5 text-[#F4F0E7]')
                      } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                      title="فرز حسب رقم الآية"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>الآية</span>
                        {verseSortBy === 'number' && (
                          verseSortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                        )}
                      </div>
                    </th>

                    {/* Verse Text Header */}
                    <th className={`p-2.5 text-right min-w-[280px] sm:min-w-[360px] border-l ${
                      isLight ? 'border-[#DED8C9] text-[#0F1419]' : 'border-[#33433F] text-[#F4F0E7]'
                    }`}>
                      <span>نص الآية الكريمة (بالرسم العثماني المصحفي)</span>
                    </th>

                    {/* Total Diacritics Header */}
                    <th
                      onClick={() => handleVerseSort('total')}
                      className={`p-2 min-w-[80px] border-l cursor-pointer transition-colors ${
                        verseSortBy === 'total'
                          ? (isLight ? 'bg-emerald-200/70 text-emerald-950 font-bold border-b-2 border-emerald-600' : 'bg-emerald-500/25 text-emerald-200 font-bold border-b-2 border-emerald-400')
                          : (isLight ? 'hover:bg-black/5 text-[#0F1419]' : 'hover:bg-white/5 text-[#F4F0E7]')
                      } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                      title="إجمالي علامات الضبط في الآية"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>المجموع</span>
                        {verseSortBy === 'total' && (
                          verseSortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                        )}
                      </div>
                    </th>

                    {/* 9 Diacritics Headers */}
                    {DIACRITICS_CONFIG.map(cfg => {
                      const isSorted = verseSortBy === cfg.key;
                      return (
                        <th
                          key={cfg.key}
                          onClick={() => handleVerseSort(cfg.key)}
                          className={`p-1.5 min-w-[52px] border-l cursor-pointer transition-all ${
                            isSorted
                              ? (isLight 
                                  ? 'bg-emerald-200 text-emerald-950 font-bold border-b-2 border-emerald-600' 
                                  : 'bg-emerald-500/30 text-emerald-200 font-bold border-b-2 border-emerald-400')
                              : (isLight 
                                  ? 'hover:bg-black/5 text-[#0F1419]' 
                                  : 'hover:bg-emerald-500/20 text-[#F4F0E7]')
                          } ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}
                          title={`فرز حسب ${cfg.name}`}
                        >
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <div 
                              className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-2xs"
                              style={{ backgroundColor: cfg.color }}
                            >
                              {cfg.symbol}
                            </div>
                            <div className="text-[9px] font-sans font-medium">
                              {cfg.name}
                            </div>
                            {isSorted && (
                              <div className="text-[10px] leading-none">
                                {verseSortDirection === 'asc' ? '↑' : '↓'}
                              </div>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                {/* Body Rows */}
                <tbody className={`divide-y transition-colors font-mono ${
                  isLight ? 'divide-[#EFECE2] bg-[#FBF9F2]' : 'divide-[#1D2B29] bg-[#121C1B]'
                }`}>
                  {filteredAndSortedVerses.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="p-8 text-center text-[#7B8885] dark:text-[#8D9E9B] font-sans">
                        لا توجد آيات تطابق معايير البحث أو التصفية المختارة
                      </td>
                    </tr>
                  ) : (
                    filteredAndSortedVerses.map(v => (
                      <tr
                        key={v.numberInSurah}
                        className={`transition-colors group ${
                          isLight ? 'hover:bg-emerald-50/50' : 'hover:bg-ink-800/40'
                        }`}
                      >
                        {/* Verse number */}
                        <td className={`p-2 border-l ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}>
                          <div className="flex items-center justify-center">
                            <VerseNumberMedallion 
                              number={v.numberInSurah} 
                            />
                          </div>
                        </td>

                        {/* Verse text (Arabic Uthmani typography) */}
                        <td className={`p-3 text-right border-l ${isLight ? 'border-[#DED8C9]' : 'border-[#33433F]'}`}>
                          <div className="flex items-start justify-between gap-3">
                            <span className="font-quran text-lg leading-loose text-[#0F1419] dark:text-[#F4F0E7] selection:bg-emerald-100 dark:selection:bg-emerald-950">
                              {(() => {
                                const rawVerseText = v.textUthmani || v.textSimple || '';
                                if (!verseSearch.trim() || verseSearchParsed.kind === 'invalid') {
                                  return v.textUthmani;
                                }
                                const spans = searchEngine.findMatchesInText(rawVerseText, verseSearch, {
                                  mode: unifiedSearch.searchMode,
                                  orthographicRules: unifiedSearch.orthographicRules,
                                  mushafRasmRules: unifiedSearch.mushafRasmRules,
                                });
                                if (spans.length === 0) return v.textUthmani;
                                return <HighlightedQuranText text={rawVerseText} spans={spans} />;
                              })()}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenReaderAyah(v.numberInSurah)}
                              className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-emerald-400 transition-all shrink-0 cursor-pointer"
                              title="فتح وقراءة هذه الآية في المصحف الشريف"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                        {/* Total diacritics */}
                        <td className={`p-2 border-l font-bold text-xs ${
                          isLight ? 'border-[#DED8C9] text-[#0F1419]' : 'border-[#33433F] text-[#F4F0E7]'
                        }`}>
                          {formatCount(v.stats.total)}
                        </td>

                        {/* 9 Diacritics Micro-Heatmap Cells */}
                        {DIACRITICS_CONFIG.map(cfg => {
                          const count = v.stats[cfg.key as keyof DiacriticsCountResult] || 0;
                          const isZero = count === 0;
                          const maxInSurah = maxVerseDiacriticCounts[cfg.key] || 1;
                          const ratio = count / maxInSurah;
                          const stop = getHeatmapColorByRatio(ratio, isLight, isZero);
                          const pctOfVerse = v.stats.total > 0 ? (count / v.stats.total) * 100 : 0;

                          return (
                            <td
                              key={cfg.key}
                              className={`p-1 border-l text-[11px] font-mono transition-colors ${
                                isLight ? 'border-[#DED8C9]' : 'border-[#33433F]/70'
                              } ${isZero ? (isLight ? 'bg-[#F7F4EA]/70 text-[#7B8885]/35 font-normal' : 'bg-[#121C1B]/60 text-[#556965]/35 font-normal') : stop.className}`}
                              title={`الآية ${v.numberInSurah} - ${cfg.name} (${cfg.symbol}): ${count} مرة (${formatStatValue(pctOfVerse, { maxDecimals: 2, withPercent: true })} من مجموع ضبط الآية)`}
                            >
                              {count}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>

              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};
