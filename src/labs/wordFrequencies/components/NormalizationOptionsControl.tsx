import React, { useMemo, useState, useEffect } from 'react';
import { SlidersHorizontal, AlertTriangle, RotateCcw, Check, X, ShieldCheck } from 'lucide-react';
import { Drawer } from '../../../components/overlay/Drawer';
import {
  AlefNormalizationPolicy,
  CollisionPreviewReport,
  DaggerAlifPolicy,
  FrequencyLevel,
  HamzaSeatPolicy,
  OrthographicPolicyConfig,
  Riwayah,
  SmallLettersPolicy,
  TaaMarbutaPolicy,
  WordFrequencyRepository,
  YaaNormalizationPolicy,
} from '../types';
import {
  DEFAULT_CONSERVATIVE_POLICY,
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  isSamePolicy,
} from '../orthographicPolicy';
import {
  isDefaultWordFrequenciesPolicyAndLevel,
  resetWordFrequenciesPolicyAndLevel,
} from '../labState';
import { previewOrthographicCollisions } from '../repositoryBuilder';

export interface NormalizationOptionsControlProps {
  riwayah: Riwayah;
  graphicRepository: WordFrequencyRepository;
  appliedPolicy: OrthographicPolicyConfig;
  previousPolicy?: OrthographicPolicyConfig | null;
  onApplyPolicy: (nextPolicy: OrthographicPolicyConfig) => void;
  onRevertToPrevious?: () => void;
  level?: FrequencyLevel;
  onChangeLevel?: (nextLevel: FrequencyLevel) => void;
  buttonLabel?: string;
  compact?: boolean;
}

const ALEF_OPTIONS: ReadonlyArray<{
  value: AlefNormalizationPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'preserve',
    label: 'الحفاظ على صور الهمزة والألفات منفصلة',
    description: 'تبقى (أ، إ، آ، ٱ، ا) صيغاً مستقلة في العد الإملائي كما وردت رسماً.',
  },
  {
    value: 'wasl_only',
    label: 'توحيد ألف الوصل فقط',
    description: 'تُردّ ألف الوصل (ٱ) إلى ألف مجردة (ا) مع إبقاء (أ، إ، آ) منفصلة.',
  },
  {
    value: 'all_alefs',
    label: 'توحيد الألفات والهمزات الشامل (الافتراضي)',
    description: 'تُوحَّد جميع صور الألف (أ، إ، آ، ٱ ← ا) في مفتاح واحد.',
  },
];

const HAMZA_SEAT_OPTIONS: ReadonlyArray<{
  value: HamzaSeatPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'preserve',
    label: 'الحفاظ على كراسي الهمزة',
    description: 'تبقى (ؤ، ئ، ٔ، ٕ) متميزة عن الواو والياء لتجنب فقدان الهمزة الأصلية.',
  },
  {
    value: 'unify_to_standalone_hamza',
    label: 'توحيد كراسي الهمزة إلى همزة على السطر (ء)',
    description: 'تُردّ كراسي الهمزة (ؤ، ئ، ٔ، ٕ) إلى (ء) مع الحفاظ على وجود الهمزة.',
  },
  {
    value: 'merge_to_carrier_unsafe',
    label: 'دمج كراسي الهمزة في حروفها (الافتراضي)',
    description: 'تُسند كراسي الهمزة إلى الواو والياء وتُزال الهمزة التركيبية.',
  },
];

const TAA_MARBUTA_OPTIONS: ReadonlyArray<{
  value: TaaMarbutaPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'separate',
    label: 'الفصل (الافتراضي)',
    description: 'تبقى التاء المربوطة (ة) مستقلة تماماً عن الهاء المتطرفة (ه).',
  },
  {
    value: 'unify_to_haa',
    label: 'التوحيد (ة ← ه)',
    description: 'تُحسب التاء المربوطة والهاء المتطرفة في مفتاح واحد.',
  },
];

const YAA_OPTIONS: ReadonlyArray<{
  value: YaaNormalizationPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'preserve',
    label: 'الفصل',
    description: 'تبقى الألف المقصورة (ى) والياء (ي) والياء المردودة (ے) مستقلة.',
  },
  {
    value: 'warsh_yeh_barree_only',
    label: 'توحيد الياء الورشية المردودة (ے ← ي) (الافتراضي)',
    description: 'خاص برواية ورش؛ يُبقي الألف المقصورة (ى) منفصلة عن الياء.',
  },
  {
    value: 'unify_all',
    label: 'التوحيد الشامل (ى، ے ← ي)',
    description: 'تُوحَّد الألف المقصورة والياء والياء الورشية المردودة في مفتاح واحد.',
  },
];

const DAGGER_ALIF_OPTIONS: ReadonlyArray<{
  value: DaggerAlifPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'preserve',
    label: 'الحفاظ على الألف الخنجرية',
    description: 'تبقى الألف الخنجرية محفوظة للتمييز الدقيق بين مثل (مَٰلِك / مَلِك).',
  },
  {
    value: 'contextual_alif',
    label: 'التحويل السياقي للألف الخنجرية (الافتراضي)',
    description: 'تحويل الألف الخنجرية إلى ألف صريحة في مواضعها القياسية الموثقة.',
  },
];

const SMALL_LETTERS_OPTIONS: ReadonlyArray<{
  value: SmallLettersPolicy;
  label: string;
  description: string;
}> = [
  {
    value: 'preserve',
    label: 'الحفاظ على الواو والياء والنون الصغيرة',
    description: 'تبقى جميع الرموز الصغيرة المتطرفة للصلة والمتوسطة الأصلية.',
  },
  {
    value: 'strip_terminal_sila_keep_medial',
    label: 'تجريد صلة هاء الضمير المتطرفة (الافتراضي)',
    description: 'يزيل صلة هاء الضمير وميم الجمع في آخر الكلمة مع حفظ المتوسطة الأصلية.',
  },
];

export const NormalizationOptionsControl: React.FC<NormalizationOptionsControlProps> = ({
  riwayah,
  graphicRepository,
  appliedPolicy,
  previousPolicy = null,
  onApplyPolicy,
  onRevertToPrevious,
  level = 'orthographic',
  onChangeLevel,
  buttonLabel = 'إعدادات التطبيع',
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draftLevel, setDraftLevel] = useState<FrequencyLevel>(level);
  const [draftPolicy, setDraftPolicy] = useState<OrthographicPolicyConfig>(appliedPolicy);
  const [visibleCount, setVisibleCount] = useState(15);

  useEffect(() => {
    if (isOpen) {
      setDraftLevel(level);
      setDraftPolicy(appliedPolicy);
      setVisibleCount(15);
    }
  }, [isOpen, level, appliedPolicy]);

  const hasPolicyChanges = !isSamePolicy(draftPolicy, appliedPolicy);
  const hasLevelChange = Boolean(onChangeLevel && draftLevel !== level);
  const hasAnyChanges = hasPolicyChanges || hasLevelChange;
  const isAlreadyDefault = isDefaultWordFrequenciesPolicyAndLevel(
    draftLevel,
    draftPolicy
  );
  const isAlreadyConservative =
    draftLevel === 'orthographic' &&
    isSamePolicy(draftPolicy, DEFAULT_CONSERVATIVE_POLICY);

  const collisionPreview: CollisionPreviewReport | null = useMemo(() => {
    if (!isOpen || !hasPolicyChanges || draftLevel !== 'orthographic') return null;
    return previewOrthographicCollisions(graphicRepository, appliedPolicy, draftPolicy);
  }, [isOpen, hasPolicyChanges, draftLevel, graphicRepository, appliedPolicy, draftPolicy]);

  const handleApply = () => {
    if (hasLevelChange && onChangeLevel) {
      onChangeLevel(draftLevel);
    }
    if (hasPolicyChanges) {
      onApplyPolicy({ ...draftPolicy });
    }
    setIsOpen(false);
  };

  const handleRevertDraft = () => {
    setDraftLevel(level);
    setDraftPolicy(appliedPolicy);
  };

  const handleResetToDefault = () => {
    const defaults = resetWordFrequenciesPolicyAndLevel();
    setDraftLevel(defaults.level);
    setDraftPolicy(defaults.policy);
  };

  const handleSelectConservative = () => {
    setDraftLevel('orthographic');
    setDraftPolicy({ ...DEFAULT_CONSERVATIVE_POLICY });
  };

  const canRevertToPrevious = Boolean(
    previousPolicy && onRevertToPrevious && !isSamePolicy(previousPolicy, appliedPolicy)
  );

  const visibleGroups = useMemo(() => {
    if (!collisionPreview) return [];
    return collisionPreview.groups.slice(0, visibleCount);
  }, [collisionPreview, visibleCount]);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        data-testid="lab-settings-trigger"
        className={`inline-flex items-center gap-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs font-semibold' : 'px-4 py-2 text-sm font-semibold'
        }`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
        <span>{buttonLabel}</span>
      </button>

      <Drawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        side="end"
        widthClassName="w-full sm:w-[520px] md:w-[580px] max-w-full"
        ariaLabel="إعدادات التطبيع والمستوى الإحصائي"
        className="bg-[#F7F4EA] dark:bg-[#101817] border-r border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]"
      >
        {/* رأس النافذة الجانبية */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
          <div className="min-w-0">
            <h2 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
              إعدادات التطبيع والمستوى الإحصائي
            </h2>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              رواية {riwayah === 'hafs' ? 'حفص عن عاصم' : 'ورش عن نافع'} · تُطبّق دون مساس بالنص القرآني الأصلي.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer shrink-0"
            aria-label="إغلاق إعدادات التطبيع"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* محتوى الإعدادات */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* المستوى الإحصائي (إملائي أو رسومي) */}
          {onChangeLevel && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                المستوى السطحي للإحصاء
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDraftLevel('orthographic')}
                  aria-pressed={draftLevel === 'orthographic'}
                  className={`p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
                    draftLevel === 'orthographic'
                      ? 'border-[#1A5C5C] bg-[#E8F1EF]/75 dark:border-[#C5A16A] dark:bg-[#183130]'
                      : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    المستوى الإملائي
                  </div>
                  <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-1 leading-relaxed">
                    يخضع لقواعد التطبيع الإملائي المختارة أدناه.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDraftLevel('graphic')}
                  aria-pressed={draftLevel === 'graphic'}
                  className={`p-3 rounded-[6px] border text-right transition-colors cursor-pointer ${
                    draftLevel === 'graphic'
                      ? 'border-[#1A5C5C] bg-[#E8F1EF]/75 dark:border-[#C5A16A] dark:bg-[#183130]'
                      : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                  }`}
                >
                  <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    المستوى الرسومي الثابت
                  </div>
                  <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-1 leading-relaxed">
                    يرصد الرسم العثماني كما ورد دون أي تطبيع إملائي.
                  </div>
                </button>
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E8E2D6] dark:border-[#23302D]">
            <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              أوضاع سريعة للتطبيع
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetToDefault}
                disabled={isAlreadyDefault}
                data-testid="drawer-reset-orthographic-default"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>الوضع الإملائي الافتراضي</span>
              </button>
              <button
                type="button"
                onClick={handleSelectConservative}
                disabled={isAlreadyConservative}
                className="px-2.5 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                الوضع الإملائي المحافظ
              </button>
            </div>
          </div>

          {draftLevel === 'graphic' ? (
            <div className="p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed space-y-3">
              <p>
                في المستوى الرسومي الثابت، تُحصى كل كلمة كما ورد رسمها العثماني في المصحف تماماً دون تطبيع إملائي. يظل هذا الإعداد خاصاً بسياسة التطبيع في مستودع الترددات ولا يغيّر سياسة البحث أو تفضيلات العرض.
              </p>
              <div>
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold border border-[#1A5C5C]/40 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>العودة إلى الوضع الإملائي الافتراضي</span>
                </button>
              </div>
            </div>
          ) : (
            <>

              {/* المحاور الستة */}
              <section className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    الألفات وألف الوصل
                  </h3>
                  <div className="space-y-1.5">
                    {ALEF_OPTIONS.map(opt => {
                      const selected = draftPolicy.alefPolicy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`block p-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                              : 'border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="alef-option"
                              checked={selected}
                              onChange={() =>
                                setDraftPolicy(prev => ({ ...prev, alefPolicy: opt.value }))
                              }
                              className="mt-1 accent-[#1A5C5C]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
                                {opt.description}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    كراسي الهمزة
                  </h3>
                  <div className="space-y-1.5">
                    {HAMZA_SEAT_OPTIONS.map(opt => {
                      const selected = draftPolicy.hamzaSeatPolicy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`block p-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                              : 'border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="hamza-seat-option"
                              checked={selected}
                              onChange={() =>
                                setDraftPolicy(prev => ({ ...prev, hamzaSeatPolicy: opt.value }))
                              }
                              className="mt-1 accent-[#1A5C5C]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
                                {opt.description}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    التاء المربوطة والهاء
                  </h3>
                  <div className="space-y-1.5">
                    {TAA_MARBUTA_OPTIONS.map(opt => {
                      const selected = draftPolicy.taaMarbutaPolicy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`block p-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                              : 'border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="taa-option"
                              checked={selected}
                              onChange={() =>
                                setDraftPolicy(prev => ({ ...prev, taaMarbutaPolicy: opt.value }))
                              }
                              className="mt-1 accent-[#1A5C5C]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
                                {opt.description}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    الياء والألف المقصورة
                  </h3>
                  <div className="space-y-1.5">
                    {YAA_OPTIONS.map(opt => {
                      const selected = draftPolicy.yaaPolicy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`block p-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                              : 'border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="yaa-option"
                              checked={selected}
                              onChange={() =>
                                setDraftPolicy(prev => ({ ...prev, yaaPolicy: opt.value }))
                              }
                              className="mt-1 accent-[#1A5C5C]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
                                {opt.description}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                    الألف الخنجرية والرموز الصغيرة
                  </h3>
                  <div className="space-y-1.5">
                    {DAGGER_ALIF_OPTIONS.map(opt => {
                      const selected = draftPolicy.daggerAlifPolicy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`block p-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                              : 'border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="dagger-option"
                              checked={selected}
                              onChange={() =>
                                setDraftPolicy(prev => ({ ...prev, daggerAlifPolicy: opt.value }))
                              }
                              className="mt-1 accent-[#1A5C5C]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
                                {opt.description}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}

                    {SMALL_LETTERS_OPTIONS.map(opt => {
                      const selected = draftPolicy.smallLettersPolicy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`block p-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1A5C5C] bg-[#E8F1EF]/70 dark:border-[#C5A16A] dark:bg-[#183130]'
                              : 'border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] hover:border-[#B8935F]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="small-letters-option"
                              checked={selected}
                              onChange={() =>
                                setDraftPolicy(prev => ({ ...prev, smallLettersPolicy: opt.value }))
                              }
                              className="mt-1 accent-[#1A5C5C]"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                {opt.label}
                              </div>
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
                                {opt.description}
                              </div>
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* معاينة مختصرة فقط عند تعديل التطبيع داخل النافذة الجانبية */}
              {hasPolicyChanges && collisionPreview && (
                <section
                  className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 space-y-2.5"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {collisionPreview.hasPotentialCollisions ? (
                      <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-[#F59E0B] shrink-0" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-[#22C55E] shrink-0" />
                    )}
                    <span>
                      {collisionPreview.hasPotentialCollisions
                        ? `سيؤدي هذا التعديل إلى دمج ${collisionPreview.totalAffectedGroups.toLocaleString('en-US')} مجموعة إملائية`
                        : 'لا توجد صيغ متميزة ستندمج بهذا التعديل'}
                    </span>
                  </div>

                  {collisionPreview.hasPotentialCollisions && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs border-t border-[#E8E2D6] dark:border-[#23302D] pt-2">
                      {visibleGroups.map(group => (
                        <div
                          key={group.normalizedKey}
                          className="flex items-center justify-between gap-2 py-1"
                        >
                          <span className="font-quran text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                            {group.normalizedKey}
                          </span>
                          <span className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] truncate">
                            {group.variants.map(v => `${v.graphicKey} (${v.count})`).join(' + ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* شريط الإجراءات السفلي */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
          <div className="flex flex-wrap items-center gap-2">
            {canRevertToPrevious && (
              <button
                type="button"
                onClick={() => {
                  onRevertToPrevious?.();
                  setIsOpen(false);
                }}
                className="px-2.5 py-1.5 rounded-[6px] text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
              >
                السياسة السابقة
              </button>
            )}
            {hasAnyChanges && (
              <button
                type="button"
                onClick={handleRevertDraft}
                className="px-2.5 py-1.5 rounded-[6px] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer whitespace-nowrap"
              >
                تراجع
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3.5 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
            >
              إغلاق
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!hasAnyChanges}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] text-xs font-bold bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>تطبيق الإعدادات</span>
            </button>
          </div>
        </div>
      </Drawer>
    </>
  );
};
