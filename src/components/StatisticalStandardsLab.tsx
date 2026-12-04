/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Statistical Standards Laboratory (غرفة المعايير الإحصائية)
 * Minimalist, two-level architecture:
 * - Level 1 (Default): Beginner-friendly active standard summary, 5 counting methods,
 *   collapsible additional options, live text preview, and readable Quranic results
 *   (cards, table, and 114 surahs with detail modal).
 * - Level 2 (Advanced): Dedicated ResearcherSettingsView workspace.
 * Both levels read/write exclusively through StatisticalStandardsContext.
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  SlidersHorizontal,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  X,
  Check,
} from 'lucide-react';
import { Modal } from './overlay/Modal';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import {
  StatisticalCategory,
  StatisticalMappingRule,
  WordStatisticalRules,
} from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  getAvailableTargetCategories,
  getTerminalCategories,
  validateMappingChain,
  tokenizeStatisticalUnits,
  tokenizeOriginalQuranWords,
  isAnalyticalSplitActive,
  getWordTokenizationLabel,
} from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import {
  formatStatValue,
  formatSurahName,
  getCleanSurahName,
} from '../utils/arabic';
import { ResearchCard } from './ui/ResearchCard';
import { ResearchButton } from './ui/ResearchButton';
import { SegmentedControl } from './ui/SegmentedControl';
import {
  ResearcherSettingsView,
  ResearcherSectionId,
} from './standards/ResearcherSettingsView';
import { LetterAssignmentEditor } from './standards/LetterAssignmentEditor';
import { SurahDetailModal } from './standards/SurahDetailModal';
import {
  ALL_LETTERS_ASSIGNMENT_LIST,
  CountingScopeType,
  SAMPLE_QURANIC_WORDS,
  deriveCountingScopeFromProfile,
  getProfileOriginLabel,
  getSimpleProfileSummary,
} from './standards/constants';

type LabViewMode = 'workflow' | 'researcher';
type CategorySortMode = 'count_desc' | 'count_asc' | 'alphabetical';
type SurahSortMode = 'number_asc' | 'units_desc' | 'units_asc';
type SurahOriginFilter = 'all' | 'meccan' | 'medinan';

const COUNTING_METHODS: {
  id: CountingScopeType;
  title: string;
  shortDesc: string;
  sampleGlyph: string;
}[] = [
  {
    id: 'alphabet_28',
    title: 'الحروف الهجائية الـ28',
    shortDesc: 'العدّ القياسي لحروف العربية دون دمج أو تفكيك.',
    sampleGlyph: 'ا ب ت',
  },
  {
    id: 'phonetic_categories',
    title: 'الفئات غير المنقوطة',
    shortDesc: 'دمج الحروف المتشابهة في الرسم بلا نقاط وتفعيل «لا».',
    sampleGlyph: 'ٮ ى ڡ',
  },
  {
    id: 'hamza_alif',
    title: 'الهمزات والألفات',
    shortDesc: 'ضبط طريقة احتساب الهمزة (ء) وهمزات الألف والواو والياء.',
    sampleGlyph: 'ء أ إ آ',
  },
  {
    id: 'laam_alif',
    title: 'اللام ألف كوحدة مستقلة',
    shortDesc: 'احتساب «لا» داخل الكلمة وحدةً واحدة بدل حرفين.',
    sampleGlyph: 'لا',
  },
  {
    id: 'custom_standards',
    title: 'المعايير المخصصة',
    shortDesc: 'استخدام معيار محفوظ أو تعديل الحروف والقواعد بنفسك.',
    sampleGlyph: '⚙',
  },
];

const HAMZA_PRESET_CHOICES = [
  {
    id: 'preset_independent_hamza_29',
    title: 'إفراد الهمزة على السطر (ء) — 29 فئة',
    desc: 'تُعدّ الهمزة المفردة (ء) كحرف مستقل، وتبقى (ؤ، ئ، أ، إ) على مقاعدها.',
  },
  {
    id: 'preset_hamza_by_seat',
    title: 'الهمزة بحسب المقعد — 29 فئة',
    desc: 'تفصل (ء) وحدها، وتُسند (ؤ ← و) و(ئ ← ي) و(أ، إ ← ا) بحسب الرسم.',
  },
  {
    id: 'preset_unified_alif_family',
    title: 'توحيد كل الهمزات مع الألف — 28 فئة',
    desc: 'تُجمع كل صور الهمزة (ء، أ، إ، آ، ؤ، ئ، ٱ) داخل فئة الألف الواحدة.',
  },
];

export const StatisticalStandardsLab: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const {
    activeProfile,
    customProfiles,
    isBaselineActive,
    setActiveProfileId,
    updateActiveProfileRules,
    resetToBaseline,
    analyzeText,
  } = useStatisticalStandards();

  const {
    corpus,
    surahs: baseSurahs,
    letterStats: baseLetterStats,
    activeMushaf,
  } = useQuranCorpus();

  // Level 1 (workflow) vs Level 2 (researcher)
  const [labView, setLabView] = useState<LabViewMode>('workflow');
  const [researcherInitialSection, setResearcherInitialSection] =
    useState<ResearcherSectionId>('presets');

  // Counting scope synced with activeProfile
  const [countingScope, setCountingScope] = useState<CountingScopeType>(() =>
    deriveCountingScopeFromProfile(activeProfile)
  );
  const skipNextScopeSyncRef = useRef(false);

  useEffect(() => {
    if (skipNextScopeSyncRef.current) {
      skipNextScopeSyncRef.current = false;
      return;
    }
    setCountingScope(deriveCountingScopeFromProfile(activeProfile));
  }, [activeProfile]);

  // Collapsible additional options in Level 1 (closed by default for minimalism)
  const [showAdditionalOptions, setShowAdditionalOptions] = useState(false);

  // Instant text preview state
  const [previewInputText, setPreviewInputText] = useState<string>(
    'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ'
  );
  const [showPreviewBreakdown, setShowPreviewBreakdown] = useState(false);

  // Results state (Cards, Table, Surahs 114)
  const [resultsViewMode, setResultsViewMode] = useState<
    'grid' | 'table' | 'surahs'
  >('grid');
  const [resultsSearchQuery, setResultsSearchQuery] = useState('');
  const [categorySortMode, setCategorySortMode] =
    useState<CategorySortMode>('count_desc');
  const [surahSortMode, setSurahSortMode] =
    useState<SurahSortMode>('number_asc');
  const [surahOriginFilter, setSurahOriginFilter] =
    useState<SurahOriginFilter>('all');
  const [selectedSurahDetail, setSelectedSurahDetail] = useState<number | null>(
    null
  );

  // New Category Modal State (shared with Level 2)
  const [showNewCatModal, setShowNewCatModal] = useState(false);
  const [newCatId, setNewCatId] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatSymbol, setNewCatSymbol] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatError, setNewCatError] = useState('');

  const [cycleAlert, setCycleAlert] = useState<string | null>(null);

  // Dynamic Quran statistics under active profile
  const effectiveResult = useMemo(() => {
    return getEffectiveSurahsAndStats(
      corpus,
      baseSurahs,
      baseLetterStats,
      activeProfile,
      activeMushaf
    );
  }, [corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf]);

  const isLaamAlifEnabled = useMemo(() => {
    return (
      activeProfile.contextualRules.find(
        (r) => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
      )?.enabled ?? false
    );
  }, [activeProfile.contextualRules]);

  const availableCategories = useMemo(
    () => getAvailableTargetCategories(activeProfile),
    [activeProfile]
  );

  const terminalCategoriesCount = useMemo(
    () => getTerminalCategories(activeProfile).length,
    [activeProfile]
  );

  const modifiedLettersCount = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter((item) => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      return currentCatId !== item.defaultCat;
    }).length;
  }, [activeProfile.mappingRules]);

  const totalQuranUnits = useMemo(() => {
    return Object.values(effectiveResult.letterStats.globalStats).reduce(
      (sum, s: any) => sum + (s?.totalOccurrences || 0),
      0
    );
  }, [effectiveResult.letterStats.globalStats]);

  const previewResult = useMemo(
    () => analyzeText(previewInputText),
    [previewInputText, analyzeText]
  );

  const baselineResult = useMemo(
    () => analyzeTextWithStandard(previewInputText, BASELINE_STANDARD_PROFILE),
    [previewInputText]
  );

  const previewCategoryBreakdown = useMemo(() => {
    return Object.entries(previewResult.categoryCounts)
      .filter(([, count]) => Number(count) > 0)
      .map(([catId, count]) => {
        const cat = availableCategories.find((c) => c.id === catId);
        return {
          id: catId,
          symbol: cat?.symbol || catId,
          label: cat?.label || catId,
          count: Number(count),
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [previewResult.categoryCounts, availableCategories]);

  // Rule mutation helpers (always go through StatisticalStandardsContext)
  const handleUpdateRule = (
    sourceGrapheme: string,
    updates: Partial<StatisticalMappingRule>
  ) => {
    if (
      updates.targetCategoryId &&
      updates.targetCategoryId !== updates.sourceGrapheme
    ) {
      const validation = validateMappingChain(
        sourceGrapheme,
        updates.targetCategoryId,
        activeProfile
      );
      if (!validation.isValid) {
        setCycleAlert(
          validation.error || 'تم اكتشاف حلقة إسناد دائرية غير صالحة'
        );
        return;
      }
    }
    setCycleAlert(null);

    const result = updateActiveProfileRules((prev) => {
      const existing = prev.mappingRules[sourceGrapheme] || {
        sourceGrapheme,
        sourceName: '',
        action: 'map_single',
        targetCategoryId: 'alif',
        description: '',
      };

      const updatedRule: StatisticalMappingRule = {
        ...existing,
        ...updates,
      };

      const shouldSyncMaddahRule =
        sourceGrapheme === '\u0622' && updates.action !== undefined;
      const maddahEnabled = updates.action === 'map_multi';
      const nextContextualRules = shouldSyncMaddahRule
        ? prev.contextualRules.some(
            (r) =>
              r.id === 'rule_maddah_expansion' || r.type === 'maddah_expansion'
          )
          ? prev.contextualRules.map((r) =>
              r.id === 'rule_maddah_expansion' || r.type === 'maddah_expansion'
                ? { ...r, enabled: maddahEnabled }
                : r
            )
          : [
              ...prev.contextualRules,
              {
                id: 'rule_maddah_expansion',
                name: 'فك الألف الممدودة (آ)',
                description:
                  'تفكيك رمز المدة فوق الألف إلى وحدتي ألف متتابعتين [ا, ا]',
                type: 'maddah_expansion' as const,
                enabled: maddahEnabled,
                order: 3,
              },
            ]
        : prev.contextualRules;

      return {
        ...prev,
        mappingRules: {
          ...prev.mappingRules,
          [sourceGrapheme]: updatedRule,
        },
        contextualRules: nextContextualRules,
      };
    });

    if (!result.success) {
      setCycleAlert(result.error || 'تعذر حفظ تعديل القاعدة الإحصائية');
      return;
    }
    setCycleAlert(null);
  };

  const handleToggleLaamAlif = () => {
    const newEnabled = !isLaamAlifEnabled;
    const result = updateActiveProfileRules((prev) => {
      const existingRule = prev.contextualRules.find(
        (r) => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
      );
      const updatedRules = existingRule
        ? prev.contextualRules.map((r) =>
            r.id === 'rule_laam_alif' || r.type === 'laam_alif'
              ? { ...r, enabled: newEnabled }
              : r
          )
        : [
            ...prev.contextualRules,
            {
              id: 'rule_laam_alif',
              name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
              description:
                'معاملة تسلسل اللام متبوعاً بالألف داخل نفس الكلمة كوحدة إحصائية مركبة واحدة (لا) تخصم من اللام والألف الأصليين',
              type: 'laam_alif' as const,
              enabled: newEnabled,
              order: 4,
            },
          ];

      return {
        ...prev,
        contextualRules: updatedRules,
      };
    });
    if (!result.success) {
      setCycleAlert(result.error || 'تعذر تحديث قاعدة اللام ألف');
      return;
    }
    setCycleAlert(null);
  };

  const handleUpdateWordTokenization = (
    strategy: WordStatisticalRules['tokenizationStrategy']
  ) => {
    const result = updateActiveProfileRules((prev) => ({
      ...prev,
      wordRules: {
        ...prev.wordRules,
        tokenizationStrategy: strategy,
      },
    }));
    if (!result.success) {
      setCycleAlert(result.error || 'تعذر تحديث استراتيجية تجزئة الكلمات');
      return;
    }
    setCycleAlert(null);
  };

  const handleBatchAssign = (letters: string[], targetCatId: string): boolean => {
    if (letters.length === 0) return false;
    for (const letter of letters) {
      const validation = validateMappingChain(letter, targetCatId, activeProfile);
      if (!validation.isValid) {
        setCycleAlert(
          validation.error || 'تم اكتشاف حلقة إسناد دائرية غير صالحة'
        );
        return false;
      }
    }
    setCycleAlert(null);

    const result = updateActiveProfileRules((prev) => {
      const nextRules = { ...prev.mappingRules };
      letters.forEach((letter) => {
        const existing = nextRules[letter] || {
          sourceGrapheme: letter,
          sourceName: '',
          action: 'map_single',
          targetCategoryId: targetCatId,
          description: '',
        };
        nextRules[letter] = {
          ...existing,
          targetCategoryId: targetCatId,
        };
      });
      return {
        ...prev,
        mappingRules: nextRules,
      };
    });
    if (!result.success) {
      setCycleAlert(result.error || 'تعذر تنفيذ التعيين الجماعي للحروف');
      return false;
    }
    setCycleAlert(null);
    return true;
  };

  const handleBatchReset = (letters: string[]): boolean => {
    if (letters.length === 0) return false;
    const result = updateActiveProfileRules((prev) => {
      const nextRules = { ...prev.mappingRules };
      letters.forEach((letter) => {
        const defaultItem = ALL_LETTERS_ASSIGNMENT_LIST.find(
          (i) => i.code === letter
        );
        if (defaultItem) {
          nextRules[letter] = {
            sourceGrapheme: letter,
            sourceName: defaultItem.name,
            action: 'map_single',
            targetCategoryId: defaultItem.defaultCat,
            description: 'استعادة الفئة الأصلية',
          };
        }
      });
      return {
        ...prev,
        mappingRules: nextRules,
      };
    });
    if (!result.success) {
      setCycleAlert(result.error || 'تعذر استعادة القيم الأصلية للحروف المحددة');
      return false;
    }
    setCycleAlert(null);
    return true;
  };

  const handleAddCategory = () => {
    setNewCatError('');
    const id = newCatId.trim().toLowerCase();
    const label = newCatLabel.trim();
    const symbol = newCatSymbol.trim();

    if (!id || !label || !symbol) {
      setNewCatError('جميع الحقول مطلوبة');
      return;
    }

    if (activeProfile.categories.some((c) => c.id === id)) {
      setNewCatError('معرّف الفئة موجود بالفعل');
      return;
    }

    const newCat: StatisticalCategory = {
      id,
      label,
      symbol,
      orderIndex: activeProfile.categories.length + 1,
      description: newCatDesc.trim() || undefined,
      isCustom: true,
    };

    const result = updateActiveProfileRules((prev) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
    if (!result.success) {
      setNewCatError(result.error || 'تعذر حفظ الفئة الإحصائية الجديدة');
      return;
    }

    setShowNewCatModal(false);
    setNewCatId('');
    setNewCatLabel('');
    setNewCatSymbol('');
    setNewCatDesc('');
  };

  // Counting Method handlers (preserving exact engine behavior)
  const handleSelectCountingScope = (scope: CountingScopeType) => {
    if (scope === 'alphabet_28') {
      skipNextScopeSyncRef.current = true;
      resetToBaseline();
      setCountingScope('alphabet_28');
      return;
    }
    if (scope === 'phonetic_categories') {
      skipNextScopeSyncRef.current = true;
      setActiveProfileId('preset_dotless_categories');
      setCountingScope('phonetic_categories');
      return;
    }
    if (scope === 'hamza_alif') {
      setCountingScope('hamza_alif');
      return;
    }
    if (scope === 'laam_alif') {
      skipNextScopeSyncRef.current = true;
      setCountingScope('laam_alif');
      if (!isLaamAlifEnabled) {
        handleToggleLaamAlif();
      }
      return;
    }
    setCountingScope('custom_standards');
  };

  const openResearcherView = (section: ResearcherSectionId = 'presets') => {
    setResearcherInitialSection(section);
    setLabView('researcher');
  };

  // Results: filtered & sorted categories
  const resultsLetterEntries = useMemo(() => {
    const list = Object.entries(effectiveResult.letterStats.globalStats).map(
      ([sym, statValue]) => {
        const stat = statValue as any;
        const cat = availableCategories.find(
          (c) => c.symbol === sym || c.id === sym
        );
        return {
          symbol: sym,
          name: stat?.name || cat?.label || sym,
          orderIndex: cat?.orderIndex ?? 999,
          count: Number(stat?.totalOccurrences || 0),
          percentage: stat?.percentage as number | undefined,
          maxSurah: stat?.maxSurah,
          minSurah: stat?.minSurah,
          surahsWithZeroCount: stat?.surahsWithZeroCount,
        };
      }
    );

    const filtered = resultsSearchQuery.trim()
      ? (() => {
          const parsed = parseSearchQuery(resultsSearchQuery);
          if (parsed.kind === 'invalid') return [];
          const engine = getSharedSearchEngine();
          return list.filter(
            (i) =>
              engine.isTextMatch(i.symbol, resultsSearchQuery, {
                mode: 'orthographic',
              }) ||
              engine.isTextMatch(i.name, resultsSearchQuery, {
                mode: 'orthographic',
              }) ||
              parsed.terms.some(
                (term) =>
                  i.symbol.includes(term) ||
                  i.name.toLowerCase().includes(term.toLowerCase())
              )
          );
        })()
      : list;

    return [...filtered].sort((a, b) => {
      if (categorySortMode === 'count_asc') return a.count - b.count;
      if (categorySortMode === 'alphabetical') {
        return a.orderIndex - b.orderIndex;
      }
      return b.count - a.count;
    });
  }, [
    effectiveResult.letterStats.globalStats,
    availableCategories,
    resultsSearchQuery,
    categorySortMode,
  ]);

  // Results: filtered & sorted surahs
  const filteredSortedSurahs = useMemo(() => {
    const query = resultsSearchQuery.trim();
    const engine = query ? getSharedSearchEngine() : null;
    const parsedQuery = query ? parseSearchQuery(query) : null;

    if (parsedQuery && parsedQuery.kind === 'invalid') return [];

    const enriched = effectiveResult.surahs
      .filter((s) => {
        if (surahOriginFilter === 'meccan' && !s.isMeccan) return false;
        if (surahOriginFilter === 'medinan' && s.isMeccan) return false;
        if (!query || !engine) return true;
        const cleanName = getCleanSurahName(s.name);
        return (
          String(s.number) === query ||
          engine.isTextMatch(cleanName, query, { mode: 'orthographic' }) ||
          engine.isTextMatch(s.name, query, { mode: 'orthographic' }) ||
          cleanName.includes(query)
        );
      })
      .map((surah) => {
        const totalUnits = Object.values(surah.letters.plainCounts).reduce(
          (a: number, b: any) => a + Number(b || 0),
          0
        );
        return { surah, totalUnits };
      });

    return [...enriched].sort((a, b) => {
      if (surahSortMode === 'units_desc') return b.totalUnits - a.totalUnits;
      if (surahSortMode === 'units_asc') return a.totalUnits - b.totalUnits;
      return a.surah.number - b.surah.number;
    });
  }, [
    effectiveResult.surahs,
    resultsSearchQuery,
    surahOriginFilter,
    surahSortMode,
  ]);

  const maxCategoryCount = useMemo(() => {
    return resultsLetterEntries.reduce(
      (max, item) => (item.count > max ? item.count : max),
      0
    );
  }, [resultsLetterEntries]);

  const activeSurahObj = useMemo(() => {
    if (selectedSurahDetail === null) return null;
    return (
      effectiveResult.surahs.find((s) => s.number === selectedSurahDetail) ||
      null
    );
  }, [effectiveResult.surahs, selectedSurahDetail]);

  const baselineSurahObj = useMemo(() => {
    if (selectedSurahDetail === null) return null;
    return baseSurahs.find((s) => s.number === selectedSurahDetail) || null;
  }, [baseSurahs, selectedSurahDetail]);

  const invalidResultsSearch = useMemo(() => {
    if (!resultsSearchQuery.trim()) return null;
    const p = parseSearchQuery(resultsSearchQuery);
    return p.kind === 'invalid' ? p.error : null;
  }, [resultsSearchQuery]);

  const diffUnits = previewResult.totalUnits - baselineResult.totalUnits;

  return (
    <>
      {labView === 'researcher' ? (
        <ResearcherSettingsView
          onBackToWorkflow={() => setLabView('workflow')}
          onOpenNewCategoryModal={() => setShowNewCatModal(true)}
          initialSection={researcherInitialSection}
          globalStats={effectiveResult.letterStats.globalStats}
        />
      ) : (
        <div
          className="space-y-5 max-w-5xl mx-auto text-right font-sans-arabic"
          dir="rtl"
        >
          {/* ================================================================= */}
          {/* 1. ACTIVE STANDARD SUMMARY (أ. المعيار المستخدم حالياً)          */}
          {/* ================================================================= */}
          <ResearchCard withCorners padding="md" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h1 className="text-lg sm:text-xl font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    مختبر المعايير الإحصائية
                  </h1>
                  <span className="text-[#B8935F]" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      isBaselineActive
                        ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                        : 'text-[#8C6B37] dark:text-[#C5A16A]'
                    }`}
                  >
                    {getProfileOriginLabel(activeProfile, isBaselineActive)}
                  </span>
                </div>

                <div className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {activeProfile.name}
                </div>

                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed max-w-2xl">
                  {getSimpleProfileSummary(activeProfile)}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {!isBaselineActive && (
                  <ResearchButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={resetToBaseline}
                    icon={<RotateCcw className="w-3.5 h-3.5" />}
                  >
                    استعادة الكانوني
                  </ResearchButton>
                )}

                <ResearchButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => openResearcherView('presets')}
                  icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                >
                  <span>الضبط المعياري للباحثين</span>
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                </ResearchButton>
              </div>
            </div>

            {/* Clean Unboxed Status Strip */}
            <div className="pt-2.5 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#53605E] dark:text-[#B7C1BC]">
              <span>
                الفئات النشطة:{' '}
                <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {terminalCategoriesCount}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                إجمالي الوحدات في المصحف:{' '}
                <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                  {formatStatValue(totalQuranUnits)}
                </strong>
              </span>
              {modifiedLettersCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    حروف معدّلة:{' '}
                    <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      {modifiedLettersCount}
                    </strong>
                  </span>
                </>
              )}
              {isLaamAlifEnabled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-medium">
                    اللام ألف مستقلة
                  </span>
                </>
              )}
            </div>
          </ResearchCard>

          {/* Error Alert Banner */}
          {cycleAlert && (
            <div
              role="alert"
              className="p-3 rounded-[8px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/30 dark:border-[#C48475]/35 text-[#824436] dark:text-[#C48475] flex items-center justify-between gap-2 text-xs font-bold"
            >
              <span>{cycleAlert}</span>
              <button
                type="button"
                onClick={() => setCycleAlert(null)}
                className="text-xs px-2.5 py-1 rounded-[6px] border border-[#824436]/30 dark:border-[#C48475]/35 hover:bg-[#824436]/15 cursor-pointer shrink-0"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* ================================================================= */}
          {/* 2. COUNTING METHOD SELECTOR (ب. اختيار طريقة العدّ)              */}
          {/* ================================================================= */}
          <ResearchCard padding="md" className="space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                اختر طريقة العدّ
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                حدّد القاعدة التي تُحصى بها الحروف، وتنعكس النتائج فوراً في المعاينة والجدول أدناه.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {COUNTING_METHODS.map((method) => {
                const isSelected = countingScope === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => handleSelectCountingScope(method.id)}
                    aria-pressed={isSelected}
                    className={`p-3 rounded-[6px] border text-right transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/75 dark:bg-[#183130]'
                        : isDark
                          ? 'border-[#23302D] bg-[#142825]/60 hover:border-[#33433F]'
                          : 'border-[#E8E2D6] bg-[#FAF8F2] hover:bg-[#F1ECE0]/70 hover:border-[#DED8C9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                        {method.sampleGlyph}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                        {method.title}
                      </div>
                      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-snug">
                        {method.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Contextual Clarification & Quick Sub-Actions for the Selected Method */}
            {countingScope === 'phonetic_categories' && (
              <div className="pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <p className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                    التغيير المطبق:
                  </strong>{' '}
                  تُدمج الحروف المتشابهة في الرسم العتيق: (ب ت ث ← ٮ)، (ف ق ← ڡ)، (ج خ ← ح)، (د ذ ← د)، (ر ز ← ر)، (س ش ← س)، (ص ض ← ص)، (ط ظ ← ط)، (ع غ ← ع)، (ة ← هـ)، مع إبقاء النون وتفعيل «لا».
                </p>
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleSelectCountingScope('alphabet_28')}
                  className="shrink-0 self-start sm:self-center"
                >
                  العودة للحروف الـ28
                </ResearchButton>
              </div>
            )}

            {countingScope === 'hamza_alif' && (
              <div className="pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    اختر طريقة معاملة الهمزات والألفات:
                  </span>
                  <button
                    type="button"
                    onClick={() => openResearcherView('hamza_table')}
                    className="text-xs font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                  >
                    ضبط كل صورة همزة على حدة (10 صور) ←
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {HAMZA_PRESET_CHOICES.map((choice) => {
                    const isActiveChoice = activeProfile.id === choice.id;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => setActiveProfileId(choice.id)}
                        className={`p-2.5 rounded-[6px] border text-right cursor-pointer transition-colors ${
                          isActiveChoice
                            ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130]'
                            : isDark
                              ? 'border-[#23302D] bg-[#142825]/60 hover:border-[#33433F]'
                              : 'border-[#E8E2D6] bg-[#FAF8F2] hover:bg-[#F1ECE0]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {choice.title}
                          </span>
                          {isActiveChoice && (
                            <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-1 leading-snug">
                          {choice.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {countingScope === 'laam_alif' && (
              <div className="pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="text-[#53605E] dark:text-[#B7C1BC]">
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                    وحدة اللام ألف (لا):
                  </strong>{' '}
                  {isLaamAlifEnabled
                    ? (() => {
                        const cnt =
                          effectiveResult.letterStats.globalStats['لا']
                            ?.totalOccurrences ?? 0;
                        return cnt > 0
                          ? `مفعّلة الآن (${formatStatValue(cnt)} وحدة في المصحف تُخصم من اللام والألف لمنع العدّ المزدوج).`
                          : 'مفعّلة الآن (تُخصم من اللام والألف لمنع العدّ المزدوج).';
                      })()
                    : 'معطّلة الآن (تُحسب اللام والألف منفصلتين).'}
                </div>
                <ResearchButton
                  type="button"
                  variant={isLaamAlifEnabled ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={handleToggleLaamAlif}
                  className="shrink-0 self-start sm:self-center"
                >
                  {isLaamAlifEnabled ? 'تعطيل اللام ألف' : 'تفعيل اللام ألف'}
                </ResearchButton>
              </div>
            )}

            {countingScope === 'custom_standards' && (
              <div className="pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-1">
                  {customProfiles.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">
                        معاييرك المحفوظة:
                      </span>
                      {customProfiles.map((cp) => (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => setActiveProfileId(cp.id)}
                          className={`px-2.5 py-1 rounded-[5px] border text-xs cursor-pointer transition-colors ${
                            cp.id === activeProfile.id
                              ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                              : isDark
                                ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                                : 'border-[#DED8C9] bg-[#FAF8F2] text-[#0F1419] hover:bg-[#F1ECE0]'
                          }`}
                        >
                          {cp.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">
                      يمكنك تعديل أي حرف أو قاعدة من «خيارات إضافية» أدناه، أو إنشاء معيار مخصص من الإعدادات المتقدمة.
                    </span>
                  )}
                </div>

                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => openResearcherView('presets')}
                  className="shrink-0 self-start sm:self-center"
                >
                  إدارة وإنشاء المعايير ←
                </ResearchButton>
              </div>
            )}
          </ResearchCard>

          {/* ================================================================= */}
          {/* 3. COLLAPSIBLE ADDITIONAL OPTIONS (ج. الخيارات الإضافية)        */}
          {/* ================================================================= */}
          <ResearchCard padding="sm" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAdditionalOptions((v) => !v)}
                aria-expanded={showAdditionalOptions}
                className="flex items-center gap-2 text-right cursor-pointer py-1 px-1 rounded-[6px] hover:bg-[#F1ECE0]/60 dark:hover:bg-[#142825]/60 transition-colors"
              >
                {showAdditionalOptions ? (
                  <ChevronUp className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                )}
                <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  خيارات إضافية للتخصيص
                </span>
                <span className="text-xs text-[#7B8885] dark:text-[#7D8C87]">
                  · تعديل إسناد الحروف وتجزئة الكلمات
                  {modifiedLettersCount > 0
                    ? ` (${modifiedLettersCount} تعديل نشط)`
                    : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => openResearcherView('letters')}
                className="text-xs font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer self-end sm:self-center px-1"
              >
                فتح كل الإعدادات المتقدمة ←
              </button>
            </div>

            {showAdditionalOptions && (
              <div className="pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-5">
                {/* Quick Word Tokenization & Common Sub-rules */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <span className="block font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      تجزئة الكلمات (فصل الحروف المتصلة):
                    </span>
                    <SegmentedControl
                      size="sm"
                      fullWidth
                      value={activeProfile.wordRules.tokenizationStrategy}
                      onChange={handleUpdateWordTokenization}
                      options={[
                        { value: 'whitespace', label: 'المسافات' },
                        { value: 'waw_conjunction', label: 'فصل الواو' },
                        {
                          value: 'morphological_clitics',
                          label: 'فصل اللواصق',
                        },
                      ]}
                    />
                    <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                      {activeProfile.wordRules.tokenizationStrategy ===
                      'whitespace'
                        ? '«وَبِالْحَقِّ» تُحسب كلمة واحدة.'
                        : activeProfile.wordRules.tokenizationStrategy ===
                            'waw_conjunction'
                          ? '«وَبِالْحَقِّ» ← «وَ» + «بِالْحَقِّ» (وحدتان).'
                          : '«وَبِالْحَقِّ» ← «وَ» + «بِ» + «الْحَقِّ» (3 وحدات).'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      قواعد سريعة للرسم العثماني:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleLaamAlif}
                        aria-pressed={isLaamAlifEnabled}
                        className={`px-2.5 py-1.5 rounded-[6px] border text-xs cursor-pointer transition-colors ${
                          isLaamAlifEnabled
                            ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                            : isDark
                              ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                              : 'border-[#DED8C9] bg-[#FAF8F2] text-[#53605E] hover:bg-[#F1ECE0]'
                        }`}
                      >
                        {isLaamAlifEnabled
                          ? 'اللام ألف (لا): مستقلة'
                          : 'اللام ألف (لا): مدمجة'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openResearcherView('subletters')}
                        className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#F1ECE0] dark:hover:bg-[#142825] cursor-pointer"
                      >
                        التاء المربوطة والخنجرية ←
                      </button>
                    </div>
                  </div>
                </div>

                {/* Letter Assignment Editor */}
                <div className="pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      تخصيص إسناد الحروف إلى الفئات:
                    </span>
                    <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                      اختر الفئة أمام أي حرف، أو حدد عدة حروف لتعديلها معاً.
                    </span>
                  </div>

                  <LetterAssignmentEditor
                    compact
                    activeProfile={activeProfile}
                    availableCategories={availableCategories}
                    globalStats={effectiveResult.letterStats.globalStats}
                    onUpdateRule={handleUpdateRule}
                    onBatchAssign={handleBatchAssign}
                    onBatchReset={handleBatchReset}
                  />
                </div>
              </div>
            )}
          </ResearchCard>

          {/* ================================================================= */}
          {/* 4. LIVE INSTANT PREVIEW (د. المعاينة الفورية)                   */}
          {/* ================================================================= */}
          <ResearchCard padding="md" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  المعاينة الفورية على نص
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  جرّب نصاً جاهزاً أو اكتب نصك لترى أثر المعيار مقارنةً بالمعيار الكانوني.
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {SAMPLE_QURANIC_WORDS.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPreviewInputText(sample.text)}
                    className={`px-2.5 py-1 rounded-[5px] text-[11px] border cursor-pointer transition-colors ${
                      previewInputText === sample.text
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                        : isDark
                          ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                          : 'border-[#DED8C9] bg-[#FAF8F2] text-[#53605E] hover:bg-[#F1ECE0]'
                    }`}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={previewInputText}
              onChange={(e) => setPreviewInputText(e.target.value)}
              placeholder="اكتب أو الصق نصاً هنا لتجربة العدّ..."
              aria-label="نص المعاينة الفورية"
              className={`w-full px-3 py-2 rounded-[6px] border text-sm font-sans-arabic ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                <div>
                  <span className="text-[#7B8885] dark:text-[#7D8C87] block text-[11px]">
                    حسب المعيار النشط
                  </span>
                  <strong className="text-lg font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                    {previewResult.totalUnits}{' '}
                    <span className="text-xs font-sans-arabic font-normal">
                      وحدة
                    </span>
                  </strong>
                </div>

                <div>
                  <span className="text-[#7B8885] dark:text-[#7D8C87] block text-[11px]">
                    حسب المعيار الكانوني
                  </span>
                  <strong className="text-lg font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {baselineResult.totalUnits}{' '}
                    <span className="text-xs font-sans-arabic font-normal">
                      وحدة
                    </span>
                  </strong>
                </div>

                <div>
                  <span className="text-[#7B8885] dark:text-[#7D8C87] block text-[11px]">
                    الفارق
                  </span>
                  <strong
                    className={`text-lg font-mono tabular-nums ${
                      diffUnits === 0
                        ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                        : 'text-[#8C6B37] dark:text-[#C5A16A]'
                    }`}
                  >
                    {diffUnits === 0
                      ? '0 (تطابق)'
                      : `${diffUnits > 0 ? '+' : ''}${diffUnits}`}
                  </strong>
                </div>
              </div>

              {previewCategoryBreakdown.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPreviewBreakdown((v) => !v)}
                  className="text-xs text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                >
                  {showPreviewBreakdown
                    ? 'إخفاء تفصيل الحروف'
                    : 'عرض تفصيل الحروف في هذا النص'}
                </button>
              )}
            </div>

            {showPreviewBreakdown && previewCategoryBreakdown.length > 0 && (
              <div className="pt-2.5 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {previewCategoryBreakdown.map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1 text-[#0F1419] dark:text-[#F4F0E7]"
                  >
                    <span className="font-heading font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                      {item.symbol}
                    </span>
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">
                      ({item.label}):
                    </span>
                    <strong className="font-mono tabular-nums">
                      {item.count}
                    </strong>
                  </span>
                ))}
              </div>
            )}

            {isAnalyticalSplitActive(activeProfile) &&
              previewInputText.trim().length > 0 &&
              (() => {
                const previewWordUnits = tokenizeStatisticalUnits(
                  previewInputText,
                  activeProfile
                );
                const baseWordCount =
                  tokenizeOriginalQuranWords(previewInputText).length;
                return (
                  <div className="pt-2.5 border-t border-dashed border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        {getWordTokenizationLabel(
                          activeProfile.wordRules.tokenizationStrategy
                        )}
                        :
                      </span>
                      <span className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                        {previewWordUnits.join(' + ')}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                      الكلمات المحسوبة:{' '}
                      <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                        {previewWordUnits.length}
                      </strong>{' '}
                      (بدلاً من {baseWordCount})
                    </span>
                  </div>
                );
              })()}
          </ResearchCard>

          {/* ================================================================= */}
          {/* 5. RESULTS (هـ. النتائج في القرآن الكريم)                        */}
          {/* ================================================================= */}
          <ResearchCard padding="md" className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  النتائج في القرآن الكريم
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5 font-mono tabular-nums">
                  {resultsViewMode === 'surahs'
                    ? `${filteredSortedSurahs.length} سورة`
                    : `${resultsLetterEntries.length} فئة · ${formatStatValue(
                        totalQuranUnits
                      )} وحدة`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Search / Filter */}
                <div className="relative min-w-[170px] flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-[#7B8885]" />
                  <input
                    type="text"
                    value={resultsSearchQuery}
                    onChange={(e) => setResultsSearchQuery(e.target.value)}
                    placeholder={
                      resultsViewMode === 'surahs'
                        ? 'ابحث عن سورة أو رقمها...'
                        : 'ابحث عن حرف أو فئة...'
                    }
                    aria-label="تصفية النتائج"
                    className={`w-full pr-8 pl-3 py-1.5 rounded-[6px] border text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  />
                </div>

                {/* Sort Selector */}
                {resultsViewMode === 'surahs' ? (
                  <select
                    value={surahSortMode}
                    onChange={(e) =>
                      setSurahSortMode(e.target.value as SurahSortMode)
                    }
                    aria-label="ترتيب السور"
                    className={`py-1.5 px-2.5 rounded-[6px] border text-xs cursor-pointer ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  >
                    <option value="number_asc">ترتيب المصحف (1–114)</option>
                    <option value="units_desc">الأكثر وحدات</option>
                    <option value="units_asc">الأقل وحدات</option>
                  </select>
                ) : (
                  <select
                    value={categorySortMode}
                    onChange={(e) =>
                      setCategorySortMode(e.target.value as CategorySortMode)
                    }
                    aria-label="ترتيب النتائج"
                    className={`py-1.5 px-2.5 rounded-[6px] border text-xs cursor-pointer ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  >
                    <option value="count_desc">الأكثر تكراراً</option>
                    <option value="count_asc">الأقل تكراراً</option>
                    <option value="alphabetical">الترتيب المعجمي</option>
                  </select>
                )}

                {/* Meccan / Medinan filter in Surahs view */}
                {resultsViewMode === 'surahs' && (
                  <select
                    value={surahOriginFilter}
                    onChange={(e) =>
                      setSurahOriginFilter(e.target.value as SurahOriginFilter)
                    }
                    aria-label="تصفية حسب المكي والمدني"
                    className={`py-1.5 px-2.5 rounded-[6px] border text-xs cursor-pointer ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  >
                    <option value="all">كل السور</option>
                    <option value="meccan">السور المكية</option>
                    <option value="medinan">السور المدنية</option>
                  </select>
                )}

                {/* View Mode Switcher */}
                <SegmentedControl
                  size="sm"
                  value={resultsViewMode}
                  onChange={setResultsViewMode}
                  options={[
                    { value: 'grid', label: 'بطاقات' },
                    { value: 'table', label: 'جدول' },
                    { value: 'surahs', label: 'السور (114)' },
                  ]}
                />
              </div>
            </div>

            {invalidResultsSearch && (
              <p className="text-xs text-[#8C6B37] dark:text-[#C5A16A]">
                {invalidResultsSearch}
              </p>
            )}

            {/* VIEW 1: Cards */}
            {resultsViewMode === 'grid' &&
              (resultsLetterEntries.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px]">
                  لا توجد فئات مطابقة لبحثك.
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
                  {resultsLetterEntries.map((item, idx) => {
                    const pctValue =
                      item.percentage !== undefined
                        ? item.percentage
                        : totalQuranUnits > 0
                          ? (item.count / totalQuranUnits) * 100
                          : 0;
                    const barWidth =
                      maxCategoryCount > 0
                        ? Math.max(4, Math.round((item.count / maxCategoryCount) * 100))
                        : 0;

                    return (
                      <div
                        key={item.symbol}
                        className={`p-3 rounded-[6px] border flex flex-col justify-between gap-2 ${
                          isDark
                            ? 'bg-[#142825]/60 border-[#23302D]'
                            : 'bg-[#FAF8F2] border-[#E8E2D6]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                              #{idx + 1}
                            </span>
                            <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                              {item.name}
                            </h3>
                          </div>
                          <span className="text-2xl font-bold font-heading leading-none text-[#1A5C5C] dark:text-[#C5A16A]">
                            {item.symbol}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <strong className="font-mono tabular-nums text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                              {formatStatValue(item.count)}
                            </strong>
                            <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                              {pctValue.toFixed(2)}%
                            </span>
                          </div>

                          <div className="h-1 w-full rounded-full bg-[#E8E2D6] dark:bg-[#23302D] overflow-hidden">
                            <div
                              className="h-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>

                          {item.maxSurah && (
                            <div
                              className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] truncate"
                              title={`أعلى سورة: ${getCleanSurahName(
                                item.maxSurah.name
                              )}`}
                            >
                              الأكثر في: {formatSurahName(item.maxSurah.name)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}

            {/* VIEW 2: Table */}
            {resultsViewMode === 'table' && (
              <div className="overflow-x-auto rounded-[8px] border border-[#E8E2D6] dark:border-[#23302D]">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#F1ECE0] dark:bg-[#121C1B] border-b border-[#E8E2D6] dark:border-[#23302D] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    <tr>
                      <th className="py-2.5 px-3">الترتيب</th>
                      <th className="py-2.5 px-3">الرمز</th>
                      <th className="py-2.5 px-3">الفئة</th>
                      <th className="py-2.5 px-3">التكرار</th>
                      <th className="py-2.5 px-3">النسبة</th>
                      <th className="py-2.5 px-3">أعلى سورة</th>
                      <th className="py-2.5 px-3">أدنى سورة</th>
                      <th className="py-2.5 px-3">سور بلا تكرار</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                    {resultsLetterEntries.map((item, idx) => (
                      <tr
                        key={item.symbol}
                        className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10 transition-colors"
                      >
                        <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-bold text-lg font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                          {item.symbol}
                        </td>
                        <td className="py-2 px-3 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {item.name}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {formatStatValue(item.count)}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                          {item.percentage !== undefined
                            ? `${item.percentage.toFixed(2)}%`
                            : totalQuranUnits > 0
                              ? `${((item.count / totalQuranUnits) * 100).toFixed(
                                  2
                                )}%`
                              : '0.00%'}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                          {item.maxSurah
                            ? `${formatSurahName(item.maxSurah.name)} (${formatStatValue(
                                item.maxSurah.count
                              )})`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                          {item.minSurah
                            ? `${formatSurahName(item.minSurah.name)} (${formatStatValue(
                                item.minSurah.count
                              )})`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                          {item.surahsWithZeroCount ?? 0} سورة
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* VIEW 3: 114 Surahs Breakdown */}
            {resultsViewMode === 'surahs' && (
              <>
                <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  اختر أي سورة لعرض تفصيل جميع الحروف والفئات فيها مقارنةً بالمعيار الأصلي.
                </p>

                {filteredSortedSurahs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px]">
                    لا توجد سور مطابقة لمعايير البحث الحالية.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                    {filteredSortedSurahs.map(({ surah, totalUnits }) => {
                      const topLetterPairs = Object.entries(
                        surah.letters.plainCounts
                      )
                        .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
                        .slice(0, 3);

                      return (
                        <button
                          key={surah.number}
                          type="button"
                          onClick={() => setSelectedSurahDetail(surah.number)}
                          className={`p-3 rounded-[6px] border text-right cursor-pointer transition-colors ${
                            selectedSurahDetail === surah.number
                              ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130]'
                              : isDark
                                ? 'bg-[#142825]/60 border-[#23302D] hover:border-[#2B7470]'
                                : 'bg-[#FAF8F2] border-[#E8E2D6] hover:bg-[#F1ECE0] hover:border-[#DED8C9]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono tabular-nums text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                                {surah.number}.
                              </span>
                              <span className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] truncate">
                                {formatSurahName(surah.name)}
                              </span>
                            </div>
                            <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] shrink-0">
                              {surah.isMeccan ? 'مكية' : 'مدنية'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#E8E2D6] dark:border-[#23302D]">
                            <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                              {formatStatValue(totalUnits)}{' '}
                              <span className="text-[10px] font-sans-arabic font-normal text-[#7B8885]">
                                وحدة
                              </span>
                            </strong>
                            <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10px] text-[#53605E] dark:text-[#B7C1BC]">
                              {topLetterPairs.map(([letSym, cnt]) => (
                                <span key={letSym}>
                                  {letSym}:{cnt}
                                </span>
                              ))}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </ResearchCard>
        </div>
      )}

      {/* =================================================================== */}
      {/* SURAH DETAIL MODAL                                                  */}
      {/* =================================================================== */}
      <SurahDetailModal
        surah={activeSurahObj}
        baselineSurah={baselineSurahObj}
        availableCategories={availableCategories}
        activeStandardName={activeProfile.name}
        isBaselineActive={isBaselineActive}
        onClose={() => setSelectedSurahDetail(null)}
      />

      {/* =================================================================== */}
      {/* ADD CATEGORY MODAL (Shared across Level 1 & Level 2)                */}
      {/* =================================================================== */}
      <Modal
        isOpen={showNewCatModal}
        onClose={() => setShowNewCatModal(false)}
        maxWidth="md"
        ariaLabel="إضافة فئة إحصائية جديدة"
      >
        <div className="px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-base font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            إضافة فئة إحصائية جديدة
          </h3>
          <button
            type="button"
            onClick={() => setShowNewCatModal(false)}
            aria-label="إغلاق"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto text-right">
          {newCatError && (
            <div
              role="alert"
              className="mb-3 p-2 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/25 dark:border-[#C48475]/35 text-xs text-[#824436] dark:text-[#C48475]"
            >
              {newCatError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block mb-1 font-bold">
                معرّف الفئة (بالإنجليزية دون مسافات):
              </label>
              <input
                type="text"
                value={newCatId}
                onChange={(e) => setNewCatId(e.target.value)}
                placeholder="e.g. hamza_standalone"
                className={`w-full p-2 rounded-[6px] border font-mono text-xs ${
                  isDark
                    ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                }`}
              />
            </div>
            <div>
              <label className="block mb-1 font-bold">المسمى العربي:</label>
              <input
                type="text"
                value={newCatLabel}
                onChange={(e) => setNewCatLabel(e.target.value)}
                placeholder="مثال: همزة مستقلة"
                className={`w-full p-2 rounded-[6px] border text-xs ${
                  isDark
                    ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                }`}
              />
            </div>
            <div>
              <label className="block mb-1 font-bold">الرمز الظاهر:</label>
              <input
                type="text"
                value={newCatSymbol}
                onChange={(e) => setNewCatSymbol(e.target.value)}
                placeholder="مثال: ء"
                className={`w-full p-2 rounded-[6px] border text-xs ${
                  isDark
                    ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                }`}
              />
            </div>
            <div>
              <label className="block mb-1 font-bold">
                وصف مختصر (اختياري):
              </label>
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="سبب إنشاء الفئة..."
                className={`w-full p-2 rounded-[6px] border text-xs ${
                  isDark
                    ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                }`}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0">
          <ResearchButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowNewCatModal(false)}
          >
            إلغاء
          </ResearchButton>
          <ResearchButton
            type="button"
            variant="primary"
            size="sm"
            onClick={handleAddCategory}
          >
            حفظ الفئة
          </ResearchButton>
        </div>
      </Modal>
    </>
  );
};
