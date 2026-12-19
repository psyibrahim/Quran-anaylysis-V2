/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Statistical Standards Laboratory (مختبر المعايير الإحصائية)
 * Minimalist Level 1 & Researcher Level 2 Architecture:
 * - Level 1 (Default): Displays only 2 primary standards (المعيار الافتراضي & معيار بدون تنقيط),
 *   compact live preview, and a single Unified Category + Letter Assignment + Quran Frequency table.
 * - Level 2 (Advanced): Full ResearcherSettingsView workspace with all presets, custom profiles,
 *   10-form Hamza table, subletters, word tokenization, categories registry, and JSON import/export.
 * Both levels use StatisticalStandardsContext as the single source of truth.
 */

import React, { useState, useMemo } from 'react';
import {
  SlidersHorizontal,
  RotateCcw,
  Search,
  ArrowLeft,
  X,
  Check,
  Plus,
} from 'lucide-react';
import { Modal } from './overlay/Modal';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import {
  StatisticalCategory,
  StatisticalMappingRule,
} from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  analyzeTextWithStandard,
  getAvailableTargetCategories,
  getBuiltInProfiles,
  getTerminalCategories,
  validateMappingChain,
} from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { parseSearchQuery } from '../search/queryParser';
import { isStandardsTextMatch } from '../utils/standardsSearchEngine';
import {
  formatStatValue,
  formatSurahName,
  getCleanSurahName,
} from '../utils/arabic';
import {
  formatLabQuranDisplayText,
  getDefaultHideTashkeelForStandard,
  isDotlessCategoriesStandardActive,
} from '../utils/dotlessDisplay';
import { ResearchButton } from './ui/ResearchButton';
import { SegmentedControl } from './ui/SegmentedControl';
import {
  ResearcherSettingsView,
  ResearcherSectionId,
} from './standards/ResearcherSettingsView';
import {
  UnifiedCategoryTable,
  UnifiedSortMode,
} from './standards/UnifiedCategoryTable';
import { SurahDetailModal } from './standards/SurahDetailModal';
import { StandardsQuranSearchPanel } from './standards/StandardsQuranSearchPanel';
import { DotlessSearchCheckbox } from './search/DotlessSearchCheckbox';
import {
  ALL_LETTERS_ASSIGNMENT_LIST,
  SAMPLE_QURANIC_WORDS,
  getStandardDisplayMeta,
} from './standards/constants';

type LabViewMode = 'workflow' | 'researcher';
type UnifiedViewMode = 'unified' | 'surahs' | 'search';
type SurahSortMode = 'number_asc' | 'units_desc' | 'units_asc';
type SurahOriginFilter = 'all' | 'meccan' | 'medinan';

export const StatisticalStandardsLab: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const {
    activeProfile,
    allProfiles,
    explicitCustomProfiles,
    hasActiveWorkingDraft,
    isBaselineActive,
    isLaamAlifEnabled,
    dotlessSearchPrefs,
    setActiveProfileId,
    setSearchDotsMode,
    setDotlessMatchMode,
    setDaggerAlifMode,
    toggleLaamAlif,
    createCustomProfile,
    updateActiveProfileRules,
    resetWorkingDraft,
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

  // Instant text preview state
  const [previewInputText, setPreviewInputText] = useState<string>(
    'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ'
  );

  // Per-standard hide-diacritics display state (isolated per standard ID; Dotless defaults ON, Default defaults OFF)
  const [hideTashkeelByProfileId, setHideTashkeelByProfileId] = useState<
    Record<string, boolean>
  >({});

  // Unified workspace state
  const [resultsViewMode, setResultsViewMode] =
    useState<UnifiedViewMode>('unified');
  const [resultsSearchQuery, setResultsSearchQuery] = useState('');
  const [categorySortMode, setCategorySortMode] =
    useState<UnifiedSortMode>('count_desc');
  const [filterModifiedOnly, setFilterModifiedOnly] = useState(false);
  const [surahSortMode, setSurahSortMode] =
    useState<SurahSortMode>('number_asc');
  const [surahOriginFilter, setSurahOriginFilter] =
    useState<SurahOriginFilter>('all');
  const [selectedSurahDetail, setSelectedSurahDetail] = useState<number | null>(
    null
  );

  // New Category Modal State (opened from Level 2 ResearcherSettingsView)
  const [showNewCatModal, setShowNewCatModal] = useState(false);
  const [newCatId, setNewCatId] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatSymbol, setNewCatSymbol] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatError, setNewCatError] = useState('');

  // Create Explicit Custom Standard Modal State (accessible from both Level 1 and Level 2)
  const [showCreateCustomModal, setShowCreateCustomModal] = useState(false);
  const [newCustomName, setNewCustomName] = useState('');
  const [newCustomDesc, setNewCustomDesc] = useState('');
  const [newCustomSourceId, setNewCustomSourceId] = useState<string>('__active__');
  const [createCustomError, setCreateCustomError] = useState('');

  const [cycleAlert, setCycleAlert] = useState<string | null>(null);

  // Dynamic Quran statistics under active profile (Single Source of Truth)
  const effectiveResult = useMemo(() => {
    return getEffectiveSurahsAndStats(
      corpus,
      baseSurahs,
      baseLetterStats,
      activeProfile,
      activeMushaf
    );
  }, [corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf]);

  const availableCategories = useMemo(
    () => getAvailableTargetCategories(activeProfile),
    [activeProfile]
  );

  const terminalCategoriesCount = useMemo(
    () => getTerminalCategories(activeProfile).length,
    [activeProfile]
  );

  const baselineTerminalCount = useMemo(
    () => getTerminalCategories(BASELINE_STANDARD_PROFILE).length,
    []
  );

  const dotlessTerminalCount = useMemo(
    () => getTerminalCategories(DOTLESS_CATEGORIES_PROFILE).length,
    []
  );

  const isDefaultSelected = activeProfile.id === BASELINE_STANDARD_PROFILE.id;
  const isDotlessSelected = activeProfile.id === DOTLESS_CATEGORIES_PROFILE.id;

  const builtInOriginForActive = useMemo(() => {
    if (!activeProfile.isBuiltIn) return null;
    return getBuiltInProfiles().find((b) => b.id === activeProfile.id) || null;
  }, [activeProfile.isBuiltIn, activeProfile.id]);

  const modifiedLettersCount = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter((item) => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      const baseCatId = builtInOriginForActive
        ? builtInOriginForActive.mappingRules[item.code]?.targetCategoryId ||
          item.defaultCat
        : item.defaultCat;
      return currentCatId !== baseCatId;
    }).length;
  }, [activeProfile.mappingRules, builtInOriginForActive]);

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

  const diffUnits = previewResult.totalUnits - baselineResult.totalUnits;

  // Rule mutation helpers (exclusively through StatisticalStandardsContext)
  const handleUpdateRule = (
    sourceGrapheme: string,
    updates: Partial<StatisticalMappingRule>
  ) => {
    if (
      updates.targetCategoryId &&
      updates.targetCategoryId !== sourceGrapheme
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

      return {
        ...prev,
        mappingRules: {
          ...prev.mappingRules,
          [sourceGrapheme]: {
            ...existing,
            ...updates,
          },
        },
      };
    });

    if (!result.success) {
      setCycleAlert(result.error || 'تعذر حفظ تعديل الإسناد الإحصائي');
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

  const openCreateCustomModal = (sourceProfileId?: string) => {
    setNewCustomName('');
    setNewCustomDesc('');
    setNewCustomSourceId(sourceProfileId || '__active__');
    setCreateCustomError('');
    setShowCreateCustomModal(true);
  };

  const handleCreateCustomSubmit = () => {
    setCreateCustomError('');
    const result = createCustomProfile({
      name: newCustomName,
      description: newCustomDesc,
      sourceProfileId:
        newCustomSourceId === '__active__' ? undefined : newCustomSourceId,
      sourceProfile:
        newCustomSourceId === '__active__' ? activeProfile : undefined,
      activate: true,
    });

    if (!result.success) {
      setCreateCustomError(
        result.error || 'تعذر حفظ المعيار المخصص الجديد.'
      );
      return;
    }

    setShowCreateCustomModal(false);
    setNewCustomName('');
    setNewCustomDesc('');
    setCreateCustomError('');
    setFilterModifiedOnly(false);
  };

  const openResearcherView = (section: ResearcherSectionId = 'presets') => {
    setResearcherInitialSection(section);
    setLabView('researcher');
  };

  // Surahs view filtering & sorting (only computed/shown when user selects Surahs view)
  const filteredSortedSurahs = useMemo(() => {
    const query = resultsSearchQuery.trim();
    const parsedQuery = query ? parseSearchQuery(resultsSearchQuery) : null;

    if (parsedQuery && parsedQuery.kind === 'invalid') return [];

    const isDotlessActive = isDotlessCategoriesStandardActive(activeProfile);
    const isDotlessSearchChecked = dotlessSearchPrefs.searchDotsMode === 'dotless';
    const surahSearchProfile =
      isDotlessActive && !isDotlessSearchChecked
        ? BASELINE_STANDARD_PROFILE
        : activeProfile;
    const surahDotlessOptions = {
      dotlessMatchMode: isDotlessSearchChecked
        ? isDotlessActive
          ? dotlessSearchPrefs.dotlessMatchMode
          : ('reader_dotless' as const)
        : ('category' as const),
      daggerAlifMode: isDotlessSearchChecked
        ? isDotlessActive
          ? dotlessSearchPrefs.daggerAlifMode
          : ('as_alif' as const)
        : ('ignore' as const),
      standaloneHamzaMode: isDotlessSearchChecked
        ? ('distinct' as const)
        : ('profile' as const),
      forceDotless: isDotlessSearchChecked,
    };

    const enriched = effectiveResult.surahs
      .filter((s) => {
        if (surahOriginFilter === 'meccan' && !s.isMeccan) return false;
        if (surahOriginFilter === 'medinan' && s.isMeccan) return false;
        if (!query) return true;
        const cleanName = getCleanSurahName(s.name);
        return (
          String(s.number) === query ||
          isStandardsTextMatch(cleanName, resultsSearchQuery, surahSearchProfile, surahDotlessOptions) ||
          isStandardsTextMatch(s.name, resultsSearchQuery, surahSearchProfile, surahDotlessOptions)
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
    activeProfile,
    resultsSearchQuery,
    surahOriginFilter,
    surahSortMode,
    dotlessSearchPrefs.searchDotsMode,
    dotlessSearchPrefs.dotlessMatchMode,
    dotlessSearchPrefs.daggerAlifMode,
  ]);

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

  const activeDisplayMeta = useMemo(
    () => getStandardDisplayMeta(activeProfile),
    [activeProfile]
  );

  const activeLabelForDisplay = activeDisplayMeta.displayName;

  const hideTashkeel =
    hideTashkeelByProfileId[activeProfile.id] ??
    getDefaultHideTashkeelForStandard(activeProfile);

  const toggleHideTashkeel = () => {
    setHideTashkeelByProfileId((prev) => {
      const current =
        prev[activeProfile.id] ?? getDefaultHideTashkeelForStandard(activeProfile);
      return {
        ...prev,
        [activeProfile.id]: !current,
      };
    });
  };

  const previewDisplayText = useMemo(
    () => formatLabQuranDisplayText(previewInputText, hideTashkeel),
    [previewInputText, hideTashkeel]
  );

  const laamAlifSampleRaw = 'لَا إِلَٰهَ إِلَّا ٱللَّهُ';
  const laamAlifSampleDisplay = useMemo(
    () => formatLabQuranDisplayText(laamAlifSampleRaw, hideTashkeel),
    [hideTashkeel]
  );

  const handleToggleLaamAlif = () => {
    const res = toggleLaamAlif();
    if (!res.success) {
      setCycleAlert(res.error || 'تعذر تحديث قاعدة اللام ألف');
      return;
    }
    setCycleAlert(null);
  };

  return (
    <>
      {labView === 'researcher' ? (
        <ResearcherSettingsView
          onBackToWorkflow={() => setLabView('workflow')}
          onOpenNewCategoryModal={() => setShowNewCatModal(true)}
          onOpenCreateCustomModal={openCreateCustomModal}
          initialSection={researcherInitialSection}
          globalStats={effectiveResult.letterStats.globalStats}
          hideTashkeel={hideTashkeel}
          onToggleHideTashkeel={toggleHideTashkeel}
          dotlessMatchMode={dotlessSearchPrefs.dotlessMatchMode}
          onDotlessMatchModeChange={setDotlessMatchMode}
        />
      ) : (
        <div
          className="space-y-4 max-w-6xl mx-auto text-right font-sans-arabic min-w-0"
          dir="rtl"
        >
          {/* ================================================================= */}
          {/* 1. COMPACT TOP HEADER BAR                                         */}
          {/* ================================================================= */}
          <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
            <div className="space-y-0.5 min-w-[240px] flex-1">
              <h1 className="font-cat-large-h2-resp font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                مختبر المعايير الإحصائية
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                <span>
                  المعيار النشط:{' '}
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                    {activeLabelForDisplay}
                  </strong>{' '}
                  <span className="text-[#53605E] dark:text-[#8EABA6]">
                    ({activeDisplayMeta.typeLabel})
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {terminalCategoriesCount} فئة
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatStatValue(totalQuranUnits)} وحدة في المصحف
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  اللام ألف:{' '}
                  <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                    {isLaamAlifEnabled ? 'مفعّل' : 'معطّل'}
                  </strong>
                </span>
                {hasActiveWorkingDraft && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#8C6B37] dark:text-[#C5A16A] font-medium">
                      تعديل نشط غير محفوظ كمعيار مستقل
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <ResearchButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => openCreateCustomModal()}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                إنشاء معيار مخصص
              </ResearchButton>

              {isDotlessSelected && hasActiveWorkingDraft && (
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFilterModifiedOnly(false);
                    resetWorkingDraft(DOTLESS_CATEGORIES_PROFILE.id);
                  }}
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  استعادة أصل بدون تنقيط
                </ResearchButton>
              )}

              {!isBaselineActive && (
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFilterModifiedOnly(false);
                    resetToBaseline();
                  }}
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  استعادة الافتراضي
                </ResearchButton>
              )}

              <button
                type="button"
                onClick={() => openResearcherView('presets')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer ${
                  isDark
                    ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825] hover:text-[#F4F0E7]'
                    : 'border-[#DED8C9] bg-[#FBF9F2] text-[#53605E] hover:bg-[#F1ECE0] hover:text-[#0F1419]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                <span>إعدادات الباحثين المتخصصين</span>
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </header>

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
          {/* 2. STANDARDS SELECTOR (Baseline + Dotless + Explicit User Custom) */}
          {/* ================================================================= */}
          <section aria-labelledby="standards-choice-heading" className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2
                  id="standards-choice-heading"
                  className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]"
                >
                  اختر طريقة العدّ الإحصائي
                </h2>
                {explicitCustomProfiles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openResearcherView('presets')}
                    className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                  >
                    إدارة المعايير المخصصة ({explicitCustomProfiles.length})
                  </button>
                )}
              </div>
              <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                يتحدّث الجدول والمعاينة مباشرةً عند الاختيار
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="المعايير الإحصائية الأساسية والمخصصة"
              className="grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              {/* Standard 1: المعيار الافتراضي */}
              <button
                type="button"
                role="radio"
                aria-checked={isDefaultSelected}
                onClick={() => {
                  setFilterModifiedOnly(false);
                  setActiveProfileId(BASELINE_STANDARD_PROFILE.id);
                }}
                className={`p-3.5 rounded-[8px] border text-right transition-colors cursor-pointer flex items-start gap-3 ${
                  isDefaultSelected
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/75 dark:bg-[#183130]'
                    : isDark
                      ? 'border-[#23302D] bg-[#172322] hover:border-[#33433F]'
                      : 'border-[#DED8C9] bg-[#FBF9F2] hover:bg-[#F7F4EA]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    isDefaultSelected
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#1A5C5C] dark:bg-[#C5A16A] text-[#FBF9F2] dark:text-[#101817]'
                      : 'border-[#7B8885] dark:border-[#7D8C87]'
                  }`}
                >
                  {isDefaultSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>

                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      المعيار الافتراضي
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
                      {isDefaultSelected ? 'مختار الآن · ' : ''}
                      {isDefaultSelected && hasActiveWorkingDraft ? 'معدّل · ' : ''}
                      {isDefaultSelected ? terminalCategoriesCount : baselineTerminalCount} فئة
                    </span>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    يعدّ الحروف الهجائية الـ28 كما في الرسم المعتمد، فتُحسب الهمزات مع مقاعدها (الألف والواو والياء) والتاء المربوطة مع التاء، دون الألف الخنجرية.
                  </p>
                  <p className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#79A9A0]">
                    الفرق: يحفظ كل حرف بنقاطه مستقلاً (ب ≠ ت ≠ ث).
                  </p>
                </div>
              </button>

              {/* Standard 2: معيار بدون تنقيط */}
              <button
                type="button"
                role="radio"
                aria-checked={isDotlessSelected}
                onClick={() => {
                  setFilterModifiedOnly(false);
                  setActiveProfileId(DOTLESS_CATEGORIES_PROFILE.id);
                }}
                className={`p-3.5 rounded-[8px] border text-right transition-colors cursor-pointer flex items-start gap-3 ${
                  isDotlessSelected
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/75 dark:bg-[#183130]'
                    : isDark
                      ? 'border-[#23302D] bg-[#172322] hover:border-[#33433F]'
                      : 'border-[#DED8C9] bg-[#FBF9F2] hover:bg-[#F7F4EA]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    isDotlessSelected
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#1A5C5C] dark:bg-[#C5A16A] text-[#FBF9F2] dark:text-[#101817]'
                      : 'border-[#7B8885] dark:border-[#7D8C87]'
                  }`}
                >
                  {isDotlessSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>

                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      معيار بدون تنقيط
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] font-medium">
                      {isDotlessSelected ? 'مختار الآن · ' : ''}
                      {isDotlessSelected && hasActiveWorkingDraft ? 'معدّل · ' : ''}
                      {isDotlessSelected ? terminalCategoriesCount : dotlessTerminalCount} فئة
                    </span>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    يجمع الحروف المتشابهة في رسم المصحف العتيق قبل النقط (ب، ت، ث ← ٮ · ف، ق ← ڡ · ج، خ ← ح) مع إبقاء النون مستقلّة (يفعّل وحدة «لا» افتراضياً).
                  </p>
                  <p className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#79A9A0]">
                    الفرق: يدمج الحروف المتماثلة شكلاً في فئات موحدة بلا نقاط.
                  </p>
                </div>
              </button>

              {/* Standard 3+: Explicit User-Created Custom Profiles Only */}
              {explicitCustomProfiles.map((profile) => {
                const isSelected = activeProfile.id === profile.id;
                const catCount = getTerminalCategories(profile).length;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-custom-standard-card={profile.id}
                    onClick={() => {
                      setFilterModifiedOnly(false);
                      setActiveProfileId(profile.id);
                    }}
                    className={`p-3.5 rounded-[8px] border text-right transition-colors cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/75 dark:bg-[#183130]'
                        : isDark
                          ? 'border-[#23302D] bg-[#172322] hover:border-[#33433F]'
                          : 'border-[#DED8C9] bg-[#FBF9F2] hover:bg-[#F7F4EA]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#1A5C5C] dark:bg-[#C5A16A] text-[#FBF9F2] dark:text-[#101817]'
                          : 'border-[#7B8885] dark:border-[#7D8C87]'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>

                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {profile.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] font-medium shrink-0">
                          {isSelected ? 'مختار الآن · ' : ''}
                          {catCount} فئة
                        </span>
                      </div>
                      <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed line-clamp-2">
                        {profile.description || 'معيار مخصص محفوظ باسم محدد وإعدادات مستقلة.'}
                      </p>
                      <p className="text-[11px] font-medium text-[#8C6B37] dark:text-[#C5A16A]">
                        معيار مخصص · تعديلاتك فيه تحفظ ضمن هويته نفسه
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ================================================================= */}
          {/* 2B. DIRECT LAAM-ALIF (لا) STATISTICAL UNIT CONTROL                */}
          {/* ================================================================= */}
          <section
            aria-labelledby="lab-laam-alif-heading"
            className={`p-3.5 rounded-[8px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isDark
                ? 'bg-[#172322] border-[#23302D]'
                : 'bg-[#FBF9F2] border-[#DED8C9]'
            }`}
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className="text-base font-heading font-bold text-[#1A5C5C] dark:text-[#C5A16A]"
                >
                  لا
                </span>
                <h2
                  id="lab-laam-alif-heading"
                  className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]"
                >
                  احتساب اللام ألف (لا) كوحدة إحصائية مستقلة
                </h2>
                <span
                  className={`text-[11px] font-bold ${
                    isLaamAlifEnabled
                      ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                      : 'text-[#53605E] dark:text-[#B7C1BC]'
                  }`}
                >
                  ({isLaamAlifEnabled ? 'مفعّل' : 'معطّل'})
                </span>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                {isLaamAlifEnabled
                  ? 'مفعّل: تُحسب اللام ألف (ل + ا داخل الكلمة) كوحدة إحصائية مستقلة وتُخصم من تكرار اللام والألف.'
                  : 'معطّل: تُعامل مكونات اللام ألف وفق قواعد العدّ المعتمدة للمعيار النشط دون اعتبارها وحدة مستقلة.'}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isLaamAlifEnabled}
              aria-label="احتساب اللام ألف (لا) كوحدة إحصائية مستقلة"
              onClick={handleToggleLaamAlif}
              className={`shrink-0 self-start sm:self-center inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[38px] rounded-[6px] border text-xs font-bold cursor-pointer transition-colors ${
                isLaamAlifEnabled
                  ? isDark
                    ? 'bg-[#2B7470] border-[#2B7470] text-[#F4F0E7] hover:opacity-95'
                    : 'bg-[#1A5C5C] border-[#1A5C5C] text-[#FBF9F2] hover:opacity-95'
                  : isDark
                    ? 'bg-[#142825] border-[#33433F] text-[#B7C1BC] hover:bg-[#1B3634]'
                    : 'bg-[#FAF8F2] border-[#DED8C9] text-[#53605E] hover:bg-[#F1ECE0]'
              }`}
            >
              <span>{isLaamAlifEnabled ? 'مفعّل (اضغط للتعطيل)' : 'معطّل (اضغط للتفعيل)'}</span>
            </button>
          </section>

          {/* ================================================================= */}
          {/* 3. COMPACT HORIZONTAL PREVIEW BAR & DISPLAY TASHKEEL CONTROL      */}
          {/* ================================================================= */}
          <section
            aria-label="المعاينة الفورية على نص"
            className={`p-3 rounded-[8px] border space-y-2.5 min-w-0 ${
              isDark
                ? 'bg-[#172322] border-[#23302D]'
                : 'bg-[#FBF9F2] border-[#DED8C9]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1 basis-[340px]">
                <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] shrink-0">
                  معاينة سريعة:
                </span>
                <input
                  type="text"
                  value={previewInputText}
                  onChange={(e) => setPreviewInputText(e.target.value)}
                  placeholder="اكتب نصاً لتجربة أثر المعيار..."
                  aria-label="نص المعاينة الفورية"
                  className={`flex-1 min-w-[120px] max-w-full w-full sm:w-auto px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                      : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  {SAMPLE_QURANIC_WORDS.slice(0, 2).map((sample, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPreviewInputText(sample.text)}
                      className={`px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer transition-colors ${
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
                  <button
                    type="button"
                    onClick={() => setPreviewInputText(laamAlifSampleRaw)}
                    className={`px-2 py-1 rounded-[5px] text-xs font-quran leading-normal border cursor-pointer transition-colors ${
                      previewInputText === laamAlifSampleRaw
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                        : isDark
                          ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                          : 'border-[#DED8C9] bg-[#FAF8F2] text-[#53605E] hover:bg-[#F1ECE0]'
                    }`}
                  >
                    {laamAlifSampleDisplay}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs min-w-0 max-w-full">
                <span>
                  النشط:{' '}
                  <strong className="font-mono tabular-nums text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                    {previewResult.totalUnits}
                  </strong>
                </span>
                {isLaamAlifEnabled && (
                  <span>
                    وحدة لا:{' '}
                    <strong className="font-mono tabular-nums text-sm text-[#1A5C5C] dark:text-[#79A9A0]">
                      {previewResult.categoryCounts['laam_alif'] || 0}
                    </strong>
                  </span>
                )}
                <span>
                  الافتراضي:{' '}
                  <strong className="font-mono tabular-nums text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                    {baselineResult.totalUnits}
                  </strong>
                </span>
                <span>
                  الفارق:{' '}
                  <strong
                    className={`font-mono tabular-nums text-sm ${
                      diffUnits === 0
                        ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                        : 'text-[#8C6B37] dark:text-[#C5A16A]'
                    }`}
                  >
                    {diffUnits === 0
                      ? '0 (تطابق)'
                      : `${diffUnits > 0 ? '+' : ''}${diffUnits}`}
                  </strong>
                </span>

                <button
                  type="button"
                  role="switch"
                  aria-checked={hideTashkeel}
                  aria-label="إخفاء التشكيل في نصوص المختبر"
                  onClick={toggleHideTashkeel}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-[11px] font-medium cursor-pointer transition-colors ${
                    hideTashkeel
                      ? isDark
                        ? 'bg-[#2B7470]/30 border-[#2B7470] text-[#79A9A0] font-bold'
                        : 'bg-[#E8F1EF] border-[#1A5C5C]/45 text-[#1A5C5C] font-bold'
                      : isDark
                        ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                        : 'border-[#DED8C9] bg-[#FAF8F2] text-[#53605E] hover:bg-[#F1ECE0]'
                  }`}
                >
                  <span>إخفاء التشكيل: {hideTashkeel ? 'مفعّل' : 'معطّل'}</span>
                </button>
              </div>
            </div>

            {previewInputText.trim().length > 0 && (
              <div
                data-lab-quran-preview
                className={`px-3 py-2 rounded-[6px] border text-base sm:text-lg font-quran leading-relaxed select-text break-words ${
                  isDark
                    ? 'bg-[#121C1B]/80 border-[#23302D] text-[#F4F0E7]'
                    : 'bg-[#FFFFFF] border-[#E8E2D6] text-[#0F1419]'
                }`}
              >
                {previewDisplayText}
              </div>
            )}
          </section>

          {/* ================================================================= */}
          {/* 4. UNIFIED WORKSPACE: LETTER ASSIGNMENT + QURAN RESULTS           */}
          {/* ================================================================= */}
          <section
            aria-labelledby="unified-workspace-heading"
            className="space-y-3 min-w-0"
          >
            {/* Unified Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2
                  id="unified-workspace-heading"
                  className="font-cat-large-body-lg-resp font-bold text-[#0F1419] dark:text-[#F4F0E7]"
                >
                  الفئات الإحصائية وإسناد الحروف في القرآن الكريم
                </h2>
                <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  عدّل إسناد أي حرف مباشرةً من صف فئته لمشاهدة تغيّر التكرار والنسبة فوراً.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {/* Dotless Search Checkbox on the right side of the search box */}
                <DotlessSearchCheckbox
                  testId="lab-dotless-search-checkbox"
                  checked={dotlessSearchPrefs.searchDotsMode === 'dotless'}
                  onChange={(checked) =>
                    setSearchDotsMode(checked ? 'dotless' : 'dotted')
                  }
                />

                {/* Unified Search (Category or Letter or Surah) */}
                <div className="relative min-w-0 w-full sm:w-auto sm:min-w-[185px] flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 absolute right-2.5 top-2 text-[#7B8885]" />
                  <input
                    type="text"
                    value={resultsSearchQuery}
                    onChange={(e) => setResultsSearchQuery(e.target.value)}
                    placeholder={
                      resultsViewMode === 'surahs'
                        ? 'ابحث عن سورة أو رقمها...'
                        : resultsViewMode === 'search'
                          ? 'ابحث في المصحف وفق المعيار النشط...'
                          : 'ابحث عن فئة أو حرف...'
                    }
                    aria-label="تصفية النتائج"
                    className={`w-full min-w-0 pr-8 pl-3 py-1.5 rounded-[6px] border text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  />
                </div>

                {/* Modified-only toggle (shown cleanly when user has edits) */}
                {resultsViewMode === 'unified' &&
                  (modifiedLettersCount > 0 || filterModifiedOnly) && (
                    <button
                      type="button"
                      onClick={() => setFilterModifiedOnly((v) => !v)}
                      aria-pressed={filterModifiedOnly}
                      className={`px-2.5 py-1.5 rounded-[6px] text-xs font-medium border cursor-pointer transition-colors ${
                        filterModifiedOnly
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                          : isDark
                            ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                            : 'border-[#DED8C9] bg-[#FBF9F2] text-[#53605E] hover:bg-[#F1ECE0]'
                      }`}
                    >
                      المعدّلة فقط ({modifiedLettersCount})
                    </button>
                  )}

                {/* Sort Selector */}
                {resultsViewMode === 'surahs' ? (
                  <select
                    value={surahSortMode}
                    onChange={(e) =>
                      setSurahSortMode(e.target.value as SurahSortMode)
                    }
                    aria-label="ترتيب السور"
                    className={`min-w-0 max-w-full py-1.5 px-2.5 rounded-[6px] border text-xs cursor-pointer ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  >
                    <option value="number_asc">ترتيب المصحف (1–114)</option>
                    <option value="units_desc">الأكثر وحدات</option>
                    <option value="units_asc">الأقل وحدات</option>
                  </select>
                ) : resultsViewMode === 'unified' ? (
                  <select
                    value={categorySortMode}
                    onChange={(e) =>
                      setCategorySortMode(e.target.value as UnifiedSortMode)
                    }
                    aria-label="ترتيب النتائج"
                    className={`min-w-0 max-w-full py-1.5 px-2.5 rounded-[6px] border text-xs cursor-pointer ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  >
                    <option value="count_desc">الأكثر تكراراً</option>
                    <option value="count_asc">الأقل تكراراً</option>
                    <option value="alphabetical">الترتيب المعجمي</option>
                  </select>
                ) : null}

                {resultsViewMode === 'surahs' && (
                  <select
                    value={surahOriginFilter}
                    onChange={(e) =>
                      setSurahOriginFilter(e.target.value as SurahOriginFilter)
                    }
                    aria-label="تصفية حسب المكي والمدني"
                    className={`min-w-0 max-w-full py-1.5 px-2.5 rounded-[6px] border text-xs cursor-pointer ${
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

                {/* Unified Table vs Surahs 114 vs Standards Quran Search */}
                <SegmentedControl
                  size="sm"
                  value={resultsViewMode}
                  onChange={setResultsViewMode}
                  options={[
                    { value: 'unified', label: 'الجدول الموحد' },
                    { value: 'surahs', label: 'السور (114)' },
                    { value: 'search', label: 'البحث في المصحف' },
                  ]}
                />
              </div>
            </div>

            {resultsViewMode === 'search' ? (
              <StandardsQuranSearchPanel
                corpus={corpus}
                query={resultsSearchQuery}
                activeProfile={activeProfile}
                activeStandardLabel={activeLabelForDisplay}
                activeMushaf={activeMushaf}
                hideTashkeel={hideTashkeel}
                searchDotsMode={dotlessSearchPrefs.searchDotsMode}
                onSearchDotsModeChange={setSearchDotsMode}
                dotlessMatchMode={dotlessSearchPrefs.dotlessMatchMode}
                onDotlessMatchModeChange={setDotlessMatchMode}
                daggerAlifMode={dotlessSearchPrefs.daggerAlifMode}
                onDaggerAlifModeChange={setDaggerAlifMode}
                hideDotsToggle={true}
              />
            ) : resultsViewMode === 'unified' ? (
              <UnifiedCategoryTable
                activeProfile={activeProfile}
                availableCategories={availableCategories}
                globalStats={effectiveResult.letterStats.globalStats}
                totalQuranUnits={totalQuranUnits}
                searchQuery={resultsSearchQuery}
                sortMode={categorySortMode}
                filterModifiedOnly={filterModifiedOnly}
                onUpdateRule={handleUpdateRule}
                onBatchAssign={handleBatchAssign}
                onBatchReset={handleBatchReset}
              />
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  اختر أي سورة لعرض تفصيل الفئات فيها مقارنةً بالمعيار الافتراضي.
                </p>

                {filteredSortedSurahs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px]">
                    لا توجد سور مطابقة لمعايير البحث الحالية.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                    {filteredSortedSurahs.map(({ surah, totalUnits }) => (
                      <button
                        key={surah.number}
                        type="button"
                        onClick={() => setSelectedSurahDetail(surah.number)}
                        className={`p-3 rounded-[6px] border text-right cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                          selectedSurahDetail === surah.number
                            ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130]'
                            : isDark
                              ? 'bg-[#142825]/60 border-[#23302D] hover:border-[#2B7470]'
                              : 'bg-[#FAF8F2] border-[#E8E2D6] hover:bg-[#F1ECE0] hover:border-[#DED8C9]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono tabular-nums text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                            {surah.number}.
                          </span>
                          <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
                            {formatLabQuranDisplayText(
                              formatSurahName(surah.name),
                              hideTashkeel
                            )}
                          </span>
                        </div>
                        <div className="text-left shrink-0">
                          <strong className="font-mono tabular-nums text-xs text-[#1A5C5C] dark:text-[#C5A16A] block">
                            {formatStatValue(totalUnits)}
                          </strong>
                          <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
                            {surah.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* SURAH DETAIL MODAL                                                  */}
      {/* =================================================================== */}
      <SurahDetailModal
        surah={activeSurahObj}
        baselineSurah={baselineSurahObj}
        availableCategories={availableCategories}
        activeStandardName={activeLabelForDisplay}
        isBaselineActive={isBaselineActive}
        hideTashkeel={hideTashkeel}
        onClose={() => setSelectedSurahDetail(null)}
      />

      {/* =================================================================== */}
      {/* ADD CATEGORY MODAL (Triggered from Level 2 ResearcherSettingsView)  */}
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

      {/* =================================================================== */}
      {/* EXPLICIT CREATE CUSTOM STANDARD MODAL                               */}
      {/* =================================================================== */}
      <Modal
        isOpen={showCreateCustomModal}
        onClose={() => setShowCreateCustomModal(false)}
        maxWidth="md"
        ariaLabel="إنشاء معيار مخصص"
      >
        <div className="px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-base font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            إنشاء معيار مخصص جديد
          </h3>
          <button
            type="button"
            onClick={() => setShowCreateCustomModal(false)}
            aria-label="إغلاق نافذة إنشاء معيار مخصص"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto text-right space-y-3 text-xs">
          <p className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
            سيُحفظ هذا المعيار كنسخة مستقلة بهوية ثابتة، وستبقى تعديلاتك اللاحقة داخله دون إنشاء نسخ مكررة.
          </p>

          {createCustomError && (
            <div
              role="alert"
              className="p-2.5 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/25 dark:border-[#C48475]/35 text-xs font-bold text-[#824436] dark:text-[#C48475]"
            >
              {createCustomError}
            </div>
          )}

          <div>
            <label className="block mb-1 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              اسم المعيار المخصص (مطلوب):
            </label>
            <input
              type="text"
              value={newCustomName}
              onChange={(e) => {
                setNewCustomName(e.target.value);
                setCreateCustomError('');
              }}
              placeholder="مثال: معيار همزة القطع المستقلة"
              aria-label="اسم المعيار المخصص"
              className={`w-full p-2 rounded-[6px] border text-xs ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            />
          </div>

          <div>
            <label className="block mb-1 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              نقطة البداية (الإعدادات المنسوخة عند الإنشاء):
            </label>
            <select
              value={newCustomSourceId}
              onChange={(e) => setNewCustomSourceId(e.target.value)}
              aria-label="مصدر إنشاء المعيار"
              className={`w-full p-2 rounded-[6px] border text-xs cursor-pointer ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            >
              <option value="__active__">
                الإعدادات النشطة حالياً ({activeLabelForDisplay})
              </option>
              {allProfiles
                .filter((p) => p.isBuiltIn || p.creationOrigin === 'user_created' || p.creationOrigin === 'imported_json')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.isBuiltIn ? 'معيار جاهز' : 'معيار مخصص'})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block mb-1 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              وصف مختصر (اختياري):
            </label>
            <input
              type="text"
              value={newCustomDesc}
              onChange={(e) => setNewCustomDesc(e.target.value)}
              placeholder="مثال: فصل التاء المربوطة وإسناد الألف المقصورة للياء"
              aria-label="وصف المعيار المخصص"
              className={`w-full p-2 rounded-[6px] border text-xs ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0">
          <ResearchButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowCreateCustomModal(false)}
          >
            إلغاء
          </ResearchButton>
          <ResearchButton
            type="button"
            variant="primary"
            size="sm"
            onClick={handleCreateCustomSubmit}
          >
            حفظ المعيار المخصص
          </ResearchButton>
        </div>
      </Modal>
    </>
  );
};
