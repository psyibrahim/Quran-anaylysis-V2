import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  BookOpen,
  BarChart2,
  Network,
  Type,
  Activity,
  ArrowRight,
  GitCompare,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Settings,
  Check,
  RotateCcw,
  Flame,
  Eye,
  Sparkles,
  Info
} from 'lucide-react';
import { SurahData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { isAnalyticalSplitActive, getWordTokenizationLabel } from '../utils/statisticalStandardsEngine';
import { calculateSurahGoldenRatio, GoldenRatioMetrics, PHI, PHI_INV } from '../utils/goldenRatio';
import { formatSurahName } from '../utils/arabic';
import { ChartMidpointMarker } from './ChartMidpointMarker';
import {
  LexicalFilterOptions,
  LexicalNormalizationLevel,
  DEFAULT_LEXICAL_OPTIONS,
  WordFrequencyItem
} from '../utils/lexicalFilters';
import { WordVersesModal } from './WordVersesModal';
import { RhymeVersesModal } from './RhymeVersesModal';
import {
  LexicalFilterControlPanel,
  analyzeSurahLexiconWithStandard,
  resolveEffectiveNormalizationLevel,
  resolveEffectiveLexicalOptionsForProfile,
  getStandardLexicalRulesSignature,
} from './LexicalFilterControlPanel';
import { getSurahClusterDisplayInfo } from '../data/sahabaClusters';
import { SurahVerseLetterDistribution } from './SurahVerseLetterDistribution';
import { VerseHeatmap } from './VerseHeatmap';
import { VerseLengthHistogram } from './VerseLengthHistogram';
import { SurahGoldenRatioSection } from './SurahGoldenRatioSection';
import { SurahSimilarityExplorer } from './SurahSimilarityExplorer';
import { MathTooltip } from './MathTooltip';
import { ResearchCard } from './ui/ResearchCard';
import { SectionHeader } from './ui/SectionHeader';
import { SegmentedControl } from './ui/SegmentedControl';
import { ResearchButton } from './ui/ResearchButton';
import { LabDrawer } from './ui/ResearchLabShell';
import { VerseNumberMedallion } from './ui/VerseNumberMedallion';
import { ExportMenu } from './export/ExportMenu';
import {
  buildSurahDetailLettersExportPayload,
  buildSurahVerseLettersExportPayload,
  buildSurahVerseHeatmapExportPayload,
  buildSurahDetailWordsExportPayload,
  buildSurahDetailAyahsExportPayload,
  buildSurahDetailGoldenExportPayload,
  type ExportScopeOption,
  type SurahVerseLettersExportSnapshot,
  type SurahVerseHeatmapExportSnapshot,
  type SurahVerseLengthsExportSnapshot,
} from '../export';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';

export interface MetricDefinition {
  id: string;
  label: string;
  category: 'أساسية' | 'معجمية' | 'إيقاعية ورياضية';
  getValue: (surah: SurahData, golden?: GoldenRatioMetrics | null, useAnalyticalUnits?: boolean) => string | number;
  suffix?: string;
  description: string;
  colorClass: string;
  mathMetricId?: string;
}

const AVAILABLE_METRICS: MetricDefinition[] = [
  {
    id: 'totalAyahs',
    label: 'عدد الآيات',
    category: 'أساسية',
    getValue: (s) => s.totalAyahs,
    suffix: 'آية',
    description: 'العدد الإجمالي لآيات السورة الكريمة',
    colorClass: 'text-emerald-400'
  },
  {
    id: 'totalWords',
    label: 'إجمالي الكلمات القرآنية',
    category: 'أساسية',
    getValue: (s, _g, useAnalyticalUnits) =>
      (useAnalyticalUnits ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords).toLocaleString('en-US'),
    suffix: 'وحدة/كلمة',
    description: 'المجموع الكلي للوحدات الإحصائية أو الكلمات القرآنية بالسورة (دون علامات الوقف)',
    colorClass: 'text-teal-300'
  },
  {
    id: 'totalChars',
    label: 'إجمالي الحروف',
    category: 'أساسية',
    getValue: (s) => s.totalChars.toLocaleString('en-US'),
    suffix: 'حرف',
    description: 'العدد الكلي لحروف السورة بالرسم المجرد',
    colorClass: 'text-emerald-300',
    mathMetricId: 'totalChars'
  },
  {
    id: 'vocabularyDiversity',
    label: 'تنوع المفردات (TTR)',
    category: 'معجمية',
    getValue: (s, _g, useAnalyticalUnits) =>
      useAnalyticalUnits ? (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity) : s.vocabularyDiversity,
    suffix: '%',
    description: 'نسبة المفردات الفريدة إلى مجموع الوحدات الكلي (V/N)',
    colorClass: 'text-emerald-300',
    mathMetricId: 'ttr'
  },
  {
    id: 'guiraudIndex',
    label: 'مؤشر جيراود المعدّل',
    category: 'معجمية',
    getValue: (s, _g, useAnalyticalUnits) => {
      const N = (useAnalyticalUnits ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords) || 1;
      const V = useAnalyticalUnits
        ? (s.uniqueAnalyticalUnitsCount ?? s.uniqueWordsCount)
        : (s.uniqueWordsCount || Math.round(((s.vocabularyDiversity || 0) / 100) * N));
      return (V / Math.sqrt(N)).toFixed(2);
    },
    suffix: 'R',
    description: 'مقياس التنوع المعجمي المعدل لتحييد أثر طول السورة: V / √N',
    colorClass: 'text-teal-300',
    mathMetricId: 'guiraudIndex'
  },
  {
    id: 'herdanC',
    label: 'مؤشر هيردان اللوغاريتمي',
    category: 'معجمية',
    getValue: (s, _g, useAnalyticalUnits) => {
      const N = (useAnalyticalUnits ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords) || 1;
      const V = Math.max(
        1,
        useAnalyticalUnits
          ? (s.uniqueAnalyticalUnitsCount ?? s.uniqueWordsCount)
          : (s.uniqueWordsCount || Math.round(((s.vocabularyDiversity || 0) / 100) * N))
      );
      if (N <= 1) return '1.00';
      return (Math.log(V) / Math.log(N)).toFixed(3);
    },
    suffix: 'C',
    description: 'معامل التكافؤ اللوغاريتمي لغنى المعجم: log(V) / log(N)',
    colorClass: 'text-green-300',
    mathMetricId: 'herdanC'
  },
  {
    id: 'uniqueWordsCount',
    label: 'المفردات الفريدة',
    category: 'معجمية',
    getValue: (s, _g, useAnalyticalUnits) =>
      (useAnalyticalUnits ? (s.uniqueAnalyticalUnitsCount ?? s.uniqueWordsCount) : s.uniqueWordsCount).toLocaleString('en-US'),
    suffix: 'لفظة',
    description: 'عدد الألفاظ المستقلة دون تكرار',
    colorClass: 'text-teal-300',
    mathMetricId: 'uniqueWordsCount'
  },
  {
    id: 'avgAyahLengthWords',
    label: 'متوسط طول الآية',
    category: 'إيقاعية ورياضية',
    getValue: (s, _g, useAnalyticalUnits) =>
      useAnalyticalUnits ? (s.avgAyahLengthAnalyticalUnits ?? s.avgAyahLengthWords) : s.avgAyahLengthWords,
    suffix: 'وحدة/آية',
    description: 'المعدل الحسابي لطول الآية الواحدة بالوحدات/الكلمات',
    colorClass: 'text-emerald-400',
    mathMetricId: 'avgAyahLengthWords'
  },
  {
    id: 'avgWordLength',
    label: 'متوسط طول الكلمة',
    category: 'معجمية',
    getValue: (s, _g, useAnalyticalUnits) => {
      if (!useAnalyticalUnits) return s.avgWordLength;
      const units = s.totalAnalyticalUnits ?? s.totalWords;
      return units > 0 ? Number((s.totalChars / units).toFixed(2)) : s.avgWordLength;
    },
    suffix: 'حرف/وحدة',
    description: 'متوسط عدد الحروف في كل وحدة أو كلمة',
    colorClass: 'text-green-400',
    mathMetricId: 'avgWordLength'
  },
  {
    id: 'verseLengthStdDev',
    label: 'الانحراف المعياري (σ)',
    category: 'إيقاعية ورياضية',
    getValue: (s) => `± ${s.verseLengthStdDev}`,
    description: 'مقياس تشتت أطوال الآيات ومدى تباينها حول المتوسط',
    colorClass: 'text-amber-300',
    mathMetricId: 'verseLengthStdDev'
  },
  {
    id: 'isUniform',
    label: 'مؤشر انتظام الإيقاع',
    category: 'إيقاعية ورياضية',
    getValue: (s) => s.isUniform ? 'فائق الانتظام' : 'تنوع تركيبي',
    description: 'تصنيف مدى اتساق المقاطع الصوتية وتماثلها',
    colorClass: 'text-emerald-400',
    mathMetricId: 'isUniform'
  },
  {
    id: 'goldenRatioConvergence',
    label: 'تناسق النسبة الذهبية (φ)',
    category: 'إيقاعية ورياضية',
    getValue: (_s, g) => g ? `${g.ayahsPhiConvergencePct}%` : '—',
    suffix: 'اتساق',
    description: `مدى تقارب تقسيم السورة مع النسبة الذهبية الإلهية φ (${PHI.toFixed(3)})`,
    colorClass: 'text-amber-400 font-bold',
    mathMetricId: 'goldenRatioConvergence'
  },
  {
    id: 'goldenAyahNumber',
    label: 'آية القطع الذهبي',
    category: 'إيقاعية ورياضية',
    getValue: (s, g) => g ? `آية ${g.goldenAyahNumber}` : `آية ${Math.max(1, Math.min(s.totalAyahs, Math.round(s.totalAyahs * PHI_INV)))}`,
    description: `موضع نقطة الاتزان الرياضي الذهبي (${(PHI_INV * 100).toFixed(1)}٪)`,
    colorClass: 'text-amber-300',
    mathMetricId: 'goldenAyahNumber'
  },
  {
    id: 'absentCount',
    label: 'الحروف الغائبة',
    category: 'أساسية',
    getValue: (s) => s.letters.absentCount,
    suffix: 'حرف غائب',
    description: 'عدد الحروف الأبجدية التي لم ترد في السورة',
    colorClass: 'text-rose-400',
    mathMetricId: 'absentLetters'
  },
  {
    id: 'cluster',
    label: 'العنقود (تحزيب الصحابة)',
    category: 'إيقاعية ورياضية',
    getValue: (s) => getSurahClusterDisplayInfo(s.number).shortLabel,
    description: 'العناقيد السبعة المأثورة لتحزيب الصحابة (فَمِي بِشَوْقٍ) واستقلال الفاتحة',
    colorClass: 'text-amber-300',
    mathMetricId: 'sahabaCluster'
  },
  {
    id: 'revelationType',
    label: 'مكان النزول',
    category: 'أساسية',
    getValue: (s) => s.isMeccan ? 'مكية' : 'مدنية',
    description: 'تحديد عهد التنزيل المكي أو المدني',
    colorClass: 'text-amber-300'
  },
];

const DEFAULT_METRIC_IDS = [
  'vocabularyDiversity',
  'guiraudIndex',
  'herdanC',
  'avgAyahLengthWords',
  'avgWordLength',
  'verseLengthStdDev',
  'isUniform',
  'goldenRatioConvergence',
  'goldenAyahNumber',
  'absentCount'
];

export type SurahDetailTabId =
  | 'letters'
  | 'verse-letters'
  | 'verse-heatmap'
  | 'words'
  | 'ayahs'
  | 'golden'
  | 'similarity';

export interface SurahDetailModalProps {
  surah: SurahData | null;
  onClose?: () => void;
  onBack?: () => void;
  onCompareWith: (surahNumber: number) => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  allSurahs: SurahData[];
  onSelectSurah: (surah: SurahData) => void;
  similarityMatrix?: number[][];
  initialTab?: SurahDetailTabId;
  onTabChange?: (tab: SurahDetailTabId) => void;
}

export const SurahDetailModal: React.FC<SurahDetailModalProps> = ({
  surah: initialSurah,
  onClose,
  onBack,
  onCompareWith,
  onOpenInReader,
  allSurahs: propAllSurahs,
  onSelectSurah,
  similarityMatrix,
  initialTab,
  onTabChange
}) => {
  const handleBack = onBack || onClose || (() => {});
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { 
    corpus, 
    surahs: corpusSurahs, 
    letterStats: baseLetterStats,
    macroStats: baseMacroStats,
    activeMushaf, 
    activeMeta,
    kufiDataset,
    madaniDataset 
  } = useQuranCorpus();

  const { activeProfile } = useStatisticalStandards();
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const splitUnitLabel = getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy);

  // Dynamically resolve the effective surahs list and current surah based on the active statistical standard
  const allSurahs = useMemo(() => {
    if (propAllSurahs && propAllSurahs.length > 0) {
      return propAllSurahs;
    }
    return getEffectiveSurahsAndStats(
      corpus,
      corpusSurahs,
      baseLetterStats,
      activeProfile,
      activeMushaf,
      baseMacroStats
    ).surahs;
  }, [propAllSurahs, corpus, corpusSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats]);

  const surah = useMemo(() => {
    if (!initialSurah) return null;
    return allSurahs.find(s => s.number === initialSurah.number) || initialSurah;
  }, [allSurahs, initialSurah]);

  const [activeTab, setActiveTabState] = useState<SurahDetailTabId>(initialTab ?? 'letters');
  const mobileTabRefs = useRef<Partial<Record<SurahDetailTabId, HTMLButtonElement | null>>>({});

  const setActiveTab = useCallback((tab: SurahDetailTabId) => {
    setActiveTabState(tab);
    onTabChange?.(tab);
  }, [onTabChange]);

  useEffect(() => {
    if (initialTab) {
      setActiveTabState(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    const el = mobileTabRefs.current[activeTab];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeTab]);

  const [letterSortBy, setLetterSortBy] = useState<'alphabet' | 'frequency'>('frequency');
  // Default state: collapsed (مطويا افتراضياً) as requested
  const [showMetricsStrip, setShowMetricsStrip] = useState<boolean>(false);
  const [showMetricConfig, setShowMetricConfig] = useState<boolean>(false);

  // Live snapshots emitted by child analysis views for exact export parity
  const [verseLettersSnap, setVerseLettersSnap] = useState<SurahVerseLettersExportSnapshot | null>(null);
  const [verseHeatmapSnap, setVerseHeatmapSnap] = useState<SurahVerseHeatmapExportSnapshot | null>(null);
  const [verseLengthsSnap, setVerseLengthsSnap] = useState<SurahVerseLengthsExportSnapshot | null>(null);

  // Always reset metrics strip to folded and clear stale snapshots when switching surahs
  useEffect(() => {
    setShowMetricsStrip(false);
    setShowMetricConfig(false);
    setVerseLettersSnap(null);
    setVerseHeatmapSnap(null);
    setVerseLengthsSnap(null);
  }, [surah?.number]);

  // State for opening exclusively matching verses when clicking a word in top words
  const [selectedWordForModal, setSelectedWordForModal] = useState<{
    word: string;
    wordItem?: WordFrequencyItem;
  } | null>(null);

  // State for opening matching verses when clicking a rhyme or verse ending
  const [selectedRhymeForModal, setSelectedRhymeForModal] = useState<{
    rhymeTitle: string;
    rhymeValue: string;
    expectedCount?: number;
    expectedPercentage?: number;
  } | null>(null);

  // User-chosen metrics for session
  const [preferredMetrics, setPreferredMetrics] = useState<string[]>(DEFAULT_METRIC_IDS);

  const toggleMetric = (id: string) => {
    if (preferredMetrics.includes(id)) {
      if (preferredMetrics.length <= 1) return; // Keep at least one
      setPreferredMetrics(preferredMetrics.filter(m => m !== id));
    } else {
      setPreferredMetrics([...preferredMetrics, id]);
    }
  };

  // Retrieve current surah ayahs strictly from active corpus
  const currentCorpusSurah = useMemo(() => {
    if (!surah) return null;
    return corpus.find(c => c.number === surah.number) || null;
  }, [corpus, surah?.number]);

  const currentAyahs = useMemo(() => {
    return currentCorpusSurah?.ayahs || [];
  }, [currentCorpusSurah]);

  // Calculate Golden Ratio metrics (when 'golden' tab or metrics drawer is active)
  const goldenMetrics = useMemo(() => {
    if (!surah || (activeTab !== 'golden' && !showMetricsStrip)) return null;
    return calculateSurahGoldenRatio(surah, currentAyahs, activeProfile, activeMushaf);
  }, [surah, currentAyahs, activeTab, showMetricsStrip, activeProfile, activeMushaf]);

  // User-controlled lexical filter options & normalization level for single-surah analysis
  const [lexicalOptions, setLexicalOptions] = useState<LexicalFilterOptions>(DEFAULT_LEXICAL_OPTIONS);
  const [normalizationLevel, setNormalizationLevel] = useState<LexicalNormalizationLevel>('L3');

  const effectiveNormLevel = resolveEffectiveNormalizationLevel(normalizationLevel, activeProfile);
  const effectiveLexicalOptions = useMemo(
    () => resolveEffectiveLexicalOptionsForProfile(lexicalOptions, activeProfile),
    [lexicalOptions, activeProfile]
  );
  const lexicalRulesSignature = useMemo(
    () => getStandardLexicalRulesSignature(activeProfile, effectiveNormLevel, effectiveLexicalOptions),
    [activeProfile, effectiveNormLevel, effectiveLexicalOptions]
  );

  // Calculate lexical analysis (only when 'words' tab is active) synced with activeProfile.wordRules & L3/L5
  const surahLexicalResult = useMemo(() => {
    if (!surah || !currentCorpusSurah || activeTab !== 'words') return null;
    return analyzeSurahLexiconWithStandard(
      surah.number,
      currentCorpusSurah,
      effectiveLexicalOptions,
      activeProfile,
      effectiveNormLevel
    );
  }, [surah, currentCorpusSurah, effectiveLexicalOptions, activeProfile, effectiveNormLevel, lexicalRulesSignature, activeTab]);

  // ESC key listener to return to previous view when no overlay is open
  useEffect(() => {
    if (!surah) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showMetricsStrip && !selectedWordForModal && !selectedRhymeForModal) {
        handleBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleBack, surah, showMetricsStrip, selectedWordForModal, selectedRhymeForModal]);

  const activeLetters = useMemo(() => {
    if (activeProfile?.categories && activeProfile.categories.length > 0) {
      return activeProfile.categories.map(c => c.symbol);
    }
    return [
      'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 
      'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 
      'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
    ];
  }, [activeProfile]);

  // Prepare letters data with useMemo to avoid re-allocation on every render
  const lettersData = useMemo(() => {
    if (!surah) return [];
    const list = activeLetters.map(letter => ({
      letter,
      plainCount: surah.letters.plainCounts[letter] || 0,
      plainPercent: surah.letters.plainPercentages[letter] || 0,
      vocalizedCount: surah.letters.vocalizedCounts[letter] || 0,
      vocalizedPercent: surah.letters.vocalizedPercentages[letter] || 0,
    }));

    if (letterSortBy === 'frequency') {
      list.sort((a, b) => b.plainPercent - a.plainPercent);
    }
    return list;
  }, [surah, letterSortBy, activeLetters]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    if (!surah) return [];
    const mushafMeta = {
      id: activeMushaf,
      name: activeMeta?.canonicalName || (activeMushaf === 'madani' ? 'مصحف ورش' : 'مصحف حفص'),
      riwayah: (activeMushaf === 'madani' ? 'warsh' : 'hafs') as 'warsh' | 'hafs',
    };
    const standardMeta = activeProfile
      ? { id: activeProfile.id, name: activeProfile.name }
      : undefined;

    if (activeTab === 'letters') {
      const diacriticsRows = [
        { label: 'فتحة ( َ )', count: surah.diacritics.fatha },
        { label: 'ضمة ( ُ )', count: surah.diacritics.damma },
        { label: 'كسرة ( ِ )', count: surah.diacritics.kasra },
        { label: 'سكون ( ْ )', count: surah.diacritics.sukun },
        { label: 'تنوين فتح ( ً )', count: surah.diacritics.tanweenFath },
        { label: 'تنوين ضم ( ٌ )', count: surah.diacritics.tanweenDamm },
        { label: 'تنوين كسر ( ٍ )', count: surah.diacritics.tanweenKasr },
        { label: 'شدة ( ّ )', count: surah.diacritics.shaddah },
        { label: 'مد / ألف خنجرية', count: surah.diacritics.maddah },
      ];
      return [
        {
          scope: 'all',
          label: `بصمة الحروف والتشكيل (${lettersData.length} فئة)`,
          count: lettersData.length,
          totalAvailableCount: lettersData.length,
          description: 'تصدير مقارنة الرسم المجرد والمشكّل وطبقة التشكيل والحروف الغائبة',
          buildPayload: () =>
            buildSurahDetailLettersExportPayload({
              surahNumber: surah.number,
              surahName: surah.name,
              revelationType: surah.isMeccan ? 'مكية' : 'مدنية',
              letterSortBy,
              totalLettersPlain: surah.letters.totalLettersPlain,
              totalLettersVocalized: surah.letters.totalLettersVocalized,
              absentLetters: surah.letters?.absentLetters || [],
              lettersRows: lettersData,
              diacriticsTotal: surah.diacritics.total,
              diacriticsRows,
              mushaf: mushafMeta,
              statisticalStandard: standardMeta,
            }),
        },
      ];
    }

    if (activeTab === 'verse-letters') {
      if (!verseLettersSnap) return [];
      return [
        {
          scope: 'all',
          label: `جميع الآيات (${verseLettersSnap.items.length})`,
          count: verseLettersSnap.items.length,
          totalAvailableCount: verseLettersSnap.totalAyahs,
          description: 'تصدير توزيع الحرف عبر كامل آيات السورة دون اقتطاع المقاطع',
          buildPayload: () =>
            buildSurahVerseLettersExportPayload({
              surahNumber: surah.number,
              surahName: surah.name,
              snapshot: verseLettersSnap,
              mushaf: mushafMeta,
              statisticalStandard: standardMeta,
            }),
        },
      ];
    }

    if (activeTab === 'verse-heatmap') {
      if (!verseHeatmapSnap) return [];
      const isFiltered = verseHeatmapSnap.displayedItems.length < verseHeatmapSnap.allItems.length;
      const opts: ExportScopeOption[] = [];
      if (isFiltered) {
        opts.push({
          scope: 'filtered',
          label: `الآيات المصفّاة (${verseHeatmapSnap.displayedItems.length})`,
          count: verseHeatmapSnap.displayedItems.length,
          totalAvailableCount: verseHeatmapSnap.totalVerses,
          description: 'تصدير الآيات المطابقة لمستوى الكثافة الحالي والألفاظ المحورية',
          buildPayload: () =>
            buildSurahVerseHeatmapExportPayload({
              surahNumber: surah.number,
              surahName: surah.name,
              snapshot: verseHeatmapSnap,
              scope: 'filtered',
              mushaf: mushafMeta,
              statisticalStandard: standardMeta,
            }),
        });
      }
      opts.push({
        scope: 'all',
        label: `جميع الآيات (${verseHeatmapSnap.allItems.length})`,
        count: verseHeatmapSnap.allItems.length,
        totalAvailableCount: verseHeatmapSnap.totalVerses,
        description: 'تصدير كامل آيات السورة ومقاييس الكثافة والألفاظ المحورية',
        buildPayload: () =>
          buildSurahVerseHeatmapExportPayload({
            surahNumber: surah.number,
            surahName: surah.name,
            snapshot: verseHeatmapSnap,
            scope: 'all',
            mushaf: mushafMeta,
            statisticalStandard: standardMeta,
          }),
      });
      return opts;
    }

    if (activeTab === 'words') {
      if (!surahLexicalResult) return [];
      const buildWordsPayload = (
        lexResult: typeof surahLexicalResult,
        scope: 'filtered' | 'all'
      ) =>
        buildSurahDetailWordsExportPayload({
          surahNumber: surah.number,
          surahName: surah.name,
          normalizationLevel: effectiveNormLevel,
          ttrCalculationMode: effectiveLexicalOptions.ttrCalculationMode,
          splitUnitLabel,
          displayTotalTokens: lexResult.displayTotalTokens,
          displayUniqueWords: lexResult.displayUniqueWords,
          activeTTR: lexResult.activeTTR,
          guiraudIndex: lexResult.guiraudIndex,
          herdanC: lexResult.herdanC,
          avgWordLength: surah.avgWordLength,
          totalOriginalTokens: lexResult.totalOriginalTokens,
          totalFilteredTokens: lexResult.totalFilteredTokens,
          uniqueFilteredWords: lexResult.uniqueFilteredWords,
          excludedTokensCount: lexResult.excludedTokensCount,
          topWordsLimit:
            scope === 'all'
              ? lexResult.uniqueFilteredWords
              : effectiveLexicalOptions.topWordsCount,
          topWords: lexResult.topWords,
          mushaf: mushafMeta,
          statisticalStandard: standardMeta,
          scope,
        });

      return [
        {
          scope: 'filtered',
          label: `المعجم المعروض (${surahLexicalResult.topWords.length} كلمة)`,
          count: surahLexicalResult.topWords.length,
          totalAvailableCount: surahLexicalResult.uniqueFilteredWords,
          description: 'تصدير الكلمات المعروضة ومؤشرات التنوع المعجمي والصيغ المدمجة',
          buildPayload: () => buildWordsPayload(surahLexicalResult, 'filtered'),
        },
        {
          scope: 'all',
          label: `كامل كلمات المعجم (${surahLexicalResult.uniqueFilteredWords} كلمة)`,
          count: surahLexicalResult.uniqueFilteredWords,
          totalAvailableCount: surahLexicalResult.uniqueFilteredWords,
          description: 'تصدير جميع الكلمات المطابقة لإعدادات المعالجة الحالية دون حد topWords',
          buildPayload: () => {
            if (!currentCorpusSurah) {
              return buildWordsPayload(surahLexicalResult, 'all');
            }
            const fullLex = analyzeSurahLexiconWithStandard(
              surah.number,
              currentCorpusSurah,
              { ...effectiveLexicalOptions, topWordsCount: Number.MAX_SAFE_INTEGER },
              activeProfile,
              effectiveNormLevel
            );
            return buildWordsPayload(fullLex, 'all');
          },
        },
      ];
    }

    if (activeTab === 'ayahs') {
      const ayahCount = verseLengthsSnap?.verseLengths.length || surah.totalAyahs;
      return [
        {
          scope: 'all',
          label: `بصمة الآيات والقوافي (${ayahCount} آية)`,
          count: ayahCount,
          totalAvailableCount: surah.totalAyahs,
          description: 'تصدير أقصر وأطول آية والمدرج التكراري وأطوال الآيات والفواصل',
          buildPayload: () =>
            buildSurahDetailAyahsExportPayload({
              surahNumber: surah.number,
              surahName: surah.name,
              totalAyahs: surah.totalAyahs,
              shortestAyah: surah.ayahs.shortestAyah,
              longestAyah: surah.ayahs.longestAyah,
              verseEndings: surah.ayahs?.verseEndings || [],
              histogramSnapshot: verseLengthsSnap,
              mushaf: mushafMeta,
              statisticalStandard: standardMeta,
            }),
        },
      ];
    }

    if (activeTab === 'golden') {
      if (!goldenMetrics) return [];
      return [
        {
          scope: 'all',
          label: 'مؤشرات النسبة الذهبية (3 مستويات)',
          count: 3,
          totalAvailableCount: 3,
          description: 'تصدير مواضع الاتزان الذهبي للآيات والكلمات والحروف والشواهد المحورية',
          buildPayload: () =>
            buildSurahDetailGoldenExportPayload({
              surahNumber: surah.number,
              surahName: surah.name,
              goldenMetrics,
              mushaf: mushafMeta,
              statisticalStandard: standardMeta,
            }),
        },
      ];
    }

    return [];
  }, [
    surah,
    activeTab,
    activeMushaf,
    activeMeta?.canonicalName,
    activeProfile,
    letterSortBy,
    lettersData,
    verseLettersSnap,
    verseHeatmapSnap,
    surahLexicalResult,
    currentCorpusSurah,
    effectiveNormLevel,
    effectiveLexicalOptions,
    splitUnitLabel,
    verseLengthsSnap,
    goldenMetrics,
  ]);

  if (!surah) return null;

  const currentIndex = allSurahs.findIndex(s => s.number === surah.number);
  const prevSurah = currentIndex > 0 ? allSurahs[currentIndex - 1] : null;
  const nextSurah = currentIndex >= 0 && currentIndex < allSurahs.length - 1 ? allSurahs[currentIndex + 1] : null;

  // Diacritics array strictly aligned to the Manuscript palette
  const diacriticsList = [
    { label: 'فتحة ( َ )', count: surah.diacritics.fatha, color: isLight ? '#1A5C5C' : '#2B7470' },
    { label: 'ضمة ( ُ )', count: surah.diacritics.damma, color: isLight ? '#2B7470' : '#4FB7B2' },
    { label: 'كسرة ( ِ )', count: surah.diacritics.kasra, color: isLight ? '#53605E' : '#79A9A0' },
    { label: 'سكون ( ْ )', count: surah.diacritics.sukun, color: isLight ? '#7B8885' : '#8B9B96' },
    { label: 'تنوين فتح ( ً )', count: surah.diacritics.tanweenFath, color: isLight ? '#B8935F' : '#C5A16A' },
    { label: 'تنوين ضم ( ٌ )', count: surah.diacritics.tanweenDamm, color: isLight ? '#C5A16A' : '#D3B17B' },
    { label: 'تنوين كسر ( ٍ )', count: surah.diacritics.tanweenKasr, color: isLight ? '#A07E4D' : '#B8935F' },
    { label: 'شدة ( ّ )', count: surah.diacritics.shaddah, color: isLight ? '#134747' : '#358A85' },
    { label: 'مد / ألف خنجرية', count: surah.diacritics.maddah, color: isLight ? '#8C6B37' : '#C5A16A' },
  ];

  const clusterInfo = getSurahClusterDisplayInfo(surah.number);

  const subTools = [
    { id: 'letters', label: 'بصمة الحروف والتشكيل', icon: Type },
    { id: 'verse-letters', label: 'توزيع الحروف بالآيات', icon: BarChart2 },
    { id: 'verse-heatmap', label: 'خريطة الكثافة المعجمية', icon: Flame },
    { id: 'words', label: 'بصمة الكلمات والمعجم', icon: BookOpen },
    { id: 'ayahs', label: 'بصمة الآيات والقوافي', icon: Activity },
    { id: 'golden', label: 'النسبة الذهبية والاتزان', icon: Sparkles },
    { id: 'similarity', label: 'التشابه والعلاقات', icon: Network },
  ] as const;

  const macroSummaryItems = [
    {
      label: 'الآيات',
      value: surah.totalAyahs.toLocaleString('en-US'),
      sub: undefined as string | undefined,
      accent: false,
    },
    {
      label: 'الكلمات القرآنية',
      value: surah.totalWords.toLocaleString('en-US'),
      sub:
        isSplitActive && surah.totalAnalyticalUnits !== undefined
          ? `${surah.totalAnalyticalUnits.toLocaleString('en-US')} وحدة تحليلية`
          : undefined,
      accent: false,
    },
    {
      label: 'الحروف',
      value: surah.totalChars.toLocaleString('en-US'),
      sub: undefined as string | undefined,
      accent: true,
    },
    {
      label: 'المفردات الفريدة',
      value: (isSplitActive
        ? (surah.uniqueAnalyticalUnitsCount ?? surah.uniqueWordsCount)
        : surah.uniqueWordsCount
      ).toLocaleString('en-US'),
      sub: undefined as string | undefined,
      accent: false,
    },
  ];

  const maxLetterPct = Math.max(...lettersData.map(l => l.plainPercent), 1);

  return (
    <div className="w-full space-y-4 pb-16">

      {/* 1. Compact Top Workspace Navigation Bar */}
      <ResearchCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <ResearchButton
            id="surah-analysis-back-btn"
            type="button"
            variant="primary"
            size="sm"
            onClick={handleBack}
            icon={<ArrowRight className="w-4 h-4 text-[#C5A16A]" />}
            title="الرجوع إلى القائمة السابقة (Escape)"
          >
            <span>الرجوع إلى القائمة</span>
          </ResearchButton>

          <div className="h-5 w-px bg-[#DED8C9] dark:bg-[#33433F] hidden sm:block" />

          {/* Prev / Surah Selector / Next Stepper */}
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => prevSurah && onSelectSurah(prevSurah)}
              disabled={!prevSurah}
              className={`px-2.5 py-1.5 rounded-[6px] border flex items-center gap-1 transition-colors whitespace-nowrap ${
                prevSurah
                  ? 'bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#192826] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer'
                  : 'opacity-40 cursor-not-allowed border-[#E8E2D6] dark:border-[#23302D] text-[#7B8885]'
              }`}
              title="السورة السابقة"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="hidden md:inline font-sans-arabic">{prevSurah?.name || 'البداية'}</span>
            </button>

            <select
              aria-label="اختيار السورة"
              value={surah.number}
              onChange={(e) => {
                const num = Number(e.target.value);
                const target = allSurahs.find(s => s.number === num);
                if (target) onSelectSurah(target);
              }}
              className="bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] text-sm font-heading font-bold text-[#1A5C5C] dark:text-[#C5A16A] px-2.5 py-1 rounded-[6px] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] cursor-pointer max-w-[160px] sm:max-w-[210px]"
            >
              {allSurahs.map(s => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.name} ({s.totalAyahs} آية)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => nextSurah && onSelectSurah(nextSurah)}
              disabled={!nextSurah}
              className={`px-2.5 py-1.5 rounded-[6px] border flex items-center gap-1 transition-colors whitespace-nowrap ${
                nextSurah
                  ? 'bg-[#F7F4EA] dark:bg-[#101817] hover:bg-[#EFECE2] dark:hover:bg-[#192826] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer'
                  : 'opacity-40 cursor-not-allowed border-[#E8E2D6] dark:border-[#23302D] text-[#7B8885]'
              }`}
              title="السورة التالية"
            >
              <span className="hidden md:inline font-sans-arabic">{nextSurah?.name || 'النهاية'}</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {activeTab !== 'similarity' && exportScopes.length > 0 && (
            <ExportMenu
              scopes={exportScopes}
              buttonLabel="تصدير التبويب"
              size="sm"
              variant="secondary"
              fileName={`سورة-${surah.number}-${activeTab}`}
            />
          )}
          {onOpenInReader && (
            <ResearchButton
              id="read-surah-in-quran-btn"
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenInReader(surah.number)}
              icon={<BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />}
              title="فتح وقراءة نص السورة في المصحف الشريف"
            >
              <span className="hidden sm:inline">قراءة في المصحف</span>
              <span className="sm:hidden">المصحف</span>
            </ResearchButton>
          )}
          <ResearchButton
            id="compare-this-surah-btn"
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onCompareWith(surah.number)}
            icon={<GitCompare className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A]" />}
            title="تحليل هذه السورة مع سورة أخرى (سورة مع سورة)"
          >
            <span className="hidden sm:inline">سورة مع سورة</span>
            <span className="sm:hidden">مقارنة</span>
          </ResearchButton>
        </div>
      </ResearchCard>

      {/* 2. Surah Identity Banner (Zero-Pill Clean Metadata + Macro Figures) */}
      <ResearchCard withCorners padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            {/* Manuscript Number Frame */}
            <div
              className="w-12 h-12 rounded-[8px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#B8935F]/60 dark:border-[#C5A16A]/50 flex items-center justify-center text-[#1A5C5C] dark:text-[#C5A16A] font-bold font-mono tabular-nums text-xl shrink-0"
              title={`سورة رقم ${surah.number}`}
            >
              {surah.number}
            </div>

            <div className="min-w-0 space-y-1">
              <h1 className="font-cat-large-display-resp font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] leading-tight">
                {formatSurahName(surah.name)}
              </h1>

              {/* Pure Unboxed Metadata with Golden Dot Separators */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                <span className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A]">
                  {surah.isMeccan ? 'مكية' : 'مدنية'}
                </span>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span title={clusterInfo.tooltip}>{clusterInfo.shortLabel}</span>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  ترتيب النزول: {surah.revelationOrder || surah.number}
                </span>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span title={`المعيار الإحصائي المطبق مركزياً: ${activeProfile.name}`}>
                  المعيار: {activeProfile.name}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                <span>{surah.englishName}</span>
                <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                <span>{surah.englishNameTranslation}</span>
              </div>
            </div>
          </div>

          {/* 4 Unified Macro Figures */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full lg:w-auto font-mono">
            {macroSummaryItems.map((item) => (
              <div
                key={item.label}
                className="px-3 py-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] text-right min-w-[104px]"
              >
                <span className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic block text-[11px]">
                  {item.label}
                </span>
                <strong
                  className={`text-base font-bold tabular-nums block mt-0.5 ${
                    item.accent
                      ? 'text-[#8C6B37] dark:text-[#C5A16A]'
                      : 'text-[#1A5C5C] dark:text-[#F4F0E7]'
                  }`}
                >
                  {item.value}
                </strong>
                {item.sub && (
                  <span className="block text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5 truncate" title={splitUnitLabel}>
                    {item.sub}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </ResearchCard>

      {/* 3. Mobile / Tablet Compact Horizontal Switcher (< lg) */}
      {(() => {
        const activeToolIndex = subTools.findIndex((t) => t.id === activeTab);
        const prevTool = activeToolIndex > 0 ? subTools[activeToolIndex - 1] : null;
        const nextTool = activeToolIndex >= 0 && activeToolIndex < subTools.length - 1 ? subTools[activeToolIndex + 1] : null;

        return (
          <div className="lg:hidden space-y-2">
            <div className="p-1.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex items-center gap-1">
              <button
                type="button"
                onClick={() => prevTool && setActiveTab(prevTool.id)}
                disabled={!prevTool}
                aria-label="الأداة السابقة"
                title={prevTool ? `الأداة السابقة: ${prevTool.label}` : 'الأداة الأولى'}
                className={`p-1.5 rounded-[6px] border shrink-0 transition-colors ${
                  prevTool
                    ? 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] cursor-pointer'
                    : 'border-transparent text-[#7B8885]/40 dark:text-[#8B9B96]/40 cursor-not-allowed'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div
                className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none"
                role="tablist"
                aria-label="أدوات بصمة السورة"
              >
                {subTools.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={`mobile-${t.id}`}
                      ref={(el) => {
                        mobileTabRefs.current[t.id] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-sans-arabic whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs'
                          : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] dark:hover:bg-[#172322]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => nextTool && setActiveTab(nextTool.id)}
                disabled={!nextTool}
                aria-label="الأداة التالية"
                title={nextTool ? `الأداة التالية: ${nextTool.label}` : 'الأداة الأخيرة'}
                className={`p-1.5 rounded-[6px] border shrink-0 transition-colors ${
                  nextTool
                    ? 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] cursor-pointer'
                    : 'border-transparent text-[#7B8885]/40 dark:text-[#8B9B96]/40 cursor-not-allowed'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end">
              <ResearchButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShowMetricsStrip(true)}
                icon={<SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A]" />}
              >
                <span>المقاييس الإضافية ({preferredMetrics.length})</span>
              </ResearchButton>
            </div>
          </div>
        );
      })()}

      {/* 4. Asymmetric Workspace: Sticky RTL Sidebar + Focused Main Viewport */}
      <div className="flex flex-col lg:flex-row items-start gap-4">
        <aside
          className="hidden lg:flex flex-col w-60 xl:w-64 shrink-0 sticky top-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] p-2.5 space-y-2"
          aria-label="أدوات بصمة السورة"
        >
          <div className="px-2 py-1 text-[11px] font-sans-arabic font-bold text-[#53605E] dark:text-[#B7C1BC] border-b border-[#DED8C9] dark:border-[#33433F]">
            أدوات بصمة السورة
          </div>

          <nav className="space-y-1" role="tablist" aria-label="أدوات تحليل بصمة السورة">
            {subTools.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  id={`modal-tab-${t.id}`}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(t.id)}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-xs font-sans-arabic text-right transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold shadow-2xs'
                      : 'text-[#0F1419] dark:text-[#C7CEC9] hover:bg-[#EFECE2] dark:hover:bg-[#172322] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-[#C5A16A]' : 'text-[#53605E] dark:text-[#B7C1BC]'
                    }`}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer: Extended Metrics Drawer Trigger */}
          <div className="pt-2 mt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
            <button
              id="toggle-surah-metrics-strip-btn"
              type="button"
              onClick={() => setShowMetricsStrip(true)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-xs font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60 transition-colors cursor-pointer"
              title="فتح لوحة المقاييس الإحصائية الإضافية وتخصيصها"
            >
              <span className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8935F] dark:text-[#C5A16A] shrink-0" />
                <span className="truncate font-medium">المقاييس الإضافية</span>
              </span>
              <span className="font-mono text-[10px] tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                {preferredMetrics.length}
              </span>
            </button>
          </div>
        </aside>

        {/* Focused Main Viewport Stage */}
        <div className="flex-1 min-w-0 w-full space-y-4">

          {/* TAB 1: LETTERS & DIACRITICS FINGERPRINT */}
          {activeTab === 'letters' && (
            <div className="space-y-4">
              <ResearchCard withCorners padding="md">
                <SectionHeader
                  title="بصمة الحروف والتشكيل"
                  subtitle={`التوزيع التكراري للحروف (${activeLetters.length} فئة) بالرسم المجرد والمشكل وطبقة الحركات`}
                  className="mb-4"
                  action={
                    <SegmentedControl
                      size="sm"
                      value={letterSortBy}
                      onChange={(val) => setLetterSortBy(val)}
                      options={[
                        { value: 'frequency', label: 'حسب التكرار' },
                        { value: 'alphabet', label: 'الترتيب الأبجدي' },
                      ]}
                    />
                  }
                />

                {/* Absent Letters Summary */}
                <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#33433F] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-5">
                  <div className="flex items-center gap-2.5 text-xs">
                    <span
                      className={`font-mono font-bold tabular-nums text-sm ${
                        surah.letters.absentCount > 0
                          ? 'text-[#BE123C] dark:text-[#F43F5E]'
                          : 'text-[#15803D] dark:text-[#22C55E]'
                      }`}
                    >
                      {surah.letters.absentCount}
                    </span>
                    <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                    <div>
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        الحروف الغائبة عن السورة
                      </span>
                      <span className="text-[#53605E] dark:text-[#B7C1BC] mr-2">
                        {surah.letters.absentCount > 0
                          ? 'لم ترد في متن السورة مطلقاً'
                          : `السورة جامعة لجميع الحروف المعتمدة (${activeLetters.length})`}
                      </span>
                    </div>
                  </div>

                  {(surah.letters?.absentLetters || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(surah.letters?.absentLetters || []).map(letter => (
                        <span
                          key={letter}
                          className="px-2 py-0.5 rounded-[4px] border border-[#BE123C]/25 dark:border-[#F43F5E]/30 bg-[#BE123C]/5 dark:bg-[#F43F5E]/10 text-[#BE123C] dark:text-[#F43F5E] font-heading font-bold text-sm"
                        >
                          {letter}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Letters Frequency Chart */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <h3 className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                      توزيع تردد الحروف بالرسم المجرد
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1A5C5C] dark:bg-[#2B7470]" />
                        <span>تكرار مرتفع (&gt;10٪)</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-[2px] bg-[#B8935F] dark:bg-[#C5A16A]" />
                        <span>تكرار اعتيادي</span>
                      </span>
                    </div>
                  </div>

                  <div className="h-60 w-full pt-1" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={lettersData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                        <XAxis
                          dataKey="letter"
                          stroke={isLight ? '#7B8885' : '#7D8C87'}
                          fontSize={11}
                          tick={{
                            fill: isLight ? '#0F1419' : '#F4F0E7',
                            fontFamily: 'Amiri',
                            fontSize: 13,
                            fontWeight: 'bold'
                          }}
                        />
                        <YAxis
                          stroke={isLight ? '#7B8885' : '#7D8C87'}
                          fontSize={10}
                          tickFormatter={(v) => `${v}%`}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isLight ? '#FFFFFF' : '#162C29',
                            borderColor: isLight ? '#DED8C9' : '#33433F',
                            borderRadius: '6px',
                            color: isLight ? '#0F1419' : '#F4F0E7',
                            fontSize: 'var(--font-small-label)',
                            fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
                            textAlign: 'right',
                            direction: 'rtl',
                            boxShadow: isLight ? '0 4px 10px -2px rgba(15,20,25,0.08)' : 'none'
                          }}
                          formatter={(val: any, _name: any, item: any) => [
                            `${val}% (${item.payload.plainCount.toLocaleString('en-US')} مرة)`,
                            `حرف ${item.payload.letter}`
                          ]}
                        />
                        <Bar dataKey="plainPercent" radius={[2, 2, 0, 0]}>
                          {lettersData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={
                                entry.plainPercent === 0
                                  ? (isLight ? '#BE123C' : '#F43F5E')
                                  : entry.plainPercent > 10
                                    ? (isLight ? '#1A5C5C' : '#2B7470')
                                    : (isLight ? '#B8935F' : '#C5A16A')
                              }
                            />
                          ))}
                        </Bar>
                        {lettersData.length > 0 && (
                          <ChartMidpointMarker
                            y={Number((maxLetterPct / 2).toFixed(1))}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </ResearchCard>

              {/* Side-by-side Letters Table: Plain vs Vocalized */}
              <ResearchCard padding="none" className="overflow-hidden">
                <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    مقارنة الرسم المجرد بالنص المشكّل
                  </h3>
                  <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    <span>{surah.letters.totalLettersPlain.toLocaleString('en-US')} مجرد</span>
                    <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                    <span>{surah.letters.totalLettersVocalized.toLocaleString('en-US')} مشكّل</span>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="sticky top-0 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[11px]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">الحرف</th>
                        <th className="px-3 py-2 font-semibold">تكرار المجرد</th>
                        <th className="px-3 py-2 font-semibold">نسبة المجرد</th>
                        <th className="px-3 py-2 font-semibold">تكرار المشكّل</th>
                        <th className="px-3 py-2 font-semibold">نسبة المشكّل</th>
                        <th className="px-3 py-2 font-semibold">التمثيل النسبي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {lettersData.map((row) => (
                        <tr
                          key={row.letter}
                          className="hover:bg-[#F7F4EA] dark:hover:bg-[#192826] transition-colors"
                        >
                          <td className="px-3 py-2 font-bold font-heading text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                            {row.letter}
                          </td>
                          <td className="px-3 py-2 font-semibold">
                            {row.plainCount.toLocaleString('en-US')}
                          </td>
                          <td className="px-3 py-2 text-[#1A5C5C] dark:text-[#79A9A0]">
                            {row.plainPercent}%
                          </td>
                          <td className="px-3 py-2">
                            {row.vocalizedCount.toLocaleString('en-US')}
                          </td>
                          <td className="px-3 py-2 text-[#8C6B37] dark:text-[#C5A16A]">
                            {row.vocalizedPercent}%
                          </td>
                          <td className="px-3 py-2">
                            <div
                              className="w-24 bg-[#E8E2D6] dark:bg-[#23302D] rounded-[2px] h-1.5 overflow-hidden"
                              title={`${row.plainPercent}%`}
                            >
                              <div
                                className="bg-[#1A5C5C] dark:bg-[#2B7470] h-full rounded-[2px]"
                                style={{
                                  width: `${Math.min(100, Math.max(0, Number(row.plainPercent) || 0))}%`
                                }}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ResearchCard>

              {/* Diacritics Layer */}
              <ResearchCard padding="md">
                <SectionHeader
                  title="طبقة التشكيل والحركات"
                  subtitle={`إحصاء علامات الضبط في النص المشكّل الكامل · الإجمالي: ${surah.diacritics.total.toLocaleString('en-US')}`}
                  className="mb-3"
                />

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {diacriticsList.map(d => {
                    const pct = surah.diacritics.total > 0 ? ((d.count / surah.diacritics.total) * 100).toFixed(1) : '0';
                    const barWidth = isNaN(Number(pct)) || !isFinite(Number(pct)) ? 0 : Math.min(100, Math.max(0, Number(pct)));
                    return (
                      <div
                        key={d.label}
                        className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] space-y-1.5"
                      >
                        <div className="text-xs font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
                          {d.label}
                        </div>
                        <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                          <span className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {d.count.toLocaleString('en-US')}
                          </span>
                          <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                            {pct}%
                          </span>
                        </div>
                        <div className="w-full bg-[#E8E2D6] dark:bg-[#23302D] h-1 rounded-[2px] overflow-hidden">
                          <div
                            className="h-full rounded-[2px]"
                            style={{ width: `${barWidth}%`, backgroundColor: d.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ResearchCard>
            </div>
          )}

          {/* TAB 2: WORDS FINGERPRINT */}
          {activeTab === 'words' && (
            <div className="space-y-4">
              {/* USER-CONTROLLED CUSTOM LEXICAL FILTERS & NORMALIZATION PANEL */}
              <LexicalFilterControlPanel
                options={lexicalOptions}
                onChange={setLexicalOptions}
                activeSurahsCount={1}
                normalizationLevel={effectiveNormLevel}
                onChangeNormalizationLevel={setNormalizationLevel}
              />

              {/* Word Metrics Grid - 6 Computational Linguistics Metrics */}
              {(() => {
                const isFilteredMode = effectiveLexicalOptions.ttrCalculationMode === 'filtered';
                const totalN = surahLexicalResult?.displayTotalTokens ?? surah.totalWords ?? 1;
                const uniqueV = surahLexicalResult?.displayUniqueWords ?? surah.uniqueWordsCount ?? 0;
                const guiraudScore = surahLexicalResult
                  ? surahLexicalResult.guiraudIndex.toFixed(2)
                  : (totalN > 0 ? (uniqueV / Math.sqrt(totalN)).toFixed(2) : '0.00');
                const herdanScore = surahLexicalResult
                  ? surahLexicalResult.herdanC.toFixed(3)
                  : (totalN > 1 && uniqueV > 0 ? (Math.log(uniqueV) / Math.log(totalN)).toFixed(3) : '1.000');

                return (
                  <ResearchCard withCorners padding="md" className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
                        <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
                          {isFilteredMode ? 'الوحدات المُصفّاة (N)' : 'إجمالي الوحدات (N)'}
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
                          {totalN.toLocaleString('en-US')}
                        </div>
                        <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                          {isFilteredMode
                            ? `بعد إقصاء ${surahLexicalResult?.excludedTokensCount ?? 0} من ${surahLexicalResult?.totalOriginalTokens ?? totalN}`
                            : (surahLexicalResult?.excludedTokensCount ?? 0) > 0
                              ? `شامل · المُصفّى: ${surahLexicalResult?.totalFilteredTokens}`
                              : isSplitActive && surahLexicalResult
                                ? `${surahLexicalResult.totalSpellingWords} كلمة ← ${surahLexicalResult.totalAnalyticalUnits} وحدة`
                                : 'وفق المعيار النشط'}
                        </div>
                      </div>

                      <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
                        <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
                          {isFilteredMode ? 'المفردات المُصفّاة (V)' : 'المفردات الفريدة (V)'}
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] mt-0.5">
                          {uniqueV.toLocaleString('en-US')}
                        </div>
                        <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                          {effectiveNormLevel === 'L5' ? 'المستوى القياسي L5' : 'المستوى L3'}
                          {!isFilteredMode && (surahLexicalResult?.excludedTokensCount ?? 0) > 0
                            ? ` · المُصفّى: ${surahLexicalResult?.uniqueFilteredWords}`
                            : ''}
                        </div>
                      </div>

                      <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
                        <div className="text-[11px] font-sans-arabic font-medium text-[#8C6B37] dark:text-[#C5A16A]">
                          {isFilteredMode ? 'تنوع TTR (مُصفّى)' : 'تنوع TTR (شامل)'}
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A] mt-0.5">
                          {surahLexicalResult.activeTTR}%
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                          (V ÷ N) × 100
                        </div>
                      </div>

                      <div className="p-3 rounded-[6px] border border-[#1A5C5C]/30 dark:border-[#2B7470]/45 bg-[#E8F1EF] dark:bg-[#163331]">
                        <div className="text-[11px] font-sans-arabic font-semibold text-[#1A5C5C] dark:text-[#79A9A0]">
                          مؤشر جيراود المعدّل (R)
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5">
                          {guiraudScore}
                        </div>
                        <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                          V ÷ √N
                        </div>
                      </div>

                      <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
                        <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
                          مؤشر هيردان (C)
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] mt-0.5">
                          {herdanScore}
                        </div>
                        <div className="text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                          log(V) ÷ log(N)
                        </div>
                      </div>

                      <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817]">
                        <div className="text-[11px] font-sans-arabic font-medium text-[#53605E] dark:text-[#B7C1BC]">
                          متوسط طول الكلمة
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
                          {surah.avgWordLength}
                        </div>
                        <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                          حرف لكل كلمة
                        </div>
                      </div>
                    </div>

                    {/* Concise Academic Distinction Notice */}
                    <div className="px-3 py-2.5 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#24221B] text-[11px] font-sans-arabic leading-relaxed text-[#0F1419] dark:text-[#F4F0E7] flex items-start gap-2">
                      <Info className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A] shrink-0 mt-0.5" />
                      <p>
                        ينخفض TTR الشامل في السور الطويلة تبعاً لقانون هيبس؛ لذا يُنصح لمقارنة السور باعتماد <strong>مؤشر جيراود المعدّل (R)</strong> أو التحويل إلى وضع <strong>TTR المُصفّى</strong>.
                      </p>
                    </div>
                  </ResearchCard>
                );
              })()}

              {/* Top Most Frequent Words Table */}
              <ResearchCard padding="none" className="overflow-hidden">
                <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                      الكلمات الأكثر تكراراً في السورة
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      <span className="font-mono tabular-nums">
                        {surahLexicalResult.topWords.length} من أصل {surahLexicalResult.uniqueFilteredWords} مفردة ({surahLexicalResult.totalFilteredTokens} وحدة)
                      </span>
                      <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                      <span>{effectiveNormLevel}</span>
                      <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                      <span>{splitUnitLabel}</span>
                      <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                      <span className="text-[#8C6B37] dark:text-[#C5A16A]">
                        اضغط على أي كلمة لعرض آياتها
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    أعلى {lexicalOptions.topWordsCount} كلمات
                  </span>
                </div>

                {surahLexicalResult.topWords.length === 0 ? (
                  <div className="p-6 text-center text-xs font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">
                    لا توجد كلمات مطابقة للمعايير المحددة حالياً. جرّب تخفيف الفلاتر أو إعادة ضبطها.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[11px]">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">#</th>
                          <th className="px-3 py-2.5 font-semibold">الكلمة / الوحدة المعجمية</th>
                          <th className="px-3 py-2.5 font-semibold">التكرار</th>
                          <th className="px-3 py-2.5 font-semibold">النسبة المئوية</th>
                          <th className="px-3 py-2.5 font-semibold">طول الكلمة</th>
                          <th className="px-3 py-2.5 font-semibold">الصيغ المدمجة</th>
                          <th className="px-3 py-2.5 font-semibold">التمثيل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] font-mono tabular-nums text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
                        {surahLexicalResult.topWords.map((item, idx) => (
                          <tr
                            key={idx}
                            onClick={() => setSelectedWordForModal({ word: item.word, wordItem: item })}
                            className="cursor-pointer transition-colors group hover:bg-[#F7F4EA] dark:hover:bg-[#192826]"
                            title={`انقر لعرض الآيات التي تحتوي على «${item.word}» حصراً في ${formatSurahName(surah.name)}`}
                          >
                            <td className="px-3 py-2 text-[#7B8885] dark:text-[#8B9B96]">{idx + 1}</td>
                            <td className="px-3 py-2 font-bold font-heading text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                              <div className="flex items-center justify-between gap-2">
                                <span>{item.word}</span>
                                <span className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] font-sans-arabic font-normal opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1">
                                  <BookOpen className="w-3 h-3" />
                                  <span>عرض الآيات</span>
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2 font-bold">{item.count.toLocaleString('en-US')}</td>
                            <td className="px-3 py-2 text-[#1A5C5C] dark:text-[#79A9A0]">{item.percentage}%</td>
                            <td className="px-3 py-2 text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">{item.word.length} حروف</td>
                            <td className="px-3 py-2">
                              {item.mergedVariants && item.mergedVariants.length > 1 ? (
                                <div className="flex flex-wrap gap-1">
                                  {item.mergedVariants.map((v, vIdx) => (
                                    <span
                                      key={vIdx}
                                      className="px-1.5 py-0.5 rounded-[4px] text-[10px] bg-[#E8F1EF] dark:bg-[#163331] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 dark:border-[#2B7470]/40"
                                    >
                                      {v.variant} ({v.count})
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="opacity-40">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <div className="w-24 bg-[#E8E2D6] dark:bg-[#23302D] rounded-[2px] h-1.5 overflow-hidden">
                                <div
                                  className="bg-[#1A5C5C] dark:bg-[#2B7470] h-full rounded-[2px]"
                                  style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }}
                                />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </ResearchCard>
            </div>
          )}

          {/* TAB 3: AYAHS FINGERPRINT */}
          {activeTab === 'ayahs' && (
            <div className="space-y-4">
              {/* Shortest & Longest Verses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Shortest */}
                <ResearchCard padding="md" className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                    <span className="text-sm font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0]">
                      أقصر آية في السورة
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      الآية {surah.ayahs.shortestAyah.numberInSurah}
                    </span>
                  </div>
                  <div
                    className="quran-ayah-container p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] font-quran text-lg leading-[2.2] sm:leading-[2.5] text-right select-text text-[#0F1419] dark:text-[#F4F0E7]"
                    dir="rtl"
                  >
                    {surah.ayahs.shortestAyah.textUthmani}
                    <span className="inline-flex align-middle mr-2 select-none">
                      <VerseNumberMedallion number={surah.ayahs.shortestAyah.numberInSurah} />
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                    <span className="font-mono tabular-nums">
                      {surah.ayahs.shortestAyah.wordCount} كلمة قرآنية
                    </span>
                    {isSplitActive && surah.ayahs.shortestAyah.analyticalUnitCount !== undefined && (
                      <>
                        <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {surah.ayahs.shortestAyah.analyticalUnitCount} وحدة تحليلية
                        </span>
                      </>
                    )}
                    <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {surah.ayahs.shortestAyah.charCount} حرف
                    </span>
                  </div>
                </ResearchCard>

                {/* Longest */}
                <ResearchCard padding="md" className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                    <span className="text-sm font-bold font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                      أطول آية في السورة
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      الآية {surah.ayahs.longestAyah.numberInSurah}
                    </span>
                  </div>
                  <div
                    className="quran-ayah-container p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] font-quran text-base leading-[2.4] sm:leading-[2.6] text-right select-text text-[#0F1419] dark:text-[#F4F0E7]"
                    dir="rtl"
                  >
                    {surah.ayahs.longestAyah.textUthmani}
                    <span className="inline-flex align-middle mr-2 select-none">
                      <VerseNumberMedallion number={surah.ayahs.longestAyah.numberInSurah} />
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                    <span className="font-mono tabular-nums">
                      {surah.ayahs.longestAyah.wordCount} كلمة قرآنية
                    </span>
                    {isSplitActive && surah.ayahs.longestAyah.analyticalUnitCount !== undefined && (
                      <>
                        <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {surah.ayahs.longestAyah.analyticalUnitCount} وحدة تحليلية
                        </span>
                      </>
                    )}
                    <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {surah.ayahs.longestAyah.charCount} حرف
                    </span>
                  </div>
                </ResearchCard>
              </div>

              {/* Verse Length Distribution Histogram & Statistical Analysis Component */}
              <VerseLengthHistogram
                surah={surah}
                ayahs={currentAyahs}
                onExportStateChange={setVerseLengthsSnap}
              />

              {/* Verse Endings & Rhymes */}
              <ResearchCard padding="md" className="space-y-3">
                <SectionHeader
                  title="نمط فواصل الآيات والقوافي الصوتية"
                  subtitle="المقاطع الصوتية والنهايات التي تختم بها آيات السورة · انقر على أي فاصلة لعرض آياتها"
                  className="mb-3"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {(surah.ayahs?.verseEndings || []).map((rhyme, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedRhymeForModal({
                        rhymeTitle: rhyme.pattern,
                        rhymeValue: rhyme.pattern,
                        expectedCount: rhyme.count,
                        expectedPercentage: rhyme.percentage
                      })}
                      className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] hover:border-[#1A5C5C]/60 dark:hover:border-[#2B7470]/60 flex items-center justify-between gap-2 transition-colors cursor-pointer group text-right"
                      title={`انقر لعرض آيات قافية «${rhyme.pattern}» في ${formatSurahName(surah.name)} (${rhyme.count} آية)`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-heading font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A] bg-[#E8F1EF] dark:bg-[#163331] px-2.5 py-0.5 rounded-[4px] border border-[#1A5C5C]/20 dark:border-[#2B7470]/40 group-hover:bg-[#1A5C5C] group-hover:text-[#F4F0E7] dark:group-hover:bg-[#2B7470] transition-colors shrink-0">
                          {rhyme.pattern}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                            {rhyme.count} آية
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                            {rhyme.percentage}% من السورة
                          </div>
                        </div>
                      </div>
                      <Eye className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                    </button>
                  ))}
                </div>
              </ResearchCard>
            </div>
          )}

          {/* TAB: PER-VERSE LETTER DISTRIBUTION (توزيع الحروف عبر آيات السورة) */}
          {activeTab === 'verse-letters' && (
            <div className="space-y-4">
              <SurahVerseLetterDistribution 
                ayahs={currentAyahs} 
                surahName={surah.name} 
                surahNumber={surah.number}
                onExportStateChange={setVerseLettersSnap}
              />
            </div>
          )}

          {/* TAB: VERSE WORD FREQUENCY HEATMAP (خريطة الكثافة المعجمية للآيات) */}
          {activeTab === 'verse-heatmap' && (
            <div className="space-y-4">
              <VerseHeatmap
                surah={surah}
                ayahs={currentAyahs}
                onOpenInReader={onOpenInReader}
                allSurahs={allSurahs}
                onSelectSurah={onSelectSurah}
                hideSurahSelector={true}
                onExportStateChange={setVerseHeatmapSnap}
              />
            </div>
          )}

          {/* TAB: GOLDEN RATIO & GEOMETRIC HARMONY (النسبة الذهبية والتناسب الهندسي) */}
          {activeTab === 'golden' && goldenMetrics && (
            <SurahGoldenRatioSection 
              surah={surah} 
              goldenMetrics={goldenMetrics} 
              isLight={isLight} 
              onOpenInReader={onOpenInReader} 
              activeProfile={activeProfile}
            />
          )}

          {/* TAB 4: SIMILARITY & RELATIONS */}
          {activeTab === 'similarity' && (
            <div className="space-y-4">
              <SurahSimilarityExplorer
                baseSurah={surah}
                allSurahs={allSurahs}
                similarityMatrix={similarityMatrix}
                onSelectSurah={onSelectSurah}
                onCompareWith={onCompareWith}
                titlePrefix="معايير قياس التشابه والعلاقات مع"
              />

              {/* Mathematical Clustering Info */}
              <ResearchCard padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h5 className="text-xs font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A]">
                    موقع السورة في الفضاء المتجهي للأبجدية
                  </h5>
                  <div className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>الإحداثيات الثنائية (PCA 2D):</span>
                    <MathTooltip metricId="pcaCoordinates" value={`X: ${surah.pcaCoordinates.x}, Y: ${surah.pcaCoordinates.y}`}>
                      <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        X: {surah.pcaCoordinates.x}
                      </span>
                      <span className="text-[#B8935F] dark:text-[#C5A16A] mx-1" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                        Y: {surah.pcaCoordinates.y}
                      </span>
                    </MathTooltip>
                  </div>
                </div>
                {(() => {
                  const clusterInfo = getSurahClusterDisplayInfo(surah.number);
                  return (
                    <div
                      className="text-xs font-sans-arabic font-bold text-[#8C6B37] dark:text-[#C5A16A] shrink-0"
                      title={clusterInfo.tooltip}
                    >
                      العنقود: {clusterInfo.shortLabel}
                    </div>
                  );
                })()}
              </ResearchCard>
            </div>
          )}

        </div>
      </div>

      {/* Extended Statistical Metrics Drawer */}
      <LabDrawer
        id="surah-metrics-drawer"
        isOpen={showMetricsStrip}
        onClose={() => {
          setShowMetricsStrip(false);
          setShowMetricConfig(false);
        }}
        title={`المقاييس الإحصائية · ${formatSurahName(surah.name)}`}
        subtitle="المؤشرات التفصيلية للسورة وفق المعيار الإحصائي النشط مع إمكانية التخصيص"
        icon={<SlidersHorizontal className="w-4 h-4" />}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
          <span className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
            المعروضة حالياً: <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{preferredMetrics.length}</strong> مقاييس
          </span>
          <ResearchButton
            type="button"
            variant={showMetricConfig ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShowMetricConfig(prev => !prev)}
            icon={<Settings className="w-3.5 h-3.5" />}
          >
            <span>{showMetricConfig ? 'إغلاق التخصيص' : 'تخصيص المقاييس الظاهرة'}</span>
          </ResearchButton>
        </div>

        {showMetricConfig && (
          <div className="p-3 rounded-[8px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                اختر المقاييس المراد عرضها:
              </span>
              <div className="flex items-center gap-1.5">
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreferredMetrics(AVAILABLE_METRICS.map(m => m.id))}
                >
                  تحديد الكل
                </ResearchButton>
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreferredMetrics(DEFAULT_METRIC_IDS)}
                  icon={<RotateCcw className="w-3 h-3 text-[#B8935F] dark:text-[#C5A16A]" />}
                >
                  الافتراضي
                </ResearchButton>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {AVAILABLE_METRICS.map(metric => {
                const isSelected = preferredMetrics.includes(metric.id);
                return (
                  <button
                    key={metric.id}
                    type="button"
                    onClick={() => toggleMetric(metric.id)}
                    className={`p-2.5 rounded-[6px] text-right border flex items-start justify-between gap-2 transition-colors text-xs cursor-pointer min-w-0 ${
                      isSelected
                        ? 'bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C]/50 dark:border-[#2B7470]/60 text-[#0F1419] dark:text-[#F4F0E7]'
                        : 'bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#B8935F]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold font-sans-arabic">{metric.label}</div>
                      <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] truncate mt-0.5">
                        {metric.description}
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-[3px] flex items-center justify-center shrink-0 mt-0.5 border ${
                        isSelected
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7]'
                          : 'border-[#DED8C9] dark:border-[#33433F] bg-transparent text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {preferredMetrics.map(id => {
            const metricDef = AVAILABLE_METRICS.find(m => m.id === id);
            if (!metricDef) return null;
            const value = metricDef.getValue(surah, goldenMetrics, isSplitActive);
            const formattedValue = `${value}${metricDef.suffix ? ` ${metricDef.suffix}` : ''}`;

            const cardContent = (
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#1A5C5C]/45 dark:hover:border-[#2B7470]/60 transition-colors text-right min-w-0">
                <div className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] truncate">
                  {metricDef.label}
                </div>
                <div className="text-base font-bold font-mono tabular-nums mt-1 text-[#1A5C5C] dark:text-[#C5A16A] truncate">
                  {value}
                  {metricDef.suffix && (
                    <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] font-normal mr-1">
                      {metricDef.suffix}
                    </span>
                  )}
                </div>
              </div>
            );

            return metricDef.mathMetricId ? (
              <div key={metricDef.id} className="w-full min-w-0">
                <MathTooltip
                  metricId={metricDef.mathMetricId}
                  value={formattedValue}
                  showUnderline={true}
                  wrapperClassName="w-full block min-w-0"
                >
                  {cardContent}
                </MathTooltip>
              </div>
            ) : (
              <div key={metricDef.id} className="w-full min-w-0" title={metricDef.description}>
                {cardContent}
              </div>
            );
          })}
        </div>
      </LabDrawer>

      {/* EXCLUSIVE WORD VERSES MODAL */}
      {selectedWordForModal && (
        <WordVersesModal
          isOpen={Boolean(selectedWordForModal)}
          onClose={() => setSelectedWordForModal(null)}
          word={selectedWordForModal.word}
          wordItem={selectedWordForModal.wordItem}
          surahName={surah.name}
          surahNumber={surah.number}
          totalSurahAyahs={surah.totalAyahs}
          corpusSurah={corpus?.find(c => c.number === surah.number)}
          lexicalOptions={effectiveLexicalOptions}
          normalizationLevel={effectiveNormLevel}
          activeProfile={activeProfile}
          onOpenInReader={onOpenInReader}
        />
      )}

      {/* INTERACTIVE RHYME VERSES MODAL */}
      {selectedRhymeForModal && (
        <RhymeVersesModal
          isOpen={Boolean(selectedRhymeForModal)}
          onClose={() => setSelectedRhymeForModal(null)}
          rhymeTitle={selectedRhymeForModal.rhymeTitle}
          rhymeValue={selectedRhymeForModal.rhymeValue}
          rhymeType="pattern"
          surahNumber={surah.number}
          surahName={surah.name}
          expectedCount={selectedRhymeForModal.expectedCount}
          expectedPercentage={selectedRhymeForModal.expectedPercentage}
          onOpenInReader={onOpenInReader}
        />
      )}
    </div>
  );
};

export const SurahDetailView = SurahDetailModal;
