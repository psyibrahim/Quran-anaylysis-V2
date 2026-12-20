import React, { useState, useMemo } from 'react';
import { 
  Search, 
  ArrowUpDown, 
  LayoutGrid, 
  List, 
  BookOpen, 
  GitCompare, 
  X, 
  RotateCcw,
  BarChart3,
  Compass,
  TrendingUp,
  CheckCircle2,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff
} from 'lucide-react';
import { SurahData } from '../types';
import { MathTooltip } from './MathTooltip';
import { formatSurahName, formatStatValue } from '../utils/arabic';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  normalizeOrthographicText,
  parseSearchQuery,
} from '../search';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { SAHABA_CLUSTERS, getSurahClusterDisplayInfo } from '../data/sahabaClusters';
import { ResearchCard } from './ui/ResearchCard';
import { ResearchButton } from './ui/ResearchButton';
import { SegmentedControl } from './ui/SegmentedControl';
import { SurahCard } from './SurahCard';
import { useTheme } from '../context/ThemeContext';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { isAnalyticalSplitActive } from '../utils/statisticalStandardsEngine';
import { getHeatmapColorByPercentage, getHeatmapColorByRatio } from '../design/heatmapPalette';
import { ExportMenu } from './export/ExportMenu';
import {
  buildSurahExplorerExportPayload,
  type ExportScopeOption,
} from '../export';

interface SurahExplorerProps {
  surahs: SurahData[];
  onSelectSurah: (surah: SurahData) => void;
  onCompareWith: (surahNumber: number) => void;
  onOpenInReader?: (surahNumber: number) => void;
  onOpenDashboard?: () => void;
}

function normalizeArabic(text: string): string {
  return normalizeOrthographicText(text, DEFAULT_ORTHOGRAPHIC_RULES).text;
}

export type SpectrumMetric = 'ayahs' | 'words' | 'diversity' | 'absent';

const SurahExplorerComponent: React.FC<SurahExplorerProps> = ({
  surahs,
  onSelectSurah,
  onCompareWith,
  onOpenInReader,
  onOpenDashboard
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const corpusContext = useSafeQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const getWords = (s: SurahData) => (isSplitActive ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords);
  const getTTR = (s: SurahData) => (isSplitActive ? (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity) : s.vocabularyDiversity);
  const getAvgWords = (s: SurahData) => (isSplitActive ? (s.avgAyahLengthAnalyticalUnits ?? s.avgAyahLengthWords) : s.avgAyahLengthWords);

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 250);
  const activeSearchTerm = searchTerm ? debouncedSearchTerm : '';
  const [filterType, setFilterType] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [lengthFilter, setLengthFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [featureFilter, setFeatureFilter] = useState<'all' | 'absent' | 'complete' | 'uniform' | 'high-diversity'>('all');
  const [filterCluster, setFilterCluster] = useState<number | 'fatihah' | 'all'>('all');
  const [sortBy, setSortBy] = useState<
    'number' | 'ayahs-desc' | 'ayahs-asc' | 'words-desc' | 'diversity-desc' | 'absent-desc' | 'avg-asc' | 'avg-desc'
  >('number');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(true);
  const [isSpectrumOpen, setIsSpectrumOpen] = useState(true);
  const [spectrumMetric, setSpectrumMetric] = useState<SpectrumMetric>('ayahs');
  const [hoveredSpectrumSurah, setHoveredSpectrumSurah] = useState<SurahData | null>(null);

  const resetAllFilters = () => {
    setSearchTerm('');
    setFilterType('all');
    setLengthFilter('all');
    setFeatureFilter('all');
    setFilterCluster('all');
    setSortBy('number');
  };

  const isAnyFilterActive = 
    searchTerm.trim() !== '' || 
    filterType !== 'all' || 
    lengthFilter !== 'all' || 
    featureFilter !== 'all' || 
    filterCluster !== 'all' ||
    sortBy !== 'number';

  const activeAdvancedCount = 
    (lengthFilter !== 'all' ? 1 : 0) + 
    (featureFilter !== 'all' ? 1 : 0) + 
    (filterCluster !== 'all' ? 1 : 0);

  // Global Macro Summary Statistics across all 114 Surahs
  const corpusSummary = useMemo(() => {
    let grandAyahs = 0;
    let grandWords = 0;
    let grandChars = 0;
    let meccanCount = 0;
    let medinanCount = 0;
    let completeCount = 0;
    let absentCount = 0;
    let maxAyahsSurah = surahs[0];
    let maxWordsSurah = surahs[0];
    let maxDiversitySurah = surahs[0];

    surahs.forEach((s) => {
      const sWords = getWords(s);
      const sTTR = getTTR(s);
      grandAyahs += s.totalAyahs;
      grandWords += sWords;
      grandChars += s.totalChars;

      if (s.isMeccan) meccanCount++;
      else medinanCount++;

      if (s.letters.absentCount === 0) completeCount++;
      else absentCount++;

      if (s.totalAyahs > (maxAyahsSurah?.totalAyahs || 0)) maxAyahsSurah = s;
      if (sWords > (maxWordsSurah ? getWords(maxWordsSurah) : 0)) maxWordsSurah = s;
      if (sTTR > (maxDiversitySurah ? getTTR(maxDiversitySurah) : 0)) maxDiversitySurah = s;
    });

    return {
      totalSurahs: surahs.length,
      grandAyahs,
      grandWords,
      grandChars,
      meccanCount,
      medinanCount,
      completeCount,
      absentCount,
      maxAyahsSurah,
      maxWordsSurah,
      maxDiversitySurah
    };
  }, [surahs, isSplitActive]);

  const filteredSurahs = useMemo(() => {
    const rawSearch = activeSearchTerm.trim();
    const normSearch = normalizeArabic(rawSearch);
    const parsedSearch = rawSearch ? parseSearchQuery(activeSearchTerm) : null;

    const isMeccanSearch = normSearch === 'مكي' || normSearch === 'مكيه' || normSearch === 'meccan';
    const isMedinanSearch = normSearch === 'مدني' || normSearch === 'مدنيه' || normSearch === 'medinan';

    return surahs.filter(s => {
      let matchSearch = true;
      if (rawSearch) {
        if (parsedSearch && parsedSearch.kind === 'invalid') {
          matchSearch = false;
        } else if (isMeccanSearch) {
          matchSearch = s.isMeccan;
        } else if (isMedinanSearch) {
          matchSearch = !s.isMeccan;
        } else {
          const normEnglish = s.englishName.toLowerCase();
          const terms = parsedSearch?.terms || [rawSearch];
          const matchNumber = terms.some(t => {
            const cleaned = t.trim().replace(/^#/, '').replace(/^سورة\s+/i, '');
            if (!/^\d+$/.test(cleaned)) return false;
            return s.number === parseInt(cleaned, 10);
          });
          const matchName = getSharedSearchEngine().isTextMatch(s.name, activeSearchTerm, { mode: 'orthographic', dotlessSearch: false });
          const matchEnglish = terms.some(t => normEnglish.includes(t.toLowerCase()));

          matchSearch = matchNumber || matchName || matchEnglish;
        }
      }

      const matchType = filterType === 'all' || s.revelationType === filterType;

      let matchLength = true;
      if (lengthFilter === 'short') matchLength = s.totalAyahs <= 10;
      else if (lengthFilter === 'medium') matchLength = s.totalAyahs > 10 && s.totalAyahs <= 50;
      else if (lengthFilter === 'long') matchLength = s.totalAyahs > 50;

      let matchFeature = true;
      if (featureFilter === 'absent') matchFeature = s.letters.absentCount > 0;
      else if (featureFilter === 'complete') matchFeature = s.letters.absentCount === 0;
      else if (featureFilter === 'uniform') matchFeature = s.isUniform;
      else if (featureFilter === 'high-diversity') matchFeature = getTTR(s) >= 75;

      let matchCluster = true;
      if (filterCluster === 'all') {
        matchCluster = true;
      } else if (filterCluster === 'fatihah') {
        matchCluster = s.number === 1;
      } else {
        const clusterDef = SAHABA_CLUSTERS.find(c => c.id === filterCluster);
        matchCluster = clusterDef ? clusterDef.surahNumbers.includes(s.number) : true;
      }

      return matchSearch && matchType && matchLength && matchFeature && matchCluster;
    }).sort((a, b) => {
      if (sortBy === 'number') return a.number - b.number;
      if (sortBy === 'ayahs-desc') return b.totalAyahs - a.totalAyahs;
      if (sortBy === 'ayahs-asc') return a.totalAyahs - b.totalAyahs;
      if (sortBy === 'words-desc') return getWords(b) - getWords(a);
      if (sortBy === 'diversity-desc') return getTTR(b) - getTTR(a);
      if (sortBy === 'absent-desc') return b.letters.absentCount - a.letters.absentCount;
      if (sortBy === 'avg-asc') return getAvgWords(a) - getAvgWords(b);
      if (sortBy === 'avg-desc') return getAvgWords(b) - getAvgWords(a);
      return 0;
    });
  }, [surahs, activeSearchTerm, filterType, lengthFilter, featureFilter, filterCluster, sortBy, isSplitActive]);

  const surahTopLettersMap = useMemo(() => {
    const map = new Map<number, [string, number][]>();
    surahs.forEach(s => {
      const top = Object.entries(s.letters.plainPercentages)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 3) as [string, number][];
      map.set(s.number, top);
    });
    return map;
  }, [surahs]);

  const lengthLabels: Record<string, string> = {
    short: 'قصار (≤10)',
    medium: 'متوسطة (11-50)',
    long: 'طوال (>50)'
  };

  const featureLabels: Record<string, string> = {
    absent: 'حروف غائبة',
    complete: 'كاملة الحروف (28)',
    uniform: 'إيقاع منتظم',
    'high-diversity': 'تنوع معجمي > 75٪'
  };

  const sortLabels: Record<string, string> = {
    'ayahs-desc': 'الأكثر آيات',
    'ayahs-asc': 'الأقل آيات',
    'words-desc': 'الأكثر كلمات',
    'diversity-desc': 'الأعلى تنوعاً',
    'absent-desc': 'الأكثر غياباً للحروف',
    'avg-desc': 'الأطول آيات معدلاً',
    'avg-asc': 'الأقصر آيات معدلاً'
  };

  const activeClusterLabel = useMemo(() => {
    if (filterCluster === 'all') return null;
    if (filterCluster === 'fatihah') return 'سورة الفاتحة (مستقلة)';
    const c = SAHABA_CLUSTERS.find(cl => cl.id === filterCluster);
    return c ? `عنقود ${c.id} (${c.traditionalLabel})` : null;
  }, [filterCluster]);

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const mushafMeta = {
      id: corpusContext?.activeMushaf ?? 'kufi',
      name:
        corpusContext?.activeMeta?.canonicalName ||
        corpusContext?.activeMeta?.name ||
        (corpusContext?.activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: corpusContext?.activeMeta?.riwayah,
    };
    const standardMeta = {
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    };
    const buildFor = (scope: 'filtered' | 'all') => () =>
      buildSurahExplorerExportPayload({
        scope,
        mushaf: mushafMeta,
        statisticalStandard: standardMeta,
        isSplitActive,
        allSurahs: surahs,
        filteredSurahs,
        searchTerm: activeSearchTerm,
        filterType,
        lengthFilter,
        featureFilter,
        filterCluster,
        sortBy,
        spectrumMetric,
      });

    const list: ExportScopeOption[] = [];
    if (isAnyFilterActive) {
      list.push({
        scope: 'filtered',
        label: `النتائج المصفّاة والمرَتّبة (${filteredSurahs.length} سورة)`,
        description: 'يحترم البحث والتصفية والفرز النشط مع ورقة الآيات الحرفية وتوزيع العناقيد.',
        count: filteredSurahs.length,
        totalAvailableCount: surahs.length,
        disabled: filteredSurahs.length === 0,
        buildPayload: buildFor('filtered'),
      });
    }
    list.push({
      scope: 'all',
      label: `جميع السور (${surahs.length} سورة)`,
      description: 'يصدّر كامل السور بالترتيب المصحفي مع مؤشراتها وأقصر وأطول آية حرفياً.',
      count: surahs.length,
      totalAvailableCount: surahs.length,
      buildPayload: buildFor('all'),
    });
    return list;
  }, [
    corpusContext?.activeMushaf,
    corpusContext?.activeMeta?.canonicalName,
    corpusContext?.activeMeta?.name,
    corpusContext?.activeMeta?.riwayah,
    activeProfile.id,
    activeProfile.name,
    activeProfile.hash,
    isSplitActive,
    surahs,
    filteredSurahs,
    activeSearchTerm,
    filterType,
    lengthFilter,
    featureFilter,
    filterCluster,
    sortBy,
    spectrumMetric,
    isAnyFilterActive,
  ]);

  return (
    <div className="space-y-4 select-none pb-32 w-full max-w-full min-w-0">
      
      {/* 1. Macro Summary Strip (مصفوفة الذروات والمؤشرات الكلية المستلهمة من القيم القصوى) */}
      {corpusSummary && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
              لوحة المؤشرات الكلية والمعالم القياسية لـ 114 سورة
            </span>
            <button
              type="button"
              onClick={() => setIsSummaryOpen(prev => !prev)}
              className="text-[11px] font-mono text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] flex items-center gap-1 cursor-pointer"
            >
              <span>{isSummaryOpen ? 'طي المؤشرات' : 'عرض المؤشرات'}</span>
              {isSummaryOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          {isSummaryOpen && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Card 1: Corpus Scope */}
              <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs">
                <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
                  نطاق المصحف الشريف
                </div>
                <div className="text-base font-bold font-mono text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1">
                  <span>114 سورة كريمة</span>
                </div>
                <div className="text-[10px] font-mono text-[#53605E] dark:text-[#B7C1BC] mt-0.5 tabular-nums">
                  {corpusSummary.grandAyahs.toLocaleString('en-US')} آية · {corpusSummary.grandWords.toLocaleString('en-US')} {isSplitActive ? 'وحدة' : 'كلمة'}
                </div>
              </div>

              {/* Card 2: Meccan vs Medinan */}
              <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs">
                <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#85C4BE] mb-1 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1A5C5C] dark:bg-[#85C4BE]" />
                  العهد المكي والمدني
                </div>
                <div className="text-base font-bold font-mono text-[#1A5C5C] dark:text-[#85C4BE] flex items-center gap-1 tabular-nums">
                  <span>86 مكية</span>
                  <span className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-normal">/</span>
                  <span className="text-[#8C6B37] dark:text-[#C5A16A]">28 مدنية</span>
                </div>
                <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  75.4% نزول مكي · 24.6% نزول مدني
                </div>
              </div>

              {/* Card 3: Letter Completeness */}
              <div className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs">
                <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-[#1A5C5C] dark:text-[#85C4BE]" />
                  استيعاب الحروف الـ 28
                </div>
                <div className="text-base font-bold font-mono text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5 tabular-nums">
                  <span>{corpusSummary.completeCount} سورة كاملة</span>
                </div>
                <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  {corpusSummary.absentCount} سورة ذات غياب جزئي للحروف
                </div>
              </div>

              {/* Card 4: Signature Emerald-Gold Extrema Tile */}
              <div 
                style={{ 
                  backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A', 
                  borderColor: isLight ? '#B8935F' : '#C5A16A',
                  color: '#F4F0E7'
                }}
                className="p-3 rounded-[8px] border shadow-xs"
              >
                <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-[#C5A16A]" />
                  الذروة الطولية والمعجمية بالمصحف
                </div>
                <div className="text-base font-bold text-[#F4F0E7] flex items-center gap-1.5 flex-wrap">
                  <span className="font-heading font-black text-lg text-[#F4F0E7]">
                    {formatSurahName(corpusSummary.maxAyahsSurah?.name || 'البقرة')}
                  </span>
                  <span className="font-mono text-xs font-extrabold text-[#C5A16A] tabular-nums">
                    ({corpusSummary.maxAyahsSurah?.totalAyahs} آية · {corpusSummary.maxWordsSurah ? getWords(corpusSummary.maxWordsSurah).toLocaleString() : 0} {isSplitActive ? 'و' : 'ك'})
                  </span>
                </div>
                <div className="text-[10px] font-heading text-[#F4F0E7]/90 mt-0.5">
                  أطول سور القرآن وأعظمها استيعاباً للألفاظ
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Visual Extrema Comparative Spectrum Strip (المعلم البصري المقارن لطيف الـ 114 سورة) */}
      <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#85C4BE]" />
              المعلَم البصري المقارن لطيف الـ 114 سورة (التباين والحضور النسبي)
            </h4>
            <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
              مسح بصري فوري يوضح تفاوت السور حسب المعيار المختار؛ يتدرج الارتفاع واللون تبعاً للقيمة المحققة:
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Metric Switcher for the Horizon Spectrum */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
              {[
                { id: 'ayahs', label: 'الآيات' },
                { id: 'words', label: 'الكلمات' },
                { id: 'diversity', label: 'التنوع (TTR)' },
                { id: 'absent', label: 'الغائبة' }
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSpectrumMetric(m.id as SpectrumMetric)}
                  className={`px-2 py-0.5 rounded-[4px] text-[10px] transition-colors cursor-pointer ${
                    spectrumMetric === m.id
                      ? 'bg-[#1A5C5C] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Toggle Button for the Spectrum */}
            <button
              type="button"
              onClick={() => setIsSpectrumOpen(prev => !prev)}
              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              title={isSpectrumOpen ? 'إخفاء الطيف البصري' : 'إظهار الطيف البصري'}
            >
              {isSpectrumOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Dynamic Spectrum Track */}
        {isSpectrumOpen && (
          <div className="space-y-1.5">
            <div className="h-28 pt-4 pb-2 flex items-end gap-0.5 overflow-x-auto border-b border-[#DED8C9] dark:border-[#33433F] scrollbar-thin">
              {filteredSurahs.map((s) => {
                let val = 0;
                let peakVal = 1;
                let unit = '';

                if (spectrumMetric === 'ayahs') {
                  val = s.totalAyahs;
                  peakVal = 286;
                  unit = 'آية';
                } else if (spectrumMetric === 'words') {
                  val = getWords(s);
                  peakVal = isSplitActive ? 8000 : 6144;
                  unit = isSplitActive ? 'وحدة' : 'كلمة';
                } else if (spectrumMetric === 'diversity') {
                  val = getTTR(s);
                  peakVal = 100;
                  unit = '%';
                } else {
                  val = s.letters.absentCount;
                  peakVal = 17;
                  unit = 'حرفاً غائباً';
                }

                const heightPct = Math.max(12, Math.min(100, Math.round((val / peakVal) * 100)));
                const ratio = val / peakVal;
                const stop = spectrumMetric === 'diversity' 
                  ? getHeatmapColorByPercentage(val, isLight)
                  : getHeatmapColorByRatio(ratio, isLight);

                return (
                  <div
                    key={s.number}
                    onMouseEnter={() => setHoveredSpectrumSurah(s)}
                    onMouseLeave={() => setHoveredSpectrumSurah(null)}
                    onClick={() => onSelectSurah(s)}
                    className="flex-1 min-w-[7px] max-w-[14px] h-full flex flex-col justify-end items-center cursor-pointer group"
                    title={`سورة ${s.number}. ${formatSurahName(s.name)} (${s.englishName}): ${val.toLocaleString()} ${unit}`}
                  >
                    {/* Bar */}
                    <div
                      style={{ 
                        height: `${heightPct}%`,
                        backgroundColor: stop.bg,
                        borderColor: stop.border
                      }}
                      className="w-full rounded-t-[2px] border transition-all group-hover:scale-110 group-hover:brightness-110"
                    />
                  </div>
                );
              })}
            </div>

            {/* Hovered Surah Inspection Banner */}
            <div className="h-5 flex items-center justify-between text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-mono px-1">
              {hoveredSpectrumSurah ? (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    سورة {hoveredSpectrumSurah.number}. {formatSurahName(hoveredSpectrumSurah.name)} ({hoveredSpectrumSurah.englishName}):
                  </span>
                  <span>{hoveredSpectrumSurah.totalAyahs} آية · {getWords(hoveredSpectrumSurah).toLocaleString()} {isSplitActive ? 'وحدة' : 'كلمة'} · تنوع {getTTR(hoveredSpectrumSurah)}% · {hoveredSpectrumSurah.letters.absentCount} غائبة</span>
                </div>
              ) : (
                <span className="text-[#7B8885] dark:text-[#7D8C87] text-[10px]">
                  حرّك المؤشر فوق أي عمود لمعاينة قيم السورة، أو انقر عليها لفتح تفاصيل بصمتها الشاملة.
                </span>
              )}

              <span className="text-[10px] text-[#7B8885] tabular-nums hidden sm:inline">
                {filteredSurahs.length} سورة معروضة بالطيف
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 3. Interactive Sahaba Clusters Spectrum Legend (مفتاح التوزيع العنقودي النبوي) */}
      <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs space-y-2.5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#85C4BE]"></span>
              مفتاح التوزيع العنقودي النبوي (تحزيب الصحابة رضي الله عنهم)
            </h4>
            <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              الأحزاب السبعة النبوية المعتمدة لختم القرآن أسبوعياً؛ انقر على أي عنقود لتصفيته فوراً:
            </p>
          </div>

          {filterCluster !== 'all' && (
            <button
              type="button"
              onClick={() => setFilterCluster('all')}
              className="px-2.5 py-1 rounded-[4px] text-xs font-bold border border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#1A5C5C]/30 dark:text-[#85C4BE] cursor-pointer flex items-center gap-1"
            >
              <X className="w-3 h-3" />
              إلغاء تصفية العنقود
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {/* Fatihah Special Card */}
          <button
            type="button"
            onClick={() => setFilterCluster(filterCluster === 'fatihah' ? 'all' : 'fatihah')}
            className={`p-2 rounded-[6px] border text-right transition-all cursor-pointer flex flex-col justify-between ${
              filterCluster === 'fatihah'
                ? 'ring-2 ring-[#B8935F] bg-[#F7F4EA] dark:bg-[#1D2B28] border-[#B8935F] shadow-md scale-[1.02]'
                : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] hover:scale-[1.01]'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full mb-1">
              <span className="font-heading font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A]">
                الفاتحة
              </span>
              <span className="text-[10px] font-mono px-1 rounded bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                مستقلة
              </span>
            </div>
            <div className="text-[10px] font-sans opacity-80 truncate text-[#53605E] dark:text-[#B7C1BC]">
              أم الكتاب (سورة 1)
            </div>
          </button>

          {/* 7 Sahaba Clusters */}
          {SAHABA_CLUSTERS.map((c) => {
            const isSelected = filterCluster === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilterCluster(isSelected ? 'all' : c.id)}
                className={`p-2 rounded-[6px] border text-right transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] bg-[#F7F4EA] dark:bg-[#1D2B28] shadow-md scale-[1.02]'
                    : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] hover:scale-[1.01]'
                }`}
                style={isSelected ? { borderColor: c.color } : undefined}
              >
                <div className="flex items-center justify-between gap-1 w-full mb-1">
                  <span className="font-heading font-bold text-xs flex items-center gap-1 text-[#0F1419] dark:text-[#F4F0E7]">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    عنقود {c.id}
                  </span>
                  <span className="text-[10px] font-mono px-1 rounded bg-black/5 dark:bg-white/10 font-bold tabular-nums">
                    {c.surahNumbers.length} سورة
                  </span>
                </div>
                <div className="text-[10px] font-sans opacity-80 truncate text-[#53605E] dark:text-[#B7C1BC]" title={c.traditionalLabel}>
                  {c.traditionalLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Search & Control Master Panel */}
      <ResearchCard padding="md" className="space-y-3">
        
        {/* الشريط الرئيسي (Primary Bar): البحث، النتائج، العرض، الإحصاءات، المساعدة */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 justify-between">
          
          {/* حقل البحث الأبرز */}
          <div className="flex-1 min-w-[220px] space-y-1">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="search-surah-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث باسم السورة، رقمها (#2)، أو نوعها (مكي/مدني)..."
                className="w-full bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] rounded-[6px] pr-9 pl-9 py-2 text-sm text-[#0F1419] dark:text-[#F4F0E7] placeholder-[#7B8885] focus:outline-none focus:border-[#1A5C5C] transition-colors font-sans-arabic"
              />
              {searchTerm && (
                <button 
                  onClick={() => setSearchTerm('')}
                  className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-2.5 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                  title="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {searchTerm.trim() && (() => {
              const p = parseSearchQuery(searchTerm);
              return p.kind === 'invalid' ? (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 font-sans-arabic">
                  {p.error}
                </p>
              ) : null;
            })()}
          </div>

          {/* عدد النتائج، نمط العرض، لوحة الإحصاءات، زر المساعدة */}
          <div className="flex items-center justify-between md:justify-end gap-2 flex-wrap">
            <div className="text-xs text-[#53605E] dark:text-[#B7C1BC] flex items-center gap-1.5 font-mono">
              <span className="hidden sm:inline">النتائج:</span>
              <strong className="text-[#0F1419] dark:text-[#F4F0E7] font-bold px-1.5 py-0.5 rounded border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs tabular-nums">
                {filteredSurahs.length}
              </strong>
              <span className="text-[#7B8885]">من 114</span>
            </div>

            {/* تبديل العرض (شبكة / جدول) */}
            <SegmentedControl
              size="sm"
              value={viewMode}
              onChange={(val) => setViewMode(val as 'grid' | 'table')}
              options={[
                { value: 'grid', label: 'شبكة', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                { value: 'table', label: 'جدول', icon: <List className="w-3.5 h-3.5" /> },
              ]}
            />

            {/* زر التصدير الموحد */}
            <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />

            {/* زر لوحة الإحصاءات */}
            {onOpenDashboard && (
              <ResearchButton
                variant="secondary"
                size="sm"
                icon={<BarChart3 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />}
                onClick={onOpenDashboard}
                title="لوحة المؤشرات الإحصائية العامة للقرآن"
              >
                <span className="hidden sm:inline">لوحة الإحصاءات</span>
              </ResearchButton>
            )}
          </div>

        </div>

        {/* شريط التصنيف والترتيب والتصفية المتقدمة (الصف الثاني) */}
        <div className="pt-2.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-wrap items-center justify-between gap-2.5">
          
          {/* أزرار التصنيف (الكل، مكية، مدنية) */}
          <div className="flex items-center gap-1 bg-[#F7F4EA] dark:bg-[#121C1B] p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
            {[
              { id: 'all', label: 'الكل (114)' },
              { id: 'Meccan', label: 'مكية (86)' },
              { id: 'Medinan', label: 'مدنية (28)' }
            ].map(type => (
              <button
                key={type.id}
                id={`filter-type-${type.id}`}
                onClick={() => setFilterType(type.id as any)}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
                  filterType === type.id
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>

          {/* أداة الترتيب وزر التصفية المتقدمة */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* أداة الترتيب */}
            <div className="flex items-center gap-1.5 bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] rounded-[6px] px-2 py-0.5">
              <ArrowUpDown className="w-3 h-3 text-[#B8935F] shrink-0" />
              <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] hidden sm:inline">الترتيب:</span>
              <select
                id="sort-surah-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent text-[#0F1419] dark:text-[#F4F0E7] text-xs focus:outline-none font-sans-arabic cursor-pointer py-1"
              >
                <option value="number">الترتيب المصحفي (1 - 114)</option>
                <option value="ayahs-desc">الأكثر آيات (تنازلي)</option>
                <option value="ayahs-asc">الأقل آيات (تصاعدي)</option>
                <option value="words-desc">الأكثر كلمات (تنازلي)</option>
                <option value="diversity-desc">الأعلى تنوعاً معجمياً (TTR)</option>
                <option value="absent-desc">الأكثر غياباً للحروف (صفرية)</option>
                <option value="avg-desc">الأطول آيات في المتوسط</option>
                <option value="avg-asc">الأقصر آيات في المتوسط</option>
              </select>
            </div>

            {/* زر فتح/إغلاق التصفية المتقدمة */}
            <button
              onClick={() => setIsAdvancedOpen(prev => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium transition-all cursor-pointer border ${
                isAdvancedOpen || activeAdvancedCount > 0
                  ? 'bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/40 font-bold'
                  : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:bg-[#F3EFE3] dark:hover:bg-[#162321]'
              }`}
              title="خيارات التصفية المتخصصة لطول السور وخصائصها الإحصائية وعناقيدها"
            >
              <Compass className="w-3.5 h-3.5 text-[#B8935F]" />
              <span>التصفية المتقدمة</span>
              {activeAdvancedCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#1A5C5C] text-[#F4F0E7] text-[10px] font-bold flex items-center justify-center font-mono">
                  {activeAdvancedCount}
                </span>
              )}
              {isAdvancedOpen ? <X className="w-3 h-3 text-[#7B8885]" /> : <span className="text-[10px] opacity-70">▾</span>}
            </button>
          </div>

        </div>

        {/* ملخص الفلاتر النشطة (Active Filters Summary) */}
        {isAnyFilterActive && (
          <div className="pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] ml-1">
              الفلاتر النشطة:
            </span>

            {/* فلتر البحث النصي */}
            {searchTerm.trim() !== '' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[11px]">
                <span>بحث: "{searchTerm}"</span>
                <button 
                  onClick={() => setSearchTerm('')} 
                  className="hover:text-red-500 cursor-pointer p-0.5" 
                  title="مسح البحث"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            )}

            {/* فلتر النوع */}
            {filterType !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[11px]">
                <span>النوع: {filterType === 'Meccan' ? 'مكية' : 'مدنية'}</span>
                <button 
                  onClick={() => setFilterType('all')} 
                  className="hover:text-red-500 cursor-pointer p-0.5" 
                  title="إلغاء فلتر النوع"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            )}

            {/* فلتر طول السورة */}
            {lengthFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[11px]">
                <span>الطول: {lengthLabels[lengthFilter]}</span>
                <button 
                  onClick={() => setLengthFilter('all')} 
                  className="hover:text-red-500 cursor-pointer p-0.5" 
                  title="إلغاء فلتر الطول"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            )}

            {/* فلتر الخصائص */}
            {featureFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 dark:bg-[#B8935F]/25 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/40 text-[11px]">
                <span>الخاصية: {featureLabels[featureFilter]}</span>
                <button 
                  onClick={() => setFeatureFilter('all')} 
                  className="hover:text-red-500 cursor-pointer p-0.5" 
                  title="إلغاء فلتر الخصائص"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            )}

            {/* فلتر العناقيد */}
            {filterCluster !== 'all' && activeClusterLabel && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 text-[11px]">
                <span>{activeClusterLabel}</span>
                <button 
                  onClick={() => setFilterCluster('all')} 
                  className="hover:text-red-500 cursor-pointer p-0.5" 
                  title="إلغاء فلتر العناقيد"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            )}

            {/* فلتر الترتيب غير الافتراضي */}
            {sortBy !== 'number' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F] text-[11px]">
                <span>الترتيب: {sortLabels[sortBy]}</span>
                <button 
                  onClick={() => setSortBy('number')} 
                  className="hover:text-red-500 cursor-pointer p-0.5" 
                  title="إعادة للترتيب المصحفي"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            )}

            {/* زر مسح الكل */}
            <button
              id="reset-filters-btn"
              onClick={resetAllFilters}
              className="mr-auto inline-flex items-center gap-1 text-[11px] font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A] hover:underline cursor-pointer px-1 py-0.5"
              title="إلغاء جميع الفلاتر والبحث"
            >
              <RotateCcw className="w-3 h-3" />
              <span>مسح الكل</span>
            </button>
          </div>
        )}

        {/* لوحة التصفية المتقدمة (Advanced Filters Expandable Panel) */}
        {isAdvancedOpen && (
          <div className="pt-3 border-t border-[#DED8C9] dark:border-[#33433F] space-y-3 bg-[#FBF9F4] dark:bg-[#0D1514] p-3 rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F]">
            
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#B8935F]" />
                خيارات التصفية المتخصصة
              </span>
              <button 
                onClick={() => setIsAdvancedOpen(false)}
                className="text-[11px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              >
                إغلاق اللوحة ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              
              {/* تصفية طول السورة */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">طول السورة:</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'all', label: 'الكل' },
                    { id: 'short', label: 'قصار (≤10)' },
                    { id: 'medium', label: 'متوسطة (11-50)' },
                    { id: 'long', label: 'طوال (>50)' }
                  ].map(len => (
                    <button
                      key={len.id}
                      onClick={() => setLengthFilter(len.id as any)}
                      className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer ${
                        lengthFilter === len.id
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] font-bold shadow-xs'
                          : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F] hover:bg-[#F3EFE3]'
                      }`}
                    >
                      {len.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* تصفية الخصائص */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">الخصائص البنيوية والمعجمية:</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'all', label: 'الكل' },
                    { id: 'absent', label: 'حروف غائبة' },
                    { id: 'complete', label: 'كاملة الحروف (28)' },
                    { id: 'uniform', label: 'إيقاع منتظم' },
                    { id: 'high-diversity', label: 'تنوع معجمي > 75٪' }
                  ].map(feat => (
                    <button
                      key={feat.id}
                      onClick={() => setFeatureFilter(feat.id as any)}
                      className={`px-2 py-0.5 rounded-[4px] text-[11px] transition-colors cursor-pointer ${
                        featureFilter === feat.id
                          ? 'bg-[#B8935F] text-[#0F1419] font-bold shadow-xs'
                          : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F] hover:bg-[#F3EFE3]'
                      }`}
                    >
                      {feat.label}
                    </button>
                  ))}
                </div>
              </div>

            </div>

          </div>
        )}

      </ResearchCard>

      {/* No Results Fallback */}
      {filteredSurahs.length === 0 && (
        <ResearchCard padding="lg" className="text-center space-y-3 py-10">
          <BookOpen className="w-8 h-8 text-[#7B8885] mx-auto opacity-50" />
          <h4 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">لم يتم العثور على سور مطابقة</h4>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] max-w-md mx-auto">
            لا توجد سور تطابق معايير البحث المحددة. جرب البحث باسم السورة أو رقمها، أو أعد ضبط خيارات التصفية.
          </p>
          <ResearchButton variant="secondary" size="sm" onClick={resetAllFilters}>
            إلغاء خيارات التصفية
          </ResearchButton>
        </ResearchCard>
      )}

      {/* View 1: SCHOLARLY GRID MODE (Auto-adapts to available space from 350px up to 1600px+) */}
      {viewMode === 'grid' && filteredSurahs.length > 0 && (
        <div className="grid [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3.5 sm:gap-4 w-full max-w-full min-w-0">
          {filteredSurahs.map((surah) => {
            const topLetters = surahTopLettersMap.get(surah.number) || [];

            return (
              <SurahCard
                key={surah.number}
                surah={surah}
                topLetters={topLetters}
                onSelectSurah={onSelectSurah}
                onCompareWith={onCompareWith}
                onOpenInReader={onOpenInReader}
              />
            );
          })}
        </div>
      )}

      {/* View 2: HIGH DENSITY TABLE MODE */}
      {viewMode === 'table' && filteredSurahs.length > 0 && (
        <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] overflow-hidden shadow-xs w-full max-w-full min-w-0">
          <div className="overflow-x-auto w-full max-w-full">
            <table className="w-full min-w-[720px] text-right text-xs">
              <thead className="bg-[#F7F4EA] dark:bg-[#121C1B] text-[#7B8885] dark:text-[#8B9B96] border-b border-[#DED8C9] dark:border-[#33433F] font-sans-arabic text-[11px]">
                <tr>
                  <th className="p-2.5">الرقم</th>
                  <th className="p-2.5">السورة</th>
                  <th className="p-2.5">النزول</th>
                  <th className="p-2.5">
                    <MathTooltip metricId="sahabaCluster" showUnderline={true}>
                      <span>العنقود</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="totalAyahs" showUnderline={true}>
                      <span>الآيات</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="totalWords" showUnderline={true}>
                      <span>الكلمات</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="totalChars" showUnderline={true}>
                      <span>الحروف</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="ttr" showUnderline={true}>
                      <span>تنوع المفردات</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="avgAyahLengthWords" showUnderline={true}>
                      <span>متوسط الآية</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="absentLetters" showUnderline={true}>
                      <span>الحروف الغائبة</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">
                    <MathTooltip metricId="isUniform" showUnderline={true}>
                      <span>الإيقاع</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5 text-center">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/50 dark:divide-[#33433F]/60 text-[#0F1419] dark:text-[#F4F0E7] font-mono tabular-nums text-[11px]">
                {filteredSurahs.map((surah) => (
                  <tr 
                    key={surah.number} 
                    className="hover:bg-[#F4F0E4]/60 dark:hover:bg-[#1E2D2C]/60 transition-colors cursor-pointer"
                    onClick={() => onSelectSurah(surah)}
                  >
                    <td className="p-2.5 font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{surah.number}</td>
                    <td className="p-2.5">
                      <div className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">{formatSurahName(surah.name)}</div>
                      <div className="text-[10px] text-[#7B8885] font-sans">{surah.englishName}</div>
                    </td>
                    <td className="p-2.5 font-sans">
                      <span className={`px-1.5 py-0.5 rounded-[3px] text-[10px] border ${
                        surah.isMeccan
                          ? 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/20 dark:text-[#85C4BE] border-[#1A5C5C]/20'
                          : 'bg-[#B8935F]/15 text-[#8C6B37] dark:bg-[#C5A16A]/20 dark:text-[#C5A16A] border-[#B8935F]/30'
                      }`}>
                        {surah.isMeccan ? 'مكية' : 'مدنية'}
                      </span>
                    </td>
                    <td className="p-2.5">
                      {(() => {
                        const clusterInfo = getSurahClusterDisplayInfo(surah.number);
                        return (
                          <span 
                            className="text-[10px] px-1.5 py-0.5 rounded border border-[#DED8C9] dark:border-[#33433F] whitespace-nowrap bg-[#F7F4EA] dark:bg-[#121C1B]"
                            title={clusterInfo.tooltip}
                          >
                            {clusterInfo.shortLabel}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="p-2.5">{surah.totalAyahs}</td>
                    <td className="p-2.5">{getWords(surah).toLocaleString()}</td>
                    <td className="p-2.5">{surah.totalChars.toLocaleString()}</td>
                    <td className="p-2.5 text-[#1A5C5C] dark:text-[#79A9A0] font-semibold">
                      {getTTR(surah)}%
                    </td>
                    <td className="p-2.5">
                      {getAvgWords(surah)} {isSplitActive ? 'و' : 'ك'}
                    </td>
                    <td className="p-2.5">
                      {surah.letters.absentCount > 0 ? (
                        <span className="text-[#8C6B37] dark:text-[#C5A16A]">
                          {surah.letters.absentCount} حروف
                        </span>
                      ) : (
                        <span className="text-[#1A5C5C] dark:text-[#85C4BE] font-bold">كاملة (0)</span>
                      )}
                    </td>
                    <td className="p-2.5 font-sans">
                      {surah.isUniform ? 'منتظم' : 'متذبذب'}
                    </td>
                    <td className="p-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1">
                        {onOpenInReader && (
                          <button
                            onClick={() => onOpenInReader(surah.number)}
                            className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer"
                            title="فتح في قراءة المصحف"
                          >
                            <BookOpen className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          onClick={() => onCompareWith(surah.number)}
                          className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer"
                          title="مقارنة مع سورة أخرى"
                        >
                          <GitCompare className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => onSelectSurah(surah)}
                          className="px-2 py-0.5 rounded border border-[#1A5C5C]/40 text-[#1A5C5C] dark:text-[#79A9A0] text-[10px] font-bold cursor-pointer hover:bg-[#1A5C5C]/10"
                        >
                          بصمة
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
};

export const SurahExplorer = React.memo(SurahExplorerComponent);
