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
  SlidersHorizontal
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
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { SurahData, LetterStatsData } from '../types';
import { 
  calculatePhoneticStats, 
  SurahPhoneticStats, 
  analyzeSurahTajweed, 
  SurahTajweedAnalysis,
  TajweedEvent,
  TajweedPauseMode,
  TajweedRiwayahInput,
  checkTajweedRiwayahCompatibility
} from '../utils/phonetics';
import {
  buildPhoneticUnitsRadarViewModel,
  PhoneticUnitsRadarViewModel
} from '../utils/phoneticUnitsAdapter';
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

interface PhoneticRadarAnalysisProps {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  selectedSurahNumber?: number;
  onSelectSurah?: (surahNum: number) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  riwayah?: TajweedRiwayahInput;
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
    const parsed = parseSearchQuery(q);
    if (parsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    list = list.filter(
      e =>
        engine.isTextMatch(e.word, q, searchOptions) ||
        engine.isTextMatch(e.nameArabic, q, searchOptions) ||
        engine.isTextMatch(e.description, q, searchOptions) ||
        parsed.terms.some(t => String(e.verseNumber) === t)
    );
  }
  return list;
}

export const PhoneticRadarAnalysis: React.FC<PhoneticRadarAnalysisProps> = ({
  surahs,
  letterStats,
  selectedSurahNumber = 1,
  onSelectSurah,
  unifiedSearch: externalUnifiedSearch,
  riwayah: explicitRiwayah
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // Quran Context for corpus access
  const { corpus, activeMushaf, activeMeta } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();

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
  const [activeTab, setActiveTab] = useState<'traits' | 'tajweed'>('traits');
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

  // 1. Calculate Intrinsic Phonetic Traits for selected surah
  const surahPhonetics = useMemo<SurahPhoneticStats>(() => {
    const counts = currentSurah?.letters?.plainCounts || {};
    return calculatePhoneticStats(counts);
  }, [currentSurah]);

  // Calculate Intrinsic Phonetic Traits for the entire Quran baseline
  const quranPhonetics = useMemo<SurahPhoneticStats>(() => {
    const totalCounts: Record<string, number> = {};
    if (letterStats?.globalStats) {
      Object.keys(letterStats.globalStats).forEach(letter => {
        totalCounts[letter] = Number(letterStats.globalStats[letter]?.totalOccurrences || 0);
      });
    } else if (surahs && surahs.length > 0) {
      surahs.forEach(s => {
        const sCounts = s.letters?.plainCounts || {};
        Object.keys(sCounts).forEach(letter => {
          totalCounts[letter] = (totalCounts[letter] || 0) + Number(sCounts[letter] || 0);
        });
      });
    }
    return calculatePhoneticStats(totalCounts);
  }, [letterStats, surahs]);

  // 2. Calculate Real Contextual Tajweed Events (only when Riwayah is supported)
  const tajweedAnalysis = useMemo<SurahTajweedAnalysis>(() => {
    return analyzeSurahTajweed(currentSurahAyahs, activeSurahNum, {
      pauseMode,
      riwayah: resolvedRiwayah
    });
  }, [currentSurahAyahs, activeSurahNum, pauseMode, resolvedRiwayah]);

  // 2b. Isolated Phonetic Units Diagnostic ViewModel (Phase 2C-3, Hafs only, computed only in tajweed tab)
  const phoneticUnitsView = useMemo<PhoneticUnitsRadarViewModel | null>(() => {
    if (activeTab !== 'tajweed') return null;
    return buildPhoneticUnitsRadarViewModel(currentSurahAyahs, activeSurahNum, {
      riwayah: resolvedRiwayah,
      radarPauseMode: pauseMode,
    });
  }, [activeTab, currentSurahAyahs, activeSurahNum, pauseMode, resolvedRiwayah]);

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

  const eventSearchParsed = useMemo(() => parseSearchQuery(eventSearchQuery), [eventSearchQuery]);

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

  // Radar Chart Data comparing Selected Surah vs Quran Average
  const radarData = useMemo(() => {
    return [
      {
        trait: 'الشدة',
        subtrait: '(أجد قط بكت)',
        fullLabel: 'الشدة (أجد قط بكت)',
        surahVal: surahPhonetics.strength.shiddah.percentage,
        quranVal: quranPhonetics.strength.shiddah.percentage,
        fullMark: 40
      },
      {
        trait: 'الرخاوة',
        subtrait: '(جريان الصوت)',
        fullLabel: 'الرخاوة (الصوت الجاري)',
        surahVal: surahPhonetics.strength.rakhawah.percentage,
        quranVal: quranPhonetics.strength.rakhawah.percentage,
        fullMark: 60
      },
      {
        trait: 'الهمس',
        subtrait: '(فحثه شخص سكت)',
        fullLabel: 'الهمس (فحثه شخص سكت)',
        surahVal: surahPhonetics.voice.hams.percentage,
        quranVal: quranPhonetics.voice.hams.percentage,
        fullMark: 50
      },
      {
        trait: 'الجهر',
        subtrait: '(انحباس النفس)',
        fullLabel: 'الجهر (انحباس النفس)',
        surahVal: surahPhonetics.voice.jahr.percentage,
        quranVal: quranPhonetics.voice.jahr.percentage,
        fullMark: 80
      },
      {
        trait: 'الاستعلاء',
        subtrait: '(خص ضغط قظ)',
        fullLabel: 'الاستعلاء (التفخيم)',
        surahVal: surahPhonetics.elevation.istiila.percentage,
        quranVal: quranPhonetics.elevation.istiila.percentage,
        fullMark: 30
      },
      {
        trait: 'الإطباق',
        subtrait: '(ص ض ط ظ)',
        fullLabel: 'الإطباق (ص ض ط ظ)',
        surahVal: surahPhonetics.occlusion.itbaq.percentage,
        quranVal: quranPhonetics.occlusion.itbaq.percentage,
        fullMark: 20
      },
      {
        trait: 'الصفير',
        subtrait: '(ص ز س)',
        fullLabel: 'الصفير (ص ز س)',
        surahVal: surahPhonetics.specialTraits.safeer.percentage,
        quranVal: quranPhonetics.specialTraits.safeer.percentage,
        fullMark: 25
      },
      {
        trait: 'الغنة الذاتية',
        subtrait: '(ن، م كأصل مخرج)',
        fullLabel: 'الغنة الذاتية (حرفا النون والميم)',
        surahVal: surahPhonetics.specialTraits.ghunnah.percentage,
        quranVal: quranPhonetics.specialTraits.ghunnah.percentage,
        fullMark: 35
      }
    ];
  }, [surahPhonetics, quranPhonetics]);

  // Makharij Bar Chart Data
  const makharijData = useMemo(() => {
    return [
      {
        name: 'اللسان (18 حرفاً)',
        نسبة: surahPhonetics.makharij.lisan.percentage,
        تكرار: surahPhonetics.makharij.lisan.count,
        fill: '#1A5C5C'
      },
      {
        name: 'الجوف (حروف المد)',
        نسبة: surahPhonetics.makharij.jawf.percentage,
        تكرار: surahPhonetics.makharij.jawf.count,
        fill: '#2B7470'
      },
      {
        name: 'الشفتان (ف ب م و)',
        نسبة: surahPhonetics.makharij.shafatan.percentage,
        تكرار: surahPhonetics.makharij.shafatan.count,
        fill: '#f59e0b'
      },
      {
        name: 'الحلق (6 حروف)',
        نسبة: surahPhonetics.makharij.halq.percentage,
        تكرار: surahPhonetics.makharij.halq.count,
        fill: '#C5A16A'
      }
    ];
  }, [surahPhonetics]);

  // Export Comprehensive Phonetics & Tajweed Data to CSV
  const handleExportCSV = () => {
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
      ['المعيار الإحصائي النشط', activeProfile.name, activeProfile.id],
      ['نمط الوقف المطبق', tajweedAnalysis.isSupported ? (pauseMode === 'verse_endings' ? 'الوقف على رؤوس الآي' : 'الوصل التام') : 'غير مطبق (الرواية غير مدعومة سياقياً)'],
      [''],
      ['=== أولاً: الصفات الذاتية للحروف ومخارجها (Intrinsic Traits) ==='],
      ['الصفة / المخرج', 'التكرار بالسورة', 'النسبة بالسورة (%)', 'المتوسط العام بالقرآن (%)'],
      ['إجمالي الوحدات الإحصائية في المقام', surahPhonetics.totalLetters, '100%', `${quranPhonetics.totalLetters} وحدة`],
      ['الوحدات المصنفة صوتياً', surahPhonetics.classifiedLetters, `${surahPhonetics.classifiedCoveragePercentage}%`, `${quranPhonetics.classifiedCoveragePercentage}%`],
      ...(surahPhonetics.unclassifiedLetters > 0 || quranPhonetics.unclassifiedLetters > 0
        ? [
            ['فئات غير مصنفة صوتياً (مُحتسبة في المقام)', surahPhonetics.unclassifiedLetters, `${surahPhonetics.unclassifiedPercentage}%`, `${quranPhonetics.unclassifiedPercentage}%`],
            ...quranPhonetics.unclassifiedBreakdown.map(item => {
              const sItem = surahPhonetics.unclassifiedBreakdown.find(x => x.symbol === item.symbol);
              return [
                `فئة غير مصنفة (${item.symbol})`,
                sItem?.count || 0,
                `${sItem?.percentage || 0}%`,
                `${item.percentage}% (${item.count} وحدة)`
              ];
            })
          ]
        : []),
      ['حروف الشدة (أجد قط بكت)', surahPhonetics.strength.shiddah.count, `${surahPhonetics.strength.shiddah.percentage}%`, `${quranPhonetics.strength.shiddah.percentage}%`],
      ['حروف التوسط (لن عمر)', surahPhonetics.strength.bayniyyah.count, `${surahPhonetics.strength.bayniyyah.percentage}%`, `${quranPhonetics.strength.bayniyyah.percentage}%`],
      ['حروف الرخاوة', surahPhonetics.strength.rakhawah.count, `${surahPhonetics.strength.rakhawah.percentage}%`, `${quranPhonetics.strength.rakhawah.percentage}%`],
      ['حروف الهمس (فحثه شخص سكت)', surahPhonetics.voice.hams.count, `${surahPhonetics.voice.hams.percentage}%`, `${quranPhonetics.voice.hams.percentage}%`],
      ['حروف الجهر', surahPhonetics.voice.jahr.count, `${surahPhonetics.voice.jahr.percentage}%`, `${quranPhonetics.voice.jahr.percentage}%`],
      ['حروف الاستعلاء (خص ضغط قظ)', surahPhonetics.elevation.istiila.count, `${surahPhonetics.elevation.istiila.percentage}%`, `${quranPhonetics.elevation.istiila.percentage}%`],
      ['حروف الاستفال (الترقيق)', surahPhonetics.elevation.istifal.count, `${surahPhonetics.elevation.istifal.percentage}%`, `${quranPhonetics.elevation.istifal.percentage}%`],
      ['حروف الإطباق (ص ض ط ظ)', surahPhonetics.occlusion.itbaq.count, `${surahPhonetics.occlusion.itbaq.percentage}%`, `${quranPhonetics.occlusion.itbaq.percentage}%`],
      ['حروف الصفير (ص، ز، س)', surahPhonetics.specialTraits.safeer.count, `${surahPhonetics.specialTraits.safeer.percentage}%`, `${quranPhonetics.specialTraits.safeer.percentage}%`],
      ['مخرج اللسان', surahPhonetics.makharij.lisan.count, `${surahPhonetics.makharij.lisan.percentage}%`, `${quranPhonetics.makharij.lisan.percentage}%`],
      ['مخرج الجوف', surahPhonetics.makharij.jawf.count, `${surahPhonetics.makharij.jawf.percentage}%`, `${quranPhonetics.makharij.jawf.percentage}%`],
      ['مخرج الشفتين', surahPhonetics.makharij.shafatan.count, `${surahPhonetics.makharij.shafatan.percentage}%`, `${quranPhonetics.makharij.shafatan.percentage}%`],
      ['مخرج الحلق', surahPhonetics.makharij.halq.count, `${surahPhonetics.makharij.halq.percentage}%`, `${quranPhonetics.makharij.halq.percentage}%`],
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

        {/* Phonetic coverage & unclassified categories disclosure under active statistical standard */}
        {(!isBaselineActive || surahPhonetics.unclassifiedLetters > 0 || quranPhonetics.unclassifiedLetters > 0) && (
          <div className="mt-4 p-3.5 rounded-[6px] border border-amber-500/35 bg-amber-500/10 text-amber-950 dark:text-amber-100 text-xs flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1 min-w-0">
              <div className="font-bold flex flex-wrap items-center justify-between gap-2">
                <span>
                  نطاق التصنيف الصوتي وفق المعيار النشط: {activeProfile.name}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-amber-500/40 bg-white/60 dark:bg-black/25 tabular-nums">
                  التغطية المصنّفة: {surahPhonetics.classifiedCoveragePercentage}% بالسورة ({surahPhonetics.classifiedLetters.toLocaleString()} / {surahPhonetics.totalLetters.toLocaleString()}) · {quranPhonetics.classifiedCoveragePercentage}% بالمصحف
                </span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                تُحتسب جميع نسب الرادار والمخارج من إجمالي الوحدات الإحصائية في المعيار النشط ({surahPhonetics.totalLetters.toLocaleString()} وحدة بالسورة، و{quranPhonetics.totalLetters.toLocaleString()} وحدة بالمصحف) دون إسقاط أي فئة من المقام أو إعادة تطبيع جزئي إلى 100%.
                {surahPhonetics.unclassifiedLetters > 0 || quranPhonetics.unclassifiedLetters > 0
                  ? ' الفئات التالية موجودة في عدّاد المعيار النشط لكنها تفتقر إلى تصنيف صوتي أحادي في جدول المخارج (إما لدمجها حروفاً متباينة المخرج أو لكونها رموزاً رسمية مركّبة)، لذا تُعزل صراحةً وتُبقى في المقام الإحصائي:'
                  : ' جميع الوحدات النشطة في هذا المعيار تملك تصنيفاً صوتياً كاملاً ومباشراً في جدول المخارج والصفات.'}
              </p>

              {(surahPhonetics.unclassifiedLetters > 0 || quranPhonetics.unclassifiedLetters > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                  {quranPhonetics.unclassifiedBreakdown.map(qItem => {
                    const sItem = surahPhonetics.unclassifiedBreakdown.find(x => x.symbol === qItem.symbol);
                    return (
                      <div
                        key={qItem.symbol}
                        className="p-2 rounded-[5px] border border-amber-500/30 bg-white/70 dark:bg-black/20 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="font-heading text-sm text-[#8C6B37] dark:text-[#C5A16A]">
                            فئة «{qItem.symbol}»
                          </span>
                          <span className="font-mono text-[10.5px] tabular-nums">
                            السورة: {(sItem?.count || 0).toLocaleString()} ({sItem?.percentage || 0}%) · المصحف: {qItem.percentage}%
                          </span>
                        </div>
                        <p className="text-[10.5px] leading-snug opacity-85">
                          {qItem.reason}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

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
          onChange={(val) => setActiveTab(val as 'traits' | 'tajweed')}
          options={[
            { value: 'traits', label: 'الصفات والمخارج الذاتية للحروف', icon: <Wind className="w-4 h-4" /> },
            { 
              value: 'tajweed', 
              label: 'مختبر الأحداث التجويدية السياقية', 
              icon: <Sparkles className="w-4 h-4" />,
              ...(tajweedAnalysis.isSupported ? { count: tajweedAnalysis.allEvents.length } : {})
            },
          ]}
        />

        {/* When in Tajweed tab and supported: Pause Mode Toggle */}
        {activeTab === 'tajweed' && tajweedAnalysis.isSupported && (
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
                { value: 'continuous', label: 'الوصل (continuous)', icon: <PlayCircle className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* VIEW A: INTRINSIC LETTER TRAITS & RADAR                        */}
      {/* ============================================================== */}
      {activeTab === 'traits' && (
        <div className="space-y-6">
          {/* Visualizations: Radar & Makharij Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Radar Chart (7 cols) */}
            <div className="lg:col-span-7 p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-col justify-between transition-colors">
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
                    <span className="flex items-center gap-1.5 text-[#7B8885] dark:text-[#8B9B96]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#7B8885]"></span>
                      <span>المتوسط القرآني العام</span>
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic mb-3">
                  يبرز التمدد الهندسي نسب ورود الصفات الذاتية الدائمة للحروف بالسورة مقارنة بالمتوسط القرآني العام.
                </p>
              </div>

              <div className="w-full h-[400px] sm:h-[450px]">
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
                      formatter={(val: number) => [`${val}%`, '']}
                      contentStyle={{
                        backgroundColor: isLight ? '#FCFAF5' : '#142825',
                        borderColor: isLight ? '#DED8C9' : '#33433F',
                        borderRadius: '6px',
                        fontSize: 'var(--font-small-base)',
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
                    <Radar 
                      name="المتوسط القرآني العام" 
                      dataKey="quranVal" 
                      stroke="#7B8885" 
                      fill="#B8935F" 
                      fillOpacity={0.15} 
                      strokeWidth={1.5}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Makharij Bar Chart & Strength Flow (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              {/* Makharij Breakdown */}
              <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
                <h4 className="text-sm font-bold font-sans-arabic mb-1 flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <span className="w-1.5 h-3.5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                  <Activity className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>توزيع مخارج الحروف العامة بالسورة</span>
                </h4>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-sans-arabic mb-3">
                  نسبة تكرار الحروف المنبعثة من المخارج الرئيسية الأربعة
                </p>

                <div className="w-full h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={makharijData} layout="vertical" margin={{ left: 20, right: 20 }}>
                      <XAxis type="number" unit="%" tick={{ fontSize: 10, fill: isLight ? '#53605E' : '#B7C1BC' }} />
                      <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fontWeight: 700, fill: isLight ? '#0F1419' : '#F4F0E7' }} width={90} />
                      <Tooltip 
                        formatter={(val: number, name, item) => [`${val}% (${item.payload.تكرار} حرفاً)`, 'النسبة']}
                        contentStyle={{
                          backgroundColor: isLight ? '#FCFAF5' : '#142825',
                          borderColor: isLight ? '#DED8C9' : '#33433F',
                          borderRadius: '6px',
                          fontSize: 'var(--font-small-label)',
                          fontWeight: 'bold',
                          color: isLight ? '#0F1419' : '#F4F0E7'
                        }}
                      />
                      <Bar dataKey="نسبة" radius={[0, 4, 4, 0]}>
                        {makharijData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Strength Flow Breakdown */}
              <div className="p-4 sm:p-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
                <h4 className="text-sm font-bold font-sans-arabic mb-3 flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <span className="w-1.5 h-3.5 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs" />
                  <Sparkles className="w-4 h-4 text-[#B8935F] dark:text-[#C5A16A]" />
                  <span>توزيع درجات جريان الصوت (الشدة والبينية والرخاوة)</span>
                </h4>

                <div className="space-y-3 text-xs font-sans-arabic">
                  {/* Shiddah */}
                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-[#8C6B37] dark:text-[#C5A16A]">حروف الشدة (أجد قط بكت):</span>
                      <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{surahPhonetics.strength.shiddah.percentage}% ({surahPhonetics.strength.shiddah.count} حرفاً)</span>
                    </div>
                    <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/40 dark:bg-[#33433F] overflow-hidden">
                      <div 
                        className="h-full bg-[#B8935F] rounded-[4px] transition-all duration-500" 
                        style={{ width: `${Math.min(100, Math.max(0, surahPhonetics.strength.shiddah.percentage))}%` }}
                      />
                    </div>
                  </div>

                  {/* Bayniyyah */}
                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-[#1A5C5C] dark:text-[#79A9A0]">حروف التوسط والبينية (لن عمر):</span>
                      <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{surahPhonetics.strength.bayniyyah.percentage}% ({surahPhonetics.strength.bayniyyah.count} حرفاً)</span>
                    </div>
                    <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/40 dark:bg-[#33433F] overflow-hidden">
                      <div 
                        className="h-full bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[4px] transition-all duration-500" 
                        style={{ width: `${Math.min(100, Math.max(0, surahPhonetics.strength.bayniyyah.percentage))}%` }}
                      />
                    </div>
                  </div>

                  {/* Rakhawah */}
                  <div>
                    <div className="flex justify-between font-bold mb-1">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">حروف الرخاوة (جريان الصوت التام):</span>
                      <span className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">{surahPhonetics.strength.rakhawah.percentage}% ({surahPhonetics.strength.rakhawah.count} حرفاً)</span>
                    </div>
                    <div className="w-full h-2 rounded-[4px] bg-[#DED8C9]/40 dark:bg-[#33433F] overflow-hidden">
                      <div 
                        className="h-full bg-[#7B8885] rounded-[4px] transition-all duration-500" 
                        style={{ width: `${Math.min(100, Math.max(0, surahPhonetics.strength.rakhawah.percentage))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* 6 Opposing & Special Trait Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">الشدة (أجد قط بكت)</div>
              <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">{surahPhonetics.strength.shiddah.percentage}%</div>
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">{surahPhonetics.strength.shiddah.count.toLocaleString()} حرفاً</div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">الرخاوة (الصوت الجاري)</div>
              <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">{surahPhonetics.strength.rakhawah.percentage}%</div>
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">{surahPhonetics.strength.rakhawah.count.toLocaleString()} حرفاً</div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">الهمس (جريان النفس)</div>
              <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">{surahPhonetics.voice.hams.percentage}%</div>
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">{surahPhonetics.voice.hams.count.toLocaleString()} حرفاً</div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">الاستعلاء (خص ضغط قظ)</div>
              <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">{surahPhonetics.elevation.istiila.percentage}%</div>
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">{surahPhonetics.elevation.istiila.count.toLocaleString()} حرفاً</div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">الإطباق (ص ض ط ظ)</div>
              <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">{surahPhonetics.occlusion.itbaq.percentage}%</div>
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">{surahPhonetics.occlusion.itbaq.count.toLocaleString()} حرفاً</div>
            </div>

            <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] transition-colors">
              <div className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] truncate">الصفير (ص، ز، س)</div>
              <div className="text-lg font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">{surahPhonetics.specialTraits.safeer.percentage}%</div>
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] mt-0.5 font-mono tabular-nums">{surahPhonetics.specialTraits.safeer.count.toLocaleString()} حرفاً</div>
            </div>
          </div>
        </div>
      )}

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
      {/* ISOLATED DIAGNOSTIC CARD: TEXT-DERIVED PHONETIC UNITS (PHASE 2C-3, HAFS)  */}
      {/* ========================================================================== */}
      {activeTab === 'tajweed' && phoneticUnitsView && (
        <section
          data-testid="phonetic-units-diagnostic-card"
          className="p-4 sm:p-5 rounded-[8px] border-2 border-dashed border-[#1A5C5C]/45 dark:border-[#2B7470]/60 bg-[#FBF9F2] dark:bg-[#172322] space-y-5 transition-colors"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3.5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
                <h4 className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  تحليل الوحدات الصوتية النصية — حفص
                </h4>
                <span className="text-[11px] font-sans-arabic font-bold px-2 py-0.5 rounded-[4px] border border-[#1A5C5C]/35 bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#79A9A0]">
                  تجربة تشخيصية معزولة
                </span>
                {phoneticUnitsView.isSupported && (
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-[4px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                    pause: {phoneticUnitsView.appliedContext.pauseMode} · start: {phoneticUnitsView.appliedContext.startMode}
                  </span>
                )}
              </div>
              <p className="text-xs font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">
                عرض مستقل لمخرجات محرك الوحدات الصوتية وفق عقد القسم 16، منفصل وظيفياً وحسابياً عن عدادات الأحكام التجويدية أعلاه.
              </p>
            </div>

            {phoneticUnitsView.isSupported && (
              <div className="text-xs font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] shrink-0 tabular-nums">
                {phoneticUnitsView.totalWordsProcessed.toLocaleString()} كلمة · {phoneticUnitsView.totalUnitsEmitted.toLocaleString()} وحدة
              </div>
            )}
          </div>

          {/* Mandatory fixed methodology disclaimer */}
          <div
            data-testid="phonetic-units-methodology-notice"
            className="p-3 rounded-[6px] border border-[#B8935F]/45 bg-[#F7F2E8] dark:bg-[#262118] text-xs font-sans-arabic text-[#6E5327] dark:text-[#DFC492] flex items-start gap-2.5"
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#8C6B37] dark:text-[#C5A16A]" />
            <span>{phoneticUnitsView.methodologyNotice}</span>
          </div>

          {!phoneticUnitsView.isSupported ? (
            <div
              data-testid="phonetic-units-unsupported-notice"
              className="p-4 rounded-[6px] border border-amber-500/40 bg-amber-500/10 text-xs sm:text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] space-y-1.5"
            >
              <div className="font-bold">
                التجربة التشخيصية للوحدات الصوتية غير متاحة للرواية النشطة ({phoneticUnitsView.riwayahLabelArabic})
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#D1CBC0] leading-relaxed">
                {phoneticUnitsView.unsupportedReason}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* 1. Total units & summary.byKind distribution */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h5 className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    1. إجمالي الوحدات وتوزيعها حسب النوع (byKind)
                  </h5>
                  <span className="text-xs font-mono text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                    المُصدَرة: {phoneticUnitsView.totalUnitsEmitted.toLocaleString()} · المحققة: {phoneticUnitsView.realizedUnitsCount.toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">وحدات الصوامت</div>
                    <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.consonant.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">الصوائت الطويلة (مدود)</div>
                    <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.long_vowel.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">الصوائت القصيرة (حركات)</div>
                    <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.short_vowel.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">حرفا اللين (و/ي)</div>
                    <div className="text-base font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.leen.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">همزة وصل محققة</div>
                    <div className="text-base font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.hamzat_wasl_realized.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">همزة وصل ساقطة</div>
                    <div className="text-base font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.hamzat_wasl_dropped.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">صامتة / ساقطة (silent)</div>
                    <div className="text-base font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.silent.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">غير محسومة (unresolved)</div>
                    <div className="text-base font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.unresolved.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                    <div className="text-[11px] font-sans-arabic text-[#53605E] dark:text-[#B7C1BC]">مستثناة (excluded)</div>
                    <div className="text-base font-mono font-bold text-[#53605E] dark:text-[#B7C1BC] tabular-nums mt-0.5">
                      {phoneticUnitsView.byKind.excluded.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2 & 3. Consonants vs Long Vowels vs Short Vowels vs Leen + Hamzat Wasl */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                {/* Consonants (with shaddah separation) */}
                <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
                  <div className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    2. الصوامت وتفكيك المشدد
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">الأصول الحرفية الصامتة (دون مضاعفة المشدد):</span>
                    <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                      {phoneticUnitsView.consonants.sourceLettersCount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">الوحدات الصوتية الصامتة (المشدد = 2):</span>
                    <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      {phoneticUnitsView.consonants.phoneticUnitsCount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">الحروف المشددة الأصلية:</span>
                    <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                      {phoneticUnitsView.consonants.geminatedSourceLettersCount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">همزة القطع (ء) دون همزة الوصل:</span>
                    <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      {phoneticUnitsView.consonants.hamzaStandaloneAndChairCount.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Long Vowels, Short Vowels & Leen */}
                <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
                  <div className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    المدود واللين والحركات (فصل مستقل)
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">المدود الطويلة (ا / و / ي):</span>
                    <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                      {phoneticUnitsView.longVowels.total.toLocaleString()} ({phoneticUnitsView.longVowels.alif} / {phoneticUnitsView.longVowels.waw} / {phoneticUnitsView.longVowels.yaa})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">اللين (واو / ياء):</span>
                    <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                      {phoneticUnitsView.leen.total.toLocaleString()} ({phoneticUnitsView.leen.waw} / {phoneticUnitsView.leen.yaa})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">الحركات القصيرة (َ / ُ / ِ):</span>
                    <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      {phoneticUnitsView.shortVowels.total.toLocaleString()} ({phoneticUnitsView.shortVowels.fathah} / {phoneticUnitsView.shortVowels.dammah} / {phoneticUnitsView.shortVowels.kasrah})
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] leading-snug pt-0.5">
                    تصنيف نصي لهوية الصوائت واللين دون استنتاج مقدار المد بالحركات أو الزمن الصوتي.
                  </p>
                </div>

                {/* 3. Hamzat Wasl + 4. Nasal/Khayshoom separation */}
                <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2">
                  <div className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    3 و4. همزة الوصل والتداخل الخيشومي
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">همزة الوصل (محققة / ساقطة):</span>
                    <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                      {phoneticUnitsView.hamzatWasl.realized.toLocaleString()} / {phoneticUnitsView.hamzatWasl.dropped.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">أحداث الخيشوم المحقق (دون تكرار التشديد):</span>
                    <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                      {phoneticUnitsView.nasalKhayshoom.realizedEventsCount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">— غنة ذاتية (ن/م متحركة ومظهرة):</span>
                    <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                      {phoneticUnitsView.nasalKhayshoom.inherentEventsCount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">— غنة سياقية محققة (مشدد/إقلاب/إخفاء شفوي):</span>
                    <span className="font-mono font-bold text-[#8C6B37] dark:text-[#C5A16A] tabular-nums">
                      {phoneticUnitsView.nasalKhayshoom.contextualRealizedEventsCount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">سياق خيشومي معلّق (غير محسوم):</span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {phoneticUnitsView.nasalKhayshoom.pendingContextualCount.toLocaleString()}
                    </span>
                  </div>
                  {phoneticUnitsView.nasalKhayshoom.silentTotalIdghamWithGhunnahCount > 0 && (
                    <div className="text-[10.5px] text-[#7B8885] dark:text-[#8B9B96] pt-0.5">
                      مواضع إدغام تام بغنة مسندة للمشدد التالي (صامتة هنا منعاً للتكرار): {phoneticUnitsView.nasalKhayshoom.silentTotalIdghamWithGhunnahCount.toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              {/* 5. Unresolved Breakdown with reasons (and Excluded if present) */}
              <div className="p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] space-y-2.5 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    5. تفصيل الحالات غير المحسومة وأسبابها (unresolvedBreakdown)
                  </span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {phoneticUnitsView.unresolved.totalCount.toLocaleString()} موضعاً
                  </span>
                </div>

                {phoneticUnitsView.unresolved.breakdown.length === 0 ? (
                  <p className="text-[#53605E] dark:text-[#B7C1BC]">
                    لا توجد وحدات غير محسومة في هذه السورة تحت وضع القراءة النشط.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {phoneticUnitsView.unresolved.breakdown.map((entry) => (
                      <div
                        key={`${entry.origin}::${entry.reason}`}
                        className="p-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                            {entry.origin}
                          </span>
                          <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7] tabular-nums">
                            {entry.count.toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-snug">
                          {entry.reason}
                        </p>
                        {entry.samples.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {entry.samples.map((sample, sIdx) => (
                              <span
                                key={sIdx}
                                className="px-1.5 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[11px] font-heading"
                              >
                                {sample}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {phoneticUnitsView.excluded.totalCount > 0 && (
                  <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                      <span>وحدات مستثناة من الإحصاء الأساسي (excludedBreakdown — الفواتح المقطعة)</span>
                      <span className="font-mono tabular-nums">{phoneticUnitsView.excluded.totalCount.toLocaleString()}</span>
                    </div>
                    {phoneticUnitsView.excluded.breakdown.map((ex) => (
                      <div key={`${ex.origin}::${ex.reason}`} className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        <span className="font-mono font-bold">{ex.origin}</span> ({ex.count}): {ex.reason}
                        {ex.samples.length > 0 ? ` — أمثلة: ${ex.samples.join('، ')}` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

    </div>
  );
};
