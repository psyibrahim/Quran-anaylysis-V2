import React, { useMemo, useState, useEffect } from 'react';
import { SlidersHorizontal, AlertTriangle, RotateCcw, Check, X, ShieldCheck } from 'lucide-react';
import { Modal } from '../../../components/overlay/Modal';
import {
  AlefNormalizationPolicy,
  CollisionPreviewReport,
  DaggerAlifPolicy,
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
import { previewOrthographicCollisions } from '../repositoryBuilder';

export interface NormalizationOptionsControlProps {
  riwayah: Riwayah;
  graphicRepository: WordFrequencyRepository;
  appliedPolicy: OrthographicPolicyConfig;
  previousPolicy?: OrthographicPolicyConfig | null;
  onApplyPolicy: (nextPolicy: OrthographicPolicyConfig) => void;
  onRevertToPrevious?: () => void;
  buttonLabel?: string;
  compact?: boolean;
}

const ALEF_OPTIONS: ReadonlyArray<{
  value: AlefNormalizationPolicy;
  label: string;
  description: string;
  caution?: string;
}> = [
  {
    value: 'preserve',
    label: 'الحفاظ على صور الهمزة والألفات منفصلة',
    description: 'تبقى (أ، إ، آ، ٱ، ا) صيغاً مستقلة في العد الإملائي كما وردت رسماً.',
  },
  {
    value: 'wasl_only',
    label: 'توحيد ألف الوصل فقط',
    description: 'تُردّ ألف الوصل (ٱ) إلى ألف مجردة (ا) مع إبقاء (أ، إ، آ) منفصلة دون أي تصادم داخلي.',
  },
  {
    value: 'all_alefs',
    label: 'توحيد الألفات والهمزات الشامل (الافتراضي)',
    description: 'تُوحَّد جميع صور الألف (أ، إ، آ، ٱ ← ا) في مفتاح واحد.',
    caution: 'ملاحظة: يدمج كلمات مثل (إنّ / أنّ) و(إيمان / أيمان) و(أكل / اكل) في عدّ واحد.',
  },
];

const HAMZA_SEAT_OPTIONS: ReadonlyArray<{
  value: HamzaSeatPolicy;
  label: string;
  description: string;
  caution?: string;
}> = [
  {
    value: 'preserve',
    label: 'الحفاظ على كراسي الهمزة',
    description: 'تبقى (ؤ، ئ، ٔ، ٕ) متميزة عن الواو والياء لتجنب فقدان الهمزة الأصلية.',
  },
  {
    value: 'unify_to_standalone_hamza',
    label: 'توحيد اختلافات كرسي الهمزة إلى همزة على السطر (ء)',
    description: 'تُردّ كراسي الهمزة (ؤ، ئ، ٔ، ٕ) إلى (ء) مع الحفاظ على وجود الهمزة في بنية الكلمة.',
    caution: 'ينبغي مراجعة المعاينة المسبقة لرصد الكلمات التي تختلف في موضع رسم الهمزة فقط.',
  },
  {
    value: 'merge_to_carrier_unsafe',
    label: 'دمج كراسي الهمزة في حروفها (ؤ←و، ئ←ي) (الافتراضي)',
    description: 'يُزال أثر الهمزة وتُسند إلى الواو والياء وتُحذف الهمزة التركيبية.',
    caution: 'ملاحظة: قد يجمع بين صيغ مختلفة مثل (سُئِلَ / سَيْل) و(يَسْـَٔلُك / يَسْلُك).',
  },
];

const TAA_MARBUTA_OPTIONS: ReadonlyArray<{
  value: TaaMarbutaPolicy;
  label: string;
  description: string;
  caution?: string;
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
    caution: 'تحذير: يدمج أسماء مثل (كَرَّة / كُرْه) و(قِبْلَة / قَبْلِه) و(لَعْنَة / لَعَنَه).',
  },
];

const YAA_OPTIONS: ReadonlyArray<{
  value: YaaNormalizationPolicy;
  label: string;
  description: string;
  caution?: string;
}> = [
  {
    value: 'preserve',
    label: 'الفصل',
    description: 'تبقى الألف المقصورة (ى) والياء (ي) والياء المردودة (ے) مستقلة.',
  },
  {
    value: 'warsh_yeh_barree_only',
    label: 'توحيد الياء الورشية المردودة (ے ← ي) فقط (الافتراضي)',
    description: 'خاص برواية ورش؛ يُبقي الألف المقصورة (ى) منفصلة عن الياء.',
    caution: 'ملاحظة: يدمج في ورش صيغاً مثل (وَلِيّ / وَلِے) و(اَيُّ / اِے)؛ راجع المعاينة عند التعديل.',
  },
  {
    value: 'unify_all',
    label: 'التوحيد الشامل (ى، ے ← ي)',
    description: 'تُوحَّد الألف المقصورة والياء والياء الورشية المردودة في مفتاح واحد.',
    caution: 'تحذير: يدمج في ورش مثل (عَلَى / عَلَيَّ) و(اَلْهُدَى / اَلْهَدْي).',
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
    description: 'تبقى الألف الخنجرية محفوظة للتمييز الدقيق بين مثل (مَٰلِك / مَلِك) و(قَٰلَ / قُلْ).',
  },
  {
    value: 'contextual_alif',
    label: 'تطبيق التحويل السياقي الموثق للألف الخنجرية (الافتراضي)',
    description: 'تحويل الألف الخنجرية إلى ألف صريحة في مواضعها الآمنة (مثل كِتَٰب ← كتاب، ٱلصَّلَوٰة ← ٱلصلاة، علىٰ ← على) دون حذف عشوائي.',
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
    description: 'تبقى جميع الرموز الصغيرة سواء المتطرفة للصلة أو المتوسطة الأصلية (مثل دَاوُۥدَ، ٱلنَّبِيِّۦنَ).',
  },
  {
    value: 'strip_terminal_sila_keep_medial',
    label: 'تجريد واو/ياء الصلة المتطرفة مع حفظ المتوسطة الأصلية (الافتراضي)',
    description: 'يزيل صلة هاء الضمير وميم الجمع في آخر الكلمة فقط (مثل لَهُۥ ← له، عَلَيْهِمُۥ ← عليهم) مع الحفاظ التام على المتوسطة.',
  },
];

export const NormalizationOptionsControl: React.FC<NormalizationOptionsControlProps> = ({
  riwayah,
  graphicRepository,
  appliedPolicy,
  previousPolicy = null,
  onApplyPolicy,
  onRevertToPrevious,
  buttonLabel = 'خيارات التطبيع',
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draftPolicy, setDraftPolicy] = useState<OrthographicPolicyConfig>(appliedPolicy);
  const [visibleCount, setVisibleCount] = useState(20);

  useEffect(() => {
    if (isOpen) {
      setDraftPolicy(appliedPolicy);
      setVisibleCount(20);
    }
  }, [isOpen, appliedPolicy]);

  const hasChanges = !isSamePolicy(draftPolicy, appliedPolicy);
  const isAlreadyDefault = isSamePolicy(draftPolicy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const isAlreadyConservative = isSamePolicy(draftPolicy, DEFAULT_CONSERVATIVE_POLICY);

  const collisionPreview: CollisionPreviewReport | null = useMemo(() => {
    if (!isOpen || !hasChanges) return null;
    return previewOrthographicCollisions(graphicRepository, appliedPolicy, draftPolicy);
  }, [isOpen, hasChanges, graphicRepository, appliedPolicy, draftPolicy]);

  const handleApply = () => {
    if (!hasChanges) {
      setIsOpen(false);
      return;
    }
    onApplyPolicy({ ...draftPolicy });
    setIsOpen(false);
  };

  const handleRevertDraft = () => {
    setDraftPolicy(appliedPolicy);
  };

  const handleResetToDefault = () => {
    setDraftPolicy({ ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY });
  };

  const handleSelectConservative = () => {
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
        className={`inline-flex items-center gap-2 rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#122B2A] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] dark:hover:border-[#B8935F] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs font-medium' : 'px-4 py-2 text-sm font-semibold'
        }`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <SlidersHorizontal className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
        <span>{buttonLabel}</span>
      </button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        maxWidth="4xl"
        ariaLabel="إعدادات التطبيع الإملائي ومعاينة التصادمات"
        className="bg-[#FAF8F2] dark:bg-[#101817] border-[#DED8C9] dark:border-[#235251] text-[#0F1419] dark:text-[#F4F0E7]"
      >
        {/* رأس اللوحة */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0]/70 dark:bg-[#142825]">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              خيارات التطبيع للمستوى الإملائي
            </h2>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              تُطبّق على المستوى الإملائي لرواية {riwayah === 'hafs' ? 'حفص عن عاصم' : 'ورش عن نافع'} فقط، دون المساس بالنص القرآني الأصلي أو المستوى الرسومي الثابت.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/60 dark:hover:bg-[#1F2E2D] cursor-pointer shrink-0"
            aria-label="إغلاق إعدادات التطبيع"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* جسم الخيارات والمعاينة */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* المحور 1: الهمزات والألفات */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              ١. الهمزات والألفات
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                  سياسة الألفات وألف الوصل
                </div>
                {ALEF_OPTIONS.map(opt => {
                  const selected = draftPolicy.alefPolicy === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`block p-3 rounded-[6px] border cursor-pointer transition-colors ${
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
                          {opt.caution && (
                            <div className="text-[11px] text-[#B45309] dark:text-[#F59E0B] mt-1 font-medium">
                              {opt.caution}
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                  سياسة كراسي الهمزة
                </div>
                {HAMZA_SEAT_OPTIONS.map(opt => {
                  const selected = draftPolicy.hamzaSeatPolicy === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`block p-3 rounded-[6px] border cursor-pointer transition-colors ${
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
                          {opt.caution && (
                            <div className="text-[11px] text-[#B45309] dark:text-[#F59E0B] mt-1 font-medium">
                              {opt.caution}
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          <hr className="border-[#DED8C9] dark:border-[#23302D]" />

          {/* المحور 2 والمحور 3: التاء المربوطة والهاء + الياء والألف المقصورة */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                ٢. التاء المربوطة والهاء
              </h3>
              {TAA_MARBUTA_OPTIONS.map(opt => {
                const selected = draftPolicy.taaMarbutaPolicy === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`block p-3 rounded-[6px] border cursor-pointer transition-colors ${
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
                        {opt.caution && (
                          <div className="text-[11px] text-[#B45309] dark:text-[#F59E0B] mt-1 font-medium">
                            {opt.caution}
                          </div>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}
            </section>

            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                ٣. الياء والألف المقصورة
              </h3>
              {YAA_OPTIONS.map(opt => {
                const selected = draftPolicy.yaaPolicy === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`block p-3 rounded-[6px] border cursor-pointer transition-colors ${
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
                        {opt.caution && (
                          <div className="text-[11px] text-[#B45309] dark:text-[#F59E0B] mt-1 font-medium">
                            {opt.caution}
                          </div>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}
            </section>
          </div>

          <hr className="border-[#DED8C9] dark:border-[#23302D]" />

          {/* المحور 4: الألف الخنجرية والواو والياء الصغيرتان */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
              ٤. الألف الخنجرية والواو والياء الصغيرتان
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                  الألف الخنجرية (ٰ)
                </div>
                {DAGGER_ALIF_OPTIONS.map(opt => {
                  const selected = draftPolicy.daggerAlifPolicy === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`block p-3 rounded-[6px] border cursor-pointer transition-colors ${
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
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                  الواو والياء الصغيرتان (ۥ، ۦ)
                </div>
                {SMALL_LETTERS_OPTIONS.map(opt => {
                  const selected = draftPolicy.smallLettersPolicy === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`block p-3 rounded-[6px] border cursor-pointer transition-colors ${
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

          {/* معاينة التصادمات المسبقة قبل التطبيق */}
          {hasChanges && collisionPreview && (
            <section
              className="rounded-[8px] border border-[#B45309]/40 dark:border-[#F59E0B]/40 bg-[#FBF7EF] dark:bg-[#262118] p-4 space-y-3"
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {collisionPreview.hasPotentialCollisions ? (
                    <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-[#F59E0B] shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-[#22C55E] shrink-0" />
                  )}
                  <span>
                    {collisionPreview.hasPotentialCollisions
                      ? 'معاينة التصادمات قبل تطبيق السياسة الجديدة'
                      : 'معاينة التغيير: لا توجد صيغ متميزة ستندمج مع بعضها'}
                  </span>
                </div>
                {collisionPreview.hasPotentialCollisions && (
                  <div className="text-xs text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                    {collisionPreview.totalAffectedGroups.toLocaleString('en-US')} مجموعة دمج ·{' '}
                    {collisionPreview.totalMergedGraphicTypes.toLocaleString('en-US')} صيغة أصلية ·{' '}
                    {collisionPreview.totalAffectedOccurrences.toLocaleString('en-US')} موضع متأثر
                  </div>
                )}
              </div>

              {collisionPreview.hasPotentialCollisions && (
                <>
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    لن تُطبق السياسة تلقائياً قبل مراجعة حالات الدمج الفعلية التالية المستخرجة من كامل النص:
                  </p>
                  <div className="overflow-x-auto border border-[#DED8C9] dark:border-[#33433F] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                    <table className="w-full min-w-[540px] text-right border-collapse text-xs">
                      <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">المفتاح بعد الدمج</th>
                          <th className="py-2 px-3 font-semibold">الصيغ الأصلية وتكرارها</th>
                          <th className="py-2 px-3 font-semibold">مجموع التكرار</th>
                          <th className="py-2 px-3 font-semibold">مواضع من المصحف</th>
                          <th className="py-2 px-3 font-semibold">سبب الدمج</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                        {visibleGroups.map(group => (
                          <tr
                            key={group.normalizedKey}
                            className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60 align-top"
                          >
                            <td className="py-2 px-3 font-quran text-base font-normal text-[#1A5C5C] dark:text-[#C5A16A] whitespace-nowrap">
                              {group.normalizedKey}
                            </td>
                            <td className="py-2 px-3 space-y-1">
                              {group.variants.map(v => (
                                <div key={v.graphicKey} className="flex items-center gap-2">
                                  <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                    {v.graphicKey}
                                  </span>
                                  <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                    ({v.count.toLocaleString('en-US')})
                                  </span>
                                </div>
                              ))}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
                              {group.mergedCount.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-[#53605E] dark:text-[#B7C1BC] space-y-1">
                              {group.variants.map(v => (
                                <div key={v.graphicKey} className="max-w-[220px] break-words">
                                  <span className="font-quran">{v.graphicKey}: </span>
                                  <span className="font-mono tabular-nums">
                                    {v.sampleLocations
                                      .slice(0, 3)
                                      .map(l => `${l.surah}:${l.ayah}`)
                                      .join('، ')}
                                  </span>
                                </div>
                              ))}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                              {group.reasons.join(' · ') || 'دمج إملائي'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {collisionPreview.groups.length > visibleGroups.length && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                        يعرض {visibleGroups.length.toLocaleString('en-US')} من{' '}
                        {collisionPreview.groups.length.toLocaleString('en-US')} مجموعة
                      </span>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setVisibleCount(c => c + 20)}
                          className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                        >
                          عرض 20 مجموعة إضافية
                        </button>
                        {collisionPreview.groups.length <= 200 && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount(collisionPreview.groups.length)}
                            className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer"
                          >
                            عرض الكل
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>

        {/* شريط الإجراءات السفلي */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 border-t border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0]/70 dark:bg-[#142825]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetToDefault}
              disabled={isAlreadyDefault}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الوضع الافتراضي</span>
            </button>

            <button
              type="button"
              onClick={handleSelectConservative}
              disabled={isAlreadyConservative}
              className="px-3 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              الوضع المحافظ (بلا تصادم)
            </button>

            {canRevertToPrevious && (
              <button
                type="button"
                onClick={() => {
                  onRevertToPrevious?.();
                  setIsOpen(false);
                }}
                className="px-3 py-1.5 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF]/60 dark:hover:bg-[#183130] cursor-pointer whitespace-nowrap shrink-0"
              >
                العودة إلى السياسة السابقة
              </button>
            )}

            {hasChanges && (
              <button
                type="button"
                onClick={handleRevertDraft}
                className="px-3 py-1.5 rounded-[6px] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                تراجع عن التعديل
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3.5 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap shrink-0"
            >
              إغلاق
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!hasChanges}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[6px] text-xs font-bold bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {collisionPreview?.hasPotentialCollisions
                  ? 'اعتماد السياسة مع التصادمات'
                  : 'تطبيق السياسة'}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
