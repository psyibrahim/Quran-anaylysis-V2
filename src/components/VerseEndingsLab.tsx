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
  Level1StandardConfig,
  Level1StandardProfile,
  Level1StandardsStorage
} from '../types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  cloneLevel1Config,
  createCustomLevel1Profile,
  loadLevel1StandardsStorage,
  saveLevel1StandardsStorage
} from '../utils/verseEndingsLevel1Engine';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import { RhymeVersesModal } from './RhymeVersesModal';
import {
  VerseEndingsLevel1Studio,
  Level1ComparisonPanel,
  Level1SimilarityPanel
} from './VerseEndingsLevel1Studio';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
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
  Grid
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
}

const VerseEndingsLabComponent: React.FC<VerseEndingsLabProps> = ({
  onOpenInReader
}) => {
  const { corpus, surahs, activeMushaf } = useQuranCorpus();
  const { theme } = useTheme();

  const [analysisLevel, setAnalysisLevel] = useState<VerseEndingLevel>('phonetic');
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number>(1);
  const [activeSubTab, setActiveSubTab] = useState<
    'ribbon' | 'distribution' | 'corpus-index' | 'atlas' | 'level1-similarity' | 'level1-compare'
  >('ribbon');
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
    if (level === 'phonetic' && (activeSubTab === 'level1-similarity' || activeSubTab === 'level1-compare')) {
      setActiveSubTab('ribbon');
    }
  };

  // Corpus-wide independent index state
  const [corpusSearch, setCorpusSearch] = useState<string>('');
  const [corpusSort, setCorpusSort] = useState<'count_desc' | 'count_asc' | 'pattern_asc'>('count_desc');

  // Interactive Rhyme Verses Modal State
  const [rhymeModal, setRhymeModal] = useState<{
    isOpen: boolean;
    rhymeTitle: string;
    rhymeValue: string;
    rhymeType: 'letter' | 'pattern' | 'ending' | 'level1_custom';
    scope: 'surah' | 'corpus';
    surahNumber: number;
    surahName?: string;
    expectedCount?: number;
    expectedPercentage?: number;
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
    rhymeType: 'letter' | 'pattern' | 'ending' | 'level1_custom',
    surahNumber: number,
    surahName?: string,
    expectedCount?: number,
    expectedPercentage?: number,
    scope: 'surah' | 'corpus' = 'surah'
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
      expectedPercentage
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
  }, [currentSurahCorpus, level1Config]);

  const level1CorpusAnalysis = useMemo(() => {
    return analyzeCorpusLevel1WithConfig(corpus, level1Config);
  }, [corpus, level1Config]);

  // Active level filtered corpus categories (Level 1 Dynamic OR Level 2 Phonetic)
  const filteredPhoneticCategories = useMemo(() => {
    const q = corpusSearch.trim();
    const list = corpusAnalysis.categories.filter(cat => {
      if (!q) return true;
      return cat.pattern.includes(q) || cat.rawiy.includes(q);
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
  }, [corpusAnalysis.categories, corpusSearch, corpusSort]);

  const filteredLevel1CorpusCategories = useMemo(() => {
    const q = corpusSearch.trim();
    const list = level1CorpusAnalysis.categories.filter(cat => {
      if (!q) return true;
      return (
        cat.key.includes(q) ||
        cat.label.includes(q) ||
        cat.parentGroup.includes(q) ||
        cat.subSegments.some(s => s.subKey.includes(q))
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
  }, [level1CorpusAnalysis.categories, corpusSearch, corpusSort]);

  // Global Quran Atlas analysis for all 114 surahs (Level 2 static OR Level 1 dynamic)
  const globalAtlas = useMemo(() => {
    return corpus.map(s => analyzeSurahVerseEndings(s));
  }, [corpus]);

  const level1GlobalAtlas = useMemo(() => {
    return corpus.map(s => analyzeSurahLevel1WithConfig(s, level1Config));
  }, [corpus, level1Config]);

  // Atlas global summary stats for active level
  const atlasStats = useMemo(() => {
    const isRawiy = analysisLevel === 'rawiy';
    if (isRawiy) {
      const total = level1GlobalAtlas.length;
      const monorhymeCount = level1GlobalAtlas.filter(s => s.rhymeType === 'monorhyme').length;
      const birhymeCount = level1GlobalAtlas.filter(s => s.rhymeType === 'birhyme').length;
      const multirhymeCount = level1GlobalAtlas.filter(s => s.rhymeType === 'multirhyme').length;

      const domSurahCounts: Record<string, number> = {};
      level1GlobalAtlas.forEach(s => {
        domSurahCounts[s.dominantKey] = (domSurahCounts[s.dominantKey] || 0) + 1;
      });
      const sortedDominant = Object.entries(domSurahCounts).sort((a, b) => b[1] - a[1]);
      return {
        total,
        monorhymeCount,
        birhymeCount,
        multirhymeCount,
        topEnding: sortedDominant[0]?.[0] || '-',
        topEndingCount: sortedDominant[0]?.[1] || 0
      };
    }

    const total = globalAtlas.length;
    const monorhymeCount = globalAtlas.filter(s => s.rhymeType === 'monorhyme').length;
    const birhymeCount = globalAtlas.filter(s => s.rhymeType === 'birhyme').length;
    const multirhymeCount = globalAtlas.filter(s => s.rhymeType === 'multirhyme').length;

    const domSurahCounts: Record<string, number> = {};
    globalAtlas.forEach(s => {
      domSurahCounts[s.dominantEnding] = (domSurahCounts[s.dominantEnding] || 0) + 1;
    });
    const sortedDominant = Object.entries(domSurahCounts).sort((a, b) => b[1] - a[1]);
    return {
      total,
      monorhymeCount,
      birhymeCount,
      multirhymeCount,
      topEnding: sortedDominant[0]?.[0] || 'ـُون',
      topEndingCount: sortedDominant[0]?.[1] || 0
    };
  }, [globalAtlas, level1GlobalAtlas, analysisLevel]);

  const atlasSearchParsed = useMemo(() => parseSearchQuery(atlasSearch), [atlasSearch]);

  const filteredAtlas = useMemo(() => {
    const isRawiy = analysisLevel === 'rawiy';
    const baseRows = isRawiy
      ? level1GlobalAtlas.map(s => ({
          surahNumber: s.surahNumber,
          surahName: s.surahName,
          totalVerses: s.totalVerses,
          dominantLabel: s.dominantLabel,
          dominantKey: s.dominantKey,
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
          dominantCount: s.exactEndings[0]?.count || 0,
          dominantPct: s.dominantEndingPercentage,
          categoriesCount: s.exactEndings.length,
          uniformity: s.uniformityScore,
          rhymeType: s.rhymeType
        }));

    if (atlasSearch.trim() && atlasSearchParsed.kind === 'invalid') return [];
    const engine = getSharedSearchEngine();
    const ortho = { mode: 'orthographic' as const };
    const filtered = baseRows.filter(item => {
      const matchSearch =
        atlasSearch.trim() === '' ||
        engine.isTextMatch(item.surahName, atlasSearch, ortho) ||
        item.dominantLabel.includes(atlasSearch.trim()) ||
        engine.isTextMatch(item.dominantKey, atlasSearch, ortho) ||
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
  }, [analysisLevel, level1GlobalAtlas, globalAtlas, atlasSearch, atlasSearchParsed, atlasFilter, atlasSort]);

  const isDark = theme === 'dark';
  const isRawiyLevel = analysisLevel === 'rawiy';
  const mushafLabel = activeMushaf === 'madani'
    ? 'مصحف ورش (العد المدني — 6,214 آية)'
    : 'مصحف حفص (العد الكوفي — 6,236 آية)';

  // Active level surah values (Level 1 driven by level1SurahAnalysis; Level 2 driven by fixed analysis)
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

  const chartData = useMemo(() => {
    if (isRawiyLevel && level1SurahAnalysis) {
      return level1SurahAnalysis.categories.map(cat => ({
        label: cat.label,
        count: cat.count,
        color: cat.color
      }));
    }
    return analysis.exactEndings.map(ef => ({
      label: ef.ending,
      count: ef.count,
      color: ef.color
    }));
  }, [isRawiyLevel, level1SurahAnalysis, analysis]);

  return (
    <div className="w-full space-y-5 animate-fadeIn">
      {/* Header Banner */}
      <div
        className="p-5 rounded-[8px] border transition-all shadow-xs"
        style={{
          backgroundColor: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-text-primary)'
        }}
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 border border-[#1A5C5C]/30 flex items-center justify-center text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5">
              <Music className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                  مختبر فواصل الآيات ذو المستويين التحليليين
                </h1>
                <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-mono border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
                  {activeLevelMeta.badge}
                </span>
                <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-mono border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
                  {mushafLabel}
                </span>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1 leading-relaxed">
                {activeLevelMeta.description}
              </p>
            </div>
          </div>

          {/* Quick Surah Selector & Tool Guide */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0 justify-start xl:justify-end">
            <ToolGuideButton
              toolId="verse-endings"
              label="دليل الأداة"
              size="md"
              variant="outline"
              tooltipText="دليل وشرح مختبر فواصل الآيات"
            />
            <div className="flex items-center gap-1.5 min-w-0">
              <label className="text-xs font-medium text-[#7B8885] dark:text-[#7D8C87] shrink-0">السورة:</label>
              <select
                value={selectedSurahNumber}
                onChange={(e) => setSelectedSurahNumber(Number(e.target.value))}
                aria-label="اختر السورة لتحليل فواصل الآيات"
                className="px-3 py-1.5 rounded-[6px] text-sm font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none cursor-pointer transition-colors max-w-[220px] sm:max-w-[260px] truncate"
              >
                {surahs.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)} ({s.totalAyahs} آية)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Two Independent Analytical Lenses Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-4">
          <button
            type="button"
            onClick={() => handleSwitchAnalysisLevel('rawiy')}
            aria-pressed={isRawiyLevel}
            className={`p-3 rounded-[8px] border text-right transition-all cursor-pointer flex items-start justify-between gap-3 ${
              isRawiyLevel
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 shadow-xs'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 hover:border-[#1A5C5C]/50'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold ${isRawiyLevel ? 'text-[#1A5C5C] dark:text-[#79A9A0]' : 'text-[#0F1419] dark:text-[#F4F0E7]'}`}>
                  المستوى الأول: مختبر المعايير المرن ({activeGroupingMeta.title})
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#79A9A0]">
                  {level1CorpusAnalysis.totalCategories} فئة في المصحف
                </span>
              </div>
              <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-1">
                {activeGroupingMeta.subtitle}
              </p>
            </div>
            <span className={`text-xs font-mono font-bold shrink-0 px-2 py-1 rounded ${
              isRawiyLevel ? 'bg-[#1A5C5C] text-white' : 'bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#B7C1BC]'
            }`}>
              {level1SurahAnalysis?.categories.length ?? analysis.letterFrequencies.length} في السورة
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchAnalysisLevel('phonetic')}
            aria-pressed={!isRawiyLevel}
            className={`p-3 rounded-[8px] border text-right transition-all cursor-pointer flex items-start justify-between gap-3 ${
              !isRawiyLevel
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 shadow-xs'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA]/70 dark:bg-[#121C1B]/70 hover:border-[#1A5C5C]/50'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold ${!isRawiyLevel ? 'text-[#1A5C5C] dark:text-[#79A9A0]' : 'text-[#0F1419] dark:text-[#F4F0E7]'}`}>
                  المستوى الثاني: تحليل النهايات الصوتية الدقيقة
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A]">
                  {corpusAnalysis.totalCategories} فئة صوتية في المصحف
                </span>
              </div>
              <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-1">
                حفظ التمييز الصوتي التام للحركات والمدود واللين والتنوين والتشديد (معيار ثابت غير متأثر بتخصيصات المستوى الأول).
              </p>
            </div>
            <span className={`text-xs font-mono font-bold shrink-0 px-2 py-1 rounded ${
              !isRawiyLevel ? 'bg-[#1A5C5C] text-white' : 'bg-black/5 dark:bg-white/5 text-[#53605E] dark:text-[#B7C1BC]'
            }`}>
              {analysis.exactEndings.length} في السورة
            </span>
          </button>
        </div>

        {/* Top 4 KPI Metric Cards for Current Surah */}
        <div className="grid grid-cols-2 sm:grid-cols-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))] gap-3 mt-4">
          {/* Dominant Category */}
          <div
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
            className="p-3.5 rounded-[8px] border transition-all cursor-pointer hover:border-emerald-500/60 hover:shadow-xs group"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
            title="انقر لعرض آيات الفئة السائدة"
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>{isRawiyLevel ? 'حرف الروي السائد' : 'نمط الفاصلة السائد'}</span>
              <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 group-hover:underline truncate">
                {activeDominantLabel}
              </span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 ml-auto">
                {activeDominantPct}%
              </span>
            </div>
            <div className="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-sans-arabic opacity-80 group-hover:opacity-100 flex items-center gap-1">
              <Eye className="w-3 h-3" />
              <span>عرض {activeDominantCount} آية</span>
            </div>
          </div>

          {/* Uniformity Score */}
          <div
            className="p-3.5 rounded-[8px] border transition-colors"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>{isRawiyLevel ? 'مؤشر تجانس الروي' : 'مؤشر التجانس البنيوي'}</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                {activeUniformity}%
              </span>
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                {activeUniformity >= 80 ? 'عالي التجانس' : activeUniformity >= 50 ? 'متوسط' : 'متنوع'}
              </span>
            </div>
            <div className="mt-1 text-[10px] font-mono" style={{ color: 'var(--color-text-muted)' }}>
              {activeCategoriesInSurah} {isRawiyLevel ? 'حرف روي' : 'نهاية صوتية'} في السورة
            </div>
          </div>

          {/* Rhyme Cadence Type */}
          <div
            className="p-3.5 rounded-[8px] border transition-colors"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>طبيعة الفاصلة</span>
              <TrendingUp className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-teal-400" />
            </div>
            <div className="mt-1">
              <div className="text-sm font-bold text-[#1A5C5C] dark:text-teal-400 truncate">
                {activeRhymeType === 'monorhyme'
                  ? (isRawiyLevel ? 'أحادية الروي' : 'أحادية الفاصلة')
                  : activeRhymeType === 'birhyme'
                    ? (isRawiyLevel ? 'ثنائية الروي' : 'ثنائية الفاصلة')
                    : 'متعددة الأنماط'}
              </div>
              <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                {activeRhymeTypeLabel}
              </div>
            </div>
          </div>

          {/* Shift Points & Statistical Accounting */}
          <div
            className="p-3.5 rounded-[8px] border transition-colors"
            style={{
              backgroundColor: 'var(--color-card)',
              borderColor: 'var(--color-border)'
            }}
          >
            <div className="text-[11px] flex items-center justify-between" style={{ color: 'var(--color-text-muted)' }}>
              <span>التحولات والحفظ العددي</span>
              <Layers className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {activeShiftPoints.length}
              </span>
              <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                نقطة تحول
              </span>
            </div>
            <div className="mt-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-300">
              مصنّف {isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.totalClassified : analysis.totalClassified}/
              {isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.totalVerses : analysis.totalVerses} • غير مصنف{' '}
              {isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.totalUnclassified : analysis.totalUnclassified}
            </div>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div className="flex items-center gap-2 flex-wrap mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
          <button
            onClick={() => setActiveSubTab('ribbon')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'ribbon'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            شريط الآيات والفواصل ({analysis.totalVerses})
          </button>
          <button
            onClick={() => setActiveSubTab('distribution')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'distribution'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            توزيع السورة ({activeCategoriesInSurah})
          </button>
          <button
            onClick={() => setActiveSubTab('corpus-index')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'corpus-index'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            فهرس المصحف الشامل ({isRawiyLevel ? `${level1CorpusAnalysis.totalCategories} فئة` : `${corpusAnalysis.totalCategories} فئة`})
          </button>
          <button
            onClick={() => setActiveSubTab('atlas')}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'atlas'
                ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            أطلس فواصل السور الـ 114
          </button>

          {isRawiyLevel && (
            <>
              <button
                onClick={() => setActiveSubTab('level1-compare')}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeSubTab === 'level1-compare'
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
                مقارنة المعايير (أ مقابل ب)
              </button>
              <button
                onClick={() => setActiveSubTab('level1-similarity')}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeSubTab === 'level1-similarity'
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] shadow-xs'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                تشابه السور بالمستوى ١
              </button>
            </>
          )}
        </div>
      </div>

      {/* Flexible Statistical Criteria Studio (ONLY for Level 1) */}
      {isRawiyLevel && (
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
        />
      )}

      {/* Sub-tab 1: Ribbon & Verse by Verse Details */}
      {activeSubTab === 'ribbon' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-all ${
          isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9] shadow-xs'
        }`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <span>
                  {isRawiyLevel
                    ? `مسار المستوى الأول (${activeGroupingMeta.title}) في ${formatSurahName(analysis.surahName)}`
                    : `مسار النهايات الصوتية الدقيقة في ${formatSurahName(analysis.surahName)}`}
                </span>
                <span className="text-xs text-ink-400">({analysis.totalVerses} آية)</span>
              </h2>
              <p className="text-xs text-ink-400 mt-0.5">
                {activeLevelMeta.title} — تعرض كل بطاقة تصنيف المعيار النشط بجانب الروي والنهاية الصوتية الدقيقة.
              </p>
            </div>

            {/* Interactive Legend for Active Level */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {isRawiyLevel && level1SurahAnalysis
                ? level1SurahAnalysis.categories.map(cat => (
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
                      className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border font-mono cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-2xs ${
                        isDark ? 'bg-ink-800/50 hover:bg-ink-700/60 border-ink-700/50 text-ink-200' : 'bg-[#FAF7EE] hover:bg-[#F3EFE3] border-[#DED8C9] text-ink-800'
                      }`}
                      title={`انقر لعرض آيات «${cat.label}» (${cat.count} آية)`}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }}></span>
                      <span className="font-bold">{cat.label}</span>
                      <span className="text-xs font-semibold" style={{ color: cat.color }}>{cat.percentage}%</span>
                      <span className="text-[10px] text-ink-400">({cat.count})</span>
                    </button>
                  ))
                : analysis.exactEndings.map(ef => (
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
                      className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border font-mono cursor-pointer transition-all hover:scale-105 active:scale-95 shadow-2xs ${
                        isDark ? 'bg-ink-800/50 hover:bg-ink-700/60 border-ink-700/50 text-ink-200' : 'bg-[#FAF7EE] hover:bg-[#F3EFE3] border-[#DED8C9] text-ink-800'
                      }`}
                      title={`انقر لعرض آيات النهاية الصوتية «${ef.ending}» (${ef.count} آية)`}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ef.color }}></span>
                      <span className="font-bold">{ef.ending}</span>
                      <span className="text-xs font-semibold" style={{ color: ef.color }}>{ef.percentage}%</span>
                      <span className="text-[10px] text-ink-400">({ef.count})</span>
                    </button>
                  ))}
            </div>
          </div>

          {/* Verse Endings Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[600px] overflow-y-auto pr-1">
            {(isRawiyLevel && level1SurahAnalysis ? level1SurahAnalysis.items : analysis.verseEndings).map((item) => {
              const isL1 = isRawiyLevel && level1SurahAnalysis;
              const badgeValue = isL1 ? (item as any).label : (item as any).pattern;
              const isDominant = isL1
                ? (item as any).key === level1SurahAnalysis?.dominantKey
                : (item as any).pattern === analysis.dominantEnding;

              return (
                <div
                  key={item.verseNumber}
                  onClick={() => {
                    if (isL1 && level1SurahAnalysis) {
                      const l1Item = item as typeof level1SurahAnalysis.items[number];
                      const cat = level1SurahAnalysis.categories.find(c => c.key === l1Item.key);
                      openRhymeModal(
                        `${activeGroupingMeta.title}: ${l1Item.label}`,
                        l1Item.key,
                        'level1_custom',
                        analysis.surahNumber,
                        analysis.surahName,
                        cat?.count,
                        cat?.percentage,
                        'surah'
                      );
                    } else {
                      const l2Item = item as typeof analysis.verseEndings[number];
                      const ef = analysis.exactEndings.find(e => e.ending === l2Item.pattern);
                      openRhymeModal(
                        l2Item.pattern,
                        l2Item.pattern,
                        'pattern',
                        analysis.surahNumber,
                        analysis.surahName,
                        ef?.count,
                        ef?.percentage,
                        'surah'
                      );
                    }
                  }}
                  className={`p-2.5 rounded-[8px] border flex items-center justify-between gap-3 transition-all cursor-pointer group ${
                    isDark
                      ? 'bg-ink-800/40 border-ink-800 hover:border-[#79A9A0]/60 hover:bg-ink-800/80'
                      : 'bg-[#FCFAF5] border-[#DED8C9]/80 hover:bg-[#F4F9F7] hover:border-[#1A5C5C]/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#2B7470] border border-[#1A5C5C]/20 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {item.verseNumber}
                    </span>
                    <div className="min-w-0 truncate">
                      <div className="text-sm font-semibold truncate font-serif group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors">
                        ... {item.lastWord}
                      </div>
                      <div className="text-[10px] text-ink-400 flex items-center gap-1.5">
                        {isL1 ? (
                          <>
                            <span>المعيار: {(item as any).label}</span>
                            {level1Config.granularity === 'subdivided' && (item as any).subKey !== (item as any).key && (
                              <>
                                <span>·</span>
                                <span>فرعي: {(item as any).subKey}</span>
                              </>
                            )}
                            <span>·</span>
                            <span>{item.harakah}</span>
                          </>
                        ) : (
                          <>
                            <span>الروي: {(item as any).rhymeLetter}</span>
                            <span>•</span>
                            <span>النهاية: {(item as any).pattern}</span>
                            <span>•</span>
                            <span>{item.harakah}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono flex items-center justify-center min-w-[38px] transition-transform group-hover:scale-105 shadow-2xs ${
                        isDominant
                          ? (isDark ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60' : 'bg-[#1A5C5C] text-white border border-[#1A5C5C] font-extrabold')
                          : (isDark ? 'bg-ink-800 text-ink-300 border border-ink-700' : 'bg-[#FAF7EE] text-[#53605E] border border-[#DED8C9]')
                      }`}
                    >
                      {badgeValue}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {activeShiftPoints.length > 0 && (
            <div className="mt-4 p-3 rounded-[8px] bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
              <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {isRawiyLevel ? 'تحولات فئة المستوى الأول عند الآيات: ' : 'تحولات النهاية الصوتية عند الآيات: '}
                {activeShiftPoints
                  .map(p =>
                    isRawiyLevel
                      ? `[الآية ${p.verseNumber}: من ${(p as any).fromKey} إلى ${(p as any).toKey}]`
                      : `[الآية ${p.verseNumber}: من ${(p as any).fromEnding} إلى ${(p as any).toEnding}]`
                  )
                  .join('، ')}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Distribution & Independent Patterns Table */}
      {activeSubTab === 'distribution' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* BarChart for Active Level */}
          <div className={`p-4 sm:p-5 rounded-[8px] border ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9]'}`}>
            <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
              {isRawiyLevel
                ? `تكرار حروف الروي في ${formatSurahName(analysis.surahName)}`
                : `تكرار النهايات الصوتية الدقيقة في ${formatSurahName(analysis.surahName)}`}
            </h2>
            <p className="text-xs text-ink-400 mb-4">
              {activeLevelMeta.title} — التوزيع الكامل لإجمالي {analysis.totalVerses} آية دون دمج أو إسقاط.
            </p>

            <div className="h-[280px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 24 }}>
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
                    formatter={(val: any) => [`${val} آية`, 'التكرار']}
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
            <div className="mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F]">
              <div className="text-xs font-bold mb-2 text-[#53605E] dark:text-[#B7C1BC]">
                {isRawiyLevel
                  ? `المستوى الموازي (النهايات الصوتية الدقيقة في السورة — ${analysis.exactEndings.length}):`
                  : `المستوى الموازي (حروف الروي الصوتي في السورة — ${analysis.letterFrequencies.length}):`}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {isRawiyLevel
                  ? analysis.exactEndings.map(ef => (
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
                        className={`px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                          isDark
                            ? 'bg-[#121C1B] border-[#33433F] hover:border-[#79A9A0] text-[#F4F0E7]'
                            : 'bg-[#F7F4EA] border-[#DED8C9] hover:border-[#1A5C5C] text-[#0F1419]'
                        }`}
                      >
                        <span className="font-bold">{ef.ending}</span> ({ef.count} • {ef.percentage}%)
                      </button>
                    ))
                  : analysis.letterFrequencies.map(lf => (
                      <button
                        key={lf.letter}
                        type="button"
                        onClick={() => openRhymeModal(
                          `حرف الروي: ${lf.letter} (${lf.letterName})`,
                          lf.letter,
                          'letter',
                          analysis.surahNumber,
                          analysis.surahName,
                          lf.count,
                          lf.percentage,
                          'surah'
                        )}
                        className={`px-2 py-1 rounded border text-[11px] font-mono cursor-pointer transition-colors ${
                          isDark
                            ? 'bg-[#121C1B] border-[#33433F] hover:border-[#79A9A0] text-[#F4F0E7]'
                            : 'bg-[#F7F4EA] border-[#DED8C9] hover:border-[#1A5C5C] text-[#0F1419]'
                        }`}
                      >
                        <span className="font-bold">{lf.letter}</span> ({lf.count} • {lf.percentage}%)
                      </button>
                    ))}
              </div>
            </div>
          </div>

          {/* Complete Active-Level Categories Table (Zero Threshold) */}
          <div className={`p-4 sm:p-5 rounded-[8px] border flex flex-col justify-between ${isDark ? 'bg-[#172322] border-[#33433F]' : 'bg-[#FBF9F2] border-[#DED8C9]'}`}>
            <div>
              <h2 className="text-sm font-bold mb-1 flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                {isRawiyLevel
                  ? 'جدول حروف الروي المكتشفة في السورة'
                  : 'جدول النهايات الصوتية الدقيقة في السورة'}
              </h2>
              <p className="text-xs text-ink-400 mb-4">
                يُظهر هذا الجدول كل فئة مستقلة بلا حد أدنى للتكرار (حتى الفئات ذات الآية الواحدة).
              </p>

              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {isRawiyLevel && level1SurahAnalysis
                  ? level1SurahAnalysis.categories.map(cat => (
                      <div
                        key={cat.key}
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
                        className="space-y-1.5 p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer group"
                        title={`انقر لعرض آيات «${cat.label}» (${cat.count} آية)`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold flex items-center gap-2 group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }}></span>
                            <span className="text-sm">{cat.label}</span>
                            <span className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96]">
                              {cat.subSegments.length > 1 ? `· ${cat.subSegments.length} تفريعات` : ''}
                            </span>
                          </span>
                          <span className="font-mono text-[var(--color-text-secondary)] group-hover:font-bold">
                            {cat.count} آية ({cat.percentage}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${cat.exactPercentage}%`, backgroundColor: cat.color }}
                          ></div>
                        </div>
                        {level1Config.granularity === 'subdivided' && cat.subSegments.length > 1 && (
                          <div className="text-[10px] font-mono text-[#53605E] dark:text-[#A8BCB9] flex flex-wrap gap-x-2.5 gap-y-0.5 pr-4">
                            {cat.subSegments.map(sub => (
                              <span key={sub.subKey}>
                                {sub.subKey}: {sub.count} ({sub.percentage}%)
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  : analysis.exactEndings.map(ef => (
                      <div
                        key={ef.ending}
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
                        className="space-y-1.5 p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer group"
                        title={`انقر لعرض آيات «${ef.ending}» (${ef.count} آية)`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold flex items-center gap-2 group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ef.color }}></span>
                            <span className="text-sm">{ef.ending}</span>
                            {ef.rawiy && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0]">
                                الروي: {ef.rawiy}
                              </span>
                            )}
                            {ef.isUnclassified && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                {ef.unclassifiedReason}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-[var(--color-text-secondary)] group-hover:font-bold">
                            {ef.count} آية ({ef.percentage}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${ef.exactPercentage}%`, backgroundColor: ef.color }}
                          ></div>
                        </div>
                      </div>
                    ))}
              </div>
            </div>

            {/* Mathematical Integrity Bar */}
            <div className="mt-4 p-3 rounded-[8px] bg-[var(--color-surface-secondary)] border border-[var(--color-border)] text-[var(--color-text-primary)] text-xs font-mono space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-primary)] font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  التحقق الرياضي للسورة:
                </span>
                <span>
                  مصنّف ({analysis.totalClassified}) + غير مصنف ({analysis.totalUnclassified}) = {analysis.totalVerses} آية
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] opacity-85">
                <span>المجموع الرياضي الدقيق للنسب:</span>
                <span>
                  {activeSurahExactSum}%
                  {activeSurahRoundedSum !== 100 && (
                    <span className="opacity-70 mr-1.5">(مجموع القيم المقرّبة: {activeSurahRoundedSum}%)</span>
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Full-Mushaf Two-Level Index */}
      {activeSubTab === 'corpus-index' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors space-y-4 ${
          !isDark ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <span>
                  {isRawiyLevel
                    ? 'فهرس حروف الروي الصوتي في المصحف الكامل'
                    : 'فهرس النهايات الصوتية الدقيقة في المصحف الكامل'}
                </span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                  {isRawiyLevel
                    ? `${filteredLevel1CorpusCategories.length} / ${level1CorpusAnalysis.totalCategories} فئة`
                    : `${filteredPhoneticCategories.length} / ${corpusAnalysis.totalCategories} فئة`}
                </span>
              </h2>
              <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                {activeLevelMeta.title} — مستخلص من المتن القرآني الكامل ({mushafLabel}) بلا دمج وبلا حد أدنى للتكرار.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <div className="relative">
                <input
                  type="text"
                  placeholder={isRawiyLevel ? 'ابحث بفئة أو مقطع فرعي (مثل: ـُون، ن)...' : 'ابحث بنمط صوتي (مثل: ـُون، ـِف، ـيَهْ)...'}
                  value={corpusSearch}
                  onChange={(e) => setCorpusSearch(e.target.value)}
                  className={`px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none font-sans-arabic transition-colors ${
                    !isDark
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]'
                      : 'bg-[#101817] border-[#33433F] text-[#F4F0E7] placeholder-[#8B9B96] focus:border-[#79A9A0]'
                  }`}
                />
                <Search className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96] absolute left-2.5 top-2.5" />
              </div>

              <select
                value={corpusSort}
                onChange={(e) => setCorpusSort(e.target.value as any)}
                aria-label="ترتيب فئات المصحف"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold border outline-none transition-colors cursor-pointer ${
                  !isDark
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="count_desc">الأكثر تكراراً (تنازلي)</option>
                <option value="count_asc">الأقل تكراراً (تصاعدي)</option>
                <option value="pattern_asc">الترتيب الهجائي</option>
              </select>
            </div>
          </div>

          {/* Conservation & Integrity Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">إجمالي الآيات المصنّفة:</div>
              <div className="mt-1 text-lg font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {(isRawiyLevel ? level1CorpusAnalysis.totalClassified : corpusAnalysis.totalClassified).toLocaleString('en-US')} / {(isRawiyLevel ? level1CorpusAnalysis.totalVerses : corpusAnalysis.totalVerses).toLocaleString('en-US')}
              </div>
            </div>
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">فئة «غير مصنف»:</div>
              <div className={`mt-1 text-lg font-bold flex items-center gap-1.5 ${
                (isRawiyLevel ? level1CorpusAnalysis.totalUnclassified : corpusAnalysis.totalUnclassified) === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}>
                {(isRawiyLevel ? level1CorpusAnalysis.totalUnclassified : corpusAnalysis.totalUnclassified) === 0 ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                <span>{isRawiyLevel ? level1CorpusAnalysis.totalUnclassified : corpusAnalysis.totalUnclassified} آية</span>
              </div>
            </div>
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                {isRawiyLevel ? `فئات المعيار (${activeGroupingMeta.title}):` : 'النهايات الصوتية الدقيقة:'}
              </div>
              <div className="mt-1 text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                {isRawiyLevel ? `${level1CorpusAnalysis.totalCategories} فئة` : `${corpusAnalysis.totalCategories} فئة`}
              </div>
            </div>
            <div className={`p-3 rounded-[6px] border ${!isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'}`}>
              <div className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">المجموع الرياضي الدقيق:</div>
              <div className="mt-1 text-lg font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                {activeCorpusExactSum}%
              </div>
              {activeCorpusRoundedSum !== 100 && (
                <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                  مجموع القيم المقرّبة: {activeCorpusRoundedSum}%
                </div>
              )}
            </div>
          </div>

          {/* All Categories Table for Active Level */}
          <div className={`overflow-x-auto max-h-[520px] overflow-y-auto border rounded-[6px] ${
            !isDark ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            {isRawiyLevel ? (
              <table className="w-full text-right text-xs">
                <thead className={`sticky top-0 border-b text-[11px] z-10 font-mono ${
                  !isDark ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#7B8885]' : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                }`}>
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
                <tbody className={`divide-y font-mono ${!isDark ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                  {filteredLevel1CorpusCategories.map((cat, idx) => (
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
                      className={`transition-colors cursor-pointer ${
                        !isDark ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#0E201E]'
                      }`}
                    >
                      <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-2 font-bold text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }}></span>
                          <span>{cat.label}</span>
                        </span>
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
                          className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-white dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                        >
                          عرض {cat.count} آية
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-right text-xs">
                <thead className={`sticky top-0 border-b text-[11px] z-10 font-mono ${
                  !isDark ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#7B8885]' : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
                }`}>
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
                <tbody className={`divide-y font-mono ${!isDark ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                  {filteredPhoneticCategories.map((cat, idx) => (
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
                      className={`transition-colors cursor-pointer ${
                        !isDark ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#0E201E]'
                      }`}
                    >
                      <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-2 font-bold text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }}></span>
                          <span>{cat.pattern}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-[#F7F4EA] dark:bg-[#1E2D2C] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-bold">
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
                        {cat.sampleOccurrences.slice(0, 3).map(o => `${formatSurahName(o.surahName)} (${o.surahNumber}:${o.verseNumber})`).join(' • ')}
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
                          className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-white dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                        >
                          عرض {cat.count} آية
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 4: Quran 114 Surahs Atlas */}
      {activeSubTab === 'atlas' && (
        <div className={`p-4 sm:p-5 rounded-[8px] border transition-colors space-y-4 ${
          !isDark ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
        }`}>
          {/* Atlas Header & Control Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <span>أطلس فواصل القرآن الكريم كاملاً</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                  {filteredAtlas.length} سورة
                </span>
              </h2>
              <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                {activeLevelMeta.title} عبر سور القرآن الـ 114 ({mushafLabel})
              </p>
            </div>

            {/* Filters Toolbar */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <div className="flex flex-col gap-1">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="ابحث بسورة أو نمط..."
                    value={atlasSearch}
                    onChange={(e) => setAtlasSearch(e.target.value)}
                    className={`px-3 py-1.5 pl-8 rounded-[6px] text-xs border outline-none font-sans-arabic transition-colors ${
                      !isDark
                        ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]'
                        : 'bg-[#101817] border-[#33433F] text-[#F4F0E7] placeholder-[#8B9B96] focus:border-[#79A9A0]'
                    }`}
                  />
                  <Search className="w-3.5 h-3.5 text-[#7B8885] dark:text-[#8B9B96] absolute left-2.5 top-2.5" />
                </div>
                {atlasSearch.trim() && atlasSearchParsed.kind === 'invalid' && (
                  <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                    {atlasSearchParsed.error}
                  </p>
                )}
              </div>

              <select
                value={atlasFilter}
                onChange={(e) => setAtlasFilter(e.target.value as any)}
                aria-label="تصفية فواصل السور حسب النمط"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold border outline-none transition-colors cursor-pointer ${
                  !isDark
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="all">كل التصنيفات ({atlasStats.total})</option>
                <option value="monorhyme">{isRawiyLevel ? `أحادية الفئة (${atlasStats.monorhymeCount})` : `أحادية الفاصلة (${atlasStats.monorhymeCount})`}</option>
                <option value="birhyme">{isRawiyLevel ? `ثنائية الفئات (${atlasStats.birhymeCount})` : `ثنائية الفاصلة (${atlasStats.birhymeCount})`}</option>
                <option value="multirhyme">متعددة الأنماط ({atlasStats.multirhymeCount})</option>
              </select>

              <select
                value={atlasSort}
                onChange={(e) => setAtlasSort(e.target.value as any)}
                aria-label="ترتيب جدول الفواصل"
                className={`px-2.5 py-1.5 rounded-[6px] text-xs font-bold border outline-none transition-colors cursor-pointer ${
                  !isDark
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="surah">الترتيب المصحفي (1 ← 114)</option>
                <option value="dominant_pct">الأعلى نسبة هيمنة</option>
                <option value="uniformity">الأعلى تجانساً</option>
                <option value="ayahs">الأكثر آيات</option>
              </select>
            </div>
          </div>

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">إجمالي السور:</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {atlasStats.total}
                </span>
                <span className="text-[10px] text-[#7B8885] font-mono">سورة</span>
              </div>
            </div>

            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                {isRawiyLevel ? 'أحادية الفئة:' : 'أحادية الفاصلة:'}
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                  {atlasStats.monorhymeCount}
                </span>
                <span className="text-[10px] text-[#1A5C5C] dark:text-[#79A9A0] font-mono">سورة (≥85%)</span>
              </div>
            </div>

            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A] font-bold">
                {isRawiyLevel ? 'ثنائية الفئات:' : 'ثنائية الفاصلة:'}
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                  {atlasStats.birhymeCount}
                </span>
                <span className="text-[10px] text-[#8C6B37] dark:text-[#C5A16A] font-mono">سورة</span>
              </div>
            </div>

            <div className={`p-3 rounded-[6px] border flex flex-col justify-between transition-colors ${
              !isDark ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
            }`}>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                {isRawiyLevel ? 'الفئة الأكثر هيمنة:' : 'النمط الأكثر هيمنة:'}
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold font-mono text-[#1A5C5C] dark:text-[#79A9A0]">
                  «{atlasStats.topEnding}»
                </span>
                <span className="text-[10px] text-[#7B8885] font-mono tabular-nums">
                  سائد في {atlasStats.topEndingCount} سورة
                </span>
              </div>
            </div>
          </div>

          {/* Surahs Table */}
          <div className={`overflow-x-auto max-h-[500px] overflow-y-auto border rounded-[6px] ${
            !isDark ? 'border-[#DED8C9]' : 'border-[#33433F]'
          }`}>
            <table className="w-full text-right text-xs">
              <thead className={`sticky top-0 border-b text-[11px] z-10 font-mono ${
                !isDark ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#7B8885]' : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9]'
              }`}>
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
              <tbody className={`divide-y font-mono ${!isDark ? 'divide-[#DED8C9]/60' : 'divide-[#33433F]/60'}`}>
                {filteredAtlas.map((item) => (
                  <tr
                    key={item.surahNumber}
                    className={`transition-colors cursor-pointer ${
                      item.surahNumber === selectedSurahNumber
                        ? !isDark ? 'bg-[#1A5C5C]/10 border-r-2 border-r-[#1A5C5C]' : 'bg-[#2B7470]/20 border-r-2 border-r-[#79A9A0]'
                        : !isDark ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#0E201E]'
                    }`}
                    onClick={() => {
                      setSelectedSurahNumber(item.surahNumber);
                      setActiveSubTab('ribbon');
                    }}
                  >
                    <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{item.surahNumber}</td>
                    <td className="py-2.5 px-3 font-serif font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatSurahName(item.surahName)}
                    </td>
                    <td className="py-2.5 px-3 text-[#7B8885] dark:text-[#8B9B96] tabular-nums">{item.totalVerses}</td>
                    <td className="py-2.5 px-3">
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
                        className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C] hover:text-white text-[#1A5C5C] dark:text-[#79A9A0] font-bold border border-[#1A5C5C]/25 text-xs font-mono transition-all cursor-pointer shadow-2xs"
                        title={`عرض آيات «${item.dominantLabel}» في ${formatSurahName(item.surahName)}`}
                      >
                        {item.dominantLabel}
                      </button>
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
                            className="h-full rounded-full bg-[#1A5C5C] dark:bg-[#2B7470] transition-all"
                            style={{ width: `${item.uniformity}%` }}
                          ></div>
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
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSurahNumber(item.surahNumber);
                          setActiveSubTab('ribbon');
                        }}
                        className="px-2.5 py-1 rounded-[4px] bg-[#EFECE2] hover:bg-[#1A5C5C] hover:text-white dark:bg-[#122B2A] dark:hover:bg-[#2B7470] text-[#1A5C5C] dark:text-[#79A9A0] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold transition-colors cursor-pointer"
                      >
                        تحليل الفواصل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 5: Direct Level 1 Criterion Comparator (A vs B) */}
      {isRawiyLevel && activeSubTab === 'level1-compare' && (
        <Level1ComparisonPanel
          corpus={corpus}
          currentConfig={level1Config}
          customProfiles={level1Storage.customProfiles}
          isDark={isDark}
        />
      )}

      {/* Sub-tab 6: Level 1 Reactive Surah Similarity Matrix */}
      {isRawiyLevel && activeSubTab === 'level1-similarity' && (
        <Level1SimilarityPanel
          corpus={corpus}
          selectedSurahNumber={selectedSurahNumber}
          config={level1Config}
          isDark={isDark}
          onSelectSurah={(surahNum) => {
            setSelectedSurahNumber(surahNum);
          }}
        />
      )}

      {/* Dedicated Interactive Rhyme Verses Modal */}
      <RhymeVersesModal
        isOpen={rhymeModal.isOpen}
        onClose={() => setRhymeModal(prev => ({ ...prev, isOpen: false }))}
        rhymeTitle={rhymeModal.rhymeTitle}
        rhymeValue={rhymeModal.rhymeValue}
        rhymeType={rhymeModal.rhymeType}
        level1Config={isRawiyLevel ? level1Config : undefined}
        scope={rhymeModal.scope}
        surahNumber={rhymeModal.surahNumber}
        surahName={rhymeModal.surahName}
        expectedCount={rhymeModal.expectedCount}
        expectedPercentage={rhymeModal.expectedPercentage}
        onOpenInReader={onOpenInReader}
      />
    </div>
  );
};

export const VerseEndingsLab = React.memo(VerseEndingsLabComponent);
export default VerseEndingsLab;
