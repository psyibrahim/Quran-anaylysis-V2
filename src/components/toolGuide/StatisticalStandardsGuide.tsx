/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Statistical Standards Laboratory Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  SlidersHorizontal,
  Layers,
  Hash,
  Sparkles,
  Info,
  BookOpen,
  ArrowRightLeft,
  CheckCircle2,
  FileCode,
  HelpCircle as QuestionIcon,
  Scale,
  Compass,
  AlertTriangle,
  Copy,
  Check
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type StandardsGuideSection = 'overview' | 'controls' | 'methodology' | 'examples' | 'glossary' | 'caveats';

export const StatisticalStandardsGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<StandardsGuideSection>('overview');
  const [copiedHash, setCopiedHash] = useState(false);

  const handleCopyHash = () => {
    if (activeProfile?.hash) {
      navigator.clipboard.writeText(activeProfile.hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'الرؤية والأسئلة البحثية', icon: QuestionIcon },
          { id: 'controls', label: 'دليل التبويبات والتحكم', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية وسلسلة الإسناد', icon: Scale },
          { id: 'examples', label: 'أمثلة تطبيقية واقعية', icon: Sparkles },
          { id: 'glossary', label: 'قاموس المصطلحات والمفاهيم', icon: BookOpen },
          { id: 'caveats', label: 'القيود والمحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as StandardsGuideSection)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                isActive 
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-xs' 
                  : !isDark 
                    ? 'text-[#53605E] hover:bg-[#E4DFD0] hover:text-[#0F1419]' 
                    : 'text-[#A8BCB9] hover:bg-[#182321] hover:text-[#F4F0E7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: Overview */}
      {activeSection === 'overview' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          <div className={`p-4 sm:p-5 rounded-xl border flex items-start gap-3.5 ${
            isDark ? 'bg-[#162E2D] border-[#235251] text-[#F4F0E7]' : 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]'
          }`}>
            <div className="p-2.5 rounded-xl bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                فلسفة المختبر: النص القرآني العثماني ثابت، والنمذجة الإحصائية محددة ومعلنة
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يُمثّل مختبر المعايير الإحصائية (Statistical Standards Lab) القلب الإحصائي الحاكم لكافة شاشات ومصفوفات التحليل في المشروع. المبدأ المعرفي الأساسي هنا هو: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">النص العثماني القرآني الشريف ثابت مقدّس لا يُمَس أبداً ولا يُعدّل محرف منه</strong>، ولكن عند تحويل هذا النص إلى أرقام وإحصاءات، تتخذ كل مدرسة لغوية قرارات محددة (مثل: هل تُعد الهمزة حرفاً مستقلاً؟ هل تُعد الألف الخنجرية؟). هذا المختبر يرفع الحرج العلمي بإتاحة التحكم الكامل في هذه القواعد مع إعلان بصمة المعيار وتتبع سلسلة الإسناد حتمياً.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <QuestionIcon className="w-4 h-4 text-[#B8935F]" />
              <span>الأسئلة البحثية الجوهرية التي يجيب عنها المختبر:</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  title: 'معضلة الهمزة: هل هي حرف 29 مستقل أم فرع من الألف؟',
                  desc: 'كيف تتغير نتائج عد حروف القرآن عند فصل الهمزة الصريحة على السطر (ء) كفئة هجائية مستقلة مقارنة بإدماجها في عائلة الألف كما في المعايير الكوفية القديمة؟'
                },
                {
                  title: 'أثر الألفات الخنجرية على كثافة الحروف وتردداتها',
                  desc: 'هل تُعد الألفات الخنجرية (المتروكة رسماً والمثبتة ضبطاً مثل: مَٰلِكِ، ٱلرَّحْمَٰنِ) ضمن الحروف الإحصائية، وما هو حجم الفارق العددي الدقيق عند استبعادها أو احتسابها؟'
                },
                {
                  title: 'سلوك التاء المربوطة وصلاً ووقفاً',
                  desc: 'ما الفارق في قياس البصمة اللغوية بين إسناد التاء المربوطة (ة) للتاء وصلاً [الكانوني] أو للهاء وقفاً [الصوتي]، أو إفرادها كفئة هجائية خاصة؟'
                },
                {
                  title: 'إسناد الألف المقصورة (ى)',
                  desc: 'كيف يؤثر عد الألف المقصورة ياءً وفقاً للرسم العثماني غير المنقوط مقابل عدها ألفاً وفقاً للنطق الصوتي على مصفوفات التشابه الدلالي والمسافات الجيبية؟'
                },
                {
                  title: 'الفصل الذكي بين صلة الضمير وحروف الكلمات الأصلية',
                  desc: 'كيف نفرق برمجياً بدقة بين صلة الضمير الطرفية الزائدة (عَلَيْهِۦ) وبين واو وياء الرسم الأصلية داخل الكلمات مثل (دَاوُۥدَ) دون تشويه المتن؟'
                },
                {
                  title: 'التجزئة المعجمية (Whitespace vs Clitics)',
                  desc: 'ما أثر عد الكلمة بكل ما اتصل بها من حروف عطف وجر (المعيار الكانوني) مقارنة بفصل الحروف الوظيفية اللصيقة (كالواو والباء واللام) كوحدات مستقلة؟'
                }
              ].map((q, idx) => (
                <div 
                  key={idx}
                  className={`p-3.5 rounded-xl border ${
                    isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                  }`}
                >
                  <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] mb-1">
                    {idx + 1}. {q.title}
                  </h5>
                  <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                    {q.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
            isDark ? 'bg-[#182321] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'
          }`}>
            <div>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-[#B8935F]" />
                <span>البصمة التشفيرية الحتمية للمعيار النشط (Deterministic Hash):</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
                المعرف الفريد الحالي: <code className="font-mono text-[#1A5C5C] dark:text-[#C5A16A] font-bold">{activeProfile?.hash || 'std_baseline_28'}</code> {isBaselineActive ? '(المعيار الكانوني المعتمد)' : '(معيار بحثي مخصص)'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyHash}
              className="px-3 py-1.5 rounded-lg border border-[#235251] bg-[#122B2A] text-xs font-mono text-[#C5A16A] hover:bg-[#1A3837] transition-colors flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedHash ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedHash ? 'تم النسخ' : 'نسخ الهاش'}</span>
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: Controls Guide */}
      {activeSection === 'controls' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            دليل التبويبات التشغيلية داخل مختبر المعايير:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. تبويب «المعايير الجاهزة» (Presets)',
                desc: 'يتيح الاختيار الفوري بين 5 نماذج قياسية معدة سلفاً: (1) المعيار الكانوني 28 حرفاً [325,754 حرفاً لكوفي حفص]، (2) معيار الهمزة المستقلة 29 حرفاً، (3) معيار الهمزة بحسب المقعد العثماني، (4) معيار توحيد عائلة الألف، (5) معيار التفكيك الصوتي المتقدم.'
              },
              {
                title: '2. تبويب «جدول الهمزات والألفات» (Hamza & Alif Mapping)',
                desc: 'جدول تحكم تفصيلي يضم 10 محارف يونيكودية قرآنية (ء، أ، إ، آ، ٱ، ؤ، ئ، ا، ٲ، ٳ). يمكنك ضبط كل محرف: كوحدة مفردة، أو تفكيك 1-to-N (كفك المدة لألفين)، أو استبعاد 1-to-0.'
              },
              {
                title: '3. تبويب «الحروف والعلامات والصلة» (Subletters & Contextual)',
                desc: 'ضبط التاء المربوطة (تاء وصلاً أم هاء وقفاً)، الألف المقصورة (ياء رسماً أم ألف صوتاً)، الألف الخنجرية (استبعاد أم عد كامل)، وعلامات الصلة الصغيرة (الفصل الذكي بين صلة الضمير الطرفية مثل عَلَيْهِۦ وبين واو دَاوُۥدَ الأصلية).'
              },
              {
                title: '4. تبويب «الفئات الإحصائية» (Categories Registry)',
                desc: 'إدارة أوعية الفرز الإحصائي (28 فئة هجائية كانونية أو فئات مخصصة). يتيح إضافة فئات صوتية أو دلالية جديدة لتصنيف المحارف إليها.'
              },
              {
                title: '5. تبويب «قواعد الكلمات والمعجم» (Tokenization Rules)',
                desc: 'التبديل بين التجزئة بالفراغ الأبيض فقط (Whitespace Separation) أو فصل الحروف الوظيفية اللصيقة (Clitic Tokenization كالواو والباء واللام).'
              },
              {
                title: '6. تبويب «المعاينة الفورية» وسلسلة الإسناد',
                desc: 'محلل نصوص حي يفكك أي كلمة قرآنية مدخلة إلى جدول تفصيلي يوضح كل محرف وموقعه في النص الأصلي والفئة الإحصائية التي أُسند إليها.'
              },
              {
                title: '7. تبويب «استيراد وتصدير JSON»',
                desc: 'تصدير كامل إعدادات المعيار كملف JSON لتوثيق الأوراق البحثية، أو استيراد معايير باحثين آخرين لإعادة تكرار النتائج بدقة متناهية.'
              }
            ].map((tab, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${
                  isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                }`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {tab.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {tab.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية الحسابية وسلسلة الإسناد (Provenance Trace):
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-2 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>مبدأ انعدام الوحدات الوهمية (Zero Phantom Units Principle):</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              كل وحدة إحصائية ناتجة ترتبط وجوباً برقم محرف صريح في النص القرآني الأصلي (Source Character Index). يستحيل برمجياً في هذا المحرك أن تتولد وحدة إحصائية في المصفوفات دون وجود محرف أصلي أنتجها، كما يُحفظ أصل المحرف بدقة مهما تعددت خطوات التفكيك أو التعيين.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                title: 'إجمالي الوحدات (Total Units)',
                desc: 'العدد الفعلي للحروف أو الوحدات التي استخلصها المحرك بعد تطبيق كافة قواعد المعيار المختار على النص.'
              },
              {
                title: 'المقابل الكانوني (Baseline Reference)',
                desc: 'عدد الوحدات لذات النص وفقاً للمعيار الكانوني المعتمد (28 حرفاً)، ويمثل الخط المرجعي المعياري الثابت للمقارنة.'
              },
              {
                title: 'الفارق عن الكانوني (Delta vs Baseline)',
                desc: 'إذا كانت القيمة 0 بالأخضر فالمعيار يطابق التاريخي تماماً، وإذا كانت (+ أو -) فهي تكشف بدقة عدد الوحدات المضافة أو المحذوفة بسبب قرارات النمذجة.'
              },
              {
                title: 'الرموز المستبعدة (Excluded Graphemes)',
                desc: 'حصر الحركات، علامات الوقف، وعلامات الضبط المصحفي المستبعدة من العد مع بيان السبب المنهجي لكل محرف.'
              }
            ].map((m, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${
                  isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                }`}
              >
                <h5 className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] mb-1">
                  {m.title}
                </h5>
                <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {m.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: Examples */}
      {activeSection === 'examples' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أمثلة تطبيقية واقعية مأخوذة من الكود الفعلي للمختبر:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. «مَٰلِكِ» — أثر الألف الخنجرية (الفاتحة: 4)',
                canonical: '3 وحدات: [م، ل، ك]. الألف الخنجرية (ٰ U+0670) مستبعدة تماماً (0 وحدات) لأنها ملحقة بالإضافة بالضبط المتأخر.',
                custom: '4 وحدات: [م، ا، ل، ك]. تُعد الألف الخنجرية وحدة ألف كاملة فيرتفع إجمالي حروف السورة بمقدار الخنجريات المثبتة.'
              },
              {
                title: '2. «قُرْءَانٌ» — فئة الهمزة المستقلة (الواقعة: 77)',
                canonical: '4 وحدات تؤول إلى: [ق، ر، ا، ن]. الهمزة الصريحة على السطر (ء) تُسند إلى فئة الألف طبقاً للتقاليد الكوفية.',
                custom: '4 وحدات تؤول إلى: [ق، ر، ء، ن]. الهمزة تُسند إلى فئة الهمزة المستقلة (29 حرفاً) فيقل تكرار الألف وتظهر فئة جديدة.'
              },
              {
                title: '3. «يَؤُودُهُ» — الهمزة بحسب المقعد (البقرة: 255)',
                canonical: '5 وحدات: [ي، ا، و، د، ه]. تُسند الواو المهموزة (ؤ) لفئة الألف كجزء من عائلة الهمزات الموحدة.',
                custom: '5 وحدات: [ي، و، و، د، ه]. تُسند الواو المهموزة إلى فئة الواو لأن كرسي الرسم العثماني هو واو صريحة.'
              },
              {
                title: '4. «دَاوُۥدَ» مقابل «عَلَيْهِۦ» — قاعدة الفصل السياقي للصلة',
                canonical: 'في «عَلَيْهِۦ»: الياء الصغيرة طرفية تابعة لضمير، فيستبعدها المحرك تلقائياً.',
                custom: 'في «دَاوُۥدَ»: الواو الصغيرة داخلية وليست لضمير، فيتعرف عليها المحرك كحرف رسمي أصلي ويحفظها كوحدة واو.'
              }
            ].map((ex, idx) => (
              <div 
                key={idx}
                className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <span className="text-sm font-bold font-sans-arabic text-[#1A5C5C] dark:text-[#C5A16A] block mb-2">
                  {ex.title}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#53605E] dark:text-[#A8BCB9]">
                  <div className="p-2.5 rounded-lg border border-[#DED8C9]/60 dark:border-[#235251]/60">
                    <strong className="text-[#0F1419] dark:text-[#F4F0E7]">بالمعيار الكانوني المعتمد:</strong>
                    <p className="mt-0.5">{ex.canonical}</p>
                  </div>
                  <div className="p-2.5 rounded-lg border border-[#DED8C9]/60 dark:border-[#235251]/60">
                    <strong className="text-[#0F1419] dark:text-[#F4F0E7]">بالمعيار البحثي المخصص:</strong>
                    <p className="mt-0.5">{ex.custom}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 5: Glossary */}
      {activeSection === 'glossary' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            قاموس المفاهيم والمصطلحات الإحصائية:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              {
                term: 'المعيار الكانوني (Canonical Standard)',
                desc: 'المعيار المرجعي الأساسي المعتمد في دراسات بصمة السور (28 حرفاً، إجمالي 325,754 حرفاً لمصحف حفص الكوفي). يضمن التوافق التام مع الأبحاث القرآنية الإحصائية السابقة.'
              },
              {
                term: 'الوحدة الإحصائية (Statistical Unit)',
                desc: 'الوحدة الرياضية المجردة المستخلصة من النص والقابلة للعد والفرز والتمثيل في المصفوفات، وترتبط دائماً بحرف أصلي في النص.'
              },
              {
                term: 'الفئة الإحصائية (Statistical Category)',
                desc: 'الوعاء الهجائي أو الدلالي المجرد (مثل فئة الألف، فئة الباء، فئة الهمزة المستقلة) الذي تؤول إليه الوحدات بعد تطبيق قواعد التعيين.'
              },
              {
                term: 'سلسلة الإسناد (Unit Provenance)',
                desc: 'سجل التتبع القطعي الذي يربط كل وحدة إحصائية ناتجة بموقعها الحقيقي (Character Index) ورسمها الأصلي في النص القرآني.'
              },
              {
                term: 'تفكيك الرمز (1-to-N Mapping)',
                desc: 'إجراء يحوّل محرفاً مركباً واحداً (مثل المدة آ) إلى وحدتين إحصائيتين مستقلتين (ا + ا) بحسب المنهجية الصوتية أو الصرفية.'
              },
              {
                term: 'الاستبعاد المنهجي (1-to-0 Exclusion)',
                desc: 'إسقاط محرف معين من عملية العد الإحصائي (مثل الحركات أو علامات الوقف أو الألف الخنجرية) دون مساس بوجوده في الرسم الأصلي.'
              },
              {
                term: 'بصمة التكوين الرقمية (Deterministic Hash)',
                desc: 'شفرة تشفيرية فريدة حتمية مشتقة بخوارزمية FNV-1a من كامل مصفوفة القواعد، تضمن تطابق المعايير بين الباحثين بدقة متناهية.'
              },
              {
                term: 'صلة الضمير السياقية (Contextual Sila)',
                desc: 'علامات الإشباع المصحفي الزائدة (ۥ، ۦ) الدالة على مد هاء الكناية، والتي تفرّق الخوارزميات السياقية بينها وبين الحروف الهجائية الأصلية.'
              }
            ].map((item, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${
                  isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                }`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {item.term}
                </h5>
                <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 6: Caveats */}
      {activeSection === 'caveats' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#231A14] border-[#4A321E] text-[#E8C29D]' : 'bg-[#FFF8F0] border-[#F0D5BE] text-[#8C4A15]'}`}>
            <h5 className="font-bold text-xs mb-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>المحاذير المنهجية والحدود الإبستمولوجية:</span>
            </h5>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>• <strong>اختلاف العد ليس خطأً في النص:</strong> أي تغير في عدد حروف أو كلمات القرآن الكريم بين معيار وآخر ناتج عن تعريف الوحدة الإحصائية، وليس عن نقص أو زيادة في النص العثماني الشريف.</li>
              <li>• <strong>وجوب الإفصاح عن البصمة في الأوراق العلمية:</strong> عند نشر أي دراسة إحصائية، يجب على الباحث ذكر بصمة المعيار (Deterministic Hash) لتمكين مراجعي البحث من مطابقة النتائج.</li>
              <li>• <strong>عدم خلط الروايات:</strong> تطبيق معايير مصحف حفص على متن مصحف ورش دون مراعاة فروق الرسم يؤدي إلى نتائج مضللة؛ لذا يفصل المشروع بين المتنين تماماً.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
