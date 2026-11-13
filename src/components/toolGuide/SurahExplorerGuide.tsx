/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Surah Explorer Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Compass,
  Scale,
  Sparkles,
  AlertTriangle,
  ArrowUpDown,
  Hash,
  Layers,
  Percent,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type ExplorerGuideSection = 'overview' | 'anatomy' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const SurahExplorerGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<ExplorerGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف البحثي', icon: LayoutGrid },
          { id: 'anatomy', label: 'تشريح بطاقة السورة (5 مناطق)', icon: Layers },
          { id: 'controls', label: 'أدوات الفرز والتصفية', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المعادلات ومؤشر TTR', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وأسئلة بحثية', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as ExplorerGuideSection)}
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
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو «فهرس السور وبطاقات البصمة» (Surah Explorer)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأطلس المرجعي التفاعلي لسور القرآن الكريم الـ 114. يمثل كل سورة كبطاقة بصمة إحصائية معيارية متكاملة مصممة وفق «عقد المناطق الخمس» (5-Zone Data Contract)، تتيح للباحث التصفح والفرز المتقدم وفق معايير الحجم، زمن النزول، التنوع المعجمي، الحروف الغائبة، وعناقيد الصحابة، مع إمكانية فتح أي سورة فورياً في قارئ المصحف أو مقارن السور.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#B8935F]" />
                <span>البيانات والمقاييس المستخلصة لكل سورة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                رقم السورة التوقيفي، ترتيب النزول النبوي (Revelation Order)، مكان النزول (مكية/مدنية)، إجمالي الآيات والكلمات والحروف، معدل تنوع المفردات (TTR)، قائمة الحروف الـ 28 المفقودة أو الغائبة من السورة، وتصنيف عنقود الصحابة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية البحثية الأساسية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                المقارنة السريعة بين الخصائص البنيوية للسور: عزل السور الجامعة لكافة حروف المعجم، رصد السور ذات الغياب الحرفي العالي، واكتشاف السور ذات التنوع المعجمي الفائق.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Card Anatomy */}
      {activeSection === 'anatomy' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تشريح بطاقة السورة — عقد المناطق الخمس (5-Zone Contract):
          </h4>

          <div className="space-y-3">
            {[
              {
                zone: 'المنطقة الأولى: الترويسة وهوية السورة (Header Zone)',
                desc: 'تتضمن اسم السورة بالخط القرآني، رقمها التوقيفي، شارة النزول (مكية بـ 86 سورة أو مدنية بـ 28 سورة)، ترتيب النزول التاريخي، وشارة عنقود الصحابة.'
              },
              {
                zone: 'المنطقة الثانية: المقاييس الحجمية الأساسية (Metrics Zone)',
                desc: 'ثلاثة أعمدة متناظرة الأبعاد: (1) عدد الآيات، (2) عدد الكلمات، (3) عدد الحروف. متوافقة مع الرواية والمعيار الإحصائي النشط.'
              },
              {
                zone: 'المنطقة الثالثة: مؤشر التنوع اللساني (TTR Diversity Zone)',
                desc: 'مؤشر نسبي مئوي يقيس تنوع المفردات (Type-Token Ratio) مرتب رأسياً بصيغة tabular-nums لضمان الوضوح الإحصائي وتفادي تشويه النسب.'
              },
              {
                zone: 'المنطقة الرابعة: شريط الحروف الغائبة (Absent Letters Zone)',
                desc: 'يعرض الحروف الهجائية التي لم يقع لها أي ذكر في كامل السورة. إذا كانت السورة جامعة لكل الحروف الـ 28 يظهر وسم «جامعة لحروف المعجم» بالأخضر.'
              },
              {
                zone: 'المنطقة الخامسة: أزرار الإجراءات السريعة (Action Buttons Zone)',
                desc: 'أزرار الانتقال الفوري: (1) فتح في قارئ المصحف، (2) إرسال لمقارن السور، (3) فتح بطاقة التحليل المعماري الشامل.'
              }
            ].map((z, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {z.zone}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {z.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: Controls */}
      {activeSection === 'controls' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أدوات التصفية، الفرز، وأنماط العرض:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">خيارات الفرز (Sort Criteria):</strong>
              <ul className="space-y-1 text-[#53605E] dark:text-[#A8BCB9]">
                <li>• الترتيب المصحفي التوقيفي (1..114)</li>
                <li>• عدد الآيات (تنازلي / تصاعدي)</li>
                <li>• عدد الكلمات (تنازلي)</li>
                <li>• التنوع المعجمي TTR (تنازلي)</li>
                <li>• عدد الحروف الغائبة (تنازلي)</li>
                <li>• متوسط طول الآية (تصاعدي / تنازلي)</li>
              </ul>
            </div>

            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">مرشحات التصفية (Filters):</strong>
              <ul className="space-y-1 text-[#53605E] dark:text-[#A8BCB9]">
                <li>• زمن النزول: الكل / مكي / مدني</li>
                <li>• طول السورة: قصار / متوسط / طوال</li>
                <li>• الخصائص الحرفية: جامعة للحروف / حروف غائبة كثيرة</li>
                <li>• عناقيد الصحابة: السبع الطوال، المئين، المثاني، المفصل</li>
                <li>• نمط العرض: شبكة بطاقات (Grid) أو جدول مدمج (Table)</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية والمعادلات: حساب التنوع المعجمي TTR والحروف الغائبة:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معدل تنوع المفردات (Type-Token Ratio - TTR):</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2">
              <p>TTR = (V ÷ N) × 100%</p>
              <p>حيث V = عدد الكلمات الفريدة غير المكررة (Unique Word Types)</p>
              <p>وحيث N = إجمالي الكلمات الصريحة في السورة (Total Word Tokens)</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              تصل نسبة التنوع في قصار السور إلى أكثر من 90% بسبب قلة التكرار اللفظي، بينما تنخفض في السور الطويلة لتصل إلى حدود 30-40% بسبب تكرار الكلمات الوظيفية وأسماء الإشارة والضمائر.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وأسئلة بحثية عملية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. رصد السور الجامعة لحروف المعجم الـ 28',
                desc: 'تصفية الفهرس بخيار «جامعة للحروف» يظهر السور التي تحوي كل حرف من الأبجدية العربية، مثل البقرة وآل عمران والنساء والمائدة والأنعام، بينما تنعدم الحروف في السور القصار كالإخلاص (تغيب عنها 13 حرفاً) والكوثر (تغيب عنها 18 حرفاً).'
              },
              {
                title: '2. مقارنة السور وفق ترتيب النزول التاريخي',
                desc: 'مقارنة سورة العلق (أول ما نزل - رقم 96 مصحفياً) مع سورة النصر (من أواخر ما نزل - رقم 110 مصحفياً) وفحص التنوع المعجمي.'
              },
              {
                title: '3. فحص عناقيد الصحابة (أقسام المصحف التراثية)',
                desc: 'تصفية الفهرس لعرض «السبع الطوال» ومقارنة متوسط أحجامها المعجمية مع قسم «المفصل» (من الحجرات إلى الناس).'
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

      {/* SECTION 6: Caveats */}
      {activeSection === 'caveats' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#231A14] border-[#4A321E] text-[#E8C29D]' : 'bg-[#FFF8F0] border-[#F0D5BE] text-[#8C4A15]'}`}>
            <h5 className="font-bold text-xs mb-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>المحاذير المنهجية:</span>
            </h5>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>• <strong>مقياس TTR يتأثر بحجم النص (Sample Size Dependency):</strong> انخفاض TTR في السور الطويلة كالبقرة لا يعني فقرها المعجمي بل هو قانون إحصائي طبيعي ناتج عن تكرار الكلمات الوظيفية مع زيادة الحجم. لفحص الثراء الحقيقي يُفضل استخدام مؤشر هيردان C في «مختبر زيف».</li>
              <li>• <strong>غياب الحرف ليس نقصاً:</strong> غياب 18 حرفاً في سورة الكوثر هو سمة بلاغية دقيقة لإيجاز السورة وإيقاعها المركز.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
