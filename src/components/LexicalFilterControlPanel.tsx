// src/components/LexicalFilterControlPanel.tsx
// لوحة ضوابط وفلاتر المعجم المتوافقة مع المحرك المركزي للمعايير الإحصائية

import React, { useState } from 'react';
import {
  SlidersHorizontal,
  RotateCcw,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Layers,
  Filter,
  Tag,
  Type,
  Cpu,
} from 'lucide-react';
import {
  LexicalFilterOptions,
  LexicalNormalizationLevel,
  DEFAULT_LEXICAL_OPTIONS,
} from '../utils/lexicalFilters';
import { WordStatisticalRules } from '../types/statisticalStandards';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { LEXICAL_NORMALIZATION_LEVELS } from '../utils/lexicalNormalizationMeta';
import { LexicalNormalizationExplainer } from './LexicalNormalizationExplainer';

interface LexicalFilterControlPanelProps {
  options: LexicalFilterOptions;
  onChange: (newOptions: LexicalFilterOptions) => void;
  activeSurahsCount?: number;
  totalFilteredWords?: number;
  defaultExpanded?: boolean;
  embedded?: boolean;
  normalizationLevel?: LexicalNormalizationLevel;
  onChangeNormalizationLevel?: (level: LexicalNormalizationLevel) => void;
}

const SAMPLE_EXCLUSIONS = ['قال', 'كان', 'جعل', 'يا', 'آمنوا', 'كفروا'];

export const LexicalFilterControlPanel: React.FC<LexicalFilterControlPanelProps> = ({
  options,
  onChange,
  defaultExpanded = false,
  embedded = false,
  normalizationLevel,
  onChangeNormalizationLevel,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const {
    activeProfile,
    isBaselineActive,
    updateActiveProfileRules,
    resetToBaseline,
  } = useStatisticalStandards();

  const wordRules = activeProfile.wordRules;
  const isWawConjunctionActive = wordRules.tokenizationStrategy === 'waw_conjunction';
  const isCliticsActive = wordRules.tokenizationStrategy === 'morphological_clitics';
  const isLemmatizationAllowed = wordRules.lemmatizationEnabled !== false;

  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded || embedded);
  const [customWordInput, setCustomWordInput] = useState<string>('');
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'engine' | 'stopwords' | 'prefixes' | 'custom' | 'display'
  >('engine');

  const activeLocalCriteriaCount = [
    options.excludePrepositions,
    options.excludeConjunctions,
    options.excludeParticles,
    options.excludePronounsAndNouns,
    options.stripWawPrefix,
    options.stripFaPrefix,
    options.stripBaPrefix,
    options.stripLamPrefix,
    options.stripAlPrefix,
    options.normalizeAlef,
    options.normalizeTaaMarbuta,
    options.normalizeYaa,
    options.minWordLength > 1,
    options.customExcludedWords.length > 0,
    options.ttrCalculationMode === 'filtered',
    options.sortBy === 'alphabetical',
    options.topWordsCount !== DEFAULT_LEXICAL_OPTIONS.topWordsCount,
  ].filter(Boolean).length;

  const activeEngineOverridesCount = [
    wordRules.tokenizationStrategy !== 'whitespace',
    !wordRules.stripDiacriticsInLexical,
    !wordRules.normalizeAlifsInLexical,
    wordRules.normalizeTaaMarbutaToHaaInLexical,
    !wordRules.preserveStandaloneHamzaInLexical,
    !wordRules.lemmatizationEnabled,
  ].filter(Boolean).length;

  const totalActiveControls = activeLocalCriteriaCount + activeEngineOverridesCount;

  const updateWordRule = <K extends keyof WordStatisticalRules>(
    key: K,
    value: WordStatisticalRules[K]
  ) => {
    const result = updateActiveProfileRules(prev => ({
      ...prev,
      wordRules: {
        ...prev.wordRules,
        [key]: value,
      },
    }));
    if (!result.success) {
      setRuleError(result.error || 'تعذر حفظ تعديل قاعدة الكلمات في المعيار النشط');
      return;
    }
    setRuleError(null);
  };

  const handleToggle = (key: keyof LexicalFilterOptions) => {
    onChange({
      ...options,
      [key]: !options[key],
    });
  };

  const handleResetLocalFilters = () => {
    onChange({ ...DEFAULT_LEXICAL_OPTIONS });
    setCustomWordInput('');
    if (onChangeNormalizationLevel) {
      onChangeNormalizationLevel('L3');
    }
  };

  const handleAddCustomWord = () => {
    const trimmed = customWordInput.trim();
    if (!trimmed) return;
    if (!options.customExcludedWords.includes(trimmed)) {
      onChange({
        ...options,
        customExcludedWords: [...options.customExcludedWords, trimmed],
      });
    }
    setCustomWordInput('');
  };

  const handleRemoveCustomWord = (word: string) => {
    onChange({
      ...options,
      customExcludedWords: options.customExcludedWords.filter(w => w !== word),
    });
  };

  const surfaceClass = isLight
    ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
    : 'bg-[#172322] border-[#33433F] text-[#F4F0E7]';
  const wellClass = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9]'
    : 'bg-[#121C1B] border-[#33433F]';
  const dividerClass = isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]';
  const mutedText = isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]';

  const getOptionButtonClass = (active: boolean, gold = false) => {
    if (active) {
      return gold
        ? 'bg-[#8C6B37] dark:bg-[#C5A16A] border-[#8C6B37] dark:border-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] font-bold'
        : 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7] font-bold';
    }
    return isLight
      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/50'
      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60';
  };

  const showBody = embedded || isExpanded;

  return (
    <div
      id="lexical-filter-control-panel"
      className={`rounded-[8px] border transition-colors overflow-hidden ${surfaceClass}`}
    >
      {/* Header Strip */}
      <div className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 border-b ${dividerClass}`}>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <h4 className="text-xs sm:text-sm font-bold font-heading">
              ضوابط الفلترة والمحرك المركزي للمفردات
            </h4>
            <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
              · {activeProfile.name}
              {totalActiveControls > 0 ? ` · ${totalActiveControls} ضوابط مفعّلة` : ' · الوضع القياسي الكامل'}
            </span>
          </div>
          <p className={`text-[11px] font-sans-arabic ${mutedText}`}>
            يتزامن التقطيع وقواعد الرسم والتجذير مباشرة مع المحرك المركزي، بينما تتحكم الفلاتر التالية في الإقصاء والسوابق داخل التحليل.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {!isBaselineActive && (
            <button
              type="button"
              onClick={resetToBaseline}
              className={`px-2.5 py-1 rounded-[6px] border text-[11px] font-sans-arabic transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                isLight
                  ? 'bg-[#F7F2E8] border-[#B8935F]/50 text-[#8C6B37] hover:bg-[#EFE6D4]'
                  : 'bg-[#211C13] border-[#6E5631] text-[#C5A16A] hover:bg-[#2C2418]'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>استعادة المعيار الكانوني</span>
            </button>
          )}

          {activeLocalCriteriaCount > 0 && (
            <button
              id="reset-lexical-filters-btn"
              type="button"
              onClick={handleResetLocalFilters}
              className={`px-2.5 py-1 rounded-[6px] border text-[11px] font-sans-arabic transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                isLight
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419]'
                  : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7]'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>تصفير الفلاتر</span>
            </button>
          )}

          {!embedded && (
            <button
              id="toggle-lexical-panel-btn"
              type="button"
              onClick={() => setIsExpanded(prev => !prev)}
              className={`px-2.5 py-1 rounded-[6px] border text-[11px] font-sans-arabic transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${getOptionButtonClass(isExpanded)}`}
            >
              <span>{isExpanded ? 'إخفاء الضوابط' : 'فتح الضوابط'}</span>
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Quick Presets Row */}
      <div className={`px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 border-b text-[11px] font-sans-arabic ${dividerClass} ${isLight ? 'bg-[#F7F4EA]/60' : 'bg-[#121C1B]/50'}`}>
        <span className={`font-semibold whitespace-nowrap ${mutedText}`}>أوضاع بحثية سريعة:</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_LEXICAL_OPTIONS })}
            className={`px-2.5 py-1 rounded-[5px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${getOptionButtonClass(activeLocalCriteriaCount === 0)}`}
          >
            الأصلي الخام
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...options,
                excludePrepositions: true,
                excludeConjunctions: true,
                excludeParticles: true,
              })
            }
            className={`px-2.5 py-1 rounded-[5px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${getOptionButtonClass(
              options.excludePrepositions && options.excludeConjunctions && options.excludeParticles
            )}`}
          >
            إقصاء الجر والعطف والأدوات
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...options,
                stripWawPrefix: true,
                stripFaPrefix: true,
                stripBaPrefix: true,
                stripLamPrefix: true,
              })
            }
            className={`px-2.5 py-1 rounded-[5px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${getOptionButtonClass(
              options.stripWawPrefix &&
                options.stripFaPrefix &&
                options.stripBaPrefix &&
                options.stripLamPrefix
            )}`}
          >
            توحيد السوابق (و/ف/ب/ل)
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...options,
                excludePrepositions: true,
                excludeConjunctions: true,
                excludeParticles: true,
                excludePronounsAndNouns: true,
                stripWawPrefix: true,
                stripFaPrefix: true,
                stripBaPrefix: true,
                stripLamPrefix: true,
                stripAlPrefix: true,
                minWordLength: 3,
                ttrCalculationMode: 'filtered',
              })
            }
            className={`px-2.5 py-1 rounded-[5px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${getOptionButtonClass(
              options.stripAlPrefix && options.excludePronounsAndNouns && options.minWordLength >= 3,
              true
            )}`}
          >
            المفردات الدلالية الخالصة
          </button>
        </div>
      </div>

      {ruleError && (
        <div
          role="alert"
          className="mx-3.5 mt-3 p-2.5 rounded-[6px] bg-[#BE123C]/10 border border-[#BE123C]/30 text-[#BE123C] dark:text-[#F43F5E] flex items-center justify-between gap-2 text-xs font-bold font-sans-arabic"
        >
          <span>{ruleError}</span>
          <button
            type="button"
            onClick={() => setRuleError(null)}
            className="text-xs px-2 py-0.5 rounded-[4px] border border-[#BE123C]/30 hover:bg-[#BE123C]/15 cursor-pointer shrink-0"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Main Inline Control Body */}
      {showBody && (
        <div className="p-3.5 space-y-3.5">
          {/* Clean Segmented Sub-Navigation */}
          <div className={`flex flex-wrap items-center gap-1 p-1 rounded-[6px] border text-[11px] font-sans-arabic ${wellClass}`}>
            {(
              [
                { id: 'engine', label: 'المحرك المركزي (WordRules)', icon: Cpu },
                { id: 'stopwords', label: 'إقصاء حروف المعاني', icon: Filter },
                { id: 'prefixes', label: 'السوابق والزوائد', icon: Layers },
                { id: 'custom', label: `استبعاد مخصص (${options.customExcludedWords.length})`, icon: Tag },
                { id: 'display', label: 'الرسم والعرض وTTR', icon: Type },
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : `${mutedText} hover:text-[#0F1419] dark:hover:text-[#F4F0E7]`
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: CENTRAL ENGINE WORD RULES */}
          {activeTab === 'engine' && (
            <div className="space-y-3 text-xs font-sans-arabic">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[#DED8C9] dark:border-[#33433F]">
                <div>
                  <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    استراتيجية تجزئة الكلمات بالمحرك المركزي
                  </div>
                  <div className={`text-[11px] mt-0.5 ${mutedText}`}>
                    التبديل هنا يحدّث المعيار المركزي النشط في المختبر كله (التوكنات، التنوع المعجمي، وجاكارد).
                  </div>
                </div>
                <div className={`inline-flex flex-wrap items-center gap-1 p-0.5 rounded-[6px] border shrink-0 ${wellClass}`}>
                  <button
                    type="button"
                    onClick={() => updateWordRule('tokenizationStrategy', 'whitespace')}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      !isWawConjunctionActive && !isCliticsActive
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                        : `${mutedText} hover:text-[#0F1419] dark:hover:text-[#F4F0E7]`
                    }`}
                  >
                    فراغ الكلمات (Whitespace)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateWordRule('tokenizationStrategy', 'waw_conjunction')}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      isWawConjunctionActive
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                        : `${mutedText} hover:text-[#0F1419] dark:hover:text-[#F4F0E7]`
                    }`}
                  >
                    فصل واو العطف فقط
                  </button>
                  <button
                    type="button"
                    onClick={() => updateWordRule('tokenizationStrategy', 'morphological_clitics')}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                      isCliticsActive
                        ? 'bg-[#8C6B37] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] font-bold'
                        : `${mutedText} hover:text-[#0F1419] dark:hover:text-[#F4F0E7]`
                    }`}
                  >
                    فصل اللواصق الصرفية (Clitics)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {[
                  {
                    key: 'stripDiacriticsInLexical' as const,
                    label: 'تجريد التشكيل في المعجم',
                    desc: 'إزالة الحركات والضبط أثناء حساب المفردات',
                    checked: wordRules.stripDiacriticsInLexical,
                  },
                  {
                    key: 'normalizeAlifsInLexical' as const,
                    label: 'توحيد همزة الوصل/الألفات',
                    desc: 'معالجة ٱ / الألفات في طبقة المعجم بالمحرك',
                    checked: wordRules.normalizeAlifsInLexical,
                  },
                  {
                    key: 'normalizeTaaMarbutaToHaaInLexical' as const,
                    label: 'توحيد التاء المربوطة (ة → ه)',
                    desc: 'يُفرض تلقائياً على تحليل الكلمات وجاكارد',
                    checked: wordRules.normalizeTaaMarbutaToHaaInLexical,
                  },
                  {
                    key: 'preserveStandaloneHamzaInLexical' as const,
                    label: 'حفظ الهمزة المفردة (ء)',
                    desc: 'إبقاء ء ضمن بنية الكلمة دون إسقاط',
                    checked: wordRules.preserveStandaloneHamzaInLexical,
                  },
                  {
                    key: 'lemmatizationEnabled' as const,
                    label: `إتاحة ${LEXICAL_NORMALIZATION_LEVELS.L5.label}`,
                    desc: isLemmatizationAllowed
                      ? `يسمح بتشغيل ${LEXICAL_NORMALIZATION_LEVELS.L5.label} للفئات المغلقة`
                      : `يُقيد التحليل على ${LEXICAL_NORMALIZATION_LEVELS.L3.label} فقط`,
                    checked: isLemmatizationAllowed,
                  },
                ].map(item => (
                  <label
                    key={item.key}
                    className={`p-2.5 rounded-[6px] border flex items-start gap-2 cursor-pointer transition-colors ${
                      item.checked
                        ? isLight
                          ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/40'
                          : 'bg-[#183130]/60 border-[#2B7470]/60'
                        : `${wellClass}`
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => updateWordRule(item.key, !item.checked)}
                      className="mt-0.5 rounded border-[#DED8C9] text-[#1A5C5C] focus:ring-[#1A5C5C]"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-xs">{item.label}</div>
                      <div className={`text-[10.5px] mt-0.5 ${mutedText}`}>{item.desc}</div>
                    </div>
                  </label>
                ))}

                {onChangeNormalizationLevel && normalizationLevel && (
                  <div className={`p-2.5 rounded-[6px] border flex flex-col justify-between gap-1.5 ${wellClass}`}>
                    <div className="font-bold text-xs">مستوى التطبيع المعجمي النشط</div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeNormalizationLevel('L3')}
                        title={LEXICAL_NORMALIZATION_LEVELS.L3.shortDefinition}
                        className={`flex-1 py-1 px-1.5 rounded-[4px] border text-[10.5px] cursor-pointer ${getOptionButtonClass(
                          !isLemmatizationAllowed || normalizationLevel === 'L3'
                        )}`}
                      >
                        {LEXICAL_NORMALIZATION_LEVELS.L3.label}
                      </button>
                      <button
                        type="button"
                        disabled={!isLemmatizationAllowed}
                        onClick={() => isLemmatizationAllowed && onChangeNormalizationLevel('L5')}
                        title={
                          isLemmatizationAllowed
                            ? LEXICAL_NORMALIZATION_LEVELS.L5.shortDefinition
                            : `${LEXICAL_NORMALIZATION_LEVELS.L5.label} معطّل في قواعد الكلمات للمعيار النشط`
                        }
                        className={`flex-1 py-1 px-1.5 rounded-[4px] border text-[10.5px] ${
                          !isLemmatizationAllowed
                            ? 'opacity-40 cursor-not-allowed border-[#DED8C9] dark:border-[#33433F]'
                            : `cursor-pointer ${getOptionButtonClass(normalizationLevel === 'L5', true)}`
                        }`}
                      >
                        {LEXICAL_NORMALIZATION_LEVELS.L5.label}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {onChangeNormalizationLevel && normalizationLevel && (
                <LexicalNormalizationExplainer
                  activeLevel={isLemmatizationAllowed ? normalizationLevel : 'L3'}
                />
              )}
            </div>
          )}

          {/* TAB 2: FUNCTIONAL STOPWORDS */}
          {activeTab === 'stopwords' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs font-sans-arabic">
              {[
                {
                  key: 'excludePrepositions' as const,
                  title: 'إقصاء حروف الجر',
                  examples: 'في، على، من، إلى، عن، حتى، مع، لدن...',
                },
                {
                  key: 'excludeConjunctions' as const,
                  title: 'إقصاء حروف العطف والربط',
                  examples: 'و، فـ، ثم، أو، أم، بل، لكن...',
                },
                {
                  key: 'excludeParticles' as const,
                  title: 'إقصاء أدوات التوكيد والشرط والنفي',
                  examples: 'إن، أن، ما، لا، إلا، إذا، إذ، لم، لن، قد...',
                },
                {
                  key: 'excludePronounsAndNouns' as const,
                  title: 'إقصاء الضمائر والإشارة والموصول',
                  examples: 'هو، هي، هم، هذا، ذلك، الذي، الذين، أولئك...',
                },
              ].map(item => {
                const active = options[item.key];
                return (
                  <label
                    key={item.key}
                    className={`p-2.5 rounded-[6px] border flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                      active
                        ? isLight
                          ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/40'
                          : 'bg-[#183130]/60 border-[#2B7470]/60'
                        : `${wellClass}`
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => handleToggle(item.key)}
                        className="mt-0.5 rounded border-[#DED8C9] text-[#1A5C5C]"
                      />
                      <div>
                        <div className="font-bold">{item.title}</div>
                        <div className={`text-[11px] mt-0.5 ${mutedText}`}>{item.examples}</div>
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono shrink-0 ${active ? 'text-[#1A5C5C] dark:text-[#79A9A0] font-bold' : mutedText}`}>
                      {active ? 'مستبعد' : 'متضمن'}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          {/* TAB 3: PREFIX NORMALIZATION */}
          {activeTab === 'prefixes' && (
            <div className="space-y-2.5 text-xs font-sans-arabic">
              {(isCliticsActive || isWawConjunctionActive) && (
                <div
                  className={`px-3 py-2 rounded-[6px] border text-[11px] leading-relaxed ${
                    isLight
                      ? 'bg-[#FBF6EB] border-[#D8C59E] text-[#7A5B2B]'
                      : 'bg-[#211C13] border-[#6E5631] text-[#E3C693]'
                  }`}
                >
                  {isWawConjunctionActive ? (
                    <>
                      تنبيه التوافق المركزي: خيار <strong>فصل واو العطف فقط</strong> مفعّل في المحرك المركزي، لذا تُفصل واو العطف تلقائياً كوحدة مستقلة قبل تطبيق هذه الفلاتر، بينما تبقى الباء والفاء والكاف واللام متصلة.
                    </>
                  ) : (
                    <>
                      تنبيه التوافق المركزي: خيار <strong>فصل اللواصق الصرفية</strong> مفعّل في المحرك المركزي، لذا تُفصل سوابق (و، فـ، بـ، لـ) تلقائياً في طبقة التوكنات قبل تطبيق هذه الفلاتر.
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {[
                  {
                    key: 'stripWawPrefix' as const,
                    title: 'تجريد واو العطف (و)',
                    desc: 'توحيد «والله» مع «الله»، و«وقال» مع «قال»',
                    handledCentrally: isCliticsActive || isWawConjunctionActive,
                  },
                  {
                    key: 'stripFaPrefix' as const,
                    title: 'تجريد فاء العطف (فـ)',
                    desc: 'توحيد «فالله» مع «الله»، و«فقال» مع «قال»',
                    handledCentrally: isCliticsActive,
                  },
                  {
                    key: 'stripBaPrefix' as const,
                    title: 'تجريد باء الجر والقسم (بـ)',
                    desc: 'توحيد «بالله» مع «الله»، و«بهداهم» مع «هداهم»',
                    handledCentrally: isCliticsActive,
                  },
                  {
                    key: 'stripLamPrefix' as const,
                    title: 'تجريد لام الجر والابتداء (لـ)',
                    desc: 'توحيد «لله» مع «الله»، و«للمؤمنين» مع «مؤمنين»',
                    handledCentrally: isCliticsActive,
                  },
                  {
                    key: 'stripAlPrefix' as const,
                    title: 'تجريد أل التعريف (الـ)',
                    desc: 'توحيد «الكتاب» مع «كتاب» مع صيانة لفظ الجلالة والموصول',
                    handledCentrally: false,
                  },
                ].map(item => {
                  const active = options[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`p-2.5 rounded-[6px] border flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                        item.key === 'stripAlPrefix' ? 'md:col-span-2' : ''
                      } ${
                        active || item.handledCentrally
                          ? isLight
                            ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/40'
                            : 'bg-[#183130]/60 border-[#2B7470]/60'
                          : `${wellClass}`
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => handleToggle(item.key)}
                          className="mt-0.5 rounded border-[#DED8C9] text-[#1A5C5C]"
                        />
                        <div>
                          <div className="font-bold">{item.title}</div>
                          <div className={`text-[11px] mt-0.5 ${mutedText}`}>{item.desc}</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-mono shrink-0 ${item.handledCentrally ? 'text-[#8C6B37] dark:text-[#C5A16A] font-bold' : active ? 'text-[#1A5C5C] dark:text-[#79A9A0] font-bold' : mutedText}`}>
                        {item.handledCentrally ? 'مفصول مركزياً' : active ? 'مدمج' : 'منفصل'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: CUSTOM EXCLUDED WORDS */}
          {activeTab === 'custom' && (
            <div className="space-y-2.5 text-xs font-sans-arabic">
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="rtl"
                  value={customWordInput}
                  onChange={e => setCustomWordInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomWord();
                    }
                  }}
                  placeholder="اكتب كلمة لإقصائها من الإحصاء (مثل: قال، كان، يا)..."
                  className={`flex-1 px-3 py-1.5 rounded-[6px] border text-xs outline-none ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleAddCustomWord}
                  className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-[#F4F0E7] font-bold text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className={mutedText}>إقصاء سريع:</span>
                {SAMPLE_EXCLUSIONS.map(word => {
                  const isExcluded = options.customExcludedWords.includes(word);
                  return (
                    <button
                      key={word}
                      type="button"
                      onClick={() =>
                        isExcluded
                          ? handleRemoveCustomWord(word)
                          : onChange({
                              ...options,
                              customExcludedWords: [...options.customExcludedWords, word],
                            })
                      }
                      className={`px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer ${
                        isExcluded
                          ? isLight
                            ? 'bg-[#FDF4F2] border-[#C97B6B] text-[#8E3524] font-bold'
                            : 'bg-[#281615] border-[#8E3524] text-[#F1A396] font-bold'
                          : `${wellClass} ${mutedText} hover:text-[#0F1419] dark:hover:text-[#F4F0E7]`
                      }`}
                    >
                      {isExcluded ? `× ${word}` : `+ ${word}`}
                    </button>
                  );
                })}
              </div>

              {options.customExcludedWords.length > 0 && (
                <div className={`pt-2 border-t flex flex-wrap items-center gap-1.5 ${dividerClass}`}>
                  <span className={`text-[11px] font-bold ${mutedText}`}>
                    المستبعدة ({options.customExcludedWords.length}):
                  </span>
                  {options.customExcludedWords.map(word => (
                    <button
                      key={word}
                      type="button"
                      onClick={() => handleRemoveCustomWord(word)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[11px] cursor-pointer ${
                        isLight
                          ? 'bg-[#FDF4F2] border-[#C97B6B] text-[#8E3524]'
                          : 'bg-[#281615] border-[#8E3524] text-[#F1A396]'
                      }`}
                      title={`إزالة «${word}»`}
                    >
                      <span>{word}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onChange({ ...options, customExcludedWords: [] })}
                    className="text-[11px] underline text-[#8E3524] dark:text-[#F1A396] mr-auto cursor-pointer"
                  >
                    مسح الكل
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ORTHOGRAPHY, LENGTH & TTR */}
          {activeTab === 'display' && (
            <div className="space-y-3 text-xs font-sans-arabic">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <label className={`p-2.5 rounded-[6px] border flex items-center gap-2 cursor-pointer ${options.normalizeAlef ? (isLight ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/40' : 'bg-[#183130]/60 border-[#2B7470]/60') : wellClass}`}>
                  <input
                    type="checkbox"
                    checked={options.normalizeAlef}
                    onChange={() => handleToggle('normalizeAlef')}
                    className="rounded border-[#DED8C9] text-[#1A5C5C]"
                  />
                  <span>توحيد الألفات (أ/إ/آ/ٱ → ا)</span>
                </label>

                <label
                  className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 cursor-pointer ${
                    options.normalizeTaaMarbuta || wordRules.normalizeTaaMarbutaToHaaInLexical
                      ? isLight
                        ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/40'
                        : 'bg-[#183130]/60 border-[#2B7470]/60'
                      : wellClass
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={options.normalizeTaaMarbuta || wordRules.normalizeTaaMarbutaToHaaInLexical}
                      disabled={wordRules.normalizeTaaMarbutaToHaaInLexical}
                      onChange={() => handleToggle('normalizeTaaMarbuta')}
                      className="rounded border-[#DED8C9] text-[#1A5C5C]"
                    />
                    <span>توحيد التاء المربوطة (ة → ه)</span>
                  </div>
                  {wordRules.normalizeTaaMarbutaToHaaInLexical && (
                    <span className="text-[10px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">مركزي</span>
                  )}
                </label>

                <label className={`p-2.5 rounded-[6px] border flex items-center gap-2 cursor-pointer ${options.normalizeYaa ? (isLight ? 'bg-[#E8F1EF]/55 border-[#1A5C5C]/40' : 'bg-[#183130]/60 border-[#2B7470]/60') : wellClass}`}>
                  <input
                    type="checkbox"
                    checked={options.normalizeYaa}
                    onChange={() => handleToggle('normalizeYaa')}
                    className="rounded border-[#DED8C9] text-[#1A5C5C]"
                  />
                  <span>توحيد الياء والمقصورة (ى → ي)</span>
                </label>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2.5 border-t ${dividerClass}`}>
                <div className="space-y-1">
                  <div className={`text-[11px] font-bold ${mutedText}`}>الحد الأدنى للطول:</div>
                  <div className={`grid grid-cols-4 gap-1 p-0.5 rounded-[6px] border ${wellClass}`}>
                    {[1, 2, 3, 4].map(len => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => onChange({ ...options, minWordLength: len })}
                        className={`py-1 rounded-[4px] text-[11px] font-mono cursor-pointer ${
                          options.minWordLength === len
                            ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                            : mutedText
                        }`}
                      >
                        {len === 1 ? 'الكل' : `${len}+`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className={`text-[11px] font-bold ${mutedText}`}>عدد الكلمات العليا:</div>
                  <div className={`grid grid-cols-4 gap-1 p-0.5 rounded-[6px] border ${wellClass}`}>
                    {[5, 10, 15, 20].map(cnt => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => onChange({ ...options, topWordsCount: cnt })}
                        className={`py-1 rounded-[4px] text-[11px] font-mono tabular-nums cursor-pointer ${
                          options.topWordsCount === cnt
                            ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                            : mutedText
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className={`text-[11px] font-bold ${mutedText}`}>الترتيب:</div>
                  <div className={`grid grid-cols-2 gap-1 p-0.5 rounded-[6px] border ${wellClass}`}>
                    <button
                      type="button"
                      onClick={() => onChange({ ...options, sortBy: 'frequency' })}
                      className={`py-1 rounded-[4px] text-[11px] cursor-pointer ${
                        options.sortBy === 'frequency'
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                          : mutedText
                      }`}
                    >
                      التكرار
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ ...options, sortBy: 'alphabetical' })}
                      className={`py-1 rounded-[4px] text-[11px] cursor-pointer ${
                        options.sortBy === 'alphabetical'
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                          : mutedText
                      }`}
                    >
                      أبجدي
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className={`text-[11px] font-bold ${mutedText}`}>أساس حساب TTR:</div>
                  <div className={`grid grid-cols-2 gap-1 p-0.5 rounded-[6px] border ${wellClass}`}>
                    <button
                      type="button"
                      onClick={() => onChange({ ...options, ttrCalculationMode: 'raw' })}
                      className={`py-1 rounded-[4px] text-[11px] cursor-pointer ${
                        options.ttrCalculationMode === 'raw'
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                          : mutedText
                      }`}
                    >
                      شامل
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ ...options, ttrCalculationMode: 'filtered' })}
                      className={`py-1 rounded-[4px] text-[11px] cursor-pointer ${
                        options.ttrCalculationMode === 'filtered'
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                          : mutedText
                      }`}
                    >
                      مُصفّى
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
