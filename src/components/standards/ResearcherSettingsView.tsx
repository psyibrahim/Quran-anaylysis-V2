/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Advanced Statistical Standards Workspace (الإعدادات المتقدمة للمعايير)
 * Level 2 of the Statistical Standards Lab:
 * Clean, single-level tabbed workspace for researchers while keeping
 * StatisticalStandardsContext as the single source of truth.
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowRight,
  RotateCcw,
  Download,
  Upload,
  Plus,
  Check,
  Trash2,
  Copy,
  CheckCircle2,
  Pencil,
  ShieldAlert,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import {
  StatisticalActionType,
  StatisticalMappingRule,
} from '../../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  getAvailableTargetCategories,
  getTerminalCategories,
  validateMappingChain,
  resolveTerminalCategory,
  formatMappingChain,
  getWordTokenizationLabel,
} from '../../utils/statisticalStandardsEngine';
import {
  formatLabQuranDisplayText,
  getDefaultHideTashkeelForStandard,
} from '../../utils/dotlessDisplay';
import type { StandardsDotlessMatchMode } from '../../utils/standardsSearchEngine';
import { ResearchCard } from '../ui/ResearchCard';
import { ResearchButton } from '../ui/ResearchButton';
import { LetterAssignmentEditor } from './LetterAssignmentEditor';
import {
  ALL_LETTERS_ASSIGNMENT_LIST,
  HAMZA_ALIF_KEYS,
  getProfileOriginLabel,
  getSimpleProfileSummary,
} from './constants';

export type ResearcherSectionId =
  | 'presets'
  | 'letters'
  | 'hamza_table'
  | 'subletters'
  | 'words'
  | 'categories'
  | 'json';

interface ResearcherSettingsViewProps {
  onBackToWorkflow: () => void;
  onOpenNewCategoryModal: () => void;
  onOpenCreateCustomModal?: (sourceProfileId?: string) => void;
  initialSection?: ResearcherSectionId;
  globalStats?: Record<string, { totalOccurrences?: number } | undefined>;
  hideTashkeel?: boolean;
  onToggleHideTashkeel?: () => void;
  dotlessMatchMode?: StandardsDotlessMatchMode;
  onDotlessMatchModeChange?: (mode: StandardsDotlessMatchMode) => void;
}

const TABS: { id: ResearcherSectionId; label: string }[] = [
  { id: 'presets', label: 'إدارة المعايير' },
  { id: 'letters', label: 'إسناد الحروف والفئات' },
  { id: 'hamza_table', label: 'الهمزات والألفات' },
  { id: 'subletters', label: 'الحروف الفرعية والرسم' },
  { id: 'words', label: 'تجزئة الكلمات' },
  { id: 'categories', label: 'الفئات المخصصة' },
  { id: 'json', label: 'استيراد وتصدير' },
];

export const ResearcherSettingsView: React.FC<ResearcherSettingsViewProps> = ({
  onBackToWorkflow,
  onOpenNewCategoryModal,
  onOpenCreateCustomModal,
  initialSection = 'presets',
  globalStats = {},
  hideTashkeel,
  onToggleHideTashkeel,
  dotlessMatchMode = 'reader_dotless',
  onDotlessMatchModeChange,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const {
    activeProfile,
    builtInProfiles,
    explicitCustomProfiles,
    legacyCustomProfiles,
    hasActiveWorkingDraft,
    isBaselineActive,
    isLaamAlifEnabled,
    setActiveProfileId,
    toggleLaamAlif,
    createCustomProfile,
    renameCustomProfile,
    adoptLegacyProfile,
    deleteCustomProfile,
    updateActiveProfileRules,
    resetWorkingDraft,
    resetToBaseline,
    exportProfileAsJson,
    importProfileFromJson,
  } = useStatisticalStandards();

  const [activeSection, setActiveSection] =
    useState<ResearcherSectionId>(initialSection);
  const [jsonInput, setJsonInput] = useState<string>('');
  const [jsonStatus, setJsonStatus] = useState<{
    type: 'idle' | 'success' | 'error';
    message?: string;
  }>({ type: 'idle' });
  const [copiedHash, setCopiedHash] = useState(false);
  const [cycleAlert, setCycleAlert] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'independent' | 'forwarded'
  >('all');

  // Lifecycle management inline states (Rename / Delete confirmation / Legacy adoption)
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [adoptingLegacyId, setAdoptingLegacyId] = useState<string | null>(null);
  const [legacyNameDraft, setLegacyNameDraft] = useState<string>('');
  const [legacyAdoptError, setLegacyAdoptError] = useState<string | null>(null);

  // Fallback inline create form when ResearcherSettingsView is mounted standalone without onOpenCreateCustomModal
  const [inlineCreateOpen, setInlineCreateOpen] = useState(false);
  const [inlineCreateName, setInlineCreateName] = useState('');
  const [inlineCreateSourceId, setInlineCreateSourceId] = useState<string | undefined>(undefined);
  const [inlineCreateError, setInlineCreateError] = useState<string | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  const triggerCreateCustomFlow = (sourceId?: string) => {
    if (onOpenCreateCustomModal) {
      onOpenCreateCustomModal(sourceId);
      return;
    }
    setInlineCreateSourceId(sourceId || activeProfile.id);
    setInlineCreateName('');
    setInlineCreateError(null);
    setInlineCreateOpen(true);
  };

  const availableCategories = useMemo(
    () => getAvailableTargetCategories(activeProfile),
    [activeProfile]
  );

  const terminalCategoriesCount = useMemo(
    () => getTerminalCategories(activeProfile).length,
    [activeProfile]
  );

  const effectiveHideTashkeel =
    hideTashkeel ?? getDefaultHideTashkeelForStandard(activeProfile);

  const applyRulesUpdate = (
    updater: Parameters<typeof updateActiveProfileRules>[0],
    fallbackError: string
  ) => {
    const result = updateActiveProfileRules(updater);
    if (!result.success) {
      setCycleAlert(result.error || fallbackError);
      return false;
    }
    setCycleAlert(null);
    return true;
  };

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

    applyRulesUpdate((prev) => {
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
    }, 'تعذر حفظ تعديل القاعدة الإحصائية');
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

    return applyRulesUpdate((prev) => {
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
    }, 'تعذر تنفيذ التعيين الجماعي للحروف');
  };

  const handleBatchReset = (letters: string[]): boolean => {
    if (letters.length === 0) return false;
    return applyRulesUpdate((prev) => {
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
    }, 'تعذر استعادة القيم الأصلية للحروف المحددة');
  };

  const handleToggleLaamAlif = () => {
    const result = toggleLaamAlif();
    if (!result.success) {
      setCycleAlert(result.error || 'تعذر تحديث قاعدة اللام ألف');
      return;
    }
    setCycleAlert(null);
  };

  const handleCopyHash = () => {
    navigator.clipboard.writeText(activeProfile.hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  const categorizedList = useMemo(() => {
    return activeProfile.categories
      .map((cat) => {
        const resolution = resolveTerminalCategory(cat.id, activeProfile);
        const isForwarded = resolution.terminalCategoryId !== cat.id;
        return { cat, resolution, isForwarded };
      })
      .filter((entry) => {
        if (categoryFilter === 'independent') return !entry.isForwarded;
        if (categoryFilter === 'forwarded') return entry.isForwarded;
        return true;
      });
  }, [activeProfile, categoryFilter]);

  return (
    <div
      className="space-y-4 max-w-5xl mx-auto text-right font-sans-arabic min-w-0"
      dir="rtl"
    >
      {/* Top Bar & Active Standard Status */}
      <ResearchCard padding="md" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            <ResearchButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onBackToWorkflow}
              icon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              العودة إلى الاستخدام المبسط
            </ResearchButton>
            <div className="min-w-0">
              <h1 className="text-lg font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                الإعدادات المتقدمة للمعايير
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {onToggleHideTashkeel && (
              <button
                type="button"
                role="switch"
                aria-checked={effectiveHideTashkeel}
                aria-label="إخفاء التشكيل في نصوص المختبر"
                onClick={onToggleHideTashkeel}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-medium cursor-pointer transition-colors ${
                  effectiveHideTashkeel
                    ? isDark
                      ? 'bg-[#2B7470]/30 border-[#2B7470] text-[#79A9A0] font-bold'
                      : 'bg-[#E8F1EF] border-[#1A5C5C]/45 text-[#1A5C5C] font-bold'
                    : isDark
                      ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                      : 'border-[#DED8C9] bg-[#FAF8F2] text-[#53605E] hover:bg-[#F1ECE0]'
                }`}
              >
                <span>إخفاء التشكيل: {effectiveHideTashkeel ? 'مفعّل' : 'معطّل'}</span>
              </button>
            )}

            {!isBaselineActive && (
              <ResearchButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={resetToBaseline}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                استعادة المعيار الكانوني
              </ResearchButton>
            )}
          </div>
        </div>

        {/* Clean Unboxed Active Status Line */}
        <div className="pt-2.5 border-t border-[#E8E2D6] dark:border-[#23302D] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <span>
            المعيار النشط:{' '}
            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
              {activeProfile.name}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <strong
            className={
              isBaselineActive
                ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                : 'text-[#8C6B37] dark:text-[#C5A16A]'
            }
          >
            {getProfileOriginLabel(activeProfile, isBaselineActive)}
            {hasActiveWorkingDraft ? ' (تعديلات نشطة غير محفوظة كمعيار مستقل)' : ''}
          </strong>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {terminalCategoriesCount} فئة نهائية
          </span>
          <span aria-hidden="true">·</span>
          <span>
            التجزئة:{' '}
            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
              {getWordTokenizationLabel(
                activeProfile.wordRules.tokenizationStrategy
              )}
            </strong>
          </span>
        </div>

        {/* Clean Horizontal Section Navigation */}
        <nav
          aria-label="أقسام الإعدادات المتقدمة"
          className="pt-2 flex flex-wrap items-center gap-1.5"
        >
          {TABS.map((tab) => {
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7]'
                    : isDark
                      ? 'text-[#B7C1BC] hover:bg-[#142825] hover:text-[#F4F0E7]'
                      : 'text-[#53605E] hover:bg-[#F1ECE0] hover:text-[#0F1419]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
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

      {/* Main Content Surface */}
      <ResearchCard padding="md" className="space-y-5">
        {/* 1. PRESETS & PROFILES MANAGEMENT */}
        {activeSection === 'presets' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <div>
                <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  إدارة المعايير الجاهزة والمخصصة
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  تعديل أي معيار يحدّثه وحده دون توليد نسخ تلقائية، ويمكنك إنشاء معيار مخصص باسم تحدده في أي وقت.
                </p>
              </div>
              <ResearchButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => triggerCreateCustomFlow(activeProfile.id)}
                icon={<Plus className="w-3.5 h-3.5" />}
                className="shrink-0 self-start sm:self-center"
              >
                إنشاء معيار مخصص
              </ResearchButton>
            </div>

            {onDotlessMatchModeChange && (
              <div
                data-testid="lab-settings-dotless-noon-section"
                className={`p-3.5 rounded-[8px] border space-y-2.5 text-xs ${
                  isDark
                    ? 'bg-[#172322] border-[#23302D]'
                    : 'bg-[#FBF9F2] border-[#DED8C9]'
                }`}
              >
                <div className="space-y-0.5">
                  <h3 className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    سلوك حرف النون في بحث «بلا تنقيط»
                  </h3>
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                    يؤثر هذا الخيار على نتائج البحث داخل مختبر المعايير الإحصائية فقط، دون تغيير حسابات العد الإحصائي أو البحث المركزي. وتبقى الهمزة المفردة (ء) مستقلة عن الألف أثناء البحث.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        value: 'reader_dotless' as StandardsDotlessMatchMode,
                        label: 'رسم القارئ',
                        desc: 'تطابق النون الباء والتاء والثاء أولاً ووسطاً (ٮ) وتنفصل طرفاً ومنفردةً (ں).',
                      },
                      {
                        value: 'merged_noon' as StandardsDotlessMatchMode,
                        label: 'دمج شامل',
                        desc: 'تطابق النون الباء والتاء والثاء في جميع المواضع (ٮ) بطول تسلسل ثابت.',
                      },
                      {
                        value: 'category' as StandardsDotlessMatchMode,
                        label: 'فئات العد',
                        desc: 'تبقى النون مستقلة تماماً عن الباء والتاء والثاء في جميع المواضع.',
                      },
                    ]
                  ).map((opt) => {
                    const selected = dotlessMatchMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`lab-settings-noon-mode-${opt.value}`}
                        aria-pressed={selected}
                        onClick={() => onDotlessMatchModeChange(opt.value)}
                        className={`text-right p-2.5 rounded-[6px] border transition-colors cursor-pointer space-y-1 ${
                          selected
                            ? 'bg-[#1A5C5C]/10 dark:bg-[#2B7470]/25 border-[#1A5C5C] dark:border-[#C5A16A]'
                            : isDark
                              ? 'bg-[#142825] border-[#33433F] hover:border-[#4F6863]'
                              : 'bg-[#FFFFFF] border-[#DED8C9] hover:border-[#1A5C5C]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-bold ${
                              selected
                                ? 'text-[#1A5C5C] dark:text-[#C5A16A]'
                                : 'text-[#0F1419] dark:text-[#F4F0E7]'
                            }`}
                          >
                            {opt.label}
                          </span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {inlineCreateOpen && !onOpenCreateCustomModal && (
              <div className="p-3.5 rounded-[8px] border border-[#1A5C5C]/40 bg-[#E8F1EF]/50 dark:bg-[#183130] space-y-2.5 text-xs">
                <div className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  تسمية المعيار المخصص الجديد
                </div>
                {inlineCreateError && (
                  <div role="alert" className="text-[#824436] dark:text-[#C48475] font-bold">
                    {inlineCreateError}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={inlineCreateName}
                    onChange={(e) => {
                      setInlineCreateName(e.target.value);
                      setInlineCreateError(null);
                    }}
                    placeholder="أدخل اسم المعيار المخصص..."
                    aria-label="اسم المعيار المخصص الجديد"
                    className={`flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] p-2 rounded-[6px] border text-xs ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                        : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                    }`}
                  />
                  <ResearchButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const res = createCustomProfile({
                        name: inlineCreateName,
                        sourceProfileId: inlineCreateSourceId,
                      });
                      if (!res.success) {
                        setInlineCreateError(res.error || 'تعذر إنشاء المعيار');
                        return;
                      }
                      setInlineCreateOpen(false);
                      setInlineCreateName('');
                    }}
                  >
                    حفظ المعيار
                  </ResearchButton>
                  <ResearchButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setInlineCreateOpen(false)}
                  >
                    إلغاء
                  </ResearchButton>
                </div>
              </div>
            )}

            {/* A. Explicit User-Created Custom Profiles */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  معاييري المخصصة ({explicitCustomProfiles.length})
                </h3>
                <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  تظهر في قائمة المستوى الأول باسمها وهويتها الثابتة
                </span>
              </div>

              {explicitCustomProfiles.length === 0 ? (
                <div
                  className={`p-4 rounded-[8px] border text-xs text-center ${
                    isDark
                      ? 'border-[#23302D] bg-[#142825]/40 text-[#B7C1BC]'
                      : 'border-[#E8E2D6] bg-[#FAF8F2] text-[#53605E]'
                  }`}
                >
                  لم تنشئ معايير مخصصة بعد. اضغط «إنشاء معيار مخصص» لتسمية وحفظ معيار مستقل.
                </div>
              ) : (
                <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#E8E2D6] dark:border-[#23302D] rounded-[8px] overflow-hidden">
                  {explicitCustomProfiles.map((profile) => {
                    const isActive = profile.id === activeProfile.id;
                    const terminalCount = getTerminalCategories(profile).length;
                    const isRenaming = renamingId === profile.id;
                    const isConfirmingDelete = confirmDeleteId === profile.id;

                    return (
                      <div
                        key={profile.id}
                        data-custom-profile-row={profile.id}
                        className={`p-3.5 space-y-2.5 transition-colors ${
                          isActive
                            ? 'bg-[#E8F1EF]/70 dark:bg-[#183130]'
                            : isDark
                              ? 'bg-[#142825]/40 hover:bg-[#142825]'
                              : 'bg-[#FAF8F2] hover:bg-[#F1ECE0]/60'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {profile.name}
                              </h4>
                              <span className="text-[11px] text-[#1A5C5C] dark:text-[#79A9A0] font-medium">
                                · معيار مخصص
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                                · {terminalCount} فئة
                              </span>
                            </div>
                            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                              {getSimpleProfileSummary(profile)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap shrink-0 self-end sm:self-center">
                            {isActive ? (
                              <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] inline-flex items-center gap-1 px-2 py-1">
                                <Check className="w-3.5 h-3.5" />
                                <span>نشط حالياً</span>
                              </span>
                            ) : (
                              <ResearchButton
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => setActiveProfileId(profile.id)}
                              >
                                تفعيل
                              </ResearchButton>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setRenamingId(profile.id);
                                setRenameDraft(profile.name);
                                setRenameError(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#1E3533] cursor-pointer"
                              aria-label={`إعادة تسمية ${profile.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>إعادة تسمية</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => triggerCreateCustomFlow(profile.id)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#1E3533] cursor-pointer"
                              aria-label={`نسخ ${profile.name} كمعيار مستقل`}
                              title="إنشاء معيار مستقل انطلاقاً من هذا المعيار"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>نسخ</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(null);
                                setConfirmDeleteId(profile.id);
                              }}
                              className="p-1.5 text-[#824436] dark:text-[#C48475] hover:bg-[#824436]/10 rounded-[6px] cursor-pointer"
                              title="حذف هذا المعيار المخصص"
                              aria-label={`حذف ${profile.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Rename Editor */}
                        {isRenaming && (
                          <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-2 text-xs">
                            {renameError && (
                              <div role="alert" className="text-[#824436] dark:text-[#C48475] font-bold">
                                {renameError}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => {
                                  setRenameDraft(e.target.value);
                                  setRenameError(null);
                                }}
                                aria-label="الاسم الجديد للمعيار"
                                placeholder="اكتب الاسم الجديد..."
                                className={`flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] p-1.5 rounded-[6px] border text-xs ${
                                  isDark
                                    ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                                }`}
                              />
                              <ResearchButton
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  const res = renameCustomProfile(profile.id, renameDraft);
                                  if (!res.success) {
                                    setRenameError(res.error || 'تعذرت إعادة التسمية');
                                    return;
                                  }
                                  setRenamingId(null);
                                  setRenameError(null);
                                }}
                              >
                                حفظ الاسم
                              </ResearchButton>
                              <ResearchButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setRenamingId(null);
                                  setRenameError(null);
                                }}
                              >
                                إلغاء
                              </ResearchButton>
                            </div>
                          </div>
                        )}

                        {/* Inline Delete Confirmation */}
                        {isConfirmingDelete && (
                          <div
                            role="region"
                            aria-label={`تأكيد حذف ${profile.name}`}
                            className="pt-2 border-t border-[#824436]/25 dark:border-[#C48475]/30 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-bold text-[#824436] dark:text-[#C48475]">
                              هل تريد حذف «{profile.name}» نهائياً؟ لا يمكن التراجع بعد الحذف.
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteCustomProfile(profile.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-3 py-1.5 rounded-[6px] bg-[#824436] text-[#FBF9F2] font-bold hover:opacity-90 cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <ResearchButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                إلغاء
                              </ResearchButton>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* B. Built-In Protected Reference Standards */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                المعايير المرجعية الجاهزة (محمية من الحذف أو الاستبدال)
              </h3>
              <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#E8E2D6] dark:border-[#23302D] rounded-[8px] overflow-hidden">
                {builtInProfiles.map((profile) => {
                  const isActive = profile.id === activeProfile.id;
                  const effectiveForCount = isActive ? activeProfile : profile;
                  const terminalCount = getTerminalCategories(effectiveForCount).length;
                  return (
                    <div
                      key={profile.id}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isActive
                          ? 'bg-[#E8F1EF]/70 dark:bg-[#183130]'
                          : isDark
                            ? 'bg-[#142825]/40 hover:bg-[#142825]'
                            : 'bg-[#FAF8F2] hover:bg-[#F1ECE0]/60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {profile.name}
                          </h4>
                          <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                            · معيار جاهز
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                            · {terminalCount} فئة
                          </span>
                          {isActive && hasActiveWorkingDraft && (
                            <span className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                              · معدّل مؤقتاً
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                          {getSimpleProfileSummary(profile)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center flex-wrap">
                        {isActive ? (
                          <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] inline-flex items-center gap-1 px-2 py-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>نشط حالياً</span>
                          </span>
                        ) : (
                          <ResearchButton
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => setActiveProfileId(profile.id)}
                          >
                            تفعيل
                          </ResearchButton>
                        )}

                        {isActive && hasActiveWorkingDraft && (
                          <ResearchButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => resetWorkingDraft(profile.id)}
                            icon={<RotateCcw className="w-3.5 h-3.5" />}
                          >
                            تراجع عن التعديلات
                          </ResearchButton>
                        )}

                        <button
                          type="button"
                          onClick={() => triggerCreateCustomFlow(profile.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#1E3533] cursor-pointer"
                          aria-label={`إنشاء معيار مخصص من ${profile.name}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>نسخ لمعيار جديد</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* C. Legacy / Unverified Profiles Safe Review Section */}
            {legacyCustomProfiles.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A] mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      معايير قديمة أو تلقائية سابقة ({legacyCustomProfiles.length}) — محفوظة بأمان للمراجعة
                    </h3>
                    <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      هذه السجلات محفوظة من جلسات سابقة قبل نظام التسمية الصريحة، لذا لا تظهر تلقائياً في المستوى الأول ولا تُحذف تلقائياً. يمكنك اعتماد أي منها باسم واضح أو معاينتها أو حذفها بعد التأكيد.
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-dashed border-[#B8935F]/50 dark:border-[#C5A16A]/45 rounded-[8px] overflow-hidden">
                  {legacyCustomProfiles.map((profile) => {
                    const terminalCount = getTerminalCategories(profile).length;
                    const matchesBaselineRules = profile.hash === BASELINE_STANDARD_PROFILE.hash;
                    const matchesDotlessRules = profile.hash === DOTLESS_CATEGORIES_PROFILE.hash;
                    const isAdopting = adoptingLegacyId === profile.id;
                    const isConfirmingDelete = confirmDeleteId === profile.id;

                    return (
                      <div
                        key={profile.id}
                        data-legacy-profile-row={profile.id}
                        className="p-3.5 bg-[#F7F2E8]/60 dark:bg-[#262118]/60 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2">
                              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                                {profile.name}
                              </strong>
                              <span className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                                · {terminalCount} فئة
                              </span>
                              {(matchesBaselineRules || matchesDotlessRules) && (
                                <span className="text-[11px] text-[#8C6B37] dark:text-[#C5A16A]">
                                  · مطابق في قواعده للمعيار{' '}
                                  {matchesBaselineRules ? 'الافتراضي' : 'بدون تنقيط'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                            <ResearchButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setActiveProfileId(profile.id)}
                            >
                              معاينة
                            </ResearchButton>
                            <ResearchButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setAdoptingLegacyId(profile.id);
                                setLegacyNameDraft(profile.name);
                                setLegacyAdoptError(null);
                              }}
                            >
                              اعتماد وتسمية
                            </ResearchButton>
                            <button
                              type="button"
                              onClick={() => {
                                setAdoptingLegacyId(null);
                                setConfirmDeleteId(profile.id);
                              }}
                              className="p-1.5 text-[#824436] dark:text-[#C48475] hover:bg-[#824436]/10 rounded-[6px] cursor-pointer"
                              aria-label={`حذف السجل القديم ${profile.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isAdopting && (
                          <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#33433F] space-y-2">
                            {legacyAdoptError && (
                              <div role="alert" className="text-[#824436] dark:text-[#C48475] font-bold">
                                {legacyAdoptError}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={legacyNameDraft}
                                onChange={(e) => {
                                  setLegacyNameDraft(e.target.value);
                                  setLegacyAdoptError(null);
                                }}
                                aria-label="تسمية المعيار المعتمد"
                                className={`flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] p-1.5 rounded-[6px] border text-xs ${
                                  isDark
                                    ? 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                                }`}
                              />
                              <ResearchButton
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                  const res = adoptLegacyProfile(profile.id, legacyNameDraft);
                                  if (!res.success) {
                                    setLegacyAdoptError(res.error || 'تعذر اعتماد المعيار');
                                    return;
                                  }
                                  setAdoptingLegacyId(null);
                                  setLegacyAdoptError(null);
                                }}
                              >
                                اعتماد في معاييري
                              </ResearchButton>
                              <ResearchButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setAdoptingLegacyId(null);
                                  setLegacyAdoptError(null);
                                }}
                              >
                                إلغاء
                              </ResearchButton>
                            </div>
                          </div>
                        )}

                        {isConfirmingDelete && (
                          <div className="pt-2 border-t border-[#824436]/25 flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#824436] dark:text-[#C48475]">
                              هل تريد حذف «{profile.name}» نهائياً؟
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteCustomProfile(profile.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-3 py-1.5 rounded-[6px] bg-[#824436] text-[#FBF9F2] font-bold hover:opacity-90 cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <ResearchButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                إلغاء
                              </ResearchButton>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. LETTERS & CATEGORIES ASSIGNMENT */}
        {activeSection === 'letters' && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                إسناد الحروف والفئات
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                حدّد الفئة التي يُحسب ضمنها كل حرف. يمكنك تعديل حرف واحد أو تحديد عدة حروف لتعديلها دفعة واحدة.
              </p>
            </div>

            <LetterAssignmentEditor
              activeProfile={activeProfile}
              availableCategories={availableCategories}
              globalStats={globalStats}
              onUpdateRule={handleUpdateRule}
              onBatchAssign={handleBatchAssign}
              onBatchReset={handleBatchReset}
            />
          </div>
        )}

        {/* 3. HAMZA & ALIFS DETAILED TABLE */}
        {activeSection === 'hamza_table' && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                جدول الهمزات والألفات (10 صور)
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                اختر لكل رسم من رسوم الهمزة والألف: هل يُحسب كوحدة واحدة ضمن فئة، أم يُفكك لوحدتين (حيث تدعم القاعدة)، أم يُستبعد من العدّ.
              </p>
            </div>

            <div className="overflow-x-auto rounded-[8px] border border-[#E8E2D6] dark:border-[#23302D] min-w-0">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#F1ECE0] dark:bg-[#121C1B] border-b border-[#E8E2D6] dark:border-[#23302D] text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  <tr>
                    <th className="py-2 px-1.5 sm:px-3">الرمز</th>
                    <th className="py-2 px-1.5 sm:px-3">الاسم والمثال</th>
                    <th className="py-2 px-1.5 sm:px-3">طريقة الاحتساب</th>
                    <th className="py-2 px-1.5 sm:px-3">الفئة المستهدفة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {HAMZA_ALIF_KEYS.map((item) => {
                    const defaultTarget =
                      item.code === '\u0626'
                        ? 'yaa'
                        : item.code === '\u0624'
                          ? 'waw'
                          : 'alif';
                    const rule = activeProfile.mappingRules[item.code] || {
                      sourceGrapheme: item.code,
                      sourceName: item.name,
                      action: 'map_single',
                      targetCategoryId: defaultTarget,
                      description: '',
                    };
                    const resolution = resolveTerminalCategory(
                      item.code,
                      activeProfile
                    );
                    const isQuranicExample = item.example !== 'رسم مصحفي خاص';
                    const formattedExample = isQuranicExample
                      ? formatLabQuranDisplayText(item.example, effectiveHideTashkeel)
                      : item.example;
                    return (
                      <tr
                        key={item.code}
                        className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10"
                      >
                        <td className="py-2 px-1.5 sm:px-3 font-bold text-xl font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                          {item.code}
                        </td>
                        <td className="py-2 px-1.5 sm:px-3 min-w-0">
                          <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                            <span className={isQuranicExample ? 'font-quran text-xs' : ''}>
                              {formattedExample}
                            </span>{' '}
                            · <span className="font-mono">{item.hex}</span>
                          </div>
                        </td>
                        <td className="py-2 px-1.5 sm:px-3">
                          <select
                            value={rule.action}
                            aria-label={`طريقة احتساب ${item.name}`}
                            onChange={(e) =>
                              handleUpdateRule(item.code, {
                                action: e.target.value as StatisticalActionType,
                              })
                            }
                            className={`w-full min-w-0 max-w-[135px] sm:max-w-[200px] p-1 sm:p-1.5 rounded-[6px] border text-[11px] cursor-pointer ${
                              isDark
                                ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                                : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                            }`}
                          >
                            <option value="map_single">
                              احتساب كوحدة واحدة
                            </option>
                            <option value="map_multi">
                              تفكيك إلى وحدات متعددة
                            </option>
                            <option value="exclude">
                              استبعاد من العدّ (0 وحدات)
                            </option>
                          </select>
                        </td>
                        <td className="py-2 px-1.5 sm:px-3">
                          {rule.action !== 'exclude' ? (
                            <div className="space-y-1 min-w-0">
                              <select
                                value={rule.targetCategoryId || defaultTarget}
                                aria-label={`الفئة المستهدفة لـ ${item.name}`}
                                onChange={(e) =>
                                  handleUpdateRule(item.code, {
                                    targetCategoryId: e.target.value,
                                  })
                                }
                                className={`w-full min-w-0 max-w-[125px] sm:max-w-[190px] p-1 sm:p-1.5 rounded-[6px] border text-[11px] font-medium cursor-pointer ${
                                  isDark
                                    ? 'bg-[#142825] border-[#33433F] text-[#C5A16A]'
                                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#1A5C5C]'
                                }`}
                              >
                                {availableCategories.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.label} ({cat.symbol})
                                  </option>
                                ))}
                              </select>
                              {resolution.isChained && (
                                <div
                                  className="text-[11px] font-medium text-[#8C6B37] dark:text-[#C5A16A]"
                                  title={formatMappingChain(
                                    resolution.chain,
                                    activeProfile
                                  )}
                                >
                                  المآل النهائي: ← {resolution.terminalCategory?.symbol} (
                                  {resolution.terminalCategory?.label})
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#7B8885] italic">
                              مستبعد من العدّ
                            </span>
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

        {/* 4. SUBLETTERS & UTHMANI RASM RULES */}
        {activeSection === 'subletters' && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                قواعد الحروف الفرعية والرسم العثماني
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                تحكّم في الحروف والعلامات التي تختلف طرق عدّها بين الدراسات الصوتية والرسم المصحفي.
              </p>
            </div>

            <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#E8E2D6] dark:border-[#23302D] rounded-[8px]">
              {/* 1. Taa Marbuta */}
              <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-heading font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      ة
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      التاء المربوطة
                    </h3>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    تظهر في أواخر الكلمات (مثل: <span className="font-quran">{formatLabQuranDisplayText('رَحْمَة', effectiveHideTashkeel)}</span>). يمكنك عدّها مع التاء (حسب الوصل)، أو مع الهاء (حسب الوقف)، أو فصلها في فئة مستقلة.
                  </p>
                </div>
                <select
                  aria-label="قاعدة التاء المربوطة"
                  value={
                    activeProfile.mappingRules['\u0629']?.targetCategoryId ||
                    'taa'
                  }
                  onChange={(e) =>
                    handleUpdateRule('\u0629', {
                      targetCategoryId: e.target.value,
                    })
                  }
                  className={`p-2 rounded-[6px] border text-xs font-medium cursor-pointer w-full max-w-full min-w-0 md:w-72 shrink-0 ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                      : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                  }`}
                >
                  <option value="taa">تُحسب مع التاء (ت) — الافتراضي</option>
                  <option value="haa">تُحسب مع الهاء (ه) — عند الوقف</option>
                  <option value="taa_marbuta">تُحسب كفئة مستقلة (ة)</option>
                </select>
              </div>

              {/* 2. Dagger Alif */}
              <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-heading font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      ٰ
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الألف الخنجرية (الألف الصغيرة)
                    </h3>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    الألف الصغيرة فوق الكلمات مثل «<span className="font-quran">{formatLabQuranDisplayText('مَٰلِكِ', effectiveHideTashkeel)}</span>» و«<span className="font-quran">{formatLabQuranDisplayText('ٱلرَّحْمَٰنِ', effectiveHideTashkeel)}</span>». استبعادها يُبقي العدد مطابقاً لمرسوم الخط، واحتسابها يضيفها لرصيد حرف الألف.
                  </p>
                </div>
                <select
                  aria-label="قاعدة الألف الخنجرية"
                  value={
                    activeProfile.mappingRules['\u0670']?.action === 'exclude'
                      ? 'exclude'
                      : activeProfile.mappingRules['\u0670']?.targetCategoryId ||
                        'alif'
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'exclude') {
                      handleUpdateRule('\u0670', {
                        action: 'exclude',
                        targetCategoryId: undefined,
                      });
                    } else {
                      handleUpdateRule('\u0670', {
                        action: 'map_single',
                        targetCategoryId: val,
                      });
                    }
                  }}
                  className={`p-2 rounded-[6px] border text-xs font-medium cursor-pointer w-full max-w-full min-w-0 md:w-72 shrink-0 ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                      : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                  }`}
                >
                  <option value="exclude">
                    مستبعدة (0 وحدة) — الافتراضي المرجعي
                  </option>
                  <option value="alif">تُحسب كحرف ألف (1 وحدة)</option>
                </select>
              </div>

              {/* 3. Sila Marks */}
              <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-heading font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      ۥ ۦ
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      حروف الصلة والحروف الصغيرة
                    </h3>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    الواو والياء الصغيرتان في الرسم العثماني: عند التفعيل تُستبعد صلة الضمير الطرفية (مثل: <span className="font-quran">{formatLabQuranDisplayText('لَهُۥ', effectiveHideTashkeel)}</span>) مع بقاء الحروف الصغيرة الأصلية داخل الكلمة (مثل: <span className="font-quran">{formatLabQuranDisplayText('دَاوُۥدَ', effectiveHideTashkeel)}</span>).
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-[#0F1419] dark:text-[#F4F0E7] min-w-0">
                  <input
                    type="checkbox"
                    checked={
                      activeProfile.contextualRules.find(
                        (r) => r.id === 'rule_small_waw_ya_sila'
                      )?.enabled ?? true
                    }
                    onChange={(e) => {
                      const checked = e.target.checked;
                      applyRulesUpdate(
                        (prev) => ({
                          ...prev,
                          contextualRules: prev.contextualRules.map((r) =>
                            r.id === 'rule_small_waw_ya_sila'
                              ? { ...r, enabled: checked }
                              : r
                          ),
                        }),
                        'تعذر تحديث قاعدة حروف الصلة'
                      );
                    }}
                    className="rounded text-[#1A5C5C]"
                  />
                  <span>استبعاد صلة الضمير وحفظ الحروف الداخلية</span>
                </label>
              </div>

              {/* 4. Alif Maqsura */}
              <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-heading font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      ى
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الألف المقصورة
                    </h3>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    الياء غير المنقوطة في نهاية الكلمة (مثل: <span className="font-quran">{formatLabQuranDisplayText('هَدَىٰ، مُوسَىٰ', effectiveHideTashkeel)}</span>). تُحسب في الكانوني مع الياء حسب رسمها، ويمكن إسنادها للألف حسب نطقها أو إفرادها.
                  </p>
                </div>
                <select
                  aria-label="قاعدة الألف المقصورة"
                  value={
                    activeProfile.mappingRules['\u0649']?.targetCategoryId ||
                    'yaa'
                  }
                  onChange={(e) =>
                    handleUpdateRule('\u0649', {
                      targetCategoryId: e.target.value,
                    })
                  }
                  className={`p-2 rounded-[6px] border text-xs font-medium cursor-pointer w-full max-w-full min-w-0 md:w-72 shrink-0 ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                      : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
                  }`}
                >
                  <option value="yaa">
                    تُحسب مع الياء (ي) — الافتراضي حسب الرسم
                  </option>
                  <option value="alif">
                    تُحسب مع الألف (ا) — حسب النطق
                  </option>
                  <option value="alif_maqsura">تُحسب كفئة مستقلة (ى)</option>
                </select>
              </div>

              {/* 5. Compound Laam-Alif */}
              <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1 max-w-xl">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-mono font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      لا
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      اللام ألف كوحدة مركبة مستقلة
                    </h3>
                  </div>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    عند تفعيلها، يُحسب كل تتابع (ل + ا) داخل نفس الكلمة كوحدة واحدة «لا» ويُخصم من عدّ اللام والألف لتجنب العدّ المزدوج.
                  </p>
                </div>
                <ResearchButton
                  type="button"
                  variant={isLaamAlifEnabled ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={handleToggleLaamAlif}
                  className="shrink-0"
                >
                  {isLaamAlifEnabled
                    ? 'مفعلة مستقلة (تعطيل)'
                    : 'تفعيل وحدة اللام ألف'}
                </ResearchButton>
              </div>
            </div>
          </div>
        )}

        {/* 5. WORD TOKENIZATION STRATEGIES */}
        {activeSection === 'words' && (
          <div className="space-y-4 text-xs">
            <div className="pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                تجزئة الكلمات
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                حدّد كيف يتعامل النظام مع الحروف المتصلة ببداية الكلمة مثل واو العطف وحروف الجر عند عدّ الكلمات.
              </p>
            </div>

            <div className="space-y-2.5">
              {/* Strategy 1: Whitespace */}
              <label
                className={`flex items-start gap-3 p-4 rounded-[8px] border cursor-pointer transition-colors ${
                  activeProfile.wordRules.tokenizationStrategy === 'whitespace'
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                    : isDark
                      ? 'border-[#23302D] bg-[#142825]/60'
                      : 'border-[#E8E2D6] bg-[#FAF8F2]'
                }`}
              >
                <input
                  type="radio"
                  name="advTokenStrategy"
                  checked={
                    activeProfile.wordRules.tokenizationStrategy ===
                    'whitespace'
                  }
                  onChange={() => {
                    applyRulesUpdate(
                      (prev) => ({
                        ...prev,
                        wordRules: {
                          ...prev.wordRules,
                          tokenizationStrategy: 'whitespace',
                        },
                      }),
                      'تعذر تحديث استراتيجية تجزئة الكلمات'
                    );
                  }}
                  className="mt-1 text-[#1A5C5C]"
                />
                <div className="space-y-1 flex-1">
                  <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                    التجزئة وفق المسافات (الافتراضي المرجعي)
                  </span>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    كل كتلة مكتوبة بين مسافتين تُحسب كلمة واحدة كما هي في المصحف.
                  </p>
                  <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] pt-0.5">
                    مثال: «<span className="font-quran">{formatLabQuranDisplayText('وَبِالْحَقِّ', effectiveHideTashkeel)}</span>» ← كلمة واحدة (1)
                  </p>
                </div>
              </label>

              {/* Strategy 2: Waw Conjunction */}
              <label
                className={`flex items-start gap-3 p-4 rounded-[8px] border cursor-pointer transition-colors ${
                  activeProfile.wordRules.tokenizationStrategy ===
                  'waw_conjunction'
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                    : isDark
                      ? 'border-[#23302D] bg-[#142825]/60'
                      : 'border-[#E8E2D6] bg-[#FAF8F2]'
                }`}
              >
                <input
                  type="radio"
                  name="advTokenStrategy"
                  checked={
                    activeProfile.wordRules.tokenizationStrategy ===
                    'waw_conjunction'
                  }
                  onChange={() => {
                    applyRulesUpdate(
                      (prev) => ({
                        ...prev,
                        wordRules: {
                          ...prev.wordRules,
                          tokenizationStrategy: 'waw_conjunction',
                        },
                      }),
                      'تعذر تحديث استراتيجية تجزئة الكلمات'
                    );
                  }}
                  className="mt-1 text-[#1A5C5C]"
                />
                <div className="space-y-1 flex-1 min-w-0">
                  <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                    فصل الواو المتصلة
                  </span>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    تُفصل الواو المتصلة في أول الكلمة بنيوياً كوحدة مستقلة دون حسم وظيفتها النحوية (عطف، قسم، استئناف، حال)، مع إبقاء الواو الأصلية (مثل: {formatLabQuranDisplayText('وَلَد، وَعْد', effectiveHideTashkeel)}) دون فصل.
                  </p>
                  <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] pt-0.5">
                    مثال: «<span className="font-quran">{formatLabQuranDisplayText('وَبِالْحَقِّ', effectiveHideTashkeel)}</span>» ← «<span className="font-quran">{formatLabQuranDisplayText('وَ', effectiveHideTashkeel)}</span>» + «<span className="font-quran">{formatLabQuranDisplayText('بِالْحَقِّ', effectiveHideTashkeel)}</span>» (وحدتان)
                  </p>
                </div>
              </label>

              {/* Strategy 3: Morphological Clitics */}
              <label
                className={`flex items-start gap-3 p-4 rounded-[8px] border cursor-pointer transition-colors ${
                  activeProfile.wordRules.tokenizationStrategy ===
                  'morphological_clitics'
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                    : isDark
                      ? 'border-[#23302D] bg-[#142825]/60'
                      : 'border-[#E8E2D6] bg-[#FAF8F2]'
                }`}
              >
                <input
                  type="radio"
                  name="advTokenStrategy"
                  checked={
                    activeProfile.wordRules.tokenizationStrategy ===
                    'morphological_clitics'
                  }
                  onChange={() => {
                    applyRulesUpdate(
                      (prev) => ({
                        ...prev,
                        wordRules: {
                          ...prev.wordRules,
                          tokenizationStrategy: 'morphological_clitics',
                        },
                      }),
                      'تعذر تحديث استراتيجية تجزئة الكلمات'
                    );
                  }}
                  className="mt-1 text-[#1A5C5C]"
                />
                <div className="space-y-1 flex-1 min-w-0">
                  <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                    الفصل الصرفي للحروف الوظيفية
                  </span>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    يفصل واو العطف وحروف الجر واللواصق المتصلة (مثل الباء واللام) لتُعدّ كوحدات لغوية مستقلة.
                  </p>
                  <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] pt-0.5">
                    مثال: «<span className="font-quran">{formatLabQuranDisplayText('وَبِالْحَقِّ', effectiveHideTashkeel)}</span>» ← «<span className="font-quran">{formatLabQuranDisplayText('وَ', effectiveHideTashkeel)}</span>» + «<span className="font-quran">{formatLabQuranDisplayText('بِ', effectiveHideTashkeel)}</span>» + «<span className="font-quran">{formatLabQuranDisplayText('الْحَقِّ', effectiveHideTashkeel)}</span>» (3 وحدات)
                  </p>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* 6. CUSTOM CATEGORIES REGISTRY */}
        {activeSection === 'categories' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <div>
                <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  سجل الفئات المخصصة
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  الفئات المتاحة للإسناد في المعيار النشط ({activeProfile.categories.length} فئة مسجلة، منها {terminalCategoriesCount} فئة نهائية مستقلة).
                </p>
              </div>
              <ResearchButton
                type="button"
                variant="primary"
                size="sm"
                onClick={onOpenNewCategoryModal}
                icon={<Plus className="w-3.5 h-3.5" />}
                className="shrink-0 self-start sm:self-center"
              >
                إضافة فئة إحصائية جديدة
              </ResearchButton>
            </div>

            {/* Category Status Filter */}
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              {[
                { id: 'all' as const, label: 'الكل' },
                { id: 'independent' as const, label: 'فئات مستقلة' },
                { id: 'forwarded' as const, label: 'فئات محالة إلى غيرها' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`px-3 py-1 rounded-[6px] border transition-colors cursor-pointer ${
                    categoryFilter === opt.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C]'
                      : isDark
                        ? 'border-[#33433F] text-[#B7C1BC] hover:bg-[#142825]'
                        : 'border-[#DED8C9] bg-[#FAF8F2] text-[#53605E] hover:bg-[#F1ECE0]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {categorizedList.map(({ cat, resolution, isForwarded }) => (
                <div
                  key={cat.id}
                  className={`p-3 rounded-[6px] border flex flex-wrap items-center justify-between gap-2 min-w-0 ${
                    isForwarded
                      ? 'border-dashed border-[#B8935F]/50 dark:border-[#C5A16A]/45 bg-[#F7F2E8]/60 dark:bg-[#262118]/70'
                      : isDark
                        ? 'bg-[#142825]/60 border-[#23302D]'
                        : 'bg-[#FAF8F2] border-[#E8E2D6]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 text-center text-xl font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                      {cat.symbol}
                    </span>
                    <div className="min-w-0">
                      <span className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] block truncate">
                        {cat.label}
                      </span>
                      <span className="text-[10px] font-mono text-[#7B8885] dark:text-[#7D8C87] block truncate">
                        {cat.id}
                      </span>
                    </div>
                  </div>

                  <div className="text-left min-w-0 max-w-full">
                    {isForwarded ? (
                      <div className="text-[11px] font-medium text-[#8C6B37] dark:text-[#C5A16A]">
                        ← {resolution.terminalCategory?.symbol} (
                        {resolution.terminalCategory?.label})
                        <span
                          className="block text-[10px] text-[#7B8885] dark:text-[#7D8C87] truncate max-w-[140px]"
                          title={formatMappingChain(
                            resolution.chain,
                            activeProfile
                          )}
                        >
                          {formatMappingChain(resolution.chain, activeProfile)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#79A9A0]">
                        مستقلة
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. JSON IMPORT / EXPORT & DIGITAL SIGNATURE */}
        {activeSection === 'json' && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <div>
                <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  توثيق المعيار واستيراده (JSON)
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  صدّر المعيار النشط لحفظه أو مشاركته، أو الصق بيانات JSON لاستيراد معيار وتفعيله.
                </p>
              </div>
              <ResearchButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  const json = exportProfileAsJson();
                  const blob = new Blob([json], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${activeProfile.id}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                icon={<Download className="w-3.5 h-3.5" />}
                className="shrink-0 self-start sm:self-center"
              >
                تحميل كملف JSON
              </ResearchButton>
            </div>

            {/* Technical Fingerprint Moved Here from Basic View */}
            <div className="p-3 rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#142825]/60 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <span className="block text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  البصمة الرقمية للمعيار النشط: {activeProfile.name}
                </span>
                <span className="block text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                  {activeProfile.hash}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyHash}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-[#121C1B] border-[#33433F] text-[#C5A16A] hover:bg-[#1F2E2D]'
                    : 'bg-[#FFFFFF] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#F1ECE0]'
                }`}
              >
                {copiedHash ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedHash ? 'تم النسخ' : 'نسخ البصمة'}</span>
              </button>
            </div>

            <textarea
              rows={10}
              value={jsonInput || exportProfileAsJson()}
              onChange={(e) => {
                setJsonInput(e.target.value);
                setJsonStatus({ type: 'idle' });
              }}
              aria-label="نص JSON للمعيار الإحصائي"
              dir="ltr"
              className={`w-full p-3 rounded-[8px] border font-mono text-xs text-left ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                  : 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419]'
              }`}
            />

            {jsonStatus.type === 'error' && (
              <div
                role="alert"
                className="p-2.5 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/25 dark:border-[#C48475]/35 text-[#824436] dark:text-[#C48475]"
              >
                {jsonStatus.message}
              </div>
            )}
            {jsonStatus.type === 'success' && (
              <div className="p-2.5 rounded-[6px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/25 dark:border-[#79A9A0]/35 text-[#1A5C5C] dark:text-[#79A9A0]">
                {jsonStatus.message}
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <ResearchButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  const raw = (jsonInput || exportProfileAsJson()).trim();
                  if (!raw) return;
                  const result = importProfileFromJson(raw);
                  if (result.success) {
                    setJsonInput('');
                    setJsonStatus({
                      type: 'success',
                      message: 'تم استيراد المعيار وتفعيله بنجاح.',
                    });
                  } else {
                    setJsonStatus({
                      type: 'error',
                      message: result.error || 'فشل استيراد المعيار.',
                    });
                  }
                }}
                icon={<Upload className="w-3.5 h-3.5" />}
              >
                التحقق من ملف JSON وتفعيله
              </ResearchButton>

              {jsonInput && (
                <ResearchButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setJsonInput('');
                    setJsonStatus({ type: 'idle' });
                  }}
                >
                  عرض المعيار النشط الحالي
                </ResearchButton>
              )}
            </div>
          </div>
        )}
      </ResearchCard>
    </div>
  );
};
