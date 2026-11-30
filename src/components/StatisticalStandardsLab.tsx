/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Statistical Standards Laboratory Component (Surah Fingerprint Lab)
 * مختبر المعايير الإحصائية وبصمة السور
 *
 * Architecture:
 * - View 1 ('workflow'): Compact, cohesive 3-stage statistical workflow
 *   Stage 1: ماذا تريد أن تحصي؟
 *   Stage 2: إعداد الإحصاء واختيار الحروف والفئات
 *   Stage 3: النتائج الإحصائية الدقيقة
 * - View 2 ('researcher'): Dedicated standalone workspace «الضبط المعياري للباحثين»
 * - Both views share the exact single source of truth (`activeProfile` from StatisticalStandardsContext).
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import {
  SlidersHorizontal,
  RotateCcw,
  Sparkles,
  Copy,
  CheckCircle2,
  Search,
  BarChart3,
  CheckSquare,
  Square,
  ArrowLeft,
  X,
} from 'lucide-react';
import { Modal } from './overlay/Modal';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import {
  StatisticalCategory,
  StatisticalMappingRule,
  StatisticalStandardProfile,
} from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  getAvailableTargetCategories,
  getTerminalCategories,
  validateMappingChain,
  resolveTerminalCategory,
  formatMappingChain,
  tokenizeStatisticalUnits,
  tokenizeOriginalQuranWords,
  isAnalyticalSplitActive,
  getWordTokenizationLabel,
} from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { formatStatValue, formatSurahName, getCleanSurahName } from '../utils/arabic';
import { ResearchCard } from './ui/ResearchCard';
import { ResearchButton } from './ui/ResearchButton';
import { SegmentedControl } from './ui/SegmentedControl';
import {
  ResearcherSettingsView,
  ResearcherSectionId,
} from './standards/ResearcherSettingsView';

const SAMPLE_QURANIC_WORDS = [
  { text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', label: 'البسملة كاملة' },
  {
    text: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ',
    label: 'سورة الإخلاص',
  },
  { text: 'مَٰلِكِ يَؤُودُهُ قُرْءَانٌ', label: 'ألف خنجرية وهمزة وواو مهموزة' },
  { text: 'دَاوُۥدَ عَلَيْهِۦ', label: 'واو صغرى وياء صلة' },
];

export type CountingScopeType =
  | 'alphabet_28'
  | 'phonetic_categories'
  | 'hamza_alif'
  | 'laam_alif'
  | 'custom_standards';

type LabViewMode = 'workflow' | 'researcher';
type ActiveStage = 1 | 2 | 3;

const ALL_LETTERS_ASSIGNMENT_LIST = [
  { code: 'ا', name: 'ألف', hex: 'U+0627', defaultCat: 'alif', desc: 'الألف الأصلية المجردة' },
  { code: 'ب', name: 'باء', hex: 'U+0628', defaultCat: 'baa', desc: 'حرف الباء' },
  { code: 'ت', name: 'تاء', hex: 'U+062A', defaultCat: 'taa', desc: 'حرف التاء' },
  { code: 'ث', name: 'ثاء', hex: 'U+062B', defaultCat: 'thaa', desc: 'حرف الثاء' },
  { code: 'ج', name: 'جيم', hex: 'U+062C', defaultCat: 'jeem', desc: 'حرف الجيم' },
  { code: 'ح', name: 'حاء', hex: 'U+062D', defaultCat: 'haa_pure', desc: 'حرف الحاء' },
  { code: 'خ', name: 'خاء', hex: 'U+062E', defaultCat: 'khaa', desc: 'حرف الخاء' },
  { code: 'د', name: 'دال', hex: 'U+062F', defaultCat: 'daal', desc: 'حرف الدال' },
  { code: 'ذ', name: 'ذال', hex: 'U+0630', defaultCat: 'thaal', desc: 'حرف الذال' },
  { code: 'ر', name: 'راء', hex: 'U+0631', defaultCat: 'raa', desc: 'حرف الراء' },
  { code: 'ز', name: 'زاي', hex: 'U+0632', defaultCat: 'zay', desc: 'حرف الزاي' },
  { code: 'س', name: 'سين', hex: 'U+0633', defaultCat: 'seen', desc: 'حرف السين' },
  { code: 'ش', name: 'شين', hex: 'U+0634', defaultCat: 'sheen', desc: 'حرف الشين' },
  { code: 'ص', name: 'صاد', hex: 'U+0635', defaultCat: 'saad', desc: 'حرف الصاد' },
  { code: 'ض', name: 'ضاد', hex: 'U+0636', defaultCat: 'daad', desc: 'حرف الضاد' },
  { code: 'ط', name: 'طاء', hex: 'U+0637', defaultCat: 'taa_heavy', desc: 'حرف الطاء' },
  { code: 'ظ', name: 'ظاء', hex: 'U+0638', defaultCat: 'zaa_heavy', desc: 'حرف الظاء' },
  { code: 'ع', name: 'عين', hex: 'U+0639', defaultCat: 'ayn', desc: 'حرف العين' },
  { code: 'غ', name: 'غين', hex: 'U+063A', defaultCat: 'ghayn', desc: 'حرف الغين' },
  { code: 'ف', name: 'فاء', hex: 'U+0641', defaultCat: 'faa', desc: 'حرف الفاء' },
  { code: 'ق', name: 'قاف', hex: 'U+0642', defaultCat: 'qaaf', desc: 'حرف القاف' },
  { code: 'ك', name: 'كاف', hex: 'U+0643', defaultCat: 'kaaf', desc: 'حرف الكاف' },
  { code: 'ل', name: 'لام', hex: 'U+0644', defaultCat: 'laam', desc: 'حرف اللام' },
  { code: 'م', name: 'ميم', hex: 'U+0645', defaultCat: 'meem', desc: 'حرف الميم' },
  { code: 'ن', name: 'نون', hex: 'U+0646', defaultCat: 'noon', desc: 'حرف النون' },
  { code: 'ه', name: 'هاء', hex: 'U+0647', defaultCat: 'haa', desc: 'حرف الهاء' },
  { code: 'و', name: 'واو', hex: 'U+0648', defaultCat: 'waw', desc: 'حرف الواو' },
  { code: 'ي', name: 'ياء', hex: 'U+064A', defaultCat: 'yaa', desc: 'حرف الياء' },
  { code: '\u0649', name: 'ألف مقصورة', hex: 'U+0649', defaultCat: 'yaa', desc: 'الألف المقصورة الخالية من النقط' },
  { code: '\u0629', name: 'تاء مربوطة', hex: 'U+0629', defaultCat: 'taa', desc: 'التاء المربوطة وصلاً' },
  { code: '\u0626', name: 'ياء مهموزة', hex: 'U+0626', defaultCat: 'yaa', desc: 'الياء المهموزة (تُسند للياء افتراضياً)' },
  { code: '\u0624', name: 'واو مهموزة', hex: 'U+0624', defaultCat: 'waw', desc: 'الواو المهموزة (تُسند للواو افتراضياً)' },
];

function deriveCountingScopeFromProfile(
  profile: StatisticalStandardProfile
): CountingScopeType {
  if (profile.id === 'preset_baseline_28') return 'alphabet_28';
  if (
    profile.id === 'preset_dotless_categories' ||
    profile.name.includes('غير المنقوطة')
  ) {
    return 'phonetic_categories';
  }
  if (
    profile.id === 'preset_independent_hamza_29' ||
    profile.id === 'preset_hamza_by_seat' ||
    profile.id === 'preset_unified_alif_family'
  ) {
    return 'hamza_alif';
  }
  if (profile.id === 'preset_compound_laam_alif') return 'laam_alif';
  return 'custom_standards';
}

const SCOPE_LABELS: Record<CountingScopeType, string> = {
  alphabet_28: 'الحروف الهجائية (28)',
  phonetic_categories: 'الفئات غير المنقوطة',
  hamza_alif: 'الهمزات والألفات',
  laam_alif: 'اللام ألف المركبة',
  custom_standards: 'معيار بحثي مخصص',
};

export const StatisticalStandardsLab: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const {
    activeProfile,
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

  // Top-level view switch: basic 3-stage workflow vs standalone researcher workspace
  const [labView, setLabView] = useState<LabViewMode>('workflow');
  const [researcherInitialSection, setResearcherInitialSection] =
    useState<ResearcherSectionId>('presets');

  // Active stage highlight & refs for smooth direct navigation
  const [activeStage, setActiveStage] = useState<ActiveStage>(1);
  const stage1Ref = useRef<HTMLDivElement>(null);
  const stage2Ref = useRef<HTMLDivElement>(null);
  const stage3Ref = useRef<HTMLDivElement>(null);

  // Stage 1: Counting Scope synced with activeProfile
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

  // Dynamic effective statistics based on current active profile & corpus
  const effectiveResult = useMemo(() => {
    return getEffectiveSurahsAndStats(
      corpus,
      baseSurahs,
      baseLetterStats,
      activeProfile,
      activeMushaf
    );
  }, [corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf]);

  // Stage 2: Letter Selection & Quick Setup Filters
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [letterSearchQuery, setLetterSearchQuery] = useState('');
  const [filterModifiedOnly, setFilterModifiedOnly] = useState(false);
  const [previewInputText, setPreviewInputText] = useState<string>(
    'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ'
  );

  // Stage 3: Results display mode & surah drill-down
  const [resultsViewMode, setResultsViewMode] = useState<'grid' | 'table' | 'surahs'>(
    'grid'
  );
  const [resultsSearchQuery, setResultsSearchQuery] = useState('');
  const [selectedSurahDetail, setSelectedSurahDetail] = useState<number | null>(null);

  // New Category Modal State (used from ResearcherSettingsView)
  const [showNewCatModal, setShowNewCatModal] = useState(false);
  const [newCatId, setNewCatId] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatSymbol, setNewCatSymbol] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatError, setNewCatError] = useState('');

  const [copiedHash, setCopiedHash] = useState(false);
  const [cycleAlert, setCycleAlert] = useState<string | null>(null);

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

  const previewResult = useMemo(
    () => analyzeText(previewInputText),
    [previewInputText, analyzeText]
  );

  const baselineResult = useMemo(
    () => analyzeTextWithStandard(previewInputText, BASELINE_STANDARD_PROFILE),
    [previewInputText]
  );

  const filteredLetters = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter((item) => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      const isModified = currentCatId !== item.defaultCat;

      if (filterModifiedOnly && !isModified) return false;

      if (letterSearchQuery.trim()) {
        const parsed = parseSearchQuery(letterSearchQuery);
        if (parsed.kind === 'invalid') return false;
        const engine = getSharedSearchEngine();
        const matchArabic =
          engine.isTextMatch(item.code, letterSearchQuery, {
            mode: 'orthographic',
          }) ||
          engine.isTextMatch(item.name, letterSearchQuery, {
            mode: 'orthographic',
          });
        if (matchArabic) return true;
        return parsed.terms.some((term) => {
          const t = term.toLowerCase();
          return (
            item.code.includes(term) ||
            item.hex.toLowerCase().includes(t) ||
            currentCatId.toLowerCase().includes(t)
          );
        });
      }
      return true;
    });
  }, [activeProfile.mappingRules, filterModifiedOnly, letterSearchQuery]);

  const totalQuranUnits = useMemo(() => {
    return Object.values(effectiveResult.letterStats.globalStats).reduce(
      (sum, s: any) => sum + (s?.totalOccurrences || 0),
      0
    );
  }, [effectiveResult.letterStats.globalStats]);

  const modifiedLettersCount = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter((item) => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      return currentCatId !== item.defaultCat;
    }).length;
  }, [activeProfile.mappingRules]);

  const handleUpdateRule = (
    sourceGrapheme: string,
    updates: Partial<StatisticalMappingRule>
  ) => {
    if (updates.targetCategoryId && updates.targetCategoryId !== updates.sourceGrapheme) {
      const validation = validateMappingChain(
        sourceGrapheme,
        updates.targetCategoryId,
        activeProfile
      );
      if (!validation.isValid) {
        setCycleAlert(validation.error || 'تم اكتشاف حلقة إسناد دائرية غير صالحة');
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
            (r) => r.id === 'rule_maddah_expansion' || r.type === 'maddah_expansion'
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
                description: 'تفكيك رمز المدة فوق الألف إلى وحدتي ألف متتابعتين [ا, ا]',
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

  // Stage 1 Preset Handlers
  const isAlphabetScopeActive =
    countingScope === 'alphabet_28' ||
    (activeProfile.id === 'preset_baseline_28' && isBaselineActive);
  const isDotlessScopeActive =
    countingScope === 'phonetic_categories' ||
    activeProfile.id === 'preset_dotless_categories' ||
    activeProfile.name.includes('غير المنقوطة');

  const handleSelectAlphabetPreset = () => {
    skipNextScopeSyncRef.current = true;
    resetToBaseline();
    setCountingScope('alphabet_28');
    setActiveStage(1);
  };

  const handleSelectDotlessPreset = () => {
    skipNextScopeSyncRef.current = true;
    setActiveProfileId('preset_dotless_categories');
    setCountingScope('phonetic_categories');
    setActiveStage(2);
  };

  const handleSelectHamzaPreset = () => {
    setCountingScope('hamza_alif');
    setActiveStage(2);
  };

  const handleSelectLaamAlifPreset = () => {
    skipNextScopeSyncRef.current = true;
    setCountingScope('laam_alif');
    if (!isLaamAlifEnabled) {
      handleToggleLaamAlif();
    }
    setActiveStage(2);
  };

  const openResearcherView = (section: ResearcherSectionId = 'presets') => {
    setResearcherInitialSection(section);
    setLabView('researcher');
  };

  const navigateToStage = (stage: ActiveStage) => {
    setActiveStage(stage);
    const targetRef =
      stage === 1 ? stage1Ref : stage === 2 ? stage2Ref : stage3Ref;
    targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  // Batch Operations
  const handleBatchAssign = (targetCatId: string) => {
    if (selectedLetters.length === 0) return;

    for (const letter of selectedLetters) {
      const validation = validateMappingChain(letter, targetCatId, activeProfile);
      if (!validation.isValid) {
        setCycleAlert(validation.error || 'تم اكتشاف حلقة إسناد دائرية غير صالحة');
        return;
      }
    }
    setCycleAlert(null);

    const result = updateActiveProfileRules((prev) => {
      const nextRules = { ...prev.mappingRules };
      selectedLetters.forEach((letter) => {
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
      return;
    }
    setCycleAlert(null);
    setSelectedLetters([]);
  };

  const handleBatchReset = () => {
    if (selectedLetters.length === 0) return;
    const result = updateActiveProfileRules((prev) => {
      const nextRules = { ...prev.mappingRules };
      selectedLetters.forEach((letter) => {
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
      return;
    }
    setCycleAlert(null);
    setSelectedLetters([]);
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

  const handleCopyHash = () => {
    navigator.clipboard.writeText(activeProfile.hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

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
          count: Number(stat?.totalOccurrences || 0),
          percentage: stat?.percentage as number | undefined,
          maxSurah: stat?.maxSurah,
          minSurah: stat?.minSurah,
          surahsWithZeroCount: stat?.surahsWithZeroCount,
        };
      }
    );

    if (resultsSearchQuery.trim()) {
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
    }
    return list.sort((a, b) => b.count - a.count);
  }, [effectiveResult.letterStats.globalStats, availableCategories, resultsSearchQuery]);

  const activeStageSectionClass = (stage: ActiveStage) =>
    activeStage === stage
      ? 'border-[#1A5C5C]/60 dark:border-[#C5A16A]/60 ring-1 ring-[#1A5C5C]/15 dark:ring-[#C5A16A]/20'
      : '';

  return (
    <>
      {labView === 'researcher' ? (
        <ResearcherSettingsView
          onBackToWorkflow={() => setLabView('workflow')}
          onOpenNewCategoryModal={() => setShowNewCatModal(true)}
          initialSection={researcherInitialSection}
        />
      ) : (
        <div
          className="space-y-3 max-w-full text-right font-sans-arabic"
          dir="rtl"
        >
          {/* ================================================================= */}
          {/* 1. COMPACT LAB HEADER & CENTRAL METRICS STRIP                     */}
          {/* ================================================================= */}
          <ResearchCard withCorners padding="sm" className="space-y-2.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="w-7 h-7 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <h1 className="text-lg sm:text-xl font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    مختبر المعايير الإحصائية وبصمة السور
                  </h1>
                  <span
                    className={`text-xs font-medium ${
                      isBaselineActive
                        ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                        : 'text-[#8C6B37] dark:text-[#C5A16A]'
                    }`}
                  >
                    · {isBaselineActive ? 'المعيار الكانوني (28)' : activeProfile.name}
                  </span>
                </div>

                {/* Unboxed quiet metadata line */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  <span>
                    إجمالي الوحدات:{' '}
                    <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {formatStatValue(totalQuranUnits)}
                    </strong>
                  </span>
                  <span className="text-[#B8935F]" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    الفئات النشطة:{' '}
                    <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {terminalCategoriesCount}
                    </strong>
                  </span>
                  <span className="text-[#B8935F]" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    المعدّلة:{' '}
                    <strong
                      className={`font-mono tabular-nums ${
                        modifiedLettersCount > 0
                          ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                          : 'text-[#0F1419] dark:text-[#F4F0E7]'
                      }`}
                    >
                      {modifiedLettersCount}
                    </strong>
                  </span>
                  <span className="text-[#B8935F]" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    اللام ألف:{' '}
                    <strong
                      className={
                        isLaamAlifEnabled
                          ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                          : 'text-[#7B8885] dark:text-[#7D8C87]'
                      }
                    >
                      {isLaamAlifEnabled ? 'مستقلة' : 'مدمجة'}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Action Strip: Guide, Hash, Reset, and Independent Researcher Workspace Entry */}
              <div className="flex items-center gap-2 self-start lg:self-center shrink-0 flex-wrap">
                <ToolGuideButton
                  toolId="statistical-standards"
                  label="دليل الأداة"
                  size="sm"
                  variant="outline"
                  tooltipText="دليل وشرح مختبر المعايير الإحصائية"
                />

                <button
                  type="button"
                  onClick={handleCopyHash}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-mono tabular-nums border cursor-pointer transition-colors ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#C5A16A] hover:bg-[#1F2E2D]'
                      : 'bg-[#EFECE2] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#E8E2D6]'
                  }`}
                  title="نسخ بصمة التكوين الرقمية"
                >
                  {copiedHash ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{activeProfile.hash}</span>
                </button>

                {!isBaselineActive && (
                  <ResearchButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={resetToBaseline}
                    icon={<RotateCcw className="w-3.5 h-3.5" />}
                    title="استعادة المعيار الكانوني الأصلي"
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

            {/* Compact Connected 3-Stage Stepper Bar */}
            <nav
              aria-label="مراحل العمل الإحصائي"
              className={`pt-2 border-t grid grid-cols-3 gap-1.5 ${
                isDark ? 'border-[#33433F]' : 'border-[#DED8C9]'
              }`}
            >
              {[
                {
                  id: 1 as ActiveStage,
                  title: 'ماذا تريد أن تحصي؟',
                  summary: SCOPE_LABELS[countingScope],
                },
                {
                  id: 2 as ActiveStage,
                  title: 'إعداد الإحصاء',
                  summary:
                    modifiedLettersCount > 0
                      ? `${modifiedLettersCount} تعديل نشط`
                      : `${filteredLetters.length} حرفاً جاهزاً`,
                },
                {
                  id: 3 as ActiveStage,
                  title: 'النتائج',
                  summary: `${resultsLetterEntries.length} فئة · ${formatStatValue(
                    totalQuranUnits
                  )}`,
                },
              ].map((step) => {
                const isCurrent = activeStage === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => navigateToStage(step.id)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] border text-right transition-colors cursor-pointer min-w-0 ${
                      isCurrent
                        ? 'bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C] dark:border-[#C5A16A] text-[#0F1419] dark:text-[#F4F0E7]'
                        : isDark
                          ? 'bg-[#142825]/60 border-[#23302D] text-[#B7C1BC] hover:border-[#33433F] hover:text-[#F4F0E7]'
                          : 'bg-[#F1ECE0]/60 border-[#E8E2D6] text-[#53605E] hover:border-[#DED8C9] hover:text-[#0F1419]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-[4px] flex items-center justify-center text-[11px] font-mono tabular-nums font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7]'
                          : 'bg-[#DED8C9]/70 dark:bg-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                      }`}
                    >
                      {step.id}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs font-bold truncate">
                        {step.title}
                      </span>
                      <span className="hidden sm:block text-[10px] text-[#7B8885] dark:text-[#7D8C87] truncate font-mono tabular-nums">
                        {step.summary}
                      </span>
                    </div>
                  </button>
                );
              })}
            </nav>
          </ResearchCard>

          {/* ================================================================= */}
          {/* STAGE 1: ماذا تريد أن تحصي؟ (Compact 5-Option Strip)              */}
          {/* ================================================================= */}
          <div
            ref={stage1Ref}
            onClickCapture={() => setActiveStage(1)}
            className="scroll-mt-4"
          >
            <ResearchCard
              padding="sm"
              className={`space-y-2 ${activeStageSectionClass(1)}`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] flex items-center justify-center text-[11px] font-mono font-bold">
                    1
                  </span>
                  <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    ماذا تريد أن تحصي؟
                  </h2>
                </div>
                <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  اختر نطاق العدّ الأساسي أو انتقل للضبط المتقدم
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {/* 1. Alphabet 28 */}
                <button
                  type="button"
                  onClick={handleSelectAlphabetPreset}
                  className={`p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                    countingScope === 'alphabet_28'
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130] ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                      : isDark
                        ? 'border-[#33433F] bg-[#142825] hover:border-[#2B7470]'
                        : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      ا ب ت
                    </span>
                    {isAlphabetScopeActive && (
                      <span className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        ✓ نشط
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      إحصاء الحروف الهجائية
                    </h3>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 line-clamp-2 leading-snug">
                      حروف المعجم الـ 28 المرجعية دون دمج أو تحويل.
                    </p>
                  </div>
                </button>

                {/* 2. Dotless Categories */}
                <button
                  type="button"
                  onClick={handleSelectDotlessPreset}
                  className={`p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                    countingScope === 'phonetic_categories'
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130] ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                      : isDark
                        ? 'border-[#33433F] bg-[#142825] hover:border-[#2B7470]'
                        : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      ٮ ى ڡ
                    </span>
                    {isDotlessScopeActive && (
                      <span className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        ✓ نشط
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الفئات غير المنقوطة
                    </h3>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 line-clamp-2 leading-snug">
                      ضبط تلقائي لـ 12 إسناداً لرسم المصحف العتيق.
                    </p>
                  </div>
                </button>

                {/* 3. Hamza & Alif */}
                <button
                  type="button"
                  onClick={handleSelectHamzaPreset}
                  className={`p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                    countingScope === 'hamza_alif'
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130] ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                      : isDark
                        ? 'border-[#33433F] bg-[#142825] hover:border-[#2B7470]'
                        : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      ء أ إ آ ٱ
                    </span>
                    {countingScope === 'hamza_alif' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الهمزات والألفات
                    </h3>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 line-clamp-2 leading-snug">
                      فصل الهمزة أو دمجها في الألف وضبط الخنجرية.
                    </p>
                  </div>
                </button>

                {/* 4. Laam-Alif */}
                <button
                  type="button"
                  onClick={handleSelectLaamAlifPreset}
                  className={`p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                    countingScope === 'laam_alif'
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130] ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                      : isDark
                        ? 'border-[#33433F] bg-[#142825] hover:border-[#2B7470]'
                        : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
                      لا
                    </span>
                    {isLaamAlifEnabled && (
                      <span className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        ✓ مفعلة
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الوحدات المركبة (لا)
                    </h3>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 line-clamp-2 leading-snug">
                      احتساب «لا» وحدة واحدة تُخصم من اللام والألف.
                    </p>
                  </div>
                </button>

                {/* 5. Custom / Researcher Workspace Entry */}
                <button
                  type="button"
                  onClick={() => openResearcherView('presets')}
                  className={`p-2.5 rounded-[6px] border text-right transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                    countingScope === 'custom_standards'
                      ? 'border-[#B8935F] dark:border-[#C5A16A] bg-[#F7F2E8]/80 dark:bg-[#262118] ring-1 ring-[#B8935F]/50 dark:ring-[#C5A16A]/50'
                      : isDark
                        ? 'border-[#33433F] bg-[#142825] hover:border-[#C5A16A]/60'
                        : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A]" />
                    <span className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-0.5">
                      <span>فتح</span>
                      <ArrowLeft className="w-3 h-3" />
                    </span>
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الضبط المعياري للباحثين
                    </h3>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 line-clamp-2 leading-snug">
                      المعايير الجاهزة، جدول الهمزات، الفئات، وJSON.
                    </p>
                  </div>
                </button>
              </div>
            </ResearchCard>
          </div>

          {/* ================================================================= */}
          {/* STAGE 2: إعداد الإحصاء واختيار الحروف والفئات (Compact Tiles)       */}
          {/* ================================================================= */}
          <div
            ref={stage2Ref}
            onClickCapture={() => setActiveStage(2)}
            className="scroll-mt-4"
          >
            <ResearchCard
              padding="sm"
              className={`space-y-2.5 ${activeStageSectionClass(2)}`}
            >
              {/* Stage 2 Compact Header + Search/Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-5 h-5 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] flex items-center justify-center text-[11px] font-mono font-bold">
                    2
                  </span>
                  <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    إعداد الإحصاء واختيار الحروف والفئات
                  </h2>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] font-mono tabular-nums">
                    · {filteredLetters.length} وحدة ضبط ·{' '}
                    {availableCategories.length} فئة متاحة
                  </span>
                </div>

                <div className="flex flex-col items-stretch sm:items-end gap-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="relative min-w-[165px] flex-1 sm:flex-initial">
                      <Search className="w-3.5 h-3.5 absolute right-2.5 top-2 text-[#7B8885]" />
                      <input
                        type="text"
                        value={letterSearchQuery}
                        onChange={(e) => setLetterSearchQuery(e.target.value)}
                        placeholder="ابحث بالحرف أو الاسم..."
                        className={`w-full pr-8 pl-2.5 py-1 rounded-[6px] border text-xs ${
                          isDark
                            ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                            : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                        }`}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setFilterModifiedOnly(!filterModifiedOnly)}
                      className={`px-2.5 py-1 rounded-[6px] text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        filterModifiedOnly
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                          : isDark
                            ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                            : 'border-[#DED8C9] bg-[#F7F4EA] text-[#53605E] hover:bg-[#EFECE2]'
                      }`}
                    >
                      {filterModifiedOnly ? '✓ المعدّلة فقط' : 'عرض الكل'}
                    </button>
                  </div>

                  {letterSearchQuery.trim() &&
                    (() => {
                      const p = parseSearchQuery(letterSearchQuery);
                      return p.kind === 'invalid' ? (
                        <p className="text-[11px] font-bold text-[#824436] dark:text-[#C48475]">
                          {p.error}
                        </p>
                      ) : null;
                    })()}
                </div>
              </div>

              {/* Cycle Alert Banner */}
              {cycleAlert && (
                <div className="p-2.5 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/30 dark:border-[#C48475]/35 text-[#824436] dark:text-[#C48475] flex items-center justify-between gap-2 text-xs font-bold">
                  <span>{cycleAlert}</span>
                  <button
                    type="button"
                    onClick={() => setCycleAlert(null)}
                    className="text-xs px-2 py-0.5 rounded-[4px] border border-[#824436]/30 dark:border-[#C48475]/35 hover:bg-[#824436]/15 cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              )}

              {/* Contextual Scope Spotlights (Compact, Zero-Pill) */}
              {countingScope === 'laam_alif' && (
                <div
                  className={`p-2.5 rounded-[6px] border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    isLaamAlifEnabled
                      ? 'bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C]/30 dark:border-[#2B7470]/50 text-[#0F1419] dark:text-[#F4F0E7]'
                      : 'bg-[#F7F2E8] dark:bg-[#262118] border-[#B8935F]/40 text-[#0F1419] dark:text-[#F4F0E7]'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
                      لا
                    </span>
                    <span className="font-bold">وحدة اللام ألف المركبة:</span>
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">
                      {isLaamAlifEnabled
                        ? (() => {
                            const liveLaamAlifCount =
                              effectiveResult.letterStats.globalStats['لا']?.totalOccurrences ?? 0;
                            return liveLaamAlifCount > 0
                              ? `مفعلة حالياً (${formatStatValue(liveLaamAlifCount)} وحدة تخصم من اللام والألف لمنع العد المزدوج)`
                              : 'مفعلة حالياً (تخصم من اللام والألف لمنع العد المزدوج)';
                          })()
                        : 'معطلة (مدمجة في اللام والألف)'}
                    </span>
                  </div>
                  <ResearchButton
                    type="button"
                    variant={isLaamAlifEnabled ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={handleToggleLaamAlif}
                  >
                    {isLaamAlifEnabled ? 'تعطيل لام ألف' : 'تفعيل لام ألف'}
                  </ResearchButton>
                </div>
              )}

              {countingScope === 'phonetic_categories' && (
                <div
                  className={`p-2.5 rounded-[6px] border flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F]'
                      : 'bg-[#EFECE2] border-[#DED8C9]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        معيار الفئات غير المنقوطة (رسم المصحف العتيق):
                      </span>
                      <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        {isDotlessScopeActive ? '✓ مطبق ومفعل' : 'تخصيص يدوي'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-snug">
                      (ب، ت، ث ← ٮ) · (ي، ى ← ى) · (ف، ق ← ڡ) · (ج، خ ← ح) · (د، ذ ← د) · (ر، ز ← ر) · (س، ش ← س) · (ص، ض ← ص) · (ط، ظ ← ط) · (ع، غ ← ع) · (ة ← ه) · وبقاء (ن).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ResearchButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleSelectDotlessPreset}
                    >
                      إعادة التطبيق
                    </ResearchButton>
                    <ResearchButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleSelectAlphabetPreset}
                    >
                      العودة للهجائي (28)
                    </ResearchButton>
                  </div>
                </div>
              )}

              {countingScope === 'hamza_alif' && (
                <div
                  className={`p-2.5 rounded-[6px] border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F]'
                      : 'bg-[#F1ECE0] border-[#DED8C9]'
                  }`}
                >
                  <span className="text-[#53605E] dark:text-[#B7C1BC]">
                    لضبط صور الهمزة العشر (ء أ إ آ ٱ ؤ ئ ٲ ٳ) تفصيلياً، يمكنك الانتقال مباشرة إلى جدول الهمزات في واجهة الباحثين.
                  </span>
                  <ResearchButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openResearcherView('hamza_table')}
                    icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                  >
                    جدول الهمزات المفصل
                  </ResearchButton>
                </div>
              )}

              {/* Moderately Sized, Compact, Responsive Letter Tiles Grid */}
              {filteredLetters.length === 0 ? (
                <div
                  className={`p-4 rounded-[6px] border text-center text-xs ${
                    isDark
                      ? 'border-[#33433F] bg-[#142825] text-[#B7C1BC]'
                      : 'border-[#DED8C9] bg-[#F7F4EA] text-[#53605E]'
                  }`}
                >
                  لا توجد حروف مطابقة لمعايير التصفية الحالية.
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-1.5">
                  {filteredLetters.map((item) => {
                    const currentRule = activeProfile.mappingRules[item.code];
                    const currentCatId =
                      currentRule?.targetCategoryId || item.defaultCat;
                    const isModified = currentCatId !== item.defaultCat;
                    const isSelected = selectedLetters.includes(item.code);
                    const resolution = resolveTerminalCategory(
                      item.code,
                      activeProfile
                    );
                    const letterOccurrences =
                      effectiveResult.letterStats.globalStats[item.code]
                        ?.totalOccurrences ?? 0;

                    return (
                      <div
                        key={item.code}
                        className={`p-1.5 rounded-[6px] border flex flex-col justify-between transition-colors select-none min-w-0 ${
                          isSelected
                            ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF] dark:bg-[#183130] ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                            : isModified
                              ? 'border-[#1A5C5C]/50 dark:border-[#79A9A0]/50 bg-[#E8F1EF]/70 dark:bg-[#183130]/90'
                              : isDark
                                ? 'border-[#33433F] bg-[#142825] hover:border-[#2B7470]'
                                : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2] hover:border-[#B8935F]'
                        }`}
                      >
                        {/* Top: Select checkbox + Arabic letter glyph + inline quick reset */}
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLetters((prev) =>
                                prev.includes(item.code)
                                  ? prev.filter((c) => c !== item.code)
                                  : [...prev, item.code]
                              );
                            }}
                            className="cursor-pointer p-0.5 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] shrink-0"
                            title="تحديد الحرف للإجراء المجمع"
                            aria-label={`تحديد حرف ${item.name}`}
                            aria-pressed={isSelected}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                            ) : (
                              <Square className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <span className="text-base font-bold font-heading leading-none py-0.5 text-[#1A5C5C] dark:text-[#C5A16A] overflow-visible">
                            {item.code}
                          </span>

                          {isModified ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateRule(item.code, {
                                  targetCategoryId: item.defaultCat,
                                })
                              }
                              className="p-0.5 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
                              title="استعادة الفئة الأصلية"
                              aria-label={`استعادة حرف ${item.name}`}
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="w-4 shrink-0" aria-hidden="true" />
                          )}
                        </div>

                        {/* Middle: Letter name & count */}
                        <div className="text-center leading-tight min-w-0">
                          <span className="block text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                            {item.name}
                          </span>
                          <span
                            className="block text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87] truncate"
                            title={`التكرار: ${formatStatValue(
                              letterOccurrences
                            )} مرة`}
                          >
                            {formatStatValue(letterOccurrences)}
                          </span>
                        </div>

                        {/* Bottom: Target Category Selector */}
                        <div className="mt-1 pt-1 border-t border-[#E8E2D6] dark:border-[#23302D]">
                          <select
                            value={currentCatId}
                            onChange={(e) =>
                              handleUpdateRule(item.code, {
                                targetCategoryId: e.target.value,
                              })
                            }
                            className={`w-full min-w-0 py-0.5 px-1 rounded-[4px] text-[10px] font-bold border cursor-pointer ${
                              isModified
                                ? 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 border-[#1A5C5C]/40 dark:border-[#79A9A0]/45 text-[#1A5C5C] dark:text-[#79A9A0]'
                                : isDark
                                  ? 'bg-[#172322] border-[#33433F] text-[#F4F0E7]'
                                  : 'bg-[#EFECE2] border-[#DED8C9] text-[#0F1419]'
                            }`}
                            title={`إسناد حرف ${item.name}`}
                          >
                            {availableCategories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.symbol} - {cat.label}
                              </option>
                            ))}
                          </select>

                          {resolution.isChained && (
                            <div
                              className="mt-0.5 px-1 py-0.5 rounded-[4px] text-[9px] font-bold text-center bg-[#F7F2E8] dark:bg-[#262118] border border-[#B8935F]/40 text-[#8C6B37] dark:text-[#C5A16A] truncate cursor-help"
                              title={`سلسلة الإسناد المتسلسل: ${formatMappingChain(
                                resolution.chain,
                                activeProfile
                              )}`}
                            >
                              ← {resolution.terminalCategory?.symbol}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Batch Operations Bar */}
              {selectedLetters.length > 0 && (
                <div className="p-2.5 rounded-[6px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/30 dark:border-[#2B7470]/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      تم تحديد {selectedLetters.length} حرف:
                    </span>
                    <span className="font-mono font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {selectedLetters.join('، ')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">
                      إسناد إلى:
                    </span>
                    <select
                      onChange={(e) => {
                        if (e.target.value) handleBatchAssign(e.target.value);
                      }}
                      defaultValue=""
                      className={`py-1 px-2 rounded-[6px] border text-xs font-bold cursor-pointer ${
                        isDark
                          ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                          : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    >
                      <option value="" disabled>
                        اختر الفئة المستهدفة...
                      </option>
                      {availableCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.symbol} — {cat.label}
                        </option>
                      ))}
                    </select>

                    <ResearchButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleBatchReset}
                    >
                      استعادة المحدد
                    </ResearchButton>

                    <button
                      type="button"
                      onClick={() => setSelectedLetters([])}
                      className="text-xs text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer"
                    >
                      إلغاء التحديد
                    </button>
                  </div>
                </div>
              )}

              {/* Compact Live Instant Preview Strip */}
              <div
                className={`p-2.5 rounded-[6px] border text-xs space-y-2 ${
                  isDark
                    ? 'bg-[#142825]/80 border-[#33433F]'
                    : 'bg-[#EFECE2]/80 border-[#DED8C9]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>معاينة الإحصاء الفورية على نص قرآني:</span>
                  </span>

                  <div className="flex items-center gap-1 flex-wrap">
                    {SAMPLE_QURANIC_WORDS.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPreviewInputText(sample.text)}
                        className={`px-2 py-0.5 rounded-[4px] text-[11px] border cursor-pointer transition-colors ${
                          previewInputText === sample.text
                            ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                            : isDark
                              ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#1F2E2D]'
                              : 'border-[#DED8C9] bg-[#F7F4EA] text-[#53605E] hover:bg-[#E8E2D6]'
                        }`}
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex-1 min-w-[200px]">
                    <input
                      type="text"
                      value={previewInputText}
                      onChange={(e) => setPreviewInputText(e.target.value)}
                      placeholder="اكتب نصاً قرآنياً لتفكيكه وحسابه لحظياً..."
                      className={`w-full px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic ${
                        isDark
                          ? 'bg-[#172322] border-[#33433F] text-[#F4F0E7]'
                          : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-xs shrink-0">
                    <span>
                      الوحدات:{' '}
                      <strong className="text-[#1A5C5C] dark:text-[#C5A16A] font-bold">
                        {previewResult.totalUnits}
                      </strong>
                    </span>
                    <span className="text-[#B8935F]" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      الكانوني:{' '}
                      <strong className="text-[#7B8885] dark:text-[#B7C1BC]">
                        {baselineResult.totalUnits}
                      </strong>
                    </span>
                    <span className="text-[#B8935F]" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      الفارق:{' '}
                      <strong
                        className={
                          previewResult.totalUnits === baselineResult.totalUnits
                            ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                            : 'text-[#8C6B37] dark:text-[#C5A16A]'
                        }
                      >
                        {previewResult.totalUnits - baselineResult.totalUnits === 0
                          ? '0 (تطابق)'
                          : `${
                              previewResult.totalUnits - baselineResult.totalUnits > 0
                                ? '+'
                                : ''
                            }${
                              previewResult.totalUnits - baselineResult.totalUnits
                            }`}
                      </strong>
                    </span>
                  </div>
                </div>
                {isAnalyticalSplitActive(activeProfile) && previewInputText.trim().length > 0 && (() => {
                  const previewWordUnits = tokenizeStatisticalUnits(previewInputText, activeProfile);
                  const baseWordCount = tokenizeOriginalQuranWords(previewInputText).length;
                  return (
                    <div className="pt-1.5 border-t border-dashed border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy)}:
                        </span>
                        <span className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                          {previewWordUnits.join(' + ')}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                        الوحدات الكلامية: <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">{previewWordUnits.length}</strong> (بدل {baseWordCount})
                      </span>
                    </div>
                  );
                })()}
              </div>
            </ResearchCard>
          </div>

          {/* ================================================================= */}
          {/* STAGE 3: النتائج الإحصائية الدقيقة (Compact Results Dashboard)      */}
          {/* ================================================================= */}
          <div
            ref={stage3Ref}
            onClickCapture={() => setActiveStage(3)}
            className="scroll-mt-4"
          >
            <ResearchCard
              padding="sm"
              className={`space-y-3 ${activeStageSectionClass(3)}`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-5 h-5 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] flex items-center justify-center text-[11px] font-mono font-bold">
                    3
                  </span>
                  <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    النتائج الإحصائية الدقيقة
                  </h2>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] font-mono tabular-nums">
                    · {resultsLetterEntries.length} فئة ·{' '}
                    {formatStatValue(totalQuranUnits)} وحدة
                  </span>
                </div>

                {/* Search & View Mode Switcher */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[155px]">
                    <Search className="w-3.5 h-3.5 absolute right-2.5 top-2 text-[#7B8885]" />
                    <input
                      type="text"
                      value={resultsSearchQuery}
                      onChange={(e) => setResultsSearchQuery(e.target.value)}
                      placeholder="تصفية النتائج..."
                      className={`w-full pr-8 pl-2.5 py-1 rounded-[6px] border text-xs ${
                        isDark
                          ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                          : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    />
                  </div>

                  <SegmentedControl
                    size="sm"
                    value={resultsViewMode}
                    onChange={setResultsViewMode}
                    options={[
                      { value: 'grid', label: 'بطاقات' },
                      { value: 'table', label: 'جدول' },
                      { value: 'surahs', label: 'توزيع السور (114)' },
                    ]}
                  />
                </div>
              </div>

              {resultsSearchQuery.trim() &&
                parseSearchQuery(resultsSearchQuery).kind === 'invalid' && (
                  <p className="text-[11px] font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                    {parseSearchQuery(resultsSearchQuery).error}
                  </p>
                )}

              {/* RESULTS: Grid Cards Mode (Dynamic category count) */}
              {resultsViewMode === 'grid' && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(122px,1fr))] gap-2">
                  {resultsLetterEntries.map((item, idx) => (
                    <div
                      key={item.symbol}
                      className={`p-2.5 rounded-[6px] border flex flex-col justify-between transition-colors ${
                        isDark
                          ? 'bg-[#142825] border-[#33433F]'
                          : 'bg-[#F7F4EA] border-[#DED8C9] hover:border-[#B8935F]'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                            #{idx + 1}
                          </span>
                          <span className="text-xl font-bold font-heading leading-tight text-[#1A5C5C] dark:text-[#C5A16A]">
                            {item.symbol}
                          </span>
                        </div>
                        <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5 truncate">
                          {item.name}
                        </h3>
                      </div>

                      <div className="mt-2 pt-1.5 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-0.5 text-xs">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[#7B8885] dark:text-[#7D8C87] text-[10px]">
                            التكرار
                          </span>
                          <strong className="font-mono tabular-nums text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                            {formatStatValue(item.count)}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[#7B8885] dark:text-[#7D8C87] text-[10px]">
                            النسبة
                          </span>
                          <strong className="font-mono tabular-nums text-[11px] text-[#0F1419] dark:text-[#F4F0E7]">
                            {item.percentage !== undefined
                              ? `${item.percentage.toFixed(2)}%`
                              : totalQuranUnits > 0
                                ? `${((item.count / totalQuranUnits) * 100).toFixed(2)}%`
                                : '0.00%'}
                          </strong>
                        </div>
                        {item.maxSurah && (
                          <div
                            className="text-[10px] text-[#7B8885] dark:text-[#7D8C87] truncate pt-0.5"
                            title={`أعلى سورة: ${getCleanSurahName(item.maxSurah.name)}`}
                          >
                            الأعلى: {formatSurahName(item.maxSurah.name)} (
                            {item.maxSurah.count})
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* RESULTS: Table Mode */}
              {resultsViewMode === 'table' && (
                <div
                  className={`overflow-x-auto rounded-[8px] border ${
                    isDark
                      ? 'border-[#33433F] bg-[#142825]'
                      : 'border-[#DED8C9] bg-[#F7F4EA]'
                  }`}
                >
                  <table className="w-full text-right text-xs">
                    <thead
                      className={`border-b text-[11px] font-bold ${
                        isDark
                          ? 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC]'
                          : 'bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                      }`}
                    >
                      <tr>
                        <th className="py-2.5 px-3">الترتيب</th>
                        <th className="py-2.5 px-3">الرمز</th>
                        <th className="py-2.5 px-3">المسمى</th>
                        <th className="py-2.5 px-3">التكرار الإجمالي</th>
                        <th className="py-2.5 px-3">النسبة المئوية</th>
                        <th className="py-2.5 px-3">أعلى سورة تكراراً</th>
                        <th className="py-2.5 px-3">أدنى سورة تكراراً</th>
                        <th className="py-2.5 px-3">السور الخالية</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] font-sans-arabic">
                      {resultsLetterEntries.map((item, idx) => (
                        <tr
                          key={item.symbol}
                          className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10 transition-colors"
                        >
                          <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#7B8885]">
                            #{idx + 1}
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
                          <td className="py-2 px-3 font-mono tabular-nums font-bold">
                            {item.percentage !== undefined
                              ? `${item.percentage.toFixed(2)}%`
                              : totalQuranUnits > 0
                                ? `${((item.count / totalQuranUnits) * 100).toFixed(2)}%`
                                : '0.00%'}
                          </td>
                          <td className="py-2 px-3 text-[11px]">
                            {item.maxSurah
                              ? `${formatSurahName(item.maxSurah.name)} (${
                                  item.maxSurah.count
                                })`
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-[11px]">
                            {item.minSurah
                              ? `${formatSurahName(item.minSurah.name)} (${
                                  item.minSurah.count
                                })`
                              : '—'}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[11px]">
                            {item.surahsWithZeroCount ?? 0} سورة
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* RESULTS: Surahs Breakdown Mode (114 Surahs) */}
              {resultsViewMode === 'surahs' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                  {effectiveResult.surahs.map((surah) => {
                    const totalLettersInSurah = Object.values(
                      surah.letters.plainCounts
                    ).reduce((a: number, b: any) => a + Number(b || 0), 0);
                    const topLetterPairs = Object.entries(
                      surah.letters.plainCounts
                    )
                      .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
                      .slice(0, 3);

                    return (
                      <div
                        key={surah.number}
                        onClick={() => setSelectedSurahDetail(surah.number)}
                        className={`p-2.5 rounded-[6px] border text-right cursor-pointer transition-colors hover:border-[#1A5C5C] ${
                          selectedSurahDetail === surah.number
                            ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/80 dark:bg-[#183130] ring-1 ring-[#1A5C5C]'
                            : isDark
                              ? 'bg-[#142825] border-[#33433F]'
                              : 'bg-[#F7F4EA] border-[#DED8C9] hover:bg-[#EFECE2]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] flex items-center justify-center font-mono tabular-nums text-[11px] font-bold">
                              {surah.number}
                            </span>
                            <h4 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                              {formatSurahName(surah.name)}
                            </h4>
                          </div>
                          <span className="text-[10px] text-[#7B8885] dark:text-[#7D8C87]">
                            {surah.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                        </div>

                        <div className="space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[#7B8885] dark:text-[#7D8C87] text-[10px]">
                              إجمالي الوحدات:
                            </span>
                            <strong className="font-mono tabular-nums text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                              {formatStatValue(totalLettersInSurah)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-[#E8E2D6] dark:border-[#23302D]">
                            <span className="text-[#7B8885] dark:text-[#7D8C87] text-[10px]">
                              الأكثر تكراراً:
                            </span>
                            <div className="flex items-center gap-1.5 font-bold font-mono tabular-nums text-[10px]">
                              {topLetterPairs.map(([letSym, cnt]) => (
                                <span
                                  key={letSym}
                                  className="text-[#0F1419] dark:text-[#F4F0E7]"
                                >
                                  {letSym}:{cnt}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ResearchCard>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ADD CATEGORY MODAL (Shared across workflow & researcher views)       */}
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
            <div className="mb-3 p-2 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/25 dark:border-[#C48475]/35 text-xs text-[#824436] dark:text-[#C48475]">
              {newCatError}
            </div>
          )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block mb-1 font-bold">
                    معرّف الفئة (ID بالإنجليزية دون مسافات):
                  </label>
                  <input
                    type="text"
                    value={newCatId}
                    onChange={(e) => setNewCatId(e.target.value)}
                    placeholder="e.g. hamza_standalone"
                    className={`w-full p-2 rounded-[6px] border font-mono text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-bold">
                    المسمى العربي للعرض:
                  </label>
                  <input
                    type="text"
                    value={newCatLabel}
                    onChange={(e) => setNewCatLabel(e.target.value)}
                    placeholder="مثال: همزة مستقلة"
                    className={`w-full p-2 rounded-[6px] border text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-bold">
                    الرمز البصري التعبيري:
                  </label>
                  <input
                    type="text"
                    value={newCatSymbol}
                    onChange={(e) => setNewCatSymbol(e.target.value)}
                    placeholder="مثال: ء"
                    className={`w-full p-2 rounded-[6px] border text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-bold">
                    وصف منهجي (اختياري):
                  </label>
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="شرح سبب إنشاء الفئة..."
                    className={`w-full p-2 rounded-[6px] border text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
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
