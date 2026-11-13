/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Statistical Standards Laboratory Component (Surah Fingerprint Lab)
 * مختبر العد الإحصائي وضبط بصمة السور — Surah Fingerprint Lab
 * 
 * Re-architected with a streamlined 3-stage user journey:
 * Stage 1: ماذا تريد أن تحصي؟ (What to count: Letters, Categories, Hamzas, Laam-Alif, Custom)
 * Stage 2: إعداد الإحصاء (Configure counting: interactive alphabet cards, quick assignment, dotless categories, live preview)
 * Stage 3: النتائج الإحصائية (Results dashboard: live KPIs, ranking cards, letter comparison, surah breakdown, modal ayah view)
 * 
 * Featuring:
 * - Basic Level (Default, simple, intuitive for beginners)
 * - Advanced Level (Expandable drawers for scholarly research, full rule matrices, JSON import/export, profile management)
 * - Full backward compatibility with the central engine and mathematical guarantees.
 */

import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import {
  SlidersHorizontal,
  RotateCcw,
  Download,
  Upload,
  Plus,
  Check,
  FileCode,
  Layers,
  Hash,
  Sparkles,
  Info,
  Trash2,
  Copy,
  CheckCircle2,
  BookOpen,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Search,
  Filter,
  BarChart3,
  ListOrdered,
  Percent,
  CheckSquare,
  Square,
  ArrowRight,
  RefreshCw,
  ExternalLink,
  Table,
  HelpCircle
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import {
  StatisticalCategory,
  StatisticalMappingRule,
  StatisticalActionType,
  StatisticalStandardProfile
} from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  analyzeTextWithStandard,
  getAvailableTargetCategories,
  KNOWN_SPECIAL_CATEGORIES,
  BASELINE_28_CATEGORIES,
  ALIF_MAQSURA_CATEGORY,
  FAA_DOTLESS_CATEGORY,
  DOTLESS_BAA_CATEGORY,
  LAAM_ALIF_CATEGORY,
  validateMappingChain,
  resolveTerminalCategory,
  formatMappingChain
} from '../utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../utils/statisticalStandardsIntegration';
import { formatStatValue, formatSurahName } from '../utils/arabic';

// Preset sample texts for instant demonstration
const SAMPLE_QURANIC_WORDS = [
  { text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', label: 'البسملة كاملة' },
  { text: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ', label: 'سورة الإخلاص' },
  { text: 'مَٰلِكِ يَؤُودُهُ قُرْءَانٌ', label: 'ألف خنجرية وهمزة وواو مهموزة' },
  { text: 'دَاوُۥدَ عَلَيْهِۦ', label: 'واو صغرى وياء صلة' },
  { text: 'الصَّلَوٰةَ هَدَىٰ', label: 'واو مقصورة وألف مقصورة' },
  { text: 'لَا إِلَٰهَ إِلَّا ٱللَّهُ', label: 'كلمة التوحيد (تكرار اللام ألف)' }
];

export type CountingScopeType = 'alphabet_28' | 'phonetic_categories' | 'hamza_alif' | 'laam_alif' | 'custom_standards';

export const StatisticalStandardsLab: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const {
    activeProfile,
    allProfiles,
    builtInProfiles,
    customProfiles,
    isBaselineActive,
    setActiveProfileId,
    saveCustomProfile,
    deleteCustomProfile,
    cloneProfileAsCustom,
    updateActiveProfileRules,
    resetToBaseline,
    exportProfileAsJson,
    importProfileFromJson,
    analyzeText
  } = useStatisticalStandards();

  const { corpus, surahs: baseSurahs, letterStats: baseLetterStats, activeMushaf } = useQuranCorpus();

  // Dynamic effective statistics based on current active profile & corpus
  const effectiveResult = useMemo(() => {
    return getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf);
  }, [corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf]);

  // Stage 1: Counting Scope (What to count)
  const [countingScope, setCountingScope] = useState<CountingScopeType>('alphabet_28');

  // Stage 2: Letter Selection & Quick Setup Filters
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [letterSearchQuery, setLetterSearchQuery] = useState('');
  const [filterModifiedOnly, setFilterModifiedOnly] = useState(false);
  const [previewInputText, setPreviewInputText] = useState<string>('قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ');

  // Stage 3: Results display mode & surah drill-down
  const [resultsViewMode, setResultsViewMode] = useState<'grid' | 'table' | 'surahs'>('grid');
  const [resultsSearchQuery, setResultsSearchQuery] = useState('');
  const [selectedSurahDetail, setSelectedSurahDetail] = useState<number | null>(null);

  // Advanced Drawer toggle
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [advancedTab, setAdvancedTab] = useState<'presets' | 'hamza_table' | 'subletters' | 'words' | 'categories' | 'json'>('presets');

  // New Category Modal State
  const [showNewCatModal, setShowNewCatModal] = useState(false);
  const [newCatId, setNewCatId] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatSymbol, setNewCatSymbol] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatError, setNewCatError] = useState('');

  // JSON import/export state
  const [jsonInput, setJsonInput] = useState<string>('');
  const [jsonStatus, setJsonStatus] = useState<{ type: 'idle' | 'success' | 'error'; message?: string }>({ type: 'idle' });
  const [copiedHash, setCopiedHash] = useState(false);

  // Cycle detection alert state
  const [cycleAlert, setCycleAlert] = useState<string | null>(null);

  // Quick Laam-Alif toggle helper
  const isLaamAlifEnabled = useMemo(() => {
    return activeProfile.contextualRules.find(
      r => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
    )?.enabled ?? false;
  }, [activeProfile.contextualRules]);

  // Available target categories for assignment (always includes special ى, ڡ, ٮ)
  const availableCategories = useMemo(() => {
    return getAvailableTargetCategories(activeProfile);
  }, [activeProfile]);

  // Live preview analysis for test sentence
  const previewResult = useMemo(() => {
    return analyzeText(previewInputText);
  }, [previewInputText, analyzeText]);

  const baselineResult = useMemo(() => {
    return analyzeTextWithStandard(previewInputText, BASELINE_STANDARD_PROFILE);
  }, [previewInputText]);

  // Comprehensive alphabet mapping list
  const ALL_LETTERS_ASSIGNMENT_LIST = useMemo(() => [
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
    { code: '\u0626', name: 'ياء مهموزة / نبرة', hex: 'U+0626', defaultCat: 'yaa', desc: 'الياء المهموزة (تُسند للياء افتراضياً)' },
    { code: '\u0624', name: 'واو مهموزة', hex: 'U+0624', defaultCat: 'waw', desc: 'الواو المهموزة (تُسند للواو افتراضياً)' }
  ], []);

  // Filtered letters for the visual grid
  const filteredLetters = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter(item => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      const isModified = currentCatId !== item.defaultCat;

      if (filterModifiedOnly && !isModified) return false;

      if (letterSearchQuery.trim()) {
        const parsed = parseSearchQuery(letterSearchQuery);
        if (parsed.kind === 'invalid') return false;
        const engine = getSharedSearchEngine();
        const matchArabic =
          engine.isTextMatch(item.code, letterSearchQuery, { mode: 'orthographic' }) ||
          engine.isTextMatch(item.name, letterSearchQuery, { mode: 'orthographic' });
        if (matchArabic) return true;
        return parsed.terms.some(term => {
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
  }, [ALL_LETTERS_ASSIGNMENT_LIST, activeProfile.mappingRules, filterModifiedOnly, letterSearchQuery]);

  // Hamza & Alif target keys
  const HAMZA_ALIF_KEYS = useMemo(() => [
    { code: '\u0621', name: 'همزة مفردة على السطر', hex: 'U+0621' },
    { code: '\u0623', name: 'ألف مهموزة فوقية', hex: 'U+0623' },
    { code: '\u0625', name: 'ألف مهموزة تحتية', hex: 'U+0625' },
    { code: '\u0622', name: 'ألف ممدودة فوقها مدة', hex: 'U+0622' },
    { code: '\u0671', name: 'ألف وصل', hex: 'U+0671' },
    { code: '\u0624', name: 'واو مهموزة', hex: 'U+0624' },
    { code: '\u0626', name: 'ياء مهموزة / نبرة', hex: 'U+0626' },
    { code: '\u0627', name: 'ألف مجردة', hex: 'U+0627' },
    { code: '\u0672', name: 'ألف بهمزة موجية', hex: 'U+0672' },
    { code: '\u0673', name: 'ألف بهمزة سفلية', hex: 'U+0673' }
  ], []);

  // Total global units calculated by the engine
  const totalQuranUnits = useMemo(() => {
    return Object.values(effectiveResult.letterStats.globalStats).reduce(
      (sum, s: any) => sum + (s?.totalOccurrences || 0), 0
    );
  }, [effectiveResult.letterStats.globalStats]);

  // Re-assignment count (how many letters differ from baseline)
  const modifiedLettersCount = useMemo(() => {
    return ALL_LETTERS_ASSIGNMENT_LIST.filter(item => {
      const currentRule = activeProfile.mappingRules[item.code];
      const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
      return currentCatId !== item.defaultCat;
    }).length;
  }, [ALL_LETTERS_ASSIGNMENT_LIST, activeProfile.mappingRules]);

  // Handler: Update specific mapping rule
  const handleUpdateRule = (sourceGrapheme: string, updates: Partial<StatisticalMappingRule>) => {
    if (updates.targetCategoryId && updates.targetCategoryId !== updates.sourceGrapheme) {
      const validation = validateMappingChain(sourceGrapheme, updates.targetCategoryId, activeProfile);
      if (!validation.isValid) {
        setCycleAlert(validation.error || 'تم اكتشاف حلقة إسناد دائرية غير صالحة');
        return;
      }
    }
    setCycleAlert(null);

    updateActiveProfileRules(prev => {
      const existing = prev.mappingRules[sourceGrapheme] || {
        sourceGrapheme,
        sourceName: '',
        action: 'map_single',
        targetCategoryId: 'alif',
        description: ''
      };

      const updatedRule: StatisticalMappingRule = {
        ...existing,
        ...updates
      };

      return {
        ...prev,
        mappingRules: {
          ...prev.mappingRules,
          [sourceGrapheme]: updatedRule
        }
      };
    });
  };

  // Handler: Toggle Laam-Alif compound counting
  const handleToggleLaamAlif = () => {
    const newEnabled = !isLaamAlifEnabled;
    updateActiveProfileRules(prev => {
      const existingRule = prev.contextualRules.find(r => r.id === 'rule_laam_alif' || r.type === 'laam_alif');
      let updatedRules;
      if (existingRule) {
        updatedRules = prev.contextualRules.map(r => 
          (r.id === 'rule_laam_alif' || r.type === 'laam_alif') ? { ...r, enabled: newEnabled } : r
        );
      } else {
        updatedRules = [
          ...prev.contextualRules,
          {
            id: 'rule_laam_alif',
            name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
            description: 'معاملة تسلسل اللام متبوعاً بالألف داخل نفس الكلمة كوحدة إحصائية مركبة واحدة (لا) تخصم من اللام والألف الأصليين',
            type: 'laam_alif' as const,
            enabled: newEnabled,
            order: 4
          }
        ];
      }
      return {
        ...prev,
        contextualRules: updatedRules
      };
    });
  };

  // =========================================================================
  // Stage 1 -> Stage 2 Presets Integration Handlers
  // =========================================================================

  // Scope & Preset Active Checks
  const isAlphabetScopeActive = countingScope === 'alphabet_28' || (activeProfile.id === 'preset_baseline_28' && isBaselineActive);
  const isDotlessScopeActive = countingScope === 'phonetic_categories' || activeProfile.id === 'preset_dotless_categories' || activeProfile.name.includes('غير المنقوطة');

  // Preset 1: Standard Alphabet (28 Letters) - Reverts to baseline with zero residual mappings
  const handleSelectAlphabetPreset = () => {
    resetToBaseline();
    setCountingScope('alphabet_28');
  };

  // Preset 2: Dotless Categories (Archaic Rasm) - Applies the 12 strict mappings
  const handleSelectDotlessPreset = () => {
    setActiveProfileId('preset_dotless_categories');
    setCountingScope('phonetic_categories');
  };

  // Preset 3: Hamza & Alif Focus
  const handleSelectHamzaPreset = () => {
    setCountingScope('hamza_alif');
  };

  // Preset 4: Compound Units (Laam-Alif) - Ensures Laam-Alif is enabled
  const handleSelectLaamAlifPreset = () => {
    setCountingScope('laam_alif');
    if (!isLaamAlifEnabled) {
      handleToggleLaamAlif();
    }
  };

  // Preset 5: Custom Standards
  const handleSelectCustomPreset = () => {
    setCountingScope('custom_standards');
    setShowAdvancedSettings(true);
  };

  // Handler: Batch assign selected letters to a category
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

    updateActiveProfileRules(prev => {
      const nextRules = { ...prev.mappingRules };
      selectedLetters.forEach(letter => {
        const existing = nextRules[letter] || {
          sourceGrapheme: letter,
          sourceName: '',
          action: 'map_single',
          targetCategoryId: targetCatId,
          description: ''
        };
        nextRules[letter] = {
          ...existing,
          targetCategoryId: targetCatId
        };
      });
      return {
        ...prev,
        mappingRules: nextRules
      };
    });
    setSelectedLetters([]);
  };

  // Handler: Reset selected letters to their defaults
  const handleBatchReset = () => {
    if (selectedLetters.length === 0) return;
    updateActiveProfileRules(prev => {
      const nextRules = { ...prev.mappingRules };
      selectedLetters.forEach(letter => {
        const defaultItem = ALL_LETTERS_ASSIGNMENT_LIST.find(i => i.code === letter);
        if (defaultItem) {
          nextRules[letter] = {
            sourceGrapheme: letter,
            sourceName: defaultItem.name,
            action: 'map_single',
            targetCategoryId: defaultItem.defaultCat,
            description: 'استعادة الفئة الأصلية'
          };
        }
      });
      return {
        ...prev,
        mappingRules: nextRules
      };
    });
    setSelectedLetters([]);
  };

  // Handler: Add Custom Category
  const handleAddCategory = () => {
    setNewCatError('');
    const id = newCatId.trim().toLowerCase();
    const label = newCatLabel.trim();
    const symbol = newCatSymbol.trim();

    if (!id || !label || !symbol) {
      setNewCatError('جميع الحقول مطلوبة');
      return;
    }

    if (activeProfile.categories.some(c => c.id === id)) {
      setNewCatError('معرّف الفئة موجود بالفعل');
      return;
    }

    const newCat: StatisticalCategory = {
      id,
      label,
      symbol,
      orderIndex: activeProfile.categories.length + 1,
      description: newCatDesc.trim() || undefined,
      isCustom: true
    };

    updateActiveProfileRules(prev => ({
      ...prev,
      categories: [...prev.categories, newCat]
    }));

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

  // Results entries sorted by total occurrences
  const resultsLetterEntries = useMemo(() => {
    const list = Object.entries(effectiveResult.letterStats.globalStats).map(([sym, statValue]) => {
      const stat = statValue as any;
      const cat = availableCategories.find(c => c.symbol === sym || c.id === sym);
      return {
        symbol: sym,
        name: stat?.name || cat?.label || sym,
        count: Number(stat?.totalOccurrences || 0),
        percentage: stat?.percentage as number | undefined,
        maxSurah: stat?.maxSurah,
        minSurah: stat?.minSurah,
        surahsWithZeroCount: stat?.surahsWithZeroCount
      };
    });

    if (resultsSearchQuery.trim()) {
      const parsed = parseSearchQuery(resultsSearchQuery);
      if (parsed.kind === 'invalid') return [];
      const engine = getSharedSearchEngine();
      return list.filter(i =>
        engine.isTextMatch(i.symbol, resultsSearchQuery, { mode: 'orthographic' }) ||
        engine.isTextMatch(i.name, resultsSearchQuery, { mode: 'orthographic' }) ||
        parsed.terms.some(term => i.symbol.includes(term) || i.name.toLowerCase().includes(term.toLowerCase()))
      );
    }
    return list.sort((a, b) => b.count - a.count);
  }, [effectiveResult.letterStats.globalStats, availableCategories, resultsSearchQuery]);

  return (
    <div className="space-y-6 max-w-full text-right font-sans-arabic" dir="rtl">
      {/* ========================================================================= */}
      {/* 1. Header Banner & Executive Identity                                      */}
      {/* ========================================================================= */}
      <div className={`p-4 sm:p-5 rounded-xl border transition-colors shadow-2xs ${
        isDark 
          ? 'bg-[#122B2A] border-[#235251] text-[#F4F0E7]' 
          : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-8 h-8 rounded-lg bg-[#1A5C5C] text-white flex items-center justify-center font-bold shadow-xs">
                <BarChart3 className="w-4 h-4 text-[#EFECE2]" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                مختبر العد الإحصائي وبصمة السور
              </h1>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                isBaselineActive 
                  ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30' 
                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
              }`}>
                {isBaselineActive ? '✓ المعيار الكانوني المرجعي (28 حرفاً)' : '⚡ معيار بحثي مخصص'}
              </span>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] max-w-3xl leading-relaxed">
              اختر ما تريد إحصاءه، وحدد الحروف أو الفئات بنقرة واحدة، واطلع على النتائج الدقيقة للقرآن الكريم كاملاً بدون تعقيد.
            </p>
          </div>

          {/* Quick Actions Strip */}
          <div className="flex items-center gap-2 self-start lg:self-center shrink-0 flex-wrap">
            <ToolGuideButton 
              toolId="statistical-standards" 
              label="دليل الأداة" 
              size="md" 
              variant="outline" 
              tooltipText="دليل وشرح مختبر المعايير الإحصائية"
            />
            
            <button
              type="button"
              onClick={handleCopyHash}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono border cursor-pointer transition-colors ${
                isDark 
                  ? 'bg-[#182321] border-[#235251] text-[#C5A16A] hover:bg-[#1f2d2b]' 
                  : 'bg-[#F4F0E7] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#EFECE2]'
              }`}
              title="نسخ بصمة التكوين الرقمية"
            >
              {copiedHash ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{activeProfile.hash}</span>
            </button>

            {!isBaselineActive && (
              <button
                type="button"
                onClick={resetToBaseline}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] shadow-xs cursor-pointer transition-colors"
                title="استعادة المعيار الكانوني الأصلي"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة الكانوني</span>
              </button>
            )}

            {/* Toggle Advanced Mode */}
            <button
              type="button"
              onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold border cursor-pointer transition-colors ${
                showAdvancedSettings
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                  : isDark
                    ? 'border-[#235251] text-[#A8BCB9] hover:bg-[#182321]'
                    : 'border-[#DED8C9] text-[#53605E] hover:bg-[#EFECE2]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>الإعدادات المتقدمة</span>
              {showAdvancedSettings ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {/* Global Key Metrics Strip */}
        <div className={`mt-3 pt-3 border-t grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs ${
          isDark ? 'border-[#2B7470]/30 text-[#A8BCB9]' : 'border-[#DED8C9] text-[#53605E]'
        }`}>
          <div>
            إجمالي وحدات القرآن: <strong className="text-[#0F1419] dark:text-[#F4F0E7] font-mono">{formatStatValue(totalQuranUnits)}</strong>
          </div>
          <div>
            الفئات الإحصائية النشطة: <strong className="text-[#0F1419] dark:text-[#F4F0E7] font-mono">{activeProfile.categories.length} فئة</strong>
          </div>
          <div>
            الحروف المعاد إسنادها: <strong className={`font-mono ${modifiedLettersCount > 0 ? 'text-emerald-700 dark:text-emerald-300 font-bold' : 'text-[#0F1419] dark:text-[#F4F0E7]'}`}>{modifiedLettersCount}</strong>
          </div>
          <div>
            حالة اللام ألف (لا): <strong className={`font-mono ${isLaamAlifEnabled ? 'text-emerald-700 dark:text-emerald-300 font-bold' : 'text-[#7B8885]'}`}>{isLaamAlifEnabled ? 'مفعلة مستقلة' : 'مدمجة (افتراضي)'}</strong>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. THE THREE STAGES                                                       */}
      {/* ========================================================================= */}

      {/* STAGE 1: ماذا تريد أن تحصي؟ (What to count) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-xs font-bold">1</span>
            <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              المرحلة الأولى: ماذا تريد أن تحصي؟
            </h2>
          </div>
          <span className="text-xs text-[#7B8885]">اختر فئة الإحصاء التي ترغب بدراستها</span>
        </div>

        {/* 5 Big Friendly Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Card 1: Alphabet Letters */}
          <button
            type="button"
            onClick={handleSelectAlphabetPreset}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between ${
              countingScope === 'alphabet_28'
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:border-[#C5A16A] dark:bg-[#2B7470]/20 ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-xs'
                : isDark
                  ? 'border-[#235251] bg-[#122B2A] hover:border-[#3D6B68]'
                  : 'border-[#DED8C9] bg-[#FAF8F2] hover:border-[#B8935F]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-lg font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">ا ب ت</span>
                {countingScope === 'alphabet_28' && <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />}
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">إحصاء الحروف الهجائية</h3>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-1 leading-relaxed">
                إحصاء حروف المعجم الـ 28 المرجعية وتكرارها في كل سورة دون دمج أو تحويل.
              </p>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#DED8C9]/60 dark:border-[#235251] flex items-center justify-between text-[10px] text-[#7B8885]">
              <span>الوضع الافتراضي الكانوني</span>
              {isAlphabetScopeActive && (
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓ نشط</span>
              )}
            </div>
          </button>

          {/* Card 2: Special Dotless Categories */}
          <button
            type="button"
            onClick={handleSelectDotlessPreset}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between ${
              countingScope === 'phonetic_categories'
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:border-[#C5A16A] dark:bg-[#2B7470]/20 ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-xs'
                : isDark
                  ? 'border-[#235251] bg-[#122B2A] hover:border-[#3D6B68]'
                  : 'border-[#DED8C9] bg-[#FAF8F2] hover:border-[#B8935F]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-lg font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">ٮ ى ڡ</span>
                {countingScope === 'phonetic_categories' && <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />}
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">الفئات غير المنقوطة</h3>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-1 leading-relaxed">
                ضبط تلقائي لـ 12 إسناداً لمعيار رسم المصحف العتيق (ٮ، ى، ڡ، ح، د، ر، س، ص، ط، ع، ه، وبقاء ن).
              </p>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#DED8C9]/60 dark:border-[#235251] flex items-center justify-between text-[10px] text-[#7B8885]">
              <span>إعداد مسبق بنقرة واحدة</span>
              {isDotlessScopeActive && (
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓ نشط</span>
              )}
            </div>
          </button>

          {/* Card 3: Hamza & Alifs */}
          <button
            type="button"
            onClick={handleSelectHamzaPreset}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between ${
              countingScope === 'hamza_alif'
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:border-[#C5A16A] dark:bg-[#2B7470]/20 ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-xs'
                : isDark
                  ? 'border-[#235251] bg-[#122B2A] hover:border-[#3D6B68]'
                  : 'border-[#DED8C9] bg-[#FAF8F2] hover:border-[#B8935F]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-lg font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">ء أ إ آ ٱ</span>
                {countingScope === 'hamza_alif' && <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />}
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">الهمزات والألفات</h3>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-1 leading-relaxed">
                فصل الهمزة كوحدة مستقلة أو دمجها في الألف، مع ضبط الألف الخنجرية.
              </p>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#DED8C9]/60 dark:border-[#235251] text-[10px] text-[#7B8885]">
              الدقة في صور الهمزة
            </div>
          </button>

          {/* Card 4: Compound Units (Laam-Alif) */}
          <button
            type="button"
            onClick={handleSelectLaamAlifPreset}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between ${
              countingScope === 'laam_alif'
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:border-[#C5A16A] dark:bg-[#2B7470]/20 ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-xs'
                : isDark
                  ? 'border-[#235251] bg-[#122B2A] hover:border-[#3D6B68]'
                  : 'border-[#DED8C9] bg-[#FAF8F2] hover:border-[#B8935F]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-lg font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">لا</span>
                {countingScope === 'laam_alif' && <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />}
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">الوحدات المركبة (اللام ألف)</h3>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-1 leading-relaxed">
                احتساب «لا» كوحدة مركبة واحدة تخصم من اللام والألف الأصليين.
              </p>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#DED8C9]/60 dark:border-[#235251] flex items-center justify-between text-[10px] text-[#7B8885]">
              <span>منع العد المزدوج</span>
              {isLaamAlifEnabled && (
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓ مفعلة</span>
              )}
            </div>
          </button>

          {/* Card 5: Custom Standards */}
          <button
            type="button"
            onClick={handleSelectCustomPreset}
            className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between ${
              countingScope === 'custom_standards'
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 dark:border-[#C5A16A] dark:bg-[#2B7470]/20 ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A] shadow-xs'
                : isDark
                  ? 'border-[#235251] bg-[#122B2A] hover:border-[#3D6B68]'
                  : 'border-[#DED8C9] bg-[#FAF8F2] hover:border-[#B8935F]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <SlidersHorizontal className="w-5 h-5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                {countingScope === 'custom_standards' && <CheckCircle2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />}
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">تخصيص متقدم ومعايير جاهزة</h3>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-1 leading-relaxed">
                التبديل بين المعايير المعتمدة، استيراد/تصدير JSON، وتوليد فئات جديدة.
              </p>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#DED8C9]/60 dark:border-[#235251] text-[10px] text-[#7B8885]">
              للباحثين المتخصصين
            </div>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* STAGE 2: إعداد الإحصاء واختيار الحروف (Configure Counting)               */}
      {/* ========================================================================= */}
      <div className={`p-4 sm:p-5 rounded-xl border shadow-2xs space-y-4 ${
        isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-xs font-bold">2</span>
            <div>
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                المرحلة الثانية: إعداد الإحصاء واختيار الحروف والفئات
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
                انقر على أي حرف لتحديده أو تعديل إسناده، وتظهر التغييرات فوراً في عداد القرآن كاملاً.
              </p>
            </div>
          </div>

          {/* Quick Filter & Search Bar */}
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-[#7B8885]" />
                <input
                  type="text"
                  value={letterSearchQuery}
                  onChange={(e) => setLetterSearchQuery(e.target.value)}
                  placeholder="ابحث بالحرف أو الاسم..."
                  className={`w-full pr-8 pl-3 py-1.5 rounded-lg border text-xs ${
                    isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
              </div>

            <button
              type="button"
              onClick={() => setFilterModifiedOnly(!filterModifiedOnly)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                filterModifiedOnly
                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                  : isDark
                    ? 'border-[#235251] text-[#A8BCB9] hover:bg-[#182321]'
                    : 'border-[#DED8C9] text-[#53605E] hover:bg-[#F4F0E7]'
              }`}
            >
              {filterModifiedOnly ? '✓ الحروف المعدلة فقط' : 'عرض الكل'}
            </button>
            </div>
            {letterSearchQuery.trim() && (() => {
              const p = parseSearchQuery(letterSearchQuery);
              return p.kind === 'invalid' ? (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">{p.error}</p>
              ) : null;
            })()}
          </div>
        </div>

        {/* Cycle Alert Banner */}
        {cycleAlert && (
          <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 flex items-center justify-between text-xs font-bold animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="text-base">⚠️</span>
              <span>{cycleAlert}</span>
            </div>
            <button
              type="button"
              onClick={() => setCycleAlert(null)}
              className="text-xs px-2.5 py-1 rounded-md border border-red-500/30 hover:bg-red-500/20 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

        {/* Feature Spotlight Banner: Based on countingScope */}
        {countingScope === 'laam_alif' && (
          <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isLaamAlifEnabled
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
          }`}>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold font-mono text-[#1A5C5C] dark:text-[#C5A16A]">لا</span>
                <span className="font-bold text-sm">ميزة اللام ألف (لا) كوحدة إحصائية مستقلة:</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isLaamAlifEnabled ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300' : 'bg-gray-500/20 text-gray-700 dark:text-gray-300'
                }`}>
                  {isLaamAlifEnabled ? 'مفعلة حالياً (4,067 وحدة في القرآن)' : 'معطلة (مدمجة في اللام والألف)'}
                </span>
              </div>
              <p className="text-xs opacity-90 leading-relaxed">
                عند التفعيل، تُعامل «لا» كحرف مركب مستقل يخصم تلقائياً من عداد اللام والألف لمنع العد المزدوج، مع عدم الدمج عبر حدود الكلمات.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleLaamAlif}
              className={`px-4 py-2 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer shadow-xs ${
                isLaamAlifEnabled
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-[#1A5C5C] text-white hover:bg-[#134646]'
              }`}
            >
              {isLaamAlifEnabled ? 'تعطيل خيار لام ألف' : 'تفعيل خيار لام ألف الآن'}
            </button>
          </div>
        )}

        {countingScope === 'phonetic_categories' && (
          <div className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs ${
            isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#EFECE2]/90 border-[#DED8C9]'
          }`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                  معيار الفئات غير المنقوطة (رسم المصحف العتيق):
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30">
                  {isDotlessScopeActive ? '✓ المعيار مطبق ومفعل' : 'تخصيص يدوي'}
                </span>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تم تطبيق الإسنادات المعيارية تلقائياً: <strong>(ب، ت، ث ← ٮ)</strong> • <strong>(ي، ى ← ى)</strong> • <strong>(ف، ق ← ڡ)</strong> • <strong>(ج، خ ← ح)</strong> • <strong>(د، ذ ← د)</strong> • <strong>(ر، ز ← ر)</strong> • <strong>(س، ش ← س)</strong> • <strong>(ص، ض ← ص)</strong> • <strong>(ط، ظ ← ط)</strong> • <strong>(ع، غ ← ع)</strong> • <strong>(ة ← ه)</strong> • مع بقاء <strong>النون (ن)</strong> مستقلة دون تغيير.
              </p>
              <div className="text-[11px] text-[#7B8885] mt-0.5">
                يمكنك تعديل أي حرف بصورة منفردة في الشبكة أدناه، أو إعادة ضبط المعيار بنقرة واحدة.
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
              <button
                type="button"
                onClick={handleSelectDotlessPreset}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-[#1A5C5C]/40 text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/10 transition-colors cursor-pointer"
                title="إعادة تطبيق المعيار كاملاً"
              >
                إعادة تطبيق المعيار
              </button>
              <button
                type="button"
                onClick={handleSelectAlphabetPreset}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] transition-colors cursor-pointer shadow-2xs"
                title="الرجوع إلى المعيار الكانوني المرجعي (28 حرفاً)"
              >
                العودة للهجائي (28)
              </button>
            </div>
          </div>
        )}

        {/* Interactive Alphabet Grid: Beautiful, touch-friendly cards */}
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-10 gap-2">
          {filteredLetters.map(item => {
            const currentRule = activeProfile.mappingRules[item.code];
            const currentCatId = currentRule?.targetCategoryId || item.defaultCat;
            const isModified = currentCatId !== item.defaultCat;
            const targetCat = availableCategories.find(c => c.id === currentCatId);
            const isSelected = selectedLetters.includes(item.code);
            const resolution = resolveTerminalCategory(item.code, activeProfile);
            const letterOccurrences = effectiveResult.letterStats.globalStats[item.code]?.totalOccurrences ?? 0;

            return (
              <div
                key={item.code}
                className={`p-2.5 rounded-xl border flex flex-col justify-between transition-all select-none ${
                  isSelected
                    ? 'border-[#1A5C5C] bg-[#1A5C5C]/15 dark:border-[#C5A16A] dark:bg-[#2B7470]/30 ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                    : isModified
                      ? 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10'
                      : isDark
                        ? 'border-[#235251] bg-[#182321] hover:border-[#3D6B68]'
                        : 'border-[#DED8C9] bg-white hover:border-[#B8935F]'
                }`}
              >
                {/* Header: Checkbox & Letter symbol */}
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLetters(prev => 
                        prev.includes(item.code) ? prev.filter(c => c !== item.code) : [...prev, item.code]
                      );
                    }}
                    className="cursor-pointer text-[#7B8885] hover:text-[#1A5C5C]"
                    title="تحديد الحرف للإجراء المجمع"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>

                  <span className="text-2xl font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                    {item.code}
                  </span>
                </div>

                {/* Name & Count */}
                <div className="mt-1 text-center">
                  <span className="block text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {item.name}
                  </span>
                  <span className="block text-[10px] font-mono text-[#7B8885]">
                    {letterOccurrences > 0 ? `${formatStatValue(letterOccurrences)} مرة` : '0 مرة'}
                  </span>
                </div>

                {/* Category Assignment Select */}
                <div className="mt-2 pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#235251]/60">
                  <select
                    value={currentCatId}
                    onChange={(e) => handleUpdateRule(item.code, { targetCategoryId: e.target.value })}
                    className={`w-full py-1 px-1 rounded text-[10px] font-bold border cursor-pointer ${
                      isModified
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                        : isDark
                          ? 'bg-[#122B2A] border-[#235251] text-[#F4F0E7]'
                          : 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]'
                    }`}
                    title={`إسناد حرف ${item.name}`}
                  >
                    {availableCategories.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.symbol} - {cat.label}
                      </option>
                    ))}
                  </select>

                  {resolution.isChained && (
                    <div 
                      className="mt-1 px-1 py-0.5 rounded text-[9px] font-bold text-center bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 truncate cursor-help"
                      title={`سلسلة الإسناد المتسلسل: ${formatMappingChain(resolution.chain, activeProfile)}`}
                    >
                      <span>← {resolution.terminalCategory?.symbol} ({resolution.terminalCategory?.label})</span>
                    </div>
                  )}

                  {isModified && (
                    <button
                      type="button"
                      onClick={() => handleUpdateRule(item.code, { targetCategoryId: item.defaultCat })}
                      className="mt-1 w-full text-[9px] text-[#7B8885] hover:text-[#1A5C5C] flex items-center justify-center gap-1 cursor-pointer"
                      title="استعادة الفئة الأصلية"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>استعادة</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Batch Operations Bar: Appears when letters are checked */}
        {selectedLetters.length > 0 && (
          <div className="p-3 rounded-xl bg-[#1A5C5C]/10 border border-[#1A5C5C]/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                تم تحديد {selectedLetters.length} حرف:
              </span>
              <span className="font-mono font-bold">{selectedLetters.join('، ')}</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[#53605E] dark:text-[#A8BCB9]">إسناد دفعة واحدة إلى:</span>
              <select
                onChange={(e) => {
                  if (e.target.value) handleBatchAssign(e.target.value);
                }}
                defaultValue=""
                className={`p-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                  isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                }`}
              >
                <option value="" disabled>اختر الفئة المستهدفة...</option>
                {availableCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {cat.symbol} — {cat.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleBatchReset}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-[#DED8C9] dark:border-[#235251] hover:bg-[#DED8C9]/30 cursor-pointer"
              >
                استعادة فئات الحروف المحددة
              </button>

              <button
                type="button"
                onClick={() => setSelectedLetters([])}
                className="text-xs text-[#7B8885] hover:underline cursor-pointer"
              >
                إلغاء التحديد
              </button>
            </div>
          </div>
        )}

        {/* Live Instant Preview with Sample Quranic Text */}
        <div className={`p-3.5 rounded-xl border text-xs space-y-2 ${
          isDark ? 'bg-[#182321]/60 border-[#235251]' : 'bg-[#F4F0E7]/60 border-[#DED8C9]'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>معاينة الإحصاء الفورية على نص قرآني:</span>
            </span>

            <div className="flex items-center gap-1 flex-wrap">
              {SAMPLE_QURANIC_WORDS.slice(0, 4).map((sample, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPreviewInputText(sample.text)}
                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer transition-colors ${
                    previewInputText === sample.text
                      ? 'bg-[#1A5C5C] text-white border-[#1A5C5C]'
                      : 'border-[#DED8C9] dark:border-[#235251] hover:bg-[#DED8C9]/30'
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
                className={`w-full p-2 rounded-lg border text-xs font-sans-arabic ${
                  isDark ? 'bg-[#122B2A] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                }`}
              />
            </div>
            <div className="flex items-center gap-2 font-mono text-xs">
              <span>الوحدات: <strong className="text-[#1A5C5C] dark:text-[#C5A16A] font-bold text-sm">{previewResult.totalUnits}</strong></span>
              <span>·</span>
              <span>الكانوني: <strong className="text-[#7B8885]">{baselineResult.totalUnits}</strong></span>
              <span>·</span>
              <span>الفارق: <strong className={previewResult.totalUnits === baselineResult.totalUnits ? 'text-emerald-600' : 'text-amber-600'}>
                {previewResult.totalUnits - baselineResult.totalUnits === 0 ? '0 (تطابق)' : `${previewResult.totalUnits - baselineResult.totalUnits > 0 ? '+' : ''}${previewResult.totalUnits - baselineResult.totalUnits}`}
              </strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* STAGE 3: النتائج الإحصائية (Results Dashboard)                            */}
      {/* ========================================================================= */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-xs font-bold">3</span>
            <div>
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                المرحلة الثالثة: النتائج الإحصائية الدقيقة
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
                استعراض تكرارات الحروف، النسب المئوية، والمقارنة على مستوى السور بدون أي التباس.
              </p>
            </div>
          </div>

          {/* View Mode Switcher */}
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2">
              <div className="relative min-w-[160px]">
                <Search className="w-3.5 h-3.5 absolute right-2.5 top-2.5 text-[#7B8885]" />
                <input
                  type="text"
                  value={resultsSearchQuery}
                  onChange={(e) => setResultsSearchQuery(e.target.value)}
                  placeholder="تصفية النتائج..."
                  className={`w-full pr-8 pl-3 py-1.5 rounded-lg border text-xs ${
                    isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
              </div>
              {resultsSearchQuery.trim() && parseSearchQuery(resultsSearchQuery).kind === 'invalid' && (
                <p className="text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300">
                  {parseSearchQuery(resultsSearchQuery).error}
                </p>
              )}
            </div>

            <div className="flex items-center p-0.5 rounded-lg border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A]">
              <button
                type="button"
                onClick={() => setResultsViewMode('grid')}
                className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition-colors ${
                  resultsViewMode === 'grid'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                    : 'text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                بطاقات
              </button>
              <button
                type="button"
                onClick={() => setResultsViewMode('table')}
                className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition-colors ${
                  resultsViewMode === 'table'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                    : 'text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                جدول
              </button>
              <button
                type="button"
                onClick={() => setResultsViewMode('surahs')}
                className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer transition-colors ${
                  resultsViewMode === 'surahs'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                    : 'text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                توزيع السور (114)
              </button>
            </div>
          </div>
        </div>

        {/* RESULTS: Grid Cards Mode */}
        {resultsViewMode === 'grid' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {resultsLetterEntries.map((item, idx) => (
              <div
                key={item.symbol}
                className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all shadow-2xs ${
                  isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between">
                    <span className="text-[10px] font-mono text-[#7B8885]">#{idx + 1}</span>
                    <span className="text-2xl font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      {item.symbol}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-1">
                    {item.name}
                  </h3>
                </div>

                <div className="mt-3 pt-2 border-t border-[#DED8C9]/60 dark:border-[#235251]/60 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7B8885] text-[11px]">التكرار:</span>
                    <strong className="font-mono text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                      {formatStatValue(item.count)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7B8885] text-[11px]">النسبة:</span>
                    <strong className="font-mono text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                      {item.percentage !== undefined ? `${item.percentage.toFixed(2)}%` : `${((item.count / totalQuranUnits) * 100).toFixed(2)}%`}
                    </strong>
                  </div>
                  {item.maxSurah && (
                    <div className="text-[10px] text-[#7B8885] truncate pt-0.5" title={`أعلى سورة: ${item.maxSurah.name}`}>
                      الأعلى: {formatSurahName(item.maxSurah.name)} ({item.maxSurah.count})
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* RESULTS: Table Mode */}
        {resultsViewMode === 'table' && (
          <div className={`overflow-x-auto rounded-xl border shadow-2xs ${
            isDark ? 'border-[#235251] bg-[#122B2A]' : 'border-[#DED8C9] bg-[#FAF8F2]'
          }`}>
            <table className="w-full text-right text-xs">
              <thead className={`border-b text-[11px] font-bold uppercase tracking-wider ${
                isDark ? 'bg-[#162E2D] border-[#235251] text-[#A8BCB9]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#53605E]'
              }`}>
                <tr>
                  <th className="py-3 px-3">الترتيب</th>
                  <th className="py-3 px-3">الرمز</th>
                  <th className="py-3 px-3">المسمى</th>
                  <th className="py-3 px-3">التكرار الإجمالي</th>
                  <th className="py-3 px-3">النسبة المئوية</th>
                  <th className="py-3 px-3">أعلى سورة تكراراً</th>
                  <th className="py-3 px-3">أدنى سورة تكراراً</th>
                  <th className="py-3 px-3">السور الخالية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#235251]/60 font-sans-arabic">
                {resultsLetterEntries.map((item, idx) => (
                  <tr key={item.symbol} className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#7B8885]">#{idx + 1}</td>
                    <td className="py-2.5 px-3 font-bold text-xl font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      {item.symbol}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {formatStatValue(item.count)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold">
                      {item.percentage !== undefined ? `${item.percentage.toFixed(2)}%` : `${((item.count / totalQuranUnits) * 100).toFixed(2)}%`}
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      {item.maxSurah ? `${formatSurahName(item.maxSurah.name)} (${item.maxSurah.count})` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      {item.minSurah ? `${formatSurahName(item.minSurah.name)} (${item.minSurah.count})` : '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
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
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {effectiveResult.surahs.map(surah => {
                const totalLettersInSurah = Object.values(surah.letters.plainCounts).reduce((a: number, b: any) => a + Number(b || 0), 0);
                const topLetterPairs = Object.entries(surah.letters.plainCounts)
                  .sort((a, b) => Number(b[1] || 0) - Number(a[1] || 0))
                  .slice(0, 3);

                return (
                  <div
                    key={surah.number}
                    onClick={() => setSelectedSurahDetail(surah.number)}
                    className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all shadow-2xs hover:border-[#1A5C5C] ${
                      selectedSurahDetail === surah.number
                        ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 ring-1 ring-[#1A5C5C]'
                        : isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] flex items-center justify-center font-mono text-xs font-bold">
                          {surah.number}
                        </span>
                        <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatSurahName(surah.name)}
                        </h4>
                      </div>
                      <span className="text-[10px] text-[#7B8885]">{surah.isMeccan ? 'مكية' : 'مدنية'}</span>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#7B8885] text-[11px]">إجمالي الوحدات:</span>
                        <strong className="font-mono text-[#1A5C5C] dark:text-[#C5A16A]">
                          {formatStatValue(totalLettersInSurah)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-[#DED8C9]/40 dark:border-[#235251]/40">
                        <span className="text-[#7B8885] text-[10px]">الحروف الأكثر تكراراً:</span>
                        <div className="flex items-center gap-1.5 font-bold font-mono text-[11px]">
                          {topLetterPairs.map(([letSym, cnt]) => (
                            <span key={letSym} className="text-[#0F1419] dark:text-[#F4F0E7]">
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
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 4. ADVANCED LEVEL DRAWER (For Scholarly Research)                          */}
      {/* ========================================================================= */}
      {showAdvancedSettings && (
        <div className={`mt-8 p-5 sm:p-6 rounded-2xl border shadow-lg space-y-6 ${
          isDark ? 'bg-[#102423] border-[#235251]' : 'bg-[#F5F2E9] border-[#DED8C9]'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-[#DED8C9] dark:border-[#235251]">
            <div>
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                <h3 className="text-base sm:text-lg font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  المستوى المتقدم — الضبط المعياري للباحثين
                </h3>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                تخصيص قواعد الهمزات المنفردة، التاء المربوطة، الألف الخنجرية، استراتيجيات الكلمات، واستيراد/تصدير ملفات JSON.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedSettings(false)}
              className="text-xs font-bold text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] flex items-center gap-1 cursor-pointer"
            >
              <span>إغلاق الإعدادات المتقدمة</span>
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>

          {/* Advanced Sub-Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#DED8C9]/70 dark:border-[#235251]/70">
            {[
              { id: 'presets', label: 'المعايير الجاهزة والمحفوظة', icon: Layers },
              { id: 'hamza_table', label: 'جدول الهمزات والألفات المفصل', icon: Hash },
              { id: 'subletters', label: 'التاء المربوطة والخنجرية والصلة', icon: Sparkles },
              { id: 'words', label: 'قواعد الكلمات وتجزئة المعجم', icon: FileCode },
              { id: 'categories', label: 'سجل الفئات المخصصة', icon: BookOpen },
              { id: 'json', label: 'استيراد وتصدير JSON', icon: Download },
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = advancedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAdvancedTab(tab.id as any)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                      : isDark
                        ? 'text-[#A8BCB9] hover:bg-[#182321]'
                        : 'text-[#53605E] hover:bg-[#EFECE2]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ADVANCED TAB 1: Presets & Profiles Management */}
          {advancedTab === 'presets' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
                  اختر معياراً تشغيلياً جاهزاً، أو استنسخ أي معيار لتعديل قواعده بحرية.
                </span>
                <button
                  type="button"
                  onClick={() => cloneProfileAsCustom(activeProfile.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إنشاء معيار مخصص جديد</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {allProfiles.map(profile => {
                  const isActive = profile.id === activeProfile.id;
                  return (
                    <div 
                      key={profile.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                        isActive 
                          ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#1A5C5C]/5 dark:bg-[#2B7470]/15 ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]' 
                          : isDark ? 'border-[#235251] bg-[#122B2A]' : 'border-[#DED8C9] bg-[#FAF8F2]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            profile.isBuiltIn ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A]' : 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                          }`}>
                            {profile.isBuiltIn ? 'معيار جاهز' : 'معيار مخصص'}
                          </span>
                          <span className="text-[10px] font-mono text-[#7B8885]">{profile.hash}</span>
                        </div>
                        <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">{profile.name}</h4>
                        <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] line-clamp-2 leading-relaxed">{profile.description}</p>
                      </div>

                      <div className="pt-3 mt-2 border-t border-[#DED8C9]/60 dark:border-[#235251] flex items-center justify-between">
                        <span className="text-[11px] text-[#7B8885]">{profile.categories.length} فئة</span>
                        <div className="flex items-center gap-1.5">
                          {isActive ? (
                            <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              <span>نشط</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveProfileId(profile.id)}
                              className="px-2.5 py-1 rounded text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] cursor-pointer"
                            >
                              تفعيل
                            </button>
                          )}
                          {!profile.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => deleteCustomProfile(profile.id)}
                              className="p-1 text-red-600 hover:bg-red-500/10 rounded cursor-pointer"
                              title="حذف هذا المعيار"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ADVANCED TAB 2: Hamza & Alifs Detailed Table */}
          {advancedTab === 'hamza_table' && (
            <div className="space-y-3">
              <span className="text-xs text-[#53605E] dark:text-[#A8BCB9] block">
                تخصيص قواعد الهمزات والألفات بدقة برمجية صريحة (10 صور للهمزة والألف):
              </span>
              <div className={`overflow-x-auto rounded-xl border ${isDark ? 'border-[#235251] bg-[#122B2A]' : 'border-[#DED8C9] bg-white'}`}>
                <table className="w-full text-right text-xs">
                  <thead className={`border-b text-[11px] font-bold uppercase ${
                    isDark ? 'bg-[#162E2D] border-[#235251] text-[#A8BCB9]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#53605E]'
                  }`}>
                    <tr>
                      <th className="py-2.5 px-3">الرسم</th>
                      <th className="py-2.5 px-3">Unicode</th>
                      <th className="py-2.5 px-3">المسمى</th>
                      <th className="py-2.5 px-3">طبيعة الإجراء</th>
                      <th className="py-2.5 px-3">الفئة المسند إليها</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#235251]/60">
                    {HAMZA_ALIF_KEYS.map(item => {
                      const defaultTarget = item.code === '\u0626' ? 'yaa' : item.code === '\u0624' ? 'waw' : 'alif';
                      const rule = activeProfile.mappingRules[item.code] || {
                        sourceGrapheme: item.code,
                        sourceName: item.name,
                        action: 'map_single',
                        targetCategoryId: defaultTarget,
                        description: ''
                      };
                      return (
                        <tr key={item.code} className="hover:bg-[#1A5C5C]/5">
                          <td className="py-2 px-3 font-bold text-lg font-heading text-[#1A5C5C] dark:text-[#C5A16A]">{item.code}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-[#7B8885]">{item.hex}</td>
                          <td className="py-2 px-3">{item.name}</td>
                          <td className="py-2 px-3">
                            <select
                              value={rule.action}
                              onChange={(e) => handleUpdateRule(item.code, { action: e.target.value as StatisticalActionType })}
                              className={`p-1 rounded border text-xs ${isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]'}`}
                            >
                              <option value="map_single">وحدة إحصائية مفردة (1-to-1)</option>
                              <option value="map_multi">تفكيك لوحدات متعددة (1-to-N)</option>
                              <option value="exclude">استبعاد بالكامل (0 وحدات)</option>
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            {rule.action !== 'exclude' ? (
                              <div>
                                <select
                                  value={rule.targetCategoryId || defaultTarget}
                                  onChange={(e) => handleUpdateRule(item.code, { targetCategoryId: e.target.value })}
                                  className={`p-1 rounded border text-xs font-bold ${isDark ? 'bg-[#182321] border-[#235251] text-[#C5A16A]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#1A5C5C]'}`}
                                >
                                  {availableCategories.map(cat => (
                                    <option key={cat.id} value={cat.id}>
                                      {cat.label} ({cat.symbol})
                                    </option>
                                  ))}
                                </select>
                                {(() => {
                                  const resolution = resolveTerminalCategory(item.code, activeProfile);
                                  if (resolution.isChained) {
                                    return (
                                      <div 
                                        className="mt-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 truncate cursor-help"
                                        title={`سلسلة الإسناد المتسلسل: ${formatMappingChain(resolution.chain, activeProfile)}`}
                                      >
                                        المآل: ← {resolution.terminalCategory?.symbol} ({resolution.terminalCategory?.label})
                                      </div>
                                    );
                                  }
                                  return null;
                                })()}
                              </div>
                            ) : (
                              <span className="text-[#7B8885] italic">مستبعد</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ADVANCED TAB 3: Subletters & Diacritics Rules */}
          {advancedTab === 'subletters' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {/* Taa Marbuta */}
              <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-white border-[#DED8C9]'}`}>
                <span className="text-base font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">التاء المربوطة (ة)</span>
                <p className="text-[11px] text-[#7B8885] my-2">تحديد المعيار الصوتي/الرسمي لإسناد التاء المربوطة.</p>
                <select
                  value={activeProfile.mappingRules['\u0629']?.targetCategoryId || 'taa'}
                  onChange={(e) => handleUpdateRule('\u0629', { targetCategoryId: e.target.value })}
                  className={`w-full p-2 rounded-lg border text-xs font-bold ${isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]'}`}
                >
                  <option value="taa">إسناد إلى التاء (ت) — المعيار الكانوني المرجعي وصلاً</option>
                  <option value="haa">إسناد إلى الهاء (ه) — المعيار الوقفي الصوتي</option>
                  <option value="taa_marbuta">فئة مستقلة خاصة بالتاء المربوطة (ة)</option>
                </select>
              </div>

              {/* Dagger Alif */}
              <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-white border-[#DED8C9]'}`}>
                <span className="text-base font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">الألف الخنجرية (ٰ)</span>
                <p className="text-[11px] text-[#7B8885] my-2">الرمز الصغير للدلالة على مد الألف (مثل: مَٰلِكِ، ٱلرَّحْمَٰنِ).</p>
                <select
                  value={activeProfile.mappingRules['\u0670']?.action === 'exclude' ? 'exclude' : (activeProfile.mappingRules['\u0670']?.targetCategoryId || 'alif')}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'exclude') {
                      handleUpdateRule('\u0670', { action: 'exclude', targetCategoryId: undefined });
                    } else {
                      handleUpdateRule('\u0670', { action: 'map_single', targetCategoryId: val });
                    }
                  }}
                  className={`w-full p-2 rounded-lg border text-xs font-bold ${isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]'}`}
                >
                  <option value="exclude">استبعاد تماماً (0 وحدات) — المعيار الكانوني المرجعي</option>
                  <option value="alif">احتساب كوحدة ألف إحصائية كاملة (1 وحدة)</option>
                </select>
              </div>

              {/* Sila Marks */}
              <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-white border-[#DED8C9]'}`}>
                <span className="text-base font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">حروف الصلة والحروف الصغيرة (ۥ، ۦ)</span>
                <p className="text-[11px] text-[#7B8885] my-2">الفصل بين صلة الضمير الطرفية والأحرف الصغيرة الأصلية داخل الكلمة.</p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeProfile.contextualRules.find(r => r.id === 'rule_small_waw_ya_sila')?.enabled ?? true}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateActiveProfileRules(prev => ({
                        ...prev,
                        contextualRules: prev.contextualRules.map(r => 
                          r.id === 'rule_small_waw_ya_sila' ? { ...r, enabled: checked } : r
                        )
                      }));
                    }}
                    className="rounded text-[#1A5C5C]"
                  />
                  <span>استبعاد صلة الضمير الطرفية مع حفظ الحروف الداخلية (الكانوني)</span>
                </label>
              </div>

              {/* Alif Maqsura */}
              <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-white border-[#DED8C9]'}`}>
                <span className="text-base font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">الألف المقصورة (ى)</span>
                <p className="text-[11px] text-[#7B8885] my-2">تحديد كيفية إسناد الألف المقصورة الخالية من النقط.</p>
                <select
                  value={activeProfile.mappingRules['\u0649']?.targetCategoryId || 'yaa'}
                  onChange={(e) => handleUpdateRule('\u0649', { targetCategoryId: e.target.value })}
                  className={`w-full p-2 rounded-lg border text-xs font-bold ${isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]'}`}
                >
                  <option value="yaa">إسناد إلى الياء (ي) — المعيار الكانوني الكوفي بحسب الرسم</option>
                  <option value="alif">إسناد إلى الألف (ا) — المعيار الصوتي الدلالي</option>
                  <option value="alif_maqsura">فئة مستقلة خاصة بالألف المقصورة (ى)</option>
                </select>
              </div>
            </div>
          )}

          {/* ADVANCED TAB 4: Words & Tokenization */}
          {advancedTab === 'words' && (
            <div className={`p-4 rounded-xl border space-y-3 text-xs ${isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-white border-[#DED8C9]'}`}>
              <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] block text-sm">استراتيجية تجزئة الكلمات (Tokenization):</span>
              <div className="space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="advTokenStrategy"
                    checked={activeProfile.wordRules.tokenizationStrategy === 'whitespace'}
                    onChange={() => {
                      updateActiveProfileRules(prev => ({
                        ...prev,
                        wordRules: { ...prev.wordRules, tokenizationStrategy: 'whitespace' }
                      }));
                    }}
                    className="mt-0.5 text-[#1A5C5C]"
                  />
                  <div>
                    <span className="font-bold">التجزئة بالفراغ الأبيض فقط (Whitespace) — المعيار الكانوني</span>
                    <p className="text-[11px] text-[#7B8885]">حروف العطف والجر المتصلة تُحسب مع الكلمة ككتلة رسمية واحدة.</p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="advTokenStrategy"
                    checked={activeProfile.wordRules.tokenizationStrategy === 'morphological_clitics'}
                    onChange={() => {
                      updateActiveProfileRules(prev => ({
                        ...prev,
                        wordRules: { ...prev.wordRules, tokenizationStrategy: 'morphological_clitics' }
                      }));
                    }}
                    className="mt-0.5 text-[#1A5C5C]"
                  />
                  <div>
                    <span className="font-bold">فصل الحروف الوظيفية اللصيقة (Clitic Tokenization)</span>
                    <p className="text-[11px] text-[#7B8885]">فصل واو العطف وباء الجر ولام الجر لتُعد كوحدات لغوية مستقلة.</p>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* ADVANCED TAB 5: Categories Registry */}
          {advancedTab === 'categories' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
                  قائمة الفئات التي تُفرز إليها وحدات النص الإحصائية ({activeProfile.categories.length} فئة).
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewCatModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة فئة إحصائية جديدة</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center text-xs">
                {activeProfile.categories.map(cat => {
                  const resolution = resolveTerminalCategory(cat.id, activeProfile);
                  const isForwarded = resolution.terminalCategoryId !== cat.id;

                  return (
                    <div 
                      key={cat.id} 
                      className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                        isForwarded 
                          ? 'opacity-70 border-dashed border-amber-500/40 bg-amber-500/5' 
                          : isDark ? 'bg-[#122B2A] border-[#235251]' : 'bg-white border-[#DED8C9]'
                      }`}
                    >
                      <div>
                        <span className="text-xl font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A] block">{cat.symbol}</span>
                        <span className="font-bold text-xs block mt-0.5">{cat.label}</span>
                        <span className="text-[9px] font-mono text-[#7B8885] block">{cat.id}</span>
                      </div>

                      <div className="mt-2 pt-1 border-t border-[#DED8C9]/40 dark:border-[#235251]/40 text-[9px]">
                        {isForwarded ? (
                          <span 
                            className="text-amber-800 dark:text-amber-300 font-bold block truncate" 
                            title={`مُسندة متسلسلاً: ${formatMappingChain(resolution.chain, activeProfile)}`}
                          >
                            ← {resolution.terminalCategory?.symbol}
                          </span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold block">✓ مستقلة</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ADVANCED TAB 6: JSON Import/Export */}
          {advancedTab === 'json' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#53605E] dark:text-[#A8BCB9]">
                  تصدير أو استيراد ملف المعيار بصيغة JSON الموحدة للتوثيق البحثي:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const json = exportProfileAsJson();
                    const blob = new Blob([json], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${activeProfile.id}.json`;
                    a.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تحميل كملف JSON</span>
                </button>
              </div>

              <textarea
                rows={8}
                value={jsonInput || exportProfileAsJson()}
                onChange={(e) => {
                  setJsonInput(e.target.value);
                  setJsonStatus({ type: 'idle' });
                }}
                className={`w-full p-3 rounded-xl border font-mono text-xs ${
                  isDark ? 'bg-[#122B2A] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                }`}
              />

              {jsonStatus.type === 'error' && (
                <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600">
                  {jsonStatus.message}
                </div>
              )}
              {jsonStatus.type === 'success' && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600">
                  {jsonStatus.message}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!jsonInput.trim()) return;
                  const result = importProfileFromJson(jsonInput);
                  if (result.success) {
                    setJsonStatus({ type: 'success', message: '✓ تم استيراد المعيار وتفعيله بنجاح!' });
                  } else {
                    setJsonStatus({ type: 'error', message: result.error || 'فشل الاستيراد' });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>التحقق من ملف JSON وتفعيله</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. ADD CATEGORY MODAL                                                      */}
      {/* ========================================================================= */}
      {showNewCatModal && createPortal(
        <div 
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowNewCatModal(false);
          }}
        >
          <div className={`w-full max-w-md p-5 rounded-2xl border shadow-xl flex flex-col text-right font-sans-arabic ${
            isDark ? 'bg-[#122B2A] border-[#235251] text-[#F4F0E7]' : 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]'
          }`}>
            <h3 className="text-base font-bold mb-3 text-[#1A5C5C] dark:text-[#C5A16A]">
              إضافة فئة إحصائية جديدة
            </h3>

            {newCatError && (
              <div className="mb-3 p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600">
                {newCatError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block mb-1 font-bold">معرّف الفئة (ID بالإنجليزية دون مسافات):</label>
                <input
                  type="text"
                  value={newCatId}
                  onChange={(e) => setNewCatId(e.target.value)}
                  placeholder="e.g. hamza_standalone"
                  className={`w-full p-2 rounded-lg border font-mono text-xs ${
                    isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
              </div>
              <div>
                <label className="block mb-1 font-bold">المسمى العربي للعرض:</label>
                <input
                  type="text"
                  value={newCatLabel}
                  onChange={(e) => setNewCatLabel(e.target.value)}
                  placeholder="مثال: همزة مستقلة"
                  className={`w-full p-2 rounded-lg border text-xs ${
                    isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
              </div>
              <div>
                <label className="block mb-1 font-bold">الرمز البصري التعبيري:</label>
                <input
                  type="text"
                  value={newCatSymbol}
                  onChange={(e) => setNewCatSymbol(e.target.value)}
                  placeholder="مثال: ء"
                  className={`w-full p-2 rounded-lg border text-xs ${
                    isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
              </div>
              <div>
                <label className="block mb-1 font-bold">وصف منهجي (اختياري):</label>
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="شرح سبب إنشاء الفئة..."
                  className={`w-full p-2 rounded-lg border text-xs ${
                    isDark ? 'bg-[#182321] border-[#235251] text-[#F4F0E7]' : 'bg-white border-[#DED8C9] text-[#0F1419]'
                  }`}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-[#DED8C9] dark:border-[#235251]">
              <button
                type="button"
                onClick={() => setShowNewCatModal(false)}
                className="px-3 py-1.5 rounded-md text-xs font-bold border border-[#DED8C9] dark:border-[#235251] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleAddCategory}
                className="px-3.5 py-1.5 rounded-md text-xs font-bold bg-[#1A5C5C] text-white hover:bg-[#134646] cursor-pointer shadow-xs"
              >
                حفظ الفئة
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
