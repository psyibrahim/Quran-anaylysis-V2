/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Macro Dashboard Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  BarChart3,
  Hash,
  Scale,
  Sparkles,
  Layers,
  Compass,
  AlertTriangle,
  SlidersHorizontal,
  TrendingUp,
  Percent,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type DashboardGuideSection = 'overview' | 'metrics' | 'methodology' | 'scenarios' | 'interpretation' | 'caveats';

export const DashboardGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<DashboardGuideSection>('overview');

  return (
    <div className="space-y-6 text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف الشامل', icon: BarChart3 },
          { id: 'metrics', label: 'المؤشرات الكلية والأقسام', icon: Layers },
          { id: 'methodology', label: 'المنهجية والحساب الحتمي', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وأسئلة بحثية', icon: Sparkles },
          { id: 'interpretation', label: 'قراءة الرسوم البيانية', icon: Compass },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as DashboardGuideSection)}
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
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هي «لوحة الإحصاءات العامة» (Macro Dashboard)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                لوحة القيادة المركزية التي تقدم الرؤية الإحصائية الكلية (Macro-level Statistics) للقرآن الكريم كاملاً. تستعرض الأداة الأرقام الكبرى المعتمدة (إجمالي الآيات، الكلمات، الحروف، السور، والمتوسطات الإحصائية)، وتوزيع المقاييس عبر الترتيب المصحفي والنزولي، مع هرم تردد الحروف الهجائية، وتعمل كميزان مرجعي للتحقق من سلامة البيانات في كل لحظة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Hash className="w-4 h-4 text-[#B8935F]" />
                <span>البيانات المعروضة والمرجعيات:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تستند اللوحة إلى بيانات النص القرآني العثماني الكامل: 114 سورة (86 مكية و28 مدنية)، 6,236 آية و77,430 كلمة و325,754 حرفاً لحفص الكوفي{activeMushaf === 'kufi' ? ' (النشط حالياً)' : ''}، مقابل 6,214 آية و77,425 كلمة و325,242 حرفاً لورش المدني{activeMushaf === 'madani' ? ' (النشط حالياً)' : ''} وفق المعيار الكانوني الـ 28.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية التحليلية للباحث:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                إدراك البنية التوزيعية الكلية للمصحف الشريف: كيف تتوزع الكلمات بين الطوال والقصار؟ ما هي الحروف الأكثر والأقل هيمنة في اللسان القرآني؟ وكيف تتغير المتوسطات بين العهدين المكي والمدني؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Metrics */}
      {activeSection === 'metrics' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            شرح البطاقات والمؤشرات والأقسام المعروضة:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                title: '1. بطاقة إجمالي الآيات (Total Ayahs)',
                desc: '6,236 آية (حفص) مقابل 6,214 آية (ورش). الفارق (22 آية) ناتج عن اختلاف مدارس عد الآي (الكوفي مقابل المدني الأخير) وليس عن نقص أو زيادة في النص.'
              },
              {
                title: '2. بطاقة إجمالي الكلمات (Total Words)',
                desc: '77,430 كلمة في حفص الكوفي مقابل 77,425 كلمة في ورش المدني، محسوبة وفق قاعدة الفراغ الأبيض العثماني القياسي مع استبعاد أرقام الآيات وعلامات الوقف.'
              },
              {
                title: '3. بطاقة إجمالي الحروف (Total Characters)',
                desc: '325,754 حرفاً (حفص الكوفي) مقابل 325,242 حرفاً (ورش المدني) في المعيار الكانوني المرجعي ذي 28 حرفاً، وتتغير تلقائياً في اللوحة عند اختيار معايير أخرى في مختبر المعايير (مثل احتساب الألفات الخنجرية أو فصل الهمزات).'
              },
              {
                title: '4. التوزيع المكي والمدني (86 مكية vs 28 مدنية)',
                desc: 'تمثل السور المكية 75.4% من سور القرآن (86 سورة) بـ 4,613 آية في حفص الكوفي و4,593 آية في ورش المدني، بينما تمثل السور المدنية 24.6% (28 سورة) بـ 1,623 آية في حفص الكوفي و1,621 آية في ورش المدني ذات طول متوسط أعلى بكثير.'
              },
              {
                title: '5. هرم الحروف الأكثر تكراراً (Top Letters Pyramid)',
                desc: 'ترتيب الحروف الـ 28 تنازلياً بحسب تكرارها الكلي في القرآن: تتصدر القائمة الألف، اللام، النون، الميم، والواو، وتتذيلها الظاء، الغين، والذال.'
              },
              {
                title: '6. متوسطات السورة (Average Length)',
                desc: 'في حفص الكوفي: متوسط السورة الواحدة = 54.70 آية، و679.21 كلمة، و2,857.49 حرفاً؛ وفي ورش المدني: 54.51 آية، و679.17 كلمة، و2,853.00 حرفاً لكل سورة.'
              }
            ].map((m, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {m.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {m.desc}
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
            المنهجية والمعادلات الحسابية:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>المعادلات الإحصائية للمتوسطات ونسب التكرار:</span>
            </h5>
            <div className="space-y-2 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono leading-relaxed mt-2">
              <p>• نسبة تكرار الحرف: P(L) = (تكرار الحرف L الكلي ÷ إجمالي حروف القرآن) × 100%</p>
              <p>• متوسط طول الآية بالكلمات: Avg_Words_Per_Ayah = إجمالي الكلمات ÷ إجمالي الآيات ≈ 12.42 كلمة/آية (حفص) و12.46 كلمة/آية (ورش)</p>
              <p>• متوسط طول الآية بالحروف: Avg_Chars_Per_Ayah = إجمالي الحروف ÷ إجمالي الآيات ≈ 52.24 حرف/آية (حفص) و52.34 حرف/آية (ورش)</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أسئلة بحثية وسيناريوهات استكشافية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. التباين الهائل في حجم السور',
                desc: 'أطول سورة (البقرة: 286 آية، 6,116 كلمة، 25,887 حرفاً في حفص الكوفي؛ و285 آية، 6,117 كلمة، 25,849 حرفاً في ورش المدني) تحوي وحدها نحو 8% من مجمل حروف القرآن الكريم، بينما سورة الكوثر (3 آيات، 10 كلمات، 42 حرفاً في المصحفين) تمثل أصغر بصمة نصية.'
              },
              {
                title: '2. هيمنة الحروف النورانية وفواتح السور',
                desc: 'الحروف الأربعة الأكثر تكراراً في القرآن كاملاً (الألف، اللام، النون، الميم) تمثل مجتمعة أكثر من 40% من حجم النص القرآني، وهي جميعاً من حروف الفواتح المقطعة.'
              },
              {
                title: '3. أثر تغيير المعيار الإحصائي على الإجمالي الكلي',
                desc: 'عند اختيار «معيار التفكيك الصوتي المتقدم» المحتسب للألفات الخنجرية، يرتفع إجمالي وحدات المصحف الكوفي من 325,754 إلى 335,480 وحدة (+9,726 ألفاً خنجرية مثبتة ضبطاً).'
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
            كيف تقرأ الرسوم البيانية ومخططات التوزيع؟
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">مخطط توالي السور (Surah Length Curve):</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يظهر انحداراً أسيّاً شبه رتيب في أطوال السور من البقرة إلى الناس مع بعض الاستثناءات البارزة (كالشعراء والقصص والصافات)، مما يعكس هندسة المصحف الشريف في الترتيب التوقيفي.
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">مخطط الحروف الهجائية:</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تدرج الأعمدة البيانية يكشف التفاوت الشديد بين الحروف الحلقية والشفوية واللهوية، مما يؤكد الخصائص الصوتية اللسانية للغة القرآن.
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
              <span>المحاذير المنهجية والحدود الإبستمولوجية:</span>
            </h5>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>• <strong>المتوسطات الكلية تخفي التباين الداخلي:</strong> متوسط 12.42 كلمة للآية في حفص (و12.46 في ورش) هو مقياس وصفي كلي؛ ففي سورة الرحمن نجد آيات من كلمة واحدة («مُدْهَآمَّتَانِ»)، بينما في البقرة نجد آية الدين (128 كلمة).</li>
              <li>• <strong>الأرقام الكلية مرتبطة وجوباً بالرواية والمعيار:</strong> لا يجوز إطلاق رقم عام لعدد حروف القرآن دون بيان الرواية (حفص/ورش) والمعيار الإحصائي المطبق.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
