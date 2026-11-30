/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Independent Researcher Standards Workspace (الضبط المعياري للباحثين)
 * Uses the central StatisticalStandardsContext (activeProfile) directly
 * without any parallel state or duplicated engine logic.
 */

import React, { useState, useMemo } from 'react';
import {
  SlidersHorizontal,
  ArrowRight,
  RotateCcw,
  Download,
  Upload,
  Plus,
  Check,
  FileCode,
  Layers,
  Hash,
  Sparkles,
  Trash2,
  Copy,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import {
  StatisticalActionType,
  StatisticalMappingRule,
} from '../../types/statisticalStandards';
import {
  getAvailableTargetCategories,
  getTerminalCategories,
  validateMappingChain,
  resolveTerminalCategory,
  formatMappingChain,
  getWordTokenizationLabel,
} from '../../utils/statisticalStandardsEngine';
import { ResearchCard } from '../ui/ResearchCard';
import { ResearchButton } from '../ui/ResearchButton';

export type ResearcherSectionId =
  | 'presets'
  | 'hamza_table'
  | 'subletters'
  | 'words'
  | 'categories'
  | 'json';

interface ResearcherSettingsViewProps {
  onBackToWorkflow: () => void;
  onOpenNewCategoryModal: () => void;
  initialSection?: ResearcherSectionId;
}

const HAMZA_ALIF_KEYS = [
  { code: '\u0621', name: 'همزة مفردة على السطر', hex: 'U+0621' },
  { code: '\u0623', name: 'ألف مهموزة فوقية', hex: 'U+0623' },
  { code: '\u0625', name: 'ألف مهموزة تحتية', hex: 'U+0625' },
  { code: '\u0622', name: 'ألف ممدودة فوقها مدة', hex: 'U+0622' },
  { code: '\u0671', name: 'ألف وصل', hex: 'U+0671' },
  { code: '\u0624', name: 'واو مهموزة', hex: 'U+0624' },
  { code: '\u0626', name: 'ياء مهموزة / نبرة', hex: 'U+0626' },
  { code: '\u0627', name: 'ألف مجردة', hex: 'U+0627' },
  { code: '\u0672', name: 'ألف بهمزة موجية', hex: 'U+0672' },
  { code: '\u0673', name: 'ألف بهمزة سفلية', hex: 'U+0673' },
];

export const ResearcherSettingsView: React.FC<ResearcherSettingsViewProps> = ({
  onBackToWorkflow,
  onOpenNewCategoryModal,
  initialSection = 'presets',
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const {
    activeProfile,
    allProfiles,
    isBaselineActive,
    setActiveProfileId,
    deleteCustomProfile,
    cloneProfileAsCustom,
    updateActiveProfileRules,
    resetToBaseline,
    exportProfileAsJson,
    importProfileFromJson,
  } = useStatisticalStandards();

  const [activeSection, setActiveSection] = useState<ResearcherSectionId>(initialSection);
  const [jsonInput, setJsonInput] = useState<string>('');
  const [jsonStatus, setJsonStatus] = useState<{
    type: 'idle' | 'success' | 'error';
    message?: string;
  }>({ type: 'idle' });
  const [copiedHash, setCopiedHash] = useState(false);
  const [cycleAlert, setCycleAlert] = useState<string | null>(null);

  const availableCategories = useMemo(
    () => getAvailableTargetCategories(activeProfile),
    [activeProfile]
  );

  const terminalCategoriesCount = useMemo(
    () => getTerminalCategories(activeProfile).length,
    [activeProfile]
  );

  const isLaamAlifEnabled = useMemo(
    () =>
      activeProfile.contextualRules.find(
        (r) => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
      )?.enabled ?? false,
    [activeProfile.contextualRules]
  );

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
    }, 'تعذر حفظ تعديل القاعدة الإحصائية');
  };

  const handleToggleLaamAlif = () => {
    const newEnabled = !isLaamAlifEnabled;
    applyRulesUpdate((prev) => {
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
    }, 'تعذر تحديث قاعدة اللام ألف');
  };

  const handleCopyHash = () => {
    navigator.clipboard.writeText(activeProfile.hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  const sectionGroups: {
    groupTitle: string;
    items: {
      id: ResearcherSectionId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      meta?: string;
    }[];
  }[] = [
    {
      groupTitle: 'المعايير والتوثيق',
      items: [
        {
          id: 'presets',
          label: 'المعايير الجاهزة والمحفوظة',
          icon: Layers,
          meta: `${allProfiles.length}`,
        },
        {
          id: 'json',
          label: 'استيراد وتصدير JSON',
          icon: Download,
        },
      ],
    },
    {
      groupTitle: 'قواعد الرسم والهمزات',
      items: [
        {
          id: 'hamza_table',
          label: 'جدول الهمزات والألفات المفصل',
          icon: Hash,
          meta: '10',
        },
        {
          id: 'subletters',
          label: 'التاء المربوطة والخنجرية والصلة',
          icon: Sparkles,
        },
      ],
    },
    {
      groupTitle: 'التجزئة والفئات',
      items: [
        {
          id: 'words',
          label: 'قواعد الكلمات وتجزئة المعجم',
          icon: FileCode,
        },
        {
          id: 'categories',
          label: 'سجل الفئات المخصصة',
          icon: BookOpen,
          meta: `${activeProfile.categories.length}`,
        },
      ],
    },
  ];

  return (
    <div className="space-y-4 max-w-full text-right font-sans-arabic" dir="rtl">
      {/* Standalone Researcher Workspace Header */}
      <ResearchCard withCorners padding="sm" className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 flex-wrap">
            <ResearchButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onBackToWorkflow}
              icon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              العودة إلى الواجهة الأساسية
            </ResearchButton>

            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <SlidersHorizontal className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                <h1 className="text-lg sm:text-xl font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  الضبط المعياري للباحثين
                </h1>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                مساحة العمل المتخصصة لإدارة المعايير، قواعد الهمزات والرسم العثماني، تجزئة الكلمات، وسجل الفئات وتوثيق JSON.
              </p>
            </div>
          </div>

          {/* Active Profile Synced Strip */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleCopyHash}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-mono tabular-nums border cursor-pointer transition-colors ${
                isDark
                  ? 'bg-[#142825] border-[#33433F] text-[#C5A16A] hover:bg-[#1F2E2D]'
                  : 'bg-[#F1ECE0] border-[#DED8C9] text-[#1A5C5C] hover:bg-[#E8E2D6]'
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
                variant="primary"
                size="sm"
                onClick={resetToBaseline}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                title="استعادة المعيار الكانوني الأصلي"
              >
                استعادة الكانوني
              </ResearchButton>
            )}
          </div>
        </div>

        {/* Central State Indicator Strip (Zero-pill clean typography) */}
        <div
          className={`pt-2.5 border-t flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${
            isDark
              ? 'border-[#33433F] text-[#B7C1BC]'
              : 'border-[#DED8C9] text-[#53605E]'
          }`}
        >
          <span>
            المعيار النشط:{' '}
            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
              {activeProfile.name}
            </strong>
          </span>
          <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">
            ·
          </span>
          <span>
            الحالة:{' '}
            <strong
              className={
                isBaselineActive
                  ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                  : 'text-[#8C6B37] dark:text-[#C5A16A]'
              }
            >
              {isBaselineActive ? 'كانوني مرجعي' : 'معيار مخصص'}
            </strong>
          </span>
          <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">
            ·
          </span>
          <span>
            الفئات النهائية:{' '}
            <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
              {terminalCategoriesCount}
            </strong>
          </span>
          <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">
            ·
          </span>
          <span>
            تجزئة الكلمات:{' '}
            <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
              {getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy)}
            </strong>
          </span>
        </div>
      </ResearchCard>

      {/* Cycle Alert Banner */}
      {cycleAlert && (
        <div className="p-3 rounded-[8px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/30 dark:border-[#C48475]/35 text-[#824436] dark:text-[#C48475] flex items-center justify-between gap-2 text-xs font-bold">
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

      {/* Workspace Split: Grouped Functional Navigation + Dedicated Content Panel */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        {/* Functional Navigation Column */}
        <aside className="w-full lg:w-64 shrink-0">
          <ResearchCard padding="sm" className="space-y-3">
            {sectionGroups.map((group) => (
              <div key={group.groupTitle} className="space-y-1">
                <div className="px-2 py-1 text-[11px] font-bold text-[#7B8885] dark:text-[#7D8C87] border-b border-[#E8E2D6] dark:border-[#23302D]">
                  {group.groupTitle}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1 pt-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveSection(item.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-xs font-medium text-right transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                            : isDark
                              ? 'text-[#B7C1BC] hover:bg-[#142825] hover:text-[#F4F0E7]'
                              : 'text-[#53605E] hover:bg-[#F1ECE0] hover:text-[#0F1419]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.meta && (
                          <span
                            className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-[4px] shrink-0 ${
                              isActive
                                ? 'bg-black/20 text-[#F4F0E7]'
                                : 'bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC]'
                            }`}
                          >
                            {item.meta}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </ResearchCard>
        </aside>

        {/* Active Functional Workspace Panel */}
        <section className="flex-1 min-w-0 w-full">
          <ResearchCard padding="md" className="space-y-4">
            {/* SECTION 1: Presets & Profiles Management */}
            {activeSection === 'presets' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div>
                    <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      المعايير الجاهزة والمحفوظة
                    </h2>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      اختر معياراً تشغيلياً جاهزاً، أو استنسخ أي معيار لتعديل قواعده بحرية مع مزامنة فورية مع المراحل الثلاث.
                    </p>
                  </div>
                  <ResearchButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => cloneProfileAsCustom(activeProfile.id)}
                    icon={<Plus className="w-3.5 h-3.5" />}
                    className="shrink-0 self-start sm:self-center"
                  >
                    إنشاء معيار مخصص جديد
                  </ResearchButton>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {allProfiles.map((profile) => {
                    const isActive = profile.id === activeProfile.id;
                    const terminalCount = getTerminalCategories(profile).length;
                    return (
                      <div
                        key={profile.id}
                        className={`p-3.5 rounded-[8px] border flex flex-col justify-between transition-colors ${
                          isActive
                            ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/75 dark:bg-[#183130] ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A]'
                            : isDark
                              ? 'border-[#33433F] bg-[#142825]'
                              : 'border-[#DED8C9] bg-[#F7F4EA] hover:bg-[#EFECE2]/60'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-bold ${
                                profile.isBuiltIn
                                  ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                                  : 'text-[#8C6B37] dark:text-[#C5A16A]'
                              }`}
                            >
                              {profile.isBuiltIn ? 'معيار جاهز' : 'معيار مخصص'}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                              {profile.hash}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {profile.name}
                          </h3>
                          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] line-clamp-2 leading-relaxed">
                            {profile.description}
                          </p>
                        </div>

                        <div className="pt-2.5 mt-3 border-t border-[#E8E2D6] dark:border-[#23302D] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                            {terminalCount} فئة ({profile.categories.length} مسجلة)
                          </span>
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
                                className="px-2.5 py-1 rounded-[6px] text-xs font-bold bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] hover:bg-[#134747] dark:hover:bg-[#358A85] cursor-pointer"
                              >
                                تفعيل
                              </button>
                            )}
                            {!profile.isBuiltIn && (
                              <button
                                type="button"
                                onClick={() => deleteCustomProfile(profile.id)}
                                className="p-1.5 text-[#824436] dark:text-[#C48475] hover:bg-[#824436]/10 rounded-[6px] cursor-pointer"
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

            {/* SECTION 2: Hamza & Alifs Detailed Table */}
            {activeSection === 'hamza_table' && (
              <div className="space-y-3">
                <div className="pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    جدول الهمزات والألفات المفصل
                  </h2>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    تخصيص قواعد الهمزات والألفات بدقة برمجية صريحة (10 صور للهمزة والألف).
                  </p>
                </div>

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
                        <th className="py-2.5 px-3">الرسم</th>
                        <th className="py-2.5 px-3">Unicode</th>
                        <th className="py-2.5 px-3">المسمى</th>
                        <th className="py-2.5 px-3">طبيعة الإجراء</th>
                        <th className="py-2.5 px-3">الفئة المسند إليها</th>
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
                        return (
                          <tr
                            key={item.code}
                            className="hover:bg-[#1A5C5C]/5 dark:hover:bg-[#2B7470]/10"
                          >
                            <td className="py-2 px-3 font-bold text-lg font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                              {item.code}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                              {item.hex}
                            </td>
                            <td className="py-2 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                              {item.name}
                            </td>
                            <td className="py-2 px-3">
                              <select
                                value={rule.action}
                                onChange={(e) =>
                                  handleUpdateRule(item.code, {
                                    action: e.target.value as StatisticalActionType,
                                  })
                                }
                                className={`p-1.5 rounded-[6px] border text-xs cursor-pointer ${
                                  isDark
                                    ? 'bg-[#162C29] border-[#33433F] text-[#F4F0E7]'
                                    : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                                }`}
                              >
                                <option value="map_single">
                                  وحدة إحصائية مفردة (1-to-1)
                                </option>
                                <option value="map_multi">
                                  تفكيك لوحدات متعددة (1-to-N)
                                </option>
                                <option value="exclude">
                                  استبعاد بالكامل (0 وحدات)
                                </option>
                              </select>
                            </td>
                            <td className="py-2 px-3">
                              {rule.action !== 'exclude' ? (
                                <div>
                                  <select
                                    value={rule.targetCategoryId || defaultTarget}
                                    onChange={(e) =>
                                      handleUpdateRule(item.code, {
                                        targetCategoryId: e.target.value,
                                      })
                                    }
                                    className={`p-1.5 rounded-[6px] border text-xs font-bold cursor-pointer ${
                                      isDark
                                        ? 'bg-[#162C29] border-[#33433F] text-[#C5A16A]'
                                        : 'bg-[#FBF9F2] border-[#DED8C9] text-[#1A5C5C]'
                                    }`}
                                  >
                                    {availableCategories.map((cat) => (
                                      <option key={cat.id} value={cat.id}>
                                        {cat.label} ({cat.symbol})
                                      </option>
                                    ))}
                                  </select>
                                  {(() => {
                                    const resolution = resolveTerminalCategory(
                                      item.code,
                                      activeProfile
                                    );
                                    if (resolution.isChained) {
                                      return (
                                        <div
                                          className="mt-1 text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] truncate cursor-help"
                                          title={`سلسلة الإسناد المتسلسل: ${formatMappingChain(
                                            resolution.chain,
                                            activeProfile
                                          )}`}
                                        >
                                          المآل: ← {resolution.terminalCategory?.symbol} (
                                          {resolution.terminalCategory?.label})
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

            {/* SECTION 3: Subletters & Diacritics Rules */}
            {activeSection === 'subletters' && (
              <div className="space-y-4">
                <div className="pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    التاء المربوطة والألف الخنجرية وحروف الصلة
                  </h2>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    ضبط معايير الحروف الفرعية وعلامات المد الصغرى والوحدات السياقية.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Taa Marbuta */}
                  <div
                    className={`p-3.5 rounded-[8px] border ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F]'
                        : 'bg-[#F7F4EA] border-[#DED8C9]'
                    }`}
                  >
                    <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">
                      التاء المربوطة (ة)
                    </span>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#B7C1BC] my-1.5">
                      تحديد المعيار الصوتي/الرسمي لإسناد التاء المربوطة.
                    </p>
                    <select
                      value={activeProfile.mappingRules['\u0629']?.targetCategoryId || 'taa'}
                      onChange={(e) =>
                        handleUpdateRule('\u0629', { targetCategoryId: e.target.value })
                      }
                      className={`w-full p-2 rounded-[6px] border text-xs font-bold cursor-pointer ${
                        isDark
                          ? 'bg-[#162C29] border-[#33433F] text-[#F4F0E7]'
                          : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    >
                      <option value="taa">
                        إسناد إلى التاء (ت) — المعيار الكانوني المرجعي وصلاً
                      </option>
                      <option value="haa">
                        إسناد إلى الهاء (ه) — المعيار الوقفي الصوتي
                      </option>
                      <option value="taa_marbuta">
                        فئة مستقلة خاصة بالتاء المربوطة (ة)
                      </option>
                    </select>
                  </div>

                  {/* Dagger Alif */}
                  <div
                    className={`p-3.5 rounded-[8px] border ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F]'
                        : 'bg-[#F7F4EA] border-[#DED8C9]'
                    }`}
                  >
                    <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">
                      الألف الخنجرية (ٰ)
                    </span>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#B7C1BC] my-1.5">
                      الرمز الصغير للدلالة على مد الألف (مثل: مَٰلِكِ، ٱلرَّحْمَٰنِ).
                    </p>
                    <select
                      value={
                        activeProfile.mappingRules['\u0670']?.action === 'exclude'
                          ? 'exclude'
                          : activeProfile.mappingRules['\u0670']?.targetCategoryId || 'alif'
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
                      className={`w-full p-2 rounded-[6px] border text-xs font-bold cursor-pointer ${
                        isDark
                          ? 'bg-[#162C29] border-[#33433F] text-[#F4F0E7]'
                          : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    >
                      <option value="exclude">
                        استبعاد تماماً (0 وحدات) — المعيار الكانوني المرجعي
                      </option>
                      <option value="alif">
                        احتساب كوحدة ألف إحصائية كاملة (1 وحدة)
                      </option>
                    </select>
                  </div>

                  {/* Sila Marks */}
                  <div
                    className={`p-3.5 rounded-[8px] border ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F]'
                        : 'bg-[#F7F4EA] border-[#DED8C9]'
                    }`}
                  >
                    <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">
                      حروف الصلة والحروف الصغيرة (ۥ، ۦ)
                    </span>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#B7C1BC] my-1.5">
                      الفصل بين صلة الضمير الطرفية والأحرف الصغيرة الأصلية داخل الكلمة.
                    </p>
                    <label className="flex items-center gap-2 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={
                          activeProfile.contextualRules.find(
                            (r) => r.id === 'rule_small_waw_ya_sila'
                          )?.enabled ?? true
                        }
                        onChange={(e) => {
                          const checked = e.target.checked;
                          applyRulesUpdate((prev) => ({
                            ...prev,
                            contextualRules: prev.contextualRules.map((r) =>
                              r.id === 'rule_small_waw_ya_sila'
                                ? { ...r, enabled: checked }
                                : r
                            ),
                          }), 'تعذر تحديث قاعدة حروف الصلة');
                        }}
                        className="rounded text-[#1A5C5C]"
                      />
                      <span>
                        استبعاد صلة الضمير الطرفية مع حفظ الحروف الداخلية (الكانوني)
                      </span>
                    </label>
                  </div>

                  {/* Alif Maqsura */}
                  <div
                    className={`p-3.5 rounded-[8px] border ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F]'
                        : 'bg-[#F7F4EA] border-[#DED8C9]'
                    }`}
                  >
                    <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">
                      الألف المقصورة (ى)
                    </span>
                    <p className="text-[11px] text-[#7B8885] dark:text-[#B7C1BC] my-1.5">
                      تحديد كيفية إسناد الألف المقصورة الخالية من النقط.
                    </p>
                    <select
                      value={activeProfile.mappingRules['\u0649']?.targetCategoryId || 'yaa'}
                      onChange={(e) =>
                        handleUpdateRule('\u0649', { targetCategoryId: e.target.value })
                      }
                      className={`w-full p-2 rounded-[6px] border text-xs font-bold cursor-pointer ${
                        isDark
                          ? 'bg-[#162C29] border-[#33433F] text-[#F4F0E7]'
                          : 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]'
                      }`}
                    >
                      <option value="yaa">
                        إسناد إلى الياء (ي) — المعيار الكانوني الكوفي بحسب الرسم
                      </option>
                      <option value="alif">
                        إسناد إلى الألف (ا) — المعيار الصوتي الدلالي
                      </option>
                      <option value="alif_maqsura">
                        فئة مستقلة خاصة بالألف المقصورة (ى)
                      </option>
                    </select>
                  </div>

                  {/* Compound Laam-Alif Contextual Rule */}
                  <div
                    className={`p-3.5 rounded-[8px] border md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isDark
                        ? 'bg-[#142825] border-[#33433F]'
                        : 'bg-[#F7F4EA] border-[#DED8C9]'
                    }`}
                  >
                    <div className="space-y-1">
                      <span className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A] block">
                        اللام ألف (لا) كوحدة مركبة مستقلة
                      </span>
                      <p className="text-[11px] text-[#7B8885] dark:text-[#B7C1BC]">
                        معاملة تسلسل اللام متبوعاً بالألف داخل الكلمة كوحدة واحدة تخصم من اللام والألف الأصليين.
                      </p>
                    </div>
                    <ResearchButton
                      type="button"
                      variant={isLaamAlifEnabled ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={handleToggleLaamAlif}
                    >
                      {isLaamAlifEnabled ? 'مفعلة مستقلة (تعطيل)' : 'تفعيل وحدة اللام ألف'}
                    </ResearchButton>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 4: Words & Tokenization */}
            {activeSection === 'words' && (
              <div className="space-y-4 text-xs">
                <div className="pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    قواعد الكلمات وتجزئة المعجم
                  </h2>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                    استراتيجية تجزئة الكلمات (Tokenization) المطبقة على المعيار النشط.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <label
                    className={`flex items-start gap-3 p-3.5 rounded-[8px] border cursor-pointer transition-colors ${
                      activeProfile.wordRules.tokenizationStrategy === 'whitespace'
                        ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                        : isDark
                          ? 'border-[#33433F] bg-[#142825]'
                          : 'border-[#DED8C9] bg-[#F7F4EA]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="advTokenStrategy"
                      checked={activeProfile.wordRules.tokenizationStrategy === 'whitespace'}
                      onChange={() => {
                        applyRulesUpdate((prev) => ({
                          ...prev,
                          wordRules: {
                            ...prev.wordRules,
                            tokenizationStrategy: 'whitespace',
                          },
                        }), 'تعذر تحديث استراتيجية تجزئة الكلمات');
                      }}
                      className="mt-0.5 text-[#1A5C5C]"
                    />
                    <div className="space-y-0.5">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                        التجزئة بالفراغ الأبيض فقط (Whitespace) — المعيار الكانوني
                      </span>
                      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        حروف العطف والجر المتصلة تُحسب مع الكلمة ككتلة رسمية واحدة.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3.5 rounded-[8px] border cursor-pointer transition-colors ${
                      activeProfile.wordRules.tokenizationStrategy ===
                      'waw_conjunction'
                        ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                        : isDark
                          ? 'border-[#33433F] bg-[#142825]'
                          : 'border-[#DED8C9] bg-[#F7F4EA]'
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
                        applyRulesUpdate((prev) => ({
                          ...prev,
                          wordRules: {
                            ...prev.wordRules,
                            tokenizationStrategy: 'waw_conjunction',
                          },
                        }), 'تعذر تحديث استراتيجية تجزئة الكلمات');
                      }}
                      className="mt-0.5 text-[#1A5C5C]"
                    />
                    <div className="space-y-1">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                        فصل واو العطف فقط (Waw Conjunction Tokenization)
                      </span>
                      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                        يفصل واو العطف المتصلة ببداية الكلمة كوحدة إحصائية مستقلة (مثال: «وَالْأَرْضِ» ← «وَ + الْأَرْضِ»، «وَبِالْحَقِّ» ← «وَ + بِالْحَقِّ»)، مع إبقاء الباء والفاء والكاف واللام متصلة، وصيانة الواو الأصلية بالكامل (مثل: وَلَد، وَجَد، وَزْن، وَعْد).
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3.5 rounded-[8px] border cursor-pointer transition-colors ${
                      activeProfile.wordRules.tokenizationStrategy ===
                      'morphological_clitics'
                        ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/70 dark:bg-[#183130]'
                        : isDark
                          ? 'border-[#33433F] bg-[#142825]'
                          : 'border-[#DED8C9] bg-[#F7F4EA]'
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
                        applyRulesUpdate((prev) => ({
                          ...prev,
                          wordRules: {
                            ...prev.wordRules,
                            tokenizationStrategy: 'morphological_clitics',
                          },
                        }), 'تعذر تحديث استراتيجية تجزئة الكلمات');
                      }}
                      className="mt-0.5 text-[#1A5C5C]"
                    />
                    <div className="space-y-0.5">
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                        فصل الحروف الوظيفية اللصيقة (Clitic Tokenization)
                      </span>
                      <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        فصل واو العطف وباء الجر ولام الجر لتُعد كوحدات لغوية مستقلة.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* SECTION 5: Categories Registry */}
            {activeSection === 'categories' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div>
                    <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      سجل الفئات المخصصة
                    </h2>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      قائمة الفئات التي تُفرز إليها وحدات النص الإحصائية (
                      <span className="font-mono tabular-nums">
                        {activeProfile.categories.length}
                      </span>{' '}
                      فئة).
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

                <div className="grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-2 text-center text-xs">
                  {activeProfile.categories.map((cat) => {
                    const resolution = resolveTerminalCategory(cat.id, activeProfile);
                    const isForwarded = resolution.terminalCategoryId !== cat.id;

                    return (
                      <div
                        key={cat.id}
                        className={`p-2 rounded-[6px] border flex flex-col justify-between ${
                          isForwarded
                            ? 'opacity-85 border-dashed border-[#B8935F]/50 dark:border-[#C5A16A]/45 bg-[#F7F2E8]/80 dark:bg-[#262118]'
                            : isDark
                              ? 'bg-[#142825] border-[#33433F]'
                              : 'bg-[#F7F4EA] border-[#DED8C9]'
                        }`}
                      >
                        <div>
                          <span className="text-lg font-bold font-heading text-[#1A5C5C] dark:text-[#C5A16A] block leading-tight">
                            {cat.symbol}
                          </span>
                          <span className="font-bold text-[11px] block mt-0.5 text-[#0F1419] dark:text-[#F4F0E7] truncate">
                            {cat.label}
                          </span>
                          <span className="text-[9px] font-mono text-[#7B8885] dark:text-[#7D8C87] block truncate">
                            {cat.id}
                          </span>
                        </div>

                        <div className="mt-1.5 pt-1 border-t border-[#E8E2D6] dark:border-[#23302D] text-[9px]">
                          {isForwarded ? (
                            <span
                              className="text-[#8C6B37] dark:text-[#C5A16A] font-bold block truncate"
                              title={`مُسندة متسلسلاً: ${formatMappingChain(
                                resolution.chain,
                                activeProfile
                              )}`}
                            >
                              ← {resolution.terminalCategory?.symbol}
                            </span>
                          ) : (
                            <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold block">
                              ✓ مستقلة
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SECTION 6: JSON Import / Export */}
            {activeSection === 'json' && (
              <div className="space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div>
                    <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      استيراد وتصدير JSON
                    </h2>
                    <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      تصدير أو استيراد ملف المعيار بصيغة JSON الموحدة للتوثيق البحثي.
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

                <textarea
                  rows={10}
                  value={jsonInput || exportProfileAsJson()}
                  onChange={(e) => {
                    setJsonInput(e.target.value);
                    setJsonStatus({ type: 'idle' });
                  }}
                  dir="ltr"
                  className={`w-full p-3 rounded-[8px] border font-mono text-xs text-left ${
                    isDark
                      ? 'bg-[#142825] border-[#33433F] text-[#F4F0E7]'
                      : 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                  }`}
                />

                {jsonStatus.type === 'error' && (
                  <div className="p-2.5 rounded-[6px] bg-[#824436]/10 dark:bg-[#C48475]/15 border border-[#824436]/25 dark:border-[#C48475]/35 text-[#824436] dark:text-[#C48475]">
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
                          message: '✓ تم استيراد المعيار وتفعيله بنجاح!',
                        });
                      } else {
                        setJsonStatus({
                          type: 'error',
                          message: result.error || 'فشل الاستيراد',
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
        </section>
      </div>
    </div>
  );
};
