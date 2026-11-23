/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Quran Reader Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  BookOpen,
  Search,
  Sparkles,
  Layers,
  Scale,
  Compass,
  AlertTriangle,
  GitCompare,
  SlidersHorizontal,
  Flame,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type ReaderGuideSection = 'overview' | 'controls' | 'methodology' | 'scenarios' | 'interpretation' | 'caveats';

export const QuranReaderGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const { isBaselineActive } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<ReaderGuideSection>('overview');

  return (
    <div className="space-y-6 text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والغاية البحثية', icon: BookOpen },
          { id: 'controls', label: 'الواجهة وأدوات التحكم', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية والتحليل الموضعي', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وسيناريوهات بحثية', icon: Sparkles },
          { id: 'interpretation', label: 'قراءة النتائج والشواهد', icon: Compass },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as ReaderGuideSection)}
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
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هي أداة «قراءة المصحف والتحليل الموضعي»؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هي البوابة النصية التفاعلية الموثوقة للمشروع، حيث تعرض النص القرآني الشريف كاملاً بالخط العثماني الأصيل لمجمع الملك فهد (KFGQPC Uthmanic Hafs / Warsh). لا تقتصر الأداة على القراءة المجردة، بل تربط كل آية وكلمة وحرف بمحركات الإحصاء والتحليل اللغوي، متيحةً الانتقال الفوري بين النص العثماني والتحليلات الرياضية المرتبطة به.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#B8935F]" />
                <span>البيانات المعتمدة وسلسلة الإسناد النصي:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تعتمد الأداة متنين قرآنيين مستقلين بدقة رقمية كاملة: رواية حفص عن عاصم (مصحف الكوفة - 6,236 آية)، ورواية ورش عن نافع من طريق الأزرق (مصحف المدينة - 6,214 آية). لا يتم تحويل أو دمج الروايتين أبداً بل يُعرض كل متن برسمه وضبطه ومحارفه المستقلة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>المشكلة البحثية التي تعالجها الأداة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                سد الفجوة بين الأرقام الإحصائية المجردة والسياق القرآني الحي. عند اكتشاف شذوذ إحصائي أو كثافة حرفية في أي مختبر، تتيح هذه الأداة للباحث معاينة الآيات فورياً مع فحص تشريح الكلمة (Token Decomposition) وتتبع مواضعها.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Controls */}
      {activeSection === 'controls' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            عناصر التحكم وأنماط العرض والتصفية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. نمط القراءة (Mushaf Mode vs List Mode)',
                desc: 'التبديل بين نمط «الصفحة المتصلة» التي تحاكي رسم المصحف الشريف بتتابع الآيات وفواصلها، أو نمط «القائمة التحليلية» التي تفرد كل آية في بطاقة مخصصة مع شارات عدد الكلمات والحروف وتفاصيل الإعراب والوقف.'
              },
              {
                title: '2. محلل الكلمة المفردة (Word Token Inspector)',
                desc: 'النقر على أي كلمة داخل المصحف يفتح بطاقة التشريح المعجمي الفوري: رسم الكلمة الأصلي، الجذر الثلاثي/الرباعي، السوابق واللواحق، عدد مرات ورودها في السورة وفي القرآن كاملاً، مع إمكانية الانتقال المباشر لأداة «مقارن الكلمات».'
              },
              {
                title: '3. محدد السورة والآية والقفز السريع',
                desc: 'قائمة منسدلة بالسور الـ 114 مع شارات النزول (مكية/مدنية) وعدد الآيات، مع إمكانية كتابة رقم الآية للقفز المباشر السلس مع تمييز ومضي للآية المطلوبة.'
              },
              {
                title: '4. شريط البحث والتظليل الموضعي',
                desc: 'بحث فوري في متن السورة المعروضة مع تظليل الشواهد باللون الذهبي ودعم التطبيع الصوتي (البحث بدون همزات أو تشكيل).'
              },
              {
                title: '5. تبديل المصحف المعتمد (الكوفي / المدني)',
                desc: 'التبديل بين المصحف الكوفي (حفص · 6,236 آية، تُعدّ فيه البسملة آيةً أولى من الفاتحة) والمصحف المدني (ورش · 6,214 آية، لا تُعدّ فيه البسملة آيةً من الفاتحة)، مع التزام كل مصحف ببياناته وعدّه الخاصين.'
              }
            ].map((c, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${
                  isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'
                }`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {c.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {c.desc}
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
            المنهجية البرمجية والتحليل الإحصائي للآيات:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معايير التقطيع المعجمي وحساب الأحجام:</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              تُحسب إحصاءات الآية الحالية وفق المعيار الإحصائي النشط في مختبر المعايير:
              <br />• <strong>حساب الكلمات:</strong> التجزئة بالفراغ الأبيض العثماني القياسي مع استبعاد علامات الترقيم المصحفي.
              <br />• <strong>حساب الحروف:</strong> تفكيك المحارف واستخلاص الوحدات الإحصائية الحتمية مع حفظ الإسناد التام لكل محرف.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#0F1419] dark:text-[#F4F0E7] block mb-1">الرسم العثماني وحفظ التشكيل:</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9]">
                يُحفظ النص القرآني في الذاكرة بضبطه التام (حركات، شدات، تنوين، وسكون)، ويتم التجريد فقط عند تطبيق المعايير الحسابية المحددة.
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#0F1419] dark:text-[#F4F0E7] block mb-1">تكامل الفهارس المطلقة:</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9]">
                ترتبط كل كلمة وآية بفهرسها المطلق وفق المصحف النشط (1..6,236 آية و1..77,430 كلمة في المصحف الكوفي، أو 1..6,214 آية و1..77,425 كلمة في المصحف المدني) لتسهيل التحقق والتصدير.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            سيناريوهات بحثية وتطبيقات عملية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. فحص الآيات الأطول والأقصر ومقارنة البنية',
                desc: 'القفز إلى سورة البقرة آية 282 (آية الدَّيْن - أطول آية في القرآن: 128 كلمة و540 حرفاً) ومقارنتها بآيات سورة المدثر أو الفجر القصيرة لملاحظة النمط الإيقاعي والمعجمي.'
              },
              {
                title: '2. تتبع فروق فرش الحروف بين حفص وورش',
                desc: 'اختيار سورة الفاتحة والتنقل بين المصحفين لمعاينة كلمة «مَٰلِكِ» في حفص مقابل «مَلِكِ» في ورش، أو سورة البقرة 184 «فِدْيَةٌ طَعَامُ مَسَاكِينَ» مقابل «مِسْكِينٍ».'
              },
              {
                title: '3. فحص الحروف المقطعة وفواتح السور',
                desc: 'معاينة الآية الأولى في سورة مريم (كهيعص) والشورى (حم عسق) وملاحظة ترقيم الآيات المستقل في الكوفي مقابل المدني.'
              }
            ].map((s, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {s.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 5: Interpretation */}
      {activeSection === 'interpretation' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            كيف تقرأ النتائج والمعطيات النصية؟
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">شارات أرقام الآيات (Medallions):</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                الأرقام الموضوعة في فواصل الآيات تمثل الترقيم المعتمد للرواية النشطة. التباين بين حفص وورش في بعض الآيات ناتج عن اختلاف مدارس عد الآي (كوفي، مدني أول، مدني أخير).
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">التظليل اللوني للكلمات:</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                الكلمات المظللة تشير إما إلى نتائج مطابقة البحث النشط، أو تماثل الفواصل الصوتية، أو شواهد الفروق في نمط المقارنة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 6: Caveats */}
      {activeSection === 'caveats' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#231A14] border-[#4A321E] text-[#E8C29D]' : 'bg-[#FFF8F0] border-[#F0D5BE] text-[#8C4A15]'}`}>
            <h5 className="font-bold text-xs mb-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>المحاذير المنهجية وحدود التفسير:</span>
            </h5>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>• <strong>عد الآي توقيفي نقلي:</strong> اختلاف عدد الآيات بين المصاحف هو اختلاف في تعيين رؤوس الآي توقيفاً عن الصحابة والتابعين، ولا يعني زيادة أو نقصاناً في أصل النص القرآني المتواتر.</li>
              <li>• <strong>التجرد في التفسير الإحصائي:</strong> استخراج تكرارات الكلمات والجذور يوفر قرائن لغوية وإحصائية، ولا يصح اتخاذه دليلاً منفرداً لإثبات تأويلات دلالية دون الرجوع إلى كتب التفسير واللغة المعتمدة.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
