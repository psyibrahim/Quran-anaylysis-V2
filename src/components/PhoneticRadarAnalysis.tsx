import React, { useState, useMemo } from 'react';
import { 
  Volume2, 
  Sparkles, 
  Wind, 
  Activity, 
  Info, 
  ChevronDown, 
  ChevronUp, 
  Download, 
  ExternalLink, 
  BookOpen, 
  Scale, 
  Flame, 
  Search, 
  PauseCircle, 
  PlayCircle,
  SlidersHorizontal,
  Layers
} from 'lucide-react';
import { 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Cell 
} from 'recharts';
import { useTheme } from '../context/ThemeContext';
import { useAppearance } from '../context/AppearanceContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { SurahData, LetterStatsData } from '../types';
import { 
  analyzeSurahTajweed, 
  SurahTajweedAnalysis,
  TajweedEvent,
  TajweedPauseMode,
  TajweedRiwayahInput,
  checkTajweedRiwayahCompatibility
} from '../utils/phonetics';
import {
  buildPhoneticUnitsRadarViewModel,
  formatPhoneticOriginLabel,
  PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE,
  PhoneticUnitsRadarViewModel
} from '../utils/phoneticUnitsAdapter';
import {
  buildPhoneticRadarAndMakharijAnalysis,
  PhoneticMakhrajBarId,
  PhoneticRadarAndMakharijViewModel,
} from '../utils/phoneticRadarAdapter';
import { downloadFile } from '../utils/exportData';
import { formatSurahName, getCleanSurahName } from '../utils/arabic';
import {
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  SearchMode,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { SearchModeControl } from './search/SearchModeControl';
import { ManuscriptCorner } from './ui/ManuscriptCorner';
import { SegmentedControl } from './ui/SegmentedControl';
import { PhoneticUnitsExplorer } from './PhoneticUnitsExplorer';

interface PhoneticRadarAnalysisProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  selectedSurahNumber?: number;
  onSelectSurah?: (surahNum: number) => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  riwayah?: TajweedRiwayahInput;
  isActive?: boolean;
}

export interface TajweedSearchOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export function filterTajweedEvents(
  allEvents: TajweedEvent[],
  selectedEventCategory: string,
  eventSearchQuery: string,
  searchOptions: TajweedSearchOptions
): TajweedEvent[] {
  let list = allEvents;
  if (selectedEventCategory !== 'all') {
    list = list.filter(e => e.category === selectedEventCategory);
  }
  const q = eventSearchQuery.trim();
  if (q) {
    const effectiveQ = searchOptions.mode === 'mushaf_rasm' ? eventSearchQuery : q;
    const parsed = parseSearchQuery(effectiveQ, { mode: searchOptions.mode });
    if (parsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    list = list.filter(
      e =>
        engine.isTextMatch(e.word, effectiveQ, searchOptions) ||
        engine.isTextMatch(e.nameArabic, effectiveQ, searchOptions) ||
        engine.isTextMatch(e.description, effectiveQ, searchOptions) ||
        parsed.terms.some(t => String(e.verseNumber) === t)
    );
  }
  return list;
}

export const PhoneticRadarAnalysis: React.FC<PhoneticRadarAnalysisProps> = ({
  surahs,
  letterStats: _letterStats,
  selectedSurahNumber = 1,
  onSelectSurah,
  onOpenInReader,
  unifiedSearch: externalUnifiedSearch,
  riwayah: explicitRiwayah,
  isActive = true
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { smallFontScale } = useAppearance();
  const makharijYAxisWidth = Math.max(130, Math.min(185, Math.round(145 * (smallFontScale / 120))));

  // Quran Context for corpus access
  const { corpus, activeMushaf, activeMeta, jumpToReaderVerse } = useQuranCorpus();

  const resolvedRiwayah: TajweedRiwayahInput =
    explicitRiwayah ??
    (activeMushaf === 'kufi' ? 'hafs' : activeMushaf === 'madani' ? 'warsh' : 'unspecified');

  const riwayahCompatibility = useMemo(
    () => checkTajweedRiwayahCompatibility(resolvedRiwayah),
    [resolvedRiwayah]
  );

  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [showSearchOptions, setShowSearchOptions] = useState<boolean>(false);

  const [activeSurahNum, setActiveSurahNum] = useState<number>(selectedSurahNumber);
  const [activeTab, setActiveTab] = useState<'traits' | 'phonetic_units' | 'tajweed'>('traits');
  const [pauseMode, setPauseMode] = useState<TajweedPauseMode>('verse_endings');
  const [selectedEventCategory, setSelectedEventCategory] = useState<string>('all');
  const [eventSearchQuery, setEventSearchQuery] = useState<string>('');
  const [showExplanation, setShowExplanation] = useState<boolean>(false);

  // Sync state if selectedSurahNumber changes externally
  React.useEffect(() => {
    if (selectedSurahNumber && selectedSurahNumber !== activeSurahNum) {
      setActiveSurahNum(selectedSurahNumber);
    }
  }, [selectedSurahNumber]);

  const currentSurah = useMemo(() => {
    return surahs.find(s => s.number === activeSurahNum) || surahs[0];
  }, [surahs, activeSurahNum]);

  // Ayahs from corpus for real vocalized text analysis
  const currentSurahAyahs = useMemo(() => {
    const foundCorpusSurah = corpus?.find(s => s.number === activeSurahNum);
    return foundCorpusSurah?.ayahs || [];
  }, [corpus, activeSurahNum]);

  // 1. Phonetic Radar & Makharij Analysis powered solely by phoneticRadarAdapter (Hafs-only, Waqf/Wasl aware)
  const lastRadarCacheRef = React.useRef<{
    surahNumber: number;
    corpus: typeof corpus;
    riwayah: TajweedRiwayahInput;
    pauseMode: TajweedPauseMode;
    viewModel: PhoneticRadarAndMakharijViewModel;
  } | null>(null);

  const radarAnalysis = useMemo<PhoneticRadarAndMakharijViewModel | null>(() => {
    if (!isActive || activeTab !== 'traits') {
      return null;
    }
    const cached = lastRadarCacheRef.current;
    if (
      cached &&
      cached.surahNumber === activeSurahNum &&
      cached.corpus === corpus &&
      cached.riwayah === resolvedRiwayah &&
      cached.pauseMode === pauseMode
    ) {
      return cached.viewModel;
    }
    const vm = buildPhoneticRadarAndMakharijAnalysis({
      surahNumber: activeSurahNum,
      hafsCorpus: corpus,
      riwayah: resolvedRiwayah,
      radarPauseMode: pauseMode,
    });
    lastRadarCacheRef.current = {
      surahNumber: activeSurahNum,
      corpus,
      riwayah: resolvedRiwayah,
      pauseMode,
      viewModel: vm,
    };
    return vm;
  }, [isActive, activeTab, activeSurahNum, corpus, resolvedRiwayah, pauseMode]);

  // 2. Calculate Real Contextual Tajweed Events (only when Riwayah is supported)
  const tajweedAnalysis = useMemo<SurahTajweedAnalysis>(() => {
    return analyzeSurahTajweed(currentSurahAyahs, activeSurahNum, {
      pauseMode,
      riwayah: resolvedRiwayah
    });
  }, [currentSurahAyahs, activeSurahNum, pauseMode, resolvedRiwayah]);

  const [hasVisitedPhoneticUnits, setHasVisitedPhoneticUnits] = useState<boolean>(false);
  React.useEffect(() => {
    if (isActive && activeTab === 'phonetic_units') {
      setHasVisitedPhoneticUnits(true);
    }
  }, [isActive, activeTab]);

  const lastPhoneticUnitsCacheRef = React.useRef<{
    ayahs: typeof currentSurahAyahs;
    surahNumber: number;
    pauseMode: TajweedPauseMode;
    riwayah: TajweedRiwayahInput;
    viewModel: PhoneticUnitsRadarViewModel;
  } | null>(null);

  // 2b. Standalone Phonetic Units Lab ViewModel (Phase 2C-6, Hafs only, computed only when active in phonetic_units tab)
  const phoneticUnitsView = useMemo<PhoneticUnitsRadarViewModel | null>(() => {
    if (!isActive || activeTab !== 'phonetic_units') {
      return lastPhoneticUnitsCacheRef.current?.viewModel ?? null;
    }
    const cached = lastPhoneticUnitsCacheRef.current;
    if (
      cached &&
      cached.ayahs === currentSurahAyahs &&
      cached.surahNumber === activeSurahNum &&
      cached.pauseMode === pauseMode &&
      cached.riwayah === resolvedRiwayah
    ) {
      return cached.viewModel;
    }
    const vm = buildPhoneticUnitsRadarViewModel(currentSurahAyahs, activeSurahNum, {
      riwayah: resolvedRiwayah,
      radarPauseMode: pauseMode,
    });
    lastPhoneticUnitsCacheRef.current = {
      ayahs: currentSurahAyahs,
      surahNumber: activeSurahNum,
      pauseMode,
      riwayah: resolvedRiwayah,
      viewModel: vm,
    };
    return vm;
  }, [isActive, activeTab, currentSurahAyahs, activeSurahNum, pauseMode, resolvedRiwayah]);

  const handleOpenAyahInReader = React.useCallback(
    (surahNum: number, verseNum?: number) => {
      if (onOpenInReader) {
        onOpenInReader(surahNum, verseNum);
      } else {
        jumpToReaderVerse(surahNum, verseNum);
      }
    },
    [onOpenInReader, jumpToReaderVerse]
  );

  const activeSearchOptions = useMemo<TajweedSearchOptions>(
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

  const eventSearchParsed = useMemo(
    () => parseSearchQuery(eventSearchQuery, { mode: unifiedSearch.searchMode }),
    [eventSearchQuery, unifiedSearch.searchMode]
  );

  // Filtered Tajweed Events for interactive explorer
  const filteredEvents = useMemo(() => {
    if (!tajweedAnalysis.isSupported) return [];
    return filterTajweedEvents(
      tajweedAnalysis.allEvents,
      selectedEventCategory,
      eventSearchQuery,
      activeSearchOptions
    );
  }, [tajweedAnalysis, selectedEventCategory, eventSearchQuery, activeSearchOptions]);

  // Radar Chart Data comparing Selected Surah vs Quran Average (from phoneticRadarAdapter)
  const radarData = useMemo(() => {
    if (!radarAnalysis?.isSupported || !radarAnalysis.surah) return [];
    return radarAnalysis.radarAxes.map((axis) => ({
      id: axis.id,
      trait: axis.labelArabic,
      subtrait: axis.sublabelArabic,
      fullLabel: `${axis.labelArabic} ${axis.sublabelArabic}`,
      lettersSummary: axis.lettersSummaryArabic,
      denominatorUnit: axis.denominatorUnitArabic,
      surahVal: axis.surahPct,
      surahCount: axis.surahCount,
      surahDenominator: axis.surahDenominator,
      quranVal: axis.quranPct,
      quranCount: axis.quranCount,
      quranDenominator: axis.quranDenominator,
      deltaPct: axis.deltaPct,
    }));
  }, [radarAnalysis]);

  // Makharij Bar Chart Data (4 exclusive makharij from phoneticRadarAdapter)
  const makharijData = useMemo(() => {
    if (!radarAnalysis?.isSupported || !radarAnalysis.surah) return [];
    const fills: Record<PhoneticMakhrajBarId, string> = {
      lisan: '#1A5C5C',
      jawf: '#2B7470',
      shafatan: '#f59e0b',
      halq: '#C5A16A',
    };
    return radarAnalysis.makharijBars.map((bar) => ({
      id: bar.id,
      name: bar.labelArabic,
      sublabel: bar.sublabelArabic,
      denominatorUnit: bar.denominatorUnitArabic,
      نسبة: bar.surahPct,
      تكرار: bar.surahCount,
      مقام: bar.surahDenominator,
      quranPct: bar.quranPct,
      quranCount: bar.quranCount,
      quranDenominator: bar.quranDenominator,
      fill: fills[bar.id],
    }));
  }, [radarAnalysis]);

  // Export Comprehensive Phonetics & Tajweed Data to CSV
  const handleExportCSV = () => {
    const exportRadar =
      radarAnalysis &&
      radarAnalysis.surahNumber === activeSurahNum &&
      radarAnalysis.riwayah === resolvedRiwayah &&
      radarAnalysis.appliedContext.radarPauseMode === pauseMode
        ? radarAnalysis
        : buildPhoneticRadarAndMakharijAnalysis({
            surahNumber: activeSurahNum,
            hafsCorpus: corpus,
            riwayah: resolvedRiwayah,
            radarPauseMode: pauseMode,
          });

    const radarRows =
      exportRadar.isSupported && exportRadar.surah
        ? (() => {
            const s = exportRadar.surah;
            const q = exportRadar.quranAverage;
            const qAvail = exportRadar.corpusStatus.isAvailable && q !== null;
            const fmtQ = (pct: number | null | undefined) =>
              qAvail && pct !== null && pct !== undefined ? `${pct}%` : 'غير متاح';

            return [
              ['=== أولاً: الصفات الذاتية للحروف ومخارجها (محرك الوحدات الصوتية) ==='],
              ['الصفة / المخرج', 'التكرار بالسورة', 'المقام بالسورة', 'النسبة بالسورة (%)', 'المتوسط العام بالقرآن (%)'],
              ['إجمالي الوحدات المصدرة', s.coverage.totalUnitsEmitted, '-', '-', qAvail && q ? `${q.coverage.totalUnitsEmitted} وحدة` : 'غير متاح'],
              ['مقام الصفات الذاتية (الصوامت المحققة)', s.denominators.consonantUnits, s.denominators.consonantUnits, '100%', qAvail && q ? `${q.denominators.consonantUnits} وحدة` : 'غير متاح'],
              ['مقام المخارج الحصرية الأربعة', s.denominators.makharijUnits, s.denominators.makharijUnits, '100%', qAvail && q ? `${q.denominators.makharijUnits} وحدة` : 'غير متاح'],
              ['الوحدات غير المحسومة', s.coverage.unresolvedCount, s.coverage.totalUnitsEmitted, `${s.coverage.unresolvedPctOfEmitted}%`, qAvail && q ? `${q.coverage.unresolvedPctOfEmitted}%` : 'غير متاح'],
              ['الوحدات المستبعدة', s.coverage.excludedCount, s.coverage.totalUnitsEmitted, '-', qAvail && q ? `${q.coverage.excludedCount} وحدة` : 'غير متاح'],
              ...exportRadar.radarAxes.map((axis) => [
                `${axis.labelArabic} ${axis.sublabelArabic}`,
                axis.surahCount,
                axis.surahDenominator,
                `${axis.surahPct}%`,
                fmtQ(axis.quranPct),
              ]),
              ...exportRadar.makharijBars.map((bar) => [
                `مخرج ${bar.labelArabic}`,
                bar.surahCount,
                bar.surahDenominator,
                `${bar.surahPct}%`,
                fmtQ(bar.quranPct),
              ]),
              ['حروف اللين (مؤشر مستقل)', s.separateIndicators.leen.total, s.separateIndicators.leen.denominatorMakharij, `${s.separateIndicators.leen.percentageOfMakharij}%`, fmtQ(q?.separateIndicators.leen.percentageOfMakharij)],
              ['الخيشوم / الغنة (متداخل غير حصري من الصوامت)', s.separateIndicators.khayshoom.realizedUnitsCount, s.separateIndicators.khayshoom.denominatorConsonants, `${s.separateIndicators.khayshoom.overlapPctOfConsonants}%`, fmtQ(q?.separateIndicators.khayshoom.overlapPctOfConsonants)],
            ];
          })()
        : [
            ['=== أولاً: الصفات الذاتية للحروف ومخارجها (محرك الوحدات الصوتية) ==='],
            ['الحالة', 'غير متاح للرواية النشطة', exportRadar.riwayahLabelArabic, exportRadar.unsupportedReason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE],
          ];

    const contextualRows = tajweedAnalysis.isSupported
      ? [
          ['=== ثانياً: الأحداث التجويدية السياقية المستخرجة من النص المشكول (Contextual Tajweed Events) ==='],
          ['الحكم التجويدي', 'العدد بالسورة', 'النسبة ضمن بابه (%)', 'ملاحظات وتفصيل'],
          ['قلقلة صغرى (سكون أصلي موصول)', tajweedAnalysis.qalqalah.sughra.count, `${tajweedAnalysis.qalqalah.sughra.percentage}%`, 'في وسط الكلمة أو وصل الكلام'],
          ['قلقلة كبرى (موقوف عليه غير مشدد)', tajweedAnalysis.qalqalah.kubra.count, `${tajweedAnalysis.qalqalah.kubra.percentage}%`, 'عند الوقف على رأس الآية'],
          ['قلقلة أكبر (مشدد موقوف عليه)', tajweedAnalysis.qalqalah.akbar.count, `${tajweedAnalysis.qalqalah.akbar.percentage}%`, 'عند الوقف على مشدد'],
          ['إظهار حلقي (نون وتنوين)', tajweedAnalysis.noonTanween.izharHalqi.count, `${tajweedAnalysis.noonTanween.izharHalqi.percentage}%`, 'قبل حروف الحلق الستة'],
          ['إدغام بغنة', tajweedAnalysis.noonTanween.idghamWithGhunnah.count, `${tajweedAnalysis.noonTanween.idghamWithGhunnah.percentage}%`, 'في حروف ينمو'],
          ['إدغام بغير غنة', tajweedAnalysis.noonTanween.idghamWithoutGhunnah.count, `${tajweedAnalysis.noonTanween.idghamWithoutGhunnah.percentage}%`, 'في اللام والراء'],
          ['إقلاب', tajweedAnalysis.noonTanween.iqlab.count, `${tajweedAnalysis.noonTanween.iqlab.percentage}%`, 'قبل الباء'],
          ['إخفاء حقيقي', tajweedAnalysis.noonTanween.ikhfaHaqiqi.count, `${tajweedAnalysis.noonTanween.ikhfaHaqiqi.percentage}%`, 'في حروف الإخفاء الـ 15'],
          ['إخفاء شفوي (ميم ساكنة)', tajweedAnalysis.meemSakinah.ikhfaShafawi.count, `${tajweedAnalysis.meemSakinah.ikhfaShafawi.percentage}%`, 'قبل الباء'],
          ['إدغام متماثلين شفوي', tajweedAnalysis.meemSakinah.idghamShafawi.count, `${tajweedAnalysis.meemSakinah.idghamShafawi.percentage}%`, 'في ميم مثلها'],
          ['إظهار شفوي', tajweedAnalysis.meemSakinah.izharShafawi.count, `${tajweedAnalysis.meemSakinah.izharShafawi.percentage}%`, 'قبل باقي الحروف'],
          ['نون مشددة (أكمل غنة)', tajweedAnalysis.mushaddadGhunnah.noon.count, '-', 'غنة حركتان لازمة'],
          ['ميم مشددة (أكمل غنة)', tajweedAnalysis.mushaddadGhunnah.meem.count, '-', 'غنة حركتان لازمة'],
          ['مد طبيعي أصلي', tajweedAnalysis.madd.maddTabii.count, '-', 'حركتان دون همز أو سكون'],
          ['مد متصل واجب', tajweedAnalysis.madd.maddMuttasil.count, '-', 'همز في نفس الكلمة'],
          ['مد منفصل جائز', tajweedAnalysis.madd.maddMunfasil.count, '-', 'همز في الكلمة التالية'],
          ['مد لازم', tajweedAnalysis.madd.maddLazim.count, '-', 'سكون أصلي أو شدة بعد المد'],
          ['مد عارض للسكون', tajweedAnalysis.madd.maddAarid.count, '-', 'عند الوقف على رأس الآية'],
          ['مد البدل', tajweedAnalysis.madd.maddBadal.count, '-', 'تقدم الهمز على حرف المد (حركتان)'],
          ['مد العوض', tajweedAnalysis.madd.maddIwad.count, '-', 'عند الوقف على تنوين الفتح بألف مدية (حركتان)']
        ]
      : [
          ['=== ثانياً: الأحداث التجويدية السياقية (Contextual Tajweed Events) ==='],
          ['الحالة', 'غير متاح للرواية النشطة', riwayahCompatibility.labelArabic, tajweedAnalysis.unsupportedReason || 'التحليل التجويدي السياقي يدعم رواية حفص عن عاصم فقط حالياً']
        ];

    const rows = [
      ['=== التقرير الصوتي والتجويدي الشامل بالسورة ==='],
      ['السورة', currentSurah.number, currentSurah.name],
      ['المصحف المعتمد', activeMeta.name, activeMushaf],
      ['معزول عن المعايير الإحصائية الكتابية', exportRadar.appliedContext.isolatedFromStatisticalStandards ? 'نعم' : 'لا'],
      ['نمط الوقف المطبق', exportRadar.isSupported || tajweedAnalysis.isSupported ? (pauseMode === 'verse_endings' ? 'الوقف على رؤوس الآي' : 'الوصل التام') : 'غير مطبق (الرواية غير مدعومة)'],
      [''],
      ...radarRows,
      [''],
      ...contextualRows
    ];

    const content = rows.map(r => r.join(',')).join('\r\n');
    downloadFile(`Phonetic_Tajweed_Surah_${currentSurah.number}_${currentSurah.name}.csv`, content);
  };

  // Custom Radar Tick Component with horizontal badges
  const renderPolarAngleAxisTick = (props: any) => {
    const { x, y, cx, cy, payload, index } = props;
    const item = radarData[payload?.index ?? index] || radarData.find(d => d.trait === payload?.value);
    const traitName = payload?.value || item?.trait || '';
    const surahValFormatted = item ? `${Number(item.surahVal.toFixed(1))}%` : '';

    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const radialOffset = 22 + Math.abs(ux) * 16;
    const targetX = cx + ux * (dist + radialOffset);
    const targetY = cy + uy * (dist + radialOffset);

    const textLen = traitName.length;
    const badgeWidth = Math.max(124, textLen * 9 + 64);
    const badgeHeight = 28;

    return (
      <g className="recharts-polar-angle-axis-tick select-none cursor-pointer">
        <line
          x1={x}
          y1={y}
          x2={cx + ux * (dist + 5)}
          y2={cy + uy * (dist + 5)}
          stroke={isLight ? '#97A8A3' : '#53605E'}
          strokeWidth={1.5}
          strokeDasharray="2 2"
        />
        <circle
          cx={cx + ux * (dist + 5)}
          cy={cy + uy * (dist + 5)}
          r={2.5}
          fill={isLight ? '#4D7C0F' : '#A3E635'}
        />
        <g transform={`translate(${targetX}, ${targetY})`}>
          <foreignObject
            x={-badgeWidth / 2}
            y={-badgeHeight / 2}
            width={badgeWidth}
            height={badgeHeight}
            className="overflow-visible"
          >
            <div 
              dir="rtl"
              style={{
                width: `${badgeWidth}px`,
                height: `${badgeHeight}px`,
                boxSizing: 'border-box'
              }}
              className={`flex items-center justify-between gap-2 px-2.5 rounded-lg border shadow-xs transition-all ${
                isLight 
                  ? 'bg-white border-ink-300 text-ink-900 shadow-ink-200/80' 
                  : 'bg-ink-900 border-ink-700 text-ink-100 shadow-black/60'
              }`}
            >
              <span className="font-bold text-xs truncate leading-none min-w-0">
                {traitName}
              </span>
              <span 
                dir="ltr"
                className={`font-mono text-[10.5px] font-extrabold px-1.5 py-0.5 rounded border shrink-0 leading-none ${
                  isLight 
                    ? 'bg-[#E8F1EF] border-[#DED8C9] text-[#1A5C5C]' 
                    : 'bg-[#183130] border-[#33433F] text-[#79A9A0]'
                }`}
              >
                {surahValFormatted}
              </span>
            </div>
          </foreignObject>
        </g>
      </g>
    );
  };

  // Custom RTL-safe YAxis tick for Makharij BarChart (prevents SVG RTL text-anchor overlap with bars)
  const renderMakharijYAxisTick = (props: any) => {
    const { x, y, payload } = props;
    const label = String(payload?.value ?? '');
    const availableRightEdge = Number.isFinite(Number(x)) ? Number(x) : makharijYAxisWidth;
    const boxWidth = Math.max(80, Math.min(makharijYAxisWidth - 4, availableRightEdge));
    const boxLeft = Math.max(0, availableRightEdge - boxWidth);
    const boxHeight = 32;

    return (
      <g transform={`translate(${boxLeft}, ${(Number(y) || 0) - boxHeight / 2})`}>
        <foreignObject
          x={0}
          y={0}
          width={boxWidth}
          height={boxHeight}
          className="overflow-hidden"
        >
          <div
            dir="rtl"
            title={label}
            className={`w-full h-full flex items-center justify-start px-1 text-[11px] font-bold font-sans-arabic leading-none truncate text-right select-none ${
              isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
            }`}
          >
            {label}
          </div>
        </foreignObject>
      </g>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Scholarly Manuscript Header Toolbar */}
      <div className="relative bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-4 sm:p-5 transition-colors">
        <ManuscriptCorner position="top-right" />
        <ManuscriptCorner position="top-left" />
        <ManuscriptCorner position="bottom-right" />
        <ManuscriptCorner position="bottom-left" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[6px] flex items-center justify-center border border-[#1A5C5C]/30 bg-[#1A5C5C]/10 dark:bg-[#2B7470]/15 text-[#1A5C5C] dark:text-[#C5A16A]">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                <h3 className="text-lg font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  التحليل الصوتي والتجويدي المستمد من النص
                </h3>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {activeMeta.name}
                </span>
                <span className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                  ({currentSurah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'})
                </span>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic mt-1">
                فصل علمي صارم بين الصفات الذاتية للحروف ومخارجها وبين الأحداث التجويدية السياقية المستخرجة من النص المشكول
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Surah Selector */}
            <div className="flex items-center gap-1.5 text-xs font-sans-arabic">
              <span className="text-[#53605E] dark:text-[#B7C1BC]">السورة:</span>
              <select
                value={activeSurahNum}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setActiveSurahNum(val);
                }}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold font-sans-arabic cursor-pointer transition-colors focus:outline-none focus:border-[#1A5C5C]"
              >
                {surahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'})
                  </option>
                ))}
              </select>
            </div>

            {/* Optional explicit button to view full surah card */}
            {onSelectSurah && (
              <button
                type="button"
                onClick={() => onSelectSurah(activeSurahNum)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-sans-arabic font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] hover:bg-[#F3EFE3] dark:bg-[#172322] dark:hover:bg-[#1E2D2C] text-[#0F1419] dark:text-[#F4F0E7] transition-colors cursor-pointer"
                title="فتح بطاقة التحليل المفصلة لهذه السورة"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                <span>بطاقة السورة</span>
              </button>
            )}

            {/* Export CSV */}
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-sans-arabic font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] hover:bg-[#F3EFE3] dark:bg-[#172322] dark:hover:bg-[#1E2D2C] text-[#0F1419] dark:text-[#F4F0E7] transition-colors cursor-pointer"
              title="تصدير تقرير الصوتيات والتجويد كملف CSV شامل"
            >
              <Download className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
              <span>تصدير CSV</span>
            </button>

            {/* Explainer Toggle */}
            <button
              onClick={() => setShowExplanation(!showExplanation)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-sans-arabic font-medium border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] transition-colors cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
              <span>المنهج العلمي والمصطلحات</span>
              {showExplanation ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Old statistical-standards plainCounts banner removed: Tab 1 now reports coverage inside its own Phonetic Units panel */}

        {/* Collapsible Scientific Explanation */}
        {showExplanation && (
          <div className="mt-4 pt-4 border-t border-[#DED8C9] dark:border-[#33433F] text-xs leading-relaxed space-y-2.5 text-[#53605E] dark:text-[#B7C1BC]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">1. الفصل بين الصفة والحدث:</strong>
                <p>
                  <strong>الصفة الذاتية:</strong> طبيعة الحرف الدائمة بصرف النظر عن التشكيل (كالشدة والرخاوة والاستعلاء).
                  <br />
                  <strong>الحدث التجويدي:</strong> أثر صوتي مشروط بالسياق والحركة كالقلقلة (مشروطة بالسكون) والغنة المطولة والإخفاء.
                </p>
              </div>
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">2. مراتب القلقلة وفرضية الوقف:</strong>
                <p>
                  القلقلة لا تحدث إلا مع السكون. <strong>الصغرى:</strong> سكون أصلي موصول في وسط الكلمة.
                  <strong> الكبرى:</strong> سكون عارض للوقف على غير مشدد. <strong>الأكبر:</strong> سكون عارض على مشدد موقوف عليه (كـ «وتَبَّ»).
                </p>
              </div>
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">3. النون والتنوين والميم:</strong>
                <p>
                  أحكام النون الساكنة والتنوين الأربعة (إظهار حلقي، إدغام، إقلاب، إخفاء) وأحكام الميم الساكنة (إخفاء شفوي، إدغام متماثلين، إظهار شفوي) مستخرجة حتمياً من المتن المشكول.
                </p>
              </div>
              <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">4. استبعاد مصطلح Acoustic:</strong>
                <p>
                  التحليل مستمد رياضياً من المتن العثماني المشكول (Text-derived) وليس من تسجيلات صوتية فعلية، التزاماً بالدقة الأكاديمية الصارمة.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Analytical Layer Switcher Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
        <SegmentedControl
          size="md"
          value={activeTab}
          onChange={(val) => setActiveTab(val as 'traits' | 'phonetic_units' | 'tajweed')}
          options={[
            { value: 'traits', label: 'الصفات والمخارج الذاتية للحروف', icon: <Wind className="w-4 h-4" /> },
            { value: 'phonetic_units', label: 'الوحدات الصوتية', icon: <Layers className="w-4 h-4" /> },
            { 
              value: 'tajweed', 
              label: 'مختبر الأحداث التجويدية السياقية', 
              icon: <Sparkles className="w-4 h-4" />,
              ...(tajweedAnalysis.isSupported ? { count: tajweedAnalysis.allEvents.length } : {})
            },
          ]}
        />

        {/* Pause Mode Toggle across all supported tabs (traits, phonetic_units, tajweed) */}
        {riwayahCompatibility.supported && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
              فرضية القراءة:
            </span>
            <SegmentedControl
              size="sm"
              value={pauseMode}
              onChange={(val) => setPauseMode(val as TajweedPauseMode)}
              options={[
                { value: 'verse_endings', label: 'الوقف على رؤوس الآي', icon: <PauseCircle className="w-3.5 h-3.5" /> },
                { value: 'continuous', label: 'الوصل التام', icon: <PlayCircle className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* VIEW A: INTRINSIC LETTER TRAITS & RADAR                        */}
      {/* ============================================================== */}
      {activeTab === 'traits' && (!radarAnalysis || !radarAnalysis.isSupported || !radarAnalysis.surah) && (
        <div
          data-testid="traits-unsupported-riwayah-notice"
          className="p-5 sm:p-6 rounded-[8px] border border-amber-500/40 bg-[#FBF6EB] dark:bg-[#231E15] text-[#0F1419] dark:text-[#F4F0E7] space-y-3"
        >
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <h4 className="text-base font-bold font-sans-arabic">
                التحليل الصوتي المحدّث للصفات والمخارج غير متاح حالياً للرواية النشطة ({radarAnalysis?.riwayahLabelArabic || riwayahCompatibility.labelArabic})
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed text-[#53605E] dark:text-[#D1CBC0] font-sans-arabic">
                {radarAnalysis?.unsupportedReason || PHONETIC_UNITS_UNSUPPORTED_HAFS_ONLY_MESSAGE}
              </p>
              <p className="text-xs leading-relaxed text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                يدعم محرك الوحدات الصوتية رواية <strong>حفص عن عاصم (المصحف الكوفي)</strong> فقط حالياً؛ ولا تُعرض أي إحصاءات كتابية قديمة أو أرقام بديلة أو أصفار عند غياب دعم الرواية.
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'traits' && radarAnalysis && radarAnalysis.isSupported && radarAnalysis.surah && (() => {
        const surahMetrics = radarAnalysis.surah;
        const quranMetrics = radarAnalysis.quranAverage;
        const hasQuranAverage = Boolean(radarAnalysis.corpusStatus.isAvailable && quranMetrics);
        const isWaqf = radarAnalysis.appliedContext.radarPauseMode === 'verse_endings';
        const modeLabelArabic = isWaqf ? 'الوقف على رؤوس الآي (waqf)' : 'الوصل التام (wasl)';
        const { jawf, halq, lisan, shafatan } = surahMetrics.makharij;
        const { leen, khayshoom } = surahMetrics.separateIndicators;
        const { coverage, denominators, hamzaBreakdown, traits } = surahMetrics;
        const makharij4PctSum = Number(
          (lisan.exactPercentage + shafatan.exactPercentage + halq.exactPercentage + jawf.exactPercentage).toFixed(2)
        );

        return (
          <div className="space-y-6" data-testid="traits-supported-content">
            {/* Active Context & Methodology Notice */}
            <div
              data-testid="traits-reading-context-banner"
              className="p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs leading-relaxed text-[#53605E] dark:text-[#B7C1BC]"
            >
              <div className="flex items-start gap-2.5">
                <Scale className="w-4 h-4 shrink-0 text-[#1A5C5C] dark:text-[#C5A16A] mt-0.5" />
                <div className="space-y-1">
                  <div>
                    <strong className="text-[#0F1419] dark:text-[#F4F0E7]">مصدر التحليل والوضع المعتمد: </strong>
                    <span>
                      محرك الوحدات الصوتية النصية ({radarAnalysis.riwayahLabelArabic}) — <strong>{modeLabelArabic}</strong>
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">{radarAnalysis.methodologyNotice}</p>
                </div>
              </div>
              <div className="text-left font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] shrink-0 tabular-nums space-y-0.5">
                <div>{denominators.totalWordsProcessed.toLocaleString()} كلمة · {radarAnalysis.appliedContext.surahAyahsAnalyzedCount.toLocaleString()} آية</div>
                <div className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC] font-normal">
                  معزول عن المعايير الإحصائية الكتابية
                </div>
              </div>
            </div>

            {/* Visualizations: Radar & Makharij Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Radar Chart (7 cols) */}
              <div
                data-testid="traits-radar-card"
                className="lg:col-span-7 p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                    <h4 className="text-sm font-bold font-sans-arabic flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                      <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                      <Wind className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                      <span>رادار صفات ومخارج الحروف الذاتية: {formatSurahName(currentSurah.name)} مقابل متوسط القرآن</span>
                    </h4>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                      <span className="flex items-center gap-1.5 text-[#1A5C5C] dark:text-[#79A9A0]">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]"></span>
                        <span>السورة ({getCleanSurahName(currentSurah.name)})</span>
                      </span>
                      {hasQuranAverage && (
                        <span className="flex items-center gap-1.5 text-[#7B8885] dark:text-[#8B9B96]">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#7B8885]"></span>
                          <span>المتوسط القرآني العام ({radarAnalysis.corpusStatus.totalSurahsAnalyzed} سورة)</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic mb-2">
                    تُحسب جميع نسب الصفات الذاتية الثماني من <strong>مقام الصوامت الـ 28 المحققة</strong> ({denominators.consonantUnits.toLocaleString()} وحدة صامتة محققة في السورة
                    {hasQuranAverage && quranMetrics
                      ? ` مقابل ${quranMetrics.denominators.consonantUnits.toLocaleString()} وحدة في المصحف بوضع ${isWaqf ? 'الوقف' : 'الوصل'}`
                      : ''})، دون إدراج الألف المدية أو الصوائت القصيرة.
                  </p>
                  <div className="flex flex-wrap gap-2 text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] mb-3">
                    <span className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] font-mono tabular-nums">
                      الأصول الصامتة: {denominators.sourceConsonantLetters.toLocaleString()} (منها {denominators.geminatedSourceLetters.toLocaleString()} مشدداً → {denominators.engineConsonantUnits.toLocaleString()} وحدة + {hamzaBreakdown.hamzatWaslRealizedCount.toLocaleString()} همزة وصل مبتدأ بها)
                    </span>
                    <span className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] font-mono tabular-nums">
                      الهمزة المحققة: {hamzaBreakdown.effectiveHamzaCount.toLocaleString()} ({hamzaBreakdown.standaloneAndChairCount.toLocaleString()} قطع + {hamzaBreakdown.hamzatWaslRealizedCount.toLocaleString()} وصل منطوقة · {hamzaBreakdown.hamzatWaslDroppedCount.toLocaleString()} وصل ساقطة)
                    </span>
                  </div>

                  {!hasQuranAverage && (
                    <div
                      data-testid="traits-quran-average-unavailable"
                      className="mb-3 p-2.5 rounded-[6px] border border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100 text-xs font-sans-arabic"
                    >
                      المتوسط القرآني العام غير متاح حالياً: {radarAnalysis.corpusStatus.unavailableReason || 'لم تكتمل بيانات المصحف المعتمد.'}
                    </div>
                  )}
                </div>

                <div className="w-full h-[380px] sm:h-[430px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData} outerRadius="55%">
                      <PolarGrid stroke={isLight ? '#DED8C9' : '#33433F'} />
                      <PolarAngleAxis
                        dataKey="trait"
                        tick={renderPolarAngleAxisTick}
                      />
                      <PolarRadiusAxis
                        angle={90}
                        domain={[0, 'auto']}
                        axisLine={false}
                        tick={{ fill: isLight ? '#7B8885' : '#8B9B96', fontSize: 9, fontWeight: 600 }}
                        tickFormatter={(val: number) => `${val}%`}
                      />
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => {
                          const p = item?.payload;
                          if (!p) return [`${val}%`, name];
                          if (item?.dataKey === 'quranVal') {
                            return p.quranCount !== null && p.quranDenominator !== null
                              ? [`${val}% (${Number(p.quranCount).toLocaleString()} / ${Number(p.quranDenominator).toLocaleString()} ${p.denominatorUnit})`, name]
                              : [`${val}%`, name];
                          }
                          return [
                            `${val}% (${Number(p.surahCount).toLocaleString()} / ${Number(p.surahDenominator).toLocaleString()} ${p.denominatorUnit})`,
                            name,
                          ];
                        }}
                        contentStyle={{
                          backgroundColor: isLight ? '#FCFAF5' : '#142825',
                          borderColor: isLight ? '#DED8C9' : '#33433F',
                          borderRadius: '6px',
                          fontSize: 'var(--font-small-label)',
                          fontWeight: 'bold',
                          color: isLight ? '#0F1419' : '#F4F0E7',
                          textAlign: 'right'
                        }}
                      />
                      <Radar
                        name={formatSurahName(currentSurah.name)}
                        dataKey="surahVal"
                        stroke="#1A5C5C"
                        fill="#1A5C5C"
                        fillOpacity={0.35}
                        strokeWidth={2}
                      />
                      {hasQuranAverage && (
                        <Radar
                          name="المتوسط القرآني العام"
                          dataKey="quranVal"
                          stroke="#7B8885"
                          fill="#B8935F"
                          fillOpacity={0.15}
                          strokeWidth={1.5}
                        />
                      )}
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact Axis Comparison Table (Surah vs Quran Average with Explicit Denominators) */}
                <div className="mt-3 pt-3 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {radarAnalysis.radarAxes.map((axis) => (
                    <div
                      key={axis.id}
                      data-testid={`radar-axis-stat-${axis.id}`}
                      className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                    >
                      <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center justify-between gap-1">
                        <span>{axis.labelArabic}</span>
                        <span className="font-mono text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">{axis.surahPct}%</span>
                      </div>
                      <div className="font-mono text-[10px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums mt-0.5">
                        {axis.surahCount.toLocaleString()} / {axis.surahDenominator.toLocaleString()}
                      </div>
                      <div className="font-mono text-[10px] text-[#7B8885] dark:text-[#8B9B96] tabular-nums">
                        {axis.quranPct !== null ? `القرآن: ${axis.quranPct}%` : 'القرآن: غير متاح'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Makharij Bar Chart & Strength Flow (5 cols) */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                {/* Makharij Breakdown */}
                <div
                  data-testid="makharij-distribution-card"
                  className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors space-y-3"
                >
                  <div>
                    <h4 className="text-sm font-bold font-sans-arabic mb-1 flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                      <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                      <Activity className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                      <span>توزيع مخارج الحروف العامة بالسورة</span>
                    </h4>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                      توزيع حصري مغلق على <strong>مقام المخارج</strong> ({denominators.makharijUnits.toLocaleString()} وحدة نطقية غير قصيرة = {denominators.consonantUnits.toLocaleString()} صامتاً + {jawf.count.toLocaleString()} مداً + {leen.total.toLocaleString()} ليناً · المجموع {makharij4PctSum}%).
                    </p>
                  </div>

                  <div className="w-full h-52" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={makharijData} layout="vertical" margin={{ top: 8, right: 20, left: 4, bottom: 8 }}>
                        <XAxis
                          type="number"
                          domain={[0, (dataMax: number) => Math.min(100, Math.max(10, Math.ceil((dataMax + 5) / 10) * 10))]}
                          tickFormatter={(val: number) => `${val}%`}
                          tick={{ fontSize: 10, fill: isLight ? '#53605E' : '#B7C1BC' }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={makharijYAxisWidth}
                          interval={0}
                          tickLine={false}
                          axisLine={false}
                          tickSize={0}
                          tickMargin={6}
                          tick={renderMakharijYAxisTick}
                        />
                        <Tooltip
                          formatter={(val: number, _name, item: any) => [
                            `${val}% (${Number(item?.payload?.تكرار || 0).toLocaleString()} / ${Number(item?.payload?.مقام || 0).toLocaleString()} ${item?.payload?.denominatorUnit || 'وحدة'})`,
                            'النسبة',
                          ]}
                          wrapperStyle={{ direction: 'rtl' }}
                          contentStyle={{
                            backgroundColor: isLight ? '#FCFAF5' : '#142825',
                            borderColor: isLight ? '#DED8C9' : '#33433F',
                            borderRadius: '6px',
                            fontSize: 'var(--font-small-label)',
                            fontWeight: 'bold',
                            color: isLight ? '#0F1419' : '#F4F0E7',
                            textAlign: 'right'
                          }}
                        />
                        <Bar dataKey="نسبة" radius={[0, 4, 4, 0]} barSize={22}>
                          {makharijData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Exclusive 4 Makharij exact counts & Quran comparison */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-sans-arabic">
                    {radarAnalysis.makharijBars.map((bar) => (
                      <div
                        key={bar.id}
                        data-testid={`makhraj-stat-${bar.id}`}
                        className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                      >
                        <div className="flex items-center justify-between font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          <span>{bar.labelArabic}</span>
                          <span className="font-mono text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">{bar.surahPct}%</span>
                        </div>
                        <div className="font-mono text-[10px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                          {bar.surahCount.toLocaleString()} / {bar.surahDenominator.toLocaleString()}
                        </div>
                        <div className="font-mono text-[10px] text-[#7B8885] dark:text-[#8B9B96] tabular-nums">
                          {bar.quranPct !== null ? `القرآن: ${bar.quranPct}%` : 'القرآن: غير متاح'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Jawf (Long Vowels) & Leen Breakdown */}
                  <div
                    data-testid="jawf-leen-breakdown"
                    className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[11px] space-y-1.5 font-sans-arabic"
                  >
                    <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الصوائت المدية (الجوف) وحروف اللين:
                    </div>
                    <div className="font-mono text-[10.5px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                      الجوف ({jawf.count.toLocaleString()} مدّاً = {jawf.percentage}% من المخارج): ألف {jawf.alifCount.toLocaleString()} · واو مدية {jawf.wawCount.toLocaleString()} · ياء مدية {jawf.yaaCount.toLocaleString()}
                    </div>
                    <div className="font-mono text-[10.5px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                      حروف اللين ({leen.total.toLocaleString()} = {leen.percentageOfMakharij}% من المخارج · {leen.per100Words}/100 كلمة): واو {leen.waw.toLocaleString()} (بالشفتين) · ياء {leen.yaa.toLocaleString()} (باللسان)
                    </div>
                    <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] leading-snug">
                      {leen.noteArabic} (حيث اللسان: {lisan.consonantsCount.toLocaleString()} صامتاً + {lisan.leenYaaCount.toLocaleString()} ياء لين؛ والشفتان: {shafatan.consonantsCount.toLocaleString()} صامتاً + {shafatan.leenWawCount.toLocaleString()} واو لين).
                    </div>
                  </div>

                  {/* Khayshoom Overlapping Indicator (Explicitly Separated from 4 Exclusive Makharij) */}
                  <div
                    data-testid="khayshoom-separate-indicator"
                    className="p-2.5 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[11px] space-y-1 font-sans-arabic"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      <span>مؤشر الخيشوم / الغنة (متداخل غير حصري)</span>
                      <span className="font-mono tabular-nums">
                        {khayshoom.overlapPctOfConsonants}% من الصوامت · {khayshoom.overlapPctOfMakharij}% من المخارج
                      </span>
                    </div>
                    <div className="font-mono text-[10.5px] text-[#53605E] dark:text-[#D1CBC0] tabular-nums">
                      وحدات خيشومية محققة: {khayshoom.realizedUnitsCount.toLocaleString()} / {khayshoom.denominatorConsonants.toLocaleString()} صامتاً (أحداث: {khayshoom.realizedEventsCount.toLocaleString()} = {khayshoom.inherentEventsCount.toLocaleString()} ذاتية + {khayshoom.contextualRealizedEventsCount.toLocaleString()} سياقية محققة · معلّق: {khayshoom.pendingContextualCount.toLocaleString()})
                    </div>
                    {hasQuranAverage && quranMetrics && (
                      <div className="font-mono text-[10px] text-[#7B8885] dark:text-[#B7C1BC] tabular-nums">
                        متوسط القرآن: {quranMetrics.separateIndicators.khayshoom.overlapPctOfConsonants}% من الصوامت ({quranMetrics.separateIndicators.khayshoom.denominatorConsonants.toLocaleString()}) · {quranMetrics.separateIndicators.khayshoom.overlapPctOfMakharij}% من المخارج
                      </div>
                    )}
                    <div className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC] leading-snug">
                      {khayshoom.noteArabic}
                    </div>
                  </div>
                </div>

                {/* Strength Flow Breakdown */}
                <div
                  data-testid="traits-strength-flow"
                  className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors"
                >
                  <h4 className="text-sm font-bold font-sans-arabic mb-1 flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                    <span className="w-1.5 h-3.5 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs" />
                    <Sparkles className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A]" />
                    <span>توزيع درجات جريان الصوت (الشدة والبينية والرخاوة)</span>
                  </h4>
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic mb-3">
                    إغلاق 100% على مقام الصوامت المحققة ({denominators.consonantUnits.toLocaleString()} وحدة صامتة)
                  </p>

                  <div className="space-y-3 text-xs font-sans-arabic">
                    {/* Shiddah */}
                    <div>
                      <div className="flex justify-between font-bold mb-1">
                        <span className="text-[#8C6B37] dark:text-[#C5A16A]">حروف الشدة (أجد قط بكت):</span>
                        <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                          {traits.strength.shiddah.percentage}% ({traits.strength.shiddah.count.toLocaleString()} / {traits.strength.shiddah.denominator.toLocaleString()})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/40 dark:bg-[#33433F] overflow-hidden">
                        <div
                          className="h-full bg-[#B8935F] rounded-[4px] transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, traits.strength.shiddah.percentage))}%` }}
                        />
                      </div>
                    </div>

                    {/* Bayniyyah */}
                    <div>
                      <div className="flex justify-between font-bold mb-1">
                        <span className="text-[#1A5C5C] dark:text-[#79A9A0]">حروف التوسط والبينية (لن عمر):</span>
                        <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                          {traits.strength.bayniyyah.percentage}% ({traits.strength.bayniyyah.count.toLocaleString()} / {traits.strength.bayniyyah.denominator.toLocaleString()})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/40 dark:bg-[#33433F] overflow-hidden">
                        <div
                          className="h-full bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[4px] transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, traits.strength.bayniyyah.percentage))}%` }}
                        />
                      </div>
                    </div>

                    {/* Rakhawah */}
                    <div>
                      <div className="flex justify-between font-bold mb-1">
                        <span className="text-[#53605E] dark:text-[#B7C1BC]">حروف الرخاوة (15 صامتاً):</span>
                        <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                          {traits.strength.rakhawah.percentage}% ({traits.strength.rakhawah.count.toLocaleString()} / {traits.strength.rakhawah.denominator.toLocaleString()})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/40 dark:bg-[#33433F] overflow-hidden">
                        <div
                          className="h-full bg-[#7B8885] rounded-[4px] transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, traits.strength.rakhawah.percentage))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 6 Opposing & Special Trait Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="traits-summary-cards">
              {[
                { key: 'shiddah', title: 'الشدة (أجد قط بكت)', s: traits.strength.shiddah, q: quranMetrics?.traits.strength.shiddah },
                { key: 'rakhawah', title: 'الرخاوة (15 صامتاً)', s: traits.strength.rakhawah, q: quranMetrics?.traits.strength.rakhawah },
                { key: 'hams', title: 'الهمس (فحثه شخص سكت)', s: traits.voice.hams, q: quranMetrics?.traits.voice.hams },
                { key: 'istiila', title: 'الاستعلاء (خص ضغط قظ)', s: traits.elevation.istiila, q: quranMetrics?.traits.elevation.istiila },
                { key: 'itbaq', title: 'الإطباق (ص ض ط ظ)', s: traits.occlusion.itbaq, q: quranMetrics?.traits.occlusion.itbaq },
                { key: 'safeer', title: 'الصفير (ص، ز، س)', s: traits.special.safeer, q: quranMetrics?.traits.special.safeer },
              ].map((card) => (
                <div
                  key={card.key}
                  data-testid={`trait-card-${card.key}`}
                  className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors"
                >
                  <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">{card.title}</div>
                  <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5 tabular-nums">{card.s.percentage}%</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">
                    {card.s.count.toLocaleString()} / {card.s.denominator.toLocaleString()} صامتاً
                  </div>
                  <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                    {hasQuranAverage && card.q ? `القرآن: ${card.q.percentage}%` : 'القرآن: غير متاح'}
                  </div>
                </div>
              ))}
            </div>

            {/* Coverage, Unresolved & Excluded Units + Analytical Limitations */}
            <div
              data-testid="traits-coverage-panel"
              className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-3 text-xs font-sans-arabic"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                  <Info className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>التغطية وحدود التحليل الصوتي بالسورة</span>
                </h4>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                  المصنّف في المخارج: {coverage.classifiedMakharijPctOfEmitted}% ({coverage.classifiedInMakharijCount.toLocaleString()} / {coverage.totalUnitsEmitted.toLocaleString()} وحدة مصدرة) · الصوامت: {coverage.classifiedConsonantsPctOfEmitted}%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-[11px] tabular-nums">
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الوحدات المحللة (المصدرة)</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{coverage.totalUnitsEmitted.toLocaleString()}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">محققة: {coverage.totalRealizedUnits.toLocaleString()}</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الحركات القصيرة</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{coverage.shortVowelsCount.toLocaleString()}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">غير داخلة بمقام المخارج</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الساقطة / غير المنطوقة</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{(coverage.silentCount + coverage.hamzatWaslDroppedCount).toLocaleString()}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">صامتة: {coverage.silentCount.toLocaleString()} · وصل: {coverage.hamzatWaslDroppedCount.toLocaleString()}</div>
                </div>
                <div className="p-2 rounded-[5px] border border-amber-500/35 bg-amber-500/10">
                  <div className="text-amber-900 dark:text-amber-200 font-sans-arabic text-[10.5px]">الوحدات غير المحسومة</div>
                  <div className="font-bold text-amber-950 dark:text-amber-100">{coverage.unresolvedCount.toLocaleString()}</div>
                  <div className="text-[10px] text-amber-800 dark:text-amber-300">{coverage.unresolvedPctOfEmitted}% من المصدرة</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">الوحدات المستبعدة</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{coverage.excludedCount.toLocaleString()}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">فواتح السور المقطعة</div>
                </div>
                <div className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic text-[10.5px]">حالات الرجوع الاحتياطي</div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{coverage.adapterFallbackCount.toLocaleString()}</div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">Adapter Fallback</div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-[#53605E] dark:text-[#B7C1BC]">
                لا يحسم المحرك الحالي جميع الظواهر التجويدية السياقية أو القرائية (مثل الإخفاء الحقيقي أو الإدغام الناقص)، لذا تُعزل الوحدات غير المحسومة والمستبعدة صراحةً ولا تُدمج في نسب الصفات أو المخارج. كما يظل مختبر الأحداث التجويدية السياقية في التبويب المجاور مستقلاً بمقاماته عن هذا التوزيع.
                {hasQuranAverage && quranMetrics
                  ? ` (المصحف الكامل: ${quranMetrics.coverage.unresolvedCount.toLocaleString()} وحدة غير محسومة، و${quranMetrics.coverage.excludedCount.toLocaleString()} مستبعدة، و${quranMetrics.coverage.adapterFallbackCount.toLocaleString()} رجوع احتياطي).`
                  : ''}
              </p>

              {(coverage.unresolvedBreakdown.length > 0 || coverage.excludedBreakdown.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {coverage.unresolvedBreakdown.length > 0 && (
                    <div
                      data-testid="traits-unresolved-breakdown"
                      className="p-3 rounded-[6px] border border-amber-500/35 bg-amber-500/5 space-y-2"
                    >
                      <div className="font-bold text-amber-900 dark:text-amber-200">
                        تفصيل الوحدات غير المحسومة ({coverage.unresolvedCount.toLocaleString()}):
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {coverage.unresolvedBreakdown.map((item) => (
                          <div
                            key={`${item.origin}::${item.reason}`}
                            className="p-2 rounded-[5px] border border-amber-500/25 bg-white/70 dark:bg-black/20 space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              <span>{formatPhoneticOriginLabel(item.origin)}</span>
                              <span className="font-mono tabular-nums">{item.count.toLocaleString()}</span>
                            </div>
                            <p className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC]">{item.reason}</p>
                            {item.samples.length > 0 && (
                              <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] font-heading">
                                أمثلة: {item.samples.join(' · ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {coverage.excludedBreakdown.length > 0 && (
                    <div
                      data-testid="traits-excluded-breakdown"
                      className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2"
                    >
                      <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        تفصيل الوحدات المستبعدة ({coverage.excludedCount.toLocaleString()}):
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {coverage.excludedBreakdown.map((item) => (
                          <div
                            key={`${item.origin}::${item.reason}`}
                            className="p-2 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              <span>{formatPhoneticOriginLabel(item.origin)}</span>
                              <span className="font-mono tabular-nums">{item.count.toLocaleString()}</span>
                            </div>
                            <p className="text-[10.5px] text-[#53605E] dark:text-[#B7C1BC]">{item.reason}</p>
                            {item.samples.length > 0 && (
                              <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] font-heading">
                                أمثلة: {item.samples.join(' · ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* VIEW B: CONTEXTUAL TAJWEED EVENTS LAB                         */}
      {/* ============================================================== */}
      {activeTab === 'tajweed' && !tajweedAnalysis.isSupported && (
        <div
          data-testid="tajweed-unsupported-riwayah-notice"
          className="p-5 sm:p-6 rounded-[8px] border border-amber-500/40 bg-[#FBF6EB] dark:bg-[#231E15] text-[#0F1419] dark:text-[#F4F0E7] space-y-3"
        >
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <h4 className="text-base font-bold font-sans-arabic">
                التحليل التجويدي السياقي غير مدعوم حالياً للرواية النشطة ({riwayahCompatibility.labelArabic})
              </h4>
              <p className="text-xs sm:text-sm leading-relaxed text-[#53605E] dark:text-[#D1CBC0] font-sans-arabic">
                {tajweedAnalysis.unsupportedReason}
              </p>
              <p className="text-xs leading-relaxed text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic">
                يمكنك متابعة استعراض <strong>الصفات والمخارج الذاتية للحروف (الرادار)</strong> في التبويب الأول لهذه الرواية بصورة طبيعية، أو التحويل إلى مصحف <strong>حفص عن عاصم (الكوفي)</strong> لتشغيل مختبر الأحداث التجويدية السياقية.
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'tajweed' && tajweedAnalysis.isSupported && (
        <div className="space-y-6">
          {/* Pause Assumption Status Banner */}
          <div className="p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] flex items-center justify-between gap-3 text-xs leading-relaxed text-[#53605E] dark:text-[#B7C1BC]">
            <div className="flex items-center gap-2.5">
              <Scale className="w-4 h-4 shrink-0 text-[#1A5C5C] dark:text-[#C5A16A]" />
              <div>
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">الوضع المعتمد حالياً: </strong>
                {pauseMode === 'verse_endings' ? (
                  <span>
                    الوقف على رؤوس الآي — يُعتبر آخر حرف في كل آية ساكناً سكوناً عارضاً للوقف؛ فتُحتسب القلقلة الكبرى والأكبر عند فواصل الآيات، ويُحتسب المد العارض للسكون ومد العوض.
                  </span>
                ) : (
                  <span>
                    وضع الوصل (continuous) — يُجري التحليل الصوتي عبر حدود الآيات (نهاية الآية N مع بداية الآية N+1) بأحكام النون والتنوين والميم والمد المنفصل وحركات الإعراب، مع عدم احتساب السكون العارض أو مد العوض.
                  </span>
                )}
              </div>
            </div>
            <div className="text-left font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] shrink-0 tabular-nums">
              {tajweedAnalysis.totalWords} كلمة · {tajweedAnalysis.totalAyahs} آية
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">إجمالي الأحداث بالسورة</div>
              <div className="text-2xl font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-1 tabular-nums">
                {tajweedAnalysis.allEvents.length}
              </div>
              <div className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                معدل {tajweedAnalysis.densities.totalTajweedEventsPerAyah} حدث/آية
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">أحداث القلقلة الفعلية</div>
              <div className="text-2xl font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-1 tabular-nums">
                {tajweedAnalysis.qalqalah.total}
              </div>
              <div className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                {tajweedAnalysis.qalqalah.sughra.count} صغرى · {tajweedAnalysis.qalqalah.kubra.count} كبرى · {tajweedAnalysis.qalqalah.akbar.count} أكبر
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">النون الساكنة والتنوين</div>
              <div className="text-2xl font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] mt-1 tabular-nums">
                {tajweedAnalysis.noonTanween.total}
              </div>
              <div className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                {tajweedAnalysis.noonTanween.ikhfaHaqiqi.count} إخفاء · {tajweedAnalysis.noonTanween.idghamWithGhunnah.count} إدغام
              </div>
            </div>

            <div className="p-3.5 sm:p-4 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-xs font-bold font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">إجمالي أحداث المدود</div>
              <div className="text-2xl font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-1 tabular-nums">
                {tajweedAnalysis.madd.total}
              </div>
              <div className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96] mt-0.5">
                {tajweedAnalysis.madd.maddMuttasil.count} متصل · {tajweedAnalysis.madd.maddMunfasil.count} منفصل · {tajweedAnalysis.madd.maddAarid.count} عارض
              </div>
            </div>
          </div>

          {/* Deep Dives Grids */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Panel 1: أحكام القلقلة الدقيقة */}
            <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <h4 className="text-sm font-bold font-sans-arabic mb-3 flex items-center justify-between text-[#0F1419] dark:text-[#F4F0E7]">
                <span className="flex items-center gap-2">
                  <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                  <Flame className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>القلقلة الفعلية (مشروطة بالسكون الحتمي)</span>
                </span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {tajweedAnalysis.qalqalah.total} موضعاً
                </span>
              </h4>

              <div className="space-y-3">
                {/* صغرى */}
                <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="flex items-center justify-between text-xs font-bold font-sans-arabic">
                    <span className="text-[#0F1419] dark:text-[#F4F0E7]">قلقلة صغرى (سكون أصلي موصول):</span>
                    <span className="font-mono text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                      {tajweedAnalysis.qalqalah.sughra.count} ({tajweedAnalysis.qalqalah.sughra.percentage}%)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">في وسط الكلمة أو وصل الكلام بحرف قطب جد ساكن.</p>
                  {tajweedAnalysis.qalqalah.sughra.examples.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {tajweedAnalysis.qalqalah.sughra.examples.slice(0, 4).map((ex, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-[4px] text-xs font-bold font-sans-arabic bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]">
                          {ex.word} (آية {ex.verseNumber})
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* كبرى */}
                <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="flex items-center justify-between text-xs font-bold font-sans-arabic">
                    <span className="text-[#0F1419] dark:text-[#F4F0E7]">قلقلة كبرى (موقوف عليه غير مشدد):</span>
                    <span className="font-mono text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                      {tajweedAnalysis.qalqalah.kubra.count} ({tajweedAnalysis.qalqalah.kubra.percentage}%)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">عند الوقف على حرف قطب جد مخفف في رأس الآية.</p>
                  {tajweedAnalysis.qalqalah.kubra.examples.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {tajweedAnalysis.qalqalah.kubra.examples.slice(0, 4).map((ex, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-[4px] text-xs font-bold font-sans-arabic bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]">
                          {ex.word} (آية {ex.verseNumber})
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* أكبر */}
                <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="flex items-center justify-between text-xs font-bold font-sans-arabic">
                    <span className="text-[#0F1419] dark:text-[#F4F0E7]">قلقلة أكبر (مشدد موقوف عليه):</span>
                    <span className="font-mono text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                      {tajweedAnalysis.qalqalah.akbar.count} ({tajweedAnalysis.qalqalah.akbar.percentage}%)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">عند الوقف على حرف مشدد (مثل «وتَبَّ»، «الحَقُّ»).</p>
                  {tajweedAnalysis.qalqalah.akbar.examples.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {tajweedAnalysis.qalqalah.akbar.examples.slice(0, 4).map((ex, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-[4px] text-xs font-bold font-sans-arabic bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]">
                          {ex.word} (آية {ex.verseNumber})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Panel 2: أحكام النون الساكنة والتنوين */}
            <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <h4 className="text-sm font-bold font-sans-arabic mb-3 flex items-center justify-between text-[#0F1419] dark:text-[#F4F0E7]">
                <span className="flex items-center gap-2">
                  <span className="w-1.5 h-3.5 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs" />
                  <Activity className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A]" />
                  <span>أحكام النون الساكنة والتنوين</span>
                </span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {tajweedAnalysis.noonTanween.total} حكماً
                </span>
              </h4>

              <div className="space-y-2 text-xs font-sans-arabic">
                {/* الإظهار الحلقي */}
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الإظهار الحلقي (ء هـ ع ح غ خ):</span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {tajweedAnalysis.noonTanween.izharHalqi.count} موضعاً
                  </span>
                </div>

                {/* الإدغام بغنة */}
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الإدغام بغنة (ينمو):</span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {tajweedAnalysis.noonTanween.idghamWithGhunnah.count} موضعاً
                  </span>
                </div>

                {/* الإدغام بغير غنة */}
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الإدغام بغير غنة (ل، ر):</span>
                  <span className="font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                    {tajweedAnalysis.noonTanween.idghamWithoutGhunnah.count} موضعاً
                  </span>
                </div>

                {/* الإقلاب */}
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الإقلاب (قبل الباء):</span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {tajweedAnalysis.noonTanween.iqlab.count} موضعاً
                  </span>
                </div>

                {/* الإخفاء الحقيقي */}
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الإخفاء الحقيقي (15 حرفاً):</span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {tajweedAnalysis.noonTanween.ikhfaHaqiqi.count} موضعاً
                  </span>
                </div>
              </div>
            </div>

            {/* Panel 3: أحكام الميم الساكنة والنون/الميم المشددتين */}
            <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <h4 className="text-sm font-bold font-sans-arabic mb-3 flex items-center justify-between text-[#0F1419] dark:text-[#F4F0E7]">
                <span className="flex items-center gap-2">
                  <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                  <Volume2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>الميم الساكنة والغنة المشددة</span>
                </span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {tajweedAnalysis.meemSakinah.total + tajweedAnalysis.mushaddadGhunnah.total} موضعاً
                </span>
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs font-sans-arabic">
                <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-bold">النون المشددة (نّ)</div>
                  <div className="text-lg font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5 tabular-nums">
                    {tajweedAnalysis.mushaddadGhunnah.noon.count}
                  </div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">أكمل مراتب الغنة</div>
                </div>

                <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-bold">الميم المشددة (مّ)</div>
                  <div className="text-lg font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5 tabular-nums">
                    {tajweedAnalysis.mushaddadGhunnah.meem.count}
                  </div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">أكمل مراتب الغنة</div>
                </div>

                <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-bold">الإخفاء الشفوي (مْ + ب)</div>
                  <div className="text-lg font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] mt-0.5 tabular-nums">
                    {tajweedAnalysis.meemSakinah.ikhfaShafawi.count}
                  </div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">غنة حركتان</div>
                </div>

                <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] font-bold">الإظهار الشفوي (باقي الحروف)</div>
                  <div className="text-lg font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5 tabular-nums">
                    {tajweedAnalysis.meemSakinah.izharShafawi.count}
                  </div>
                  <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">نطق تام خالي من الغنة</div>
                </div>
              </div>
            </div>

            {/* Panel 4: أحكام المدود التفصيلية */}
            <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <h4 className="text-sm font-bold font-sans-arabic mb-3 flex items-center justify-between text-[#0F1419] dark:text-[#F4F0E7]">
                <span className="flex items-center gap-2">
                  <span className="w-1.5 h-3.5 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs" />
                  <Sparkles className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A]" />
                  <span>أحكام المدود التفصيلية</span>
                </span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-[4px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {tajweedAnalysis.madd.total} مداً
                </span>
              </h4>

              <div className="space-y-2 text-xs font-sans-arabic">
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المد الطبيعي الأصلي (لا همز ولا سكون):</span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {tajweedAnalysis.madd.maddTabii.count} موضعاً
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المد المتصل الواجب (همز بكلمته):</span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {tajweedAnalysis.madd.maddMuttasil.count} موضعاً
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المد المنفصل الجائز (همز بكلمة تالية):</span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {tajweedAnalysis.madd.maddMunfasil.count} موضعاً
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المد اللازم (سكون أصلي / شدة):</span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {tajweedAnalysis.madd.maddLazim.count} موضعاً
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">المد العارض للسكون (عند الوقف):</span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {tajweedAnalysis.madd.maddAarid.count} موضعاً
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">مد البدل (تقدم الهمز على المد):</span>
                  <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                    {tajweedAnalysis.madd.maddBadal.count} موضعاً
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">مد العوض (عند الوقف على تنوين الفتح):</span>
                  <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                    {tajweedAnalysis.madd.maddIwad.count} موضعاً
                  </span>
                </div>
              </div>
            </div>

          </div>

          {/* Interactive Tajweed Evidence Explorer */}
          <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
            <div className="mb-4 space-y-2.5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold font-sans-arabic flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                    <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                    <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                    <span>مستكشف شواهد وأمثلة الأحداث التجويدية بالسورة</span>
                  </h4>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic mt-0.5">
                    استعراض الآيات والكلمات القرآنية التي تضمنت الأحكام التجويدية مع شواهدها
                  </p>
                </div>

                {/* Filter controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-col gap-1">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-[#7B8885]" />
                      <input
                        type="text"
                        placeholder="ابحث بكلمة أو آية..."
                        value={eventSearchQuery}
                        onChange={(e) => setEventSearchQuery(e.target.value)}
                        className="pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-sans-arabic focus:outline-none focus:border-[#1A5C5C]"
                      />
                    </div>
                    {eventSearchQuery.trim() && eventSearchParsed.kind === 'invalid' && (
                      <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                        {eventSearchParsed.error}
                      </p>
                    )}
                  </div>

                  <select
                    value={selectedEventCategory}
                    onChange={(e) => setSelectedEventCategory(e.target.value)}
                    className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] text-xs font-bold font-sans-arabic cursor-pointer focus:outline-none focus:border-[#1A5C5C]"
                  >
                    <option value="all">كافة الأبواب التجويدية ({tajweedAnalysis.allEvents.length})</option>
                    <option value="qalqalah">القلقلة ({tajweedAnalysis.qalqalah.total})</option>
                    <option value="noon_tanween">النون الساكنة والتنوين ({tajweedAnalysis.noonTanween.total})</option>
                    <option value="meem_sakinah">الميم الساكنة ({tajweedAnalysis.meemSakinah.total})</option>
                    <option value="mushaddad_ghunnah">المشددتان ({tajweedAnalysis.mushaddadGhunnah.total})</option>
                    <option value="madd">المدود ({tajweedAnalysis.madd.total})</option>
                    <option value="tafkheem_tarqeeq">التفخيم والترقيق</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowSearchOptions(v => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-bold font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
                      showSearchOptions
                        ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                        : isLight
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:border-[#1A5C5C]/50'
                        : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC] hover:border-[#2B7470]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>خيارات البحث</span>
                  </button>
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
                    onInsertRasmChar={ch => setEventSearchQuery(prev => prev + ch)}
                  />
                </div>
              )}
            </div>

            {/* Evidence Table */}
            <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
              <table className="w-full text-right text-xs font-sans-arabic">
                <thead className="sticky top-0 font-bold border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]">
                  <tr>
                    <th className="p-2.5">رقم الآية</th>
                    <th className="p-2.5">اللفظ القرآني</th>
                    <th className="p-2.5">الحكم التجويدي</th>
                    <th className="p-2.5">التوصيف والتعليل العلمي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                  {filteredEvents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-[#7B8885] font-sans-arabic">
                        لا توجد أحداث تجويدية مطابقة للتصفية الحالية في هذه السورة.
                      </td>
                    </tr>
                  ) : (
                    filteredEvents.map((ev, i) => (
                      <tr key={ev.id || i} className="hover:bg-[#F7F4EA] dark:hover:bg-[#1E2D2C]/40 transition-colors">
                        <td className="p-2.5 font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                          {ev.verseNumber}
                        </td>
                        <td className="p-2.5 font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] font-heading">
                          {ev.word}
                        </td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded-[4px] font-bold text-[11px] font-sans-arabic border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                            {ev.nameArabic}
                          </span>
                        </td>
                        <td className="p-2.5 text-[#53605E] dark:text-[#B7C1BC] text-[11px]">
                          {ev.description}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* VIEW B: STANDALONE TEXT-DERIVED PHONETIC UNITS RESEARCH LAB (PHASE 2C-6)  */}
      {/* ========================================================================== */}
      {(hasVisitedPhoneticUnits || activeTab === 'phonetic_units') && phoneticUnitsView && (
        <div style={{ display: activeTab === 'phonetic_units' ? 'block' : 'none' }}>
          <PhoneticUnitsExplorer
            viewModel={phoneticUnitsView}
            surah={currentSurah}
            ayahs={currentSurahAyahs}
            pauseMode={pauseMode}
            unifiedSearch={unifiedSearch}
            corpus={corpus}
            onOpenInReader={handleOpenAyahInReader}
          />
        </div>
      )}

    </div>
  );
};
