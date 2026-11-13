/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Letters Comparator Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  BarChart3,
  ArrowUpDown,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  Hash,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type LettersComparatorSection = 'overview' | 'controls' | 'methodology' | 'scenarios' | 'interpretation' | 'caveats';

export const LettersComparatorGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeProfile } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<LettersComparatorSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف', icon: BarChart3 },
          { id: 'controls', label: 'الخيارات وأدوات التحكم', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية والترددات النسبية', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات بحثية ومقارنات', icon: Sparkles },
          { id: 'interpretation', label: 'قراءة الرسوم البيانية', icon: Compass },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as LettersComparatorSection)}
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
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هي أداة «مقارنة تردد الحروف بين السور» (Letters Comparator)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                أداة تفاعلية بصرية تقارن توزيع ترددات الحروف الهجائية الـ 28 بين سورتين أو أكثر عبر مخطط الأعمدة البيانية المزدوج (Dual Bar Chart). تتيح للباحث رصد الفروق الدقيقة في الكثافة الحرفية، والكشف عن الحروف التي تشهد قفزات غير اعتيادية في سورة مقارنة بأخرى، مع إمكانية التبديل بين التكرارات المطلقة (Raw Counts) والنسب المئوية المعيارية (Normalized Percentages).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#B8935F]" />
                <span>التطبيع الحجمي العادل (Normalization):</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                حل معضلة تفاوت الأحجام: مقارنة الحروف بالأرقام الخام بين البقرة (25,613 حرفاً) والكوثر (42 حرفاً) مضللة رياضياً؛ لذلك يقدم المختبر النسبة المئوية للحرف منسوبة لحجم السورة، مما يجعل السور متكافئة إحصائياً.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية البلاغية واللسانية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                دراسة البصمة الصوتية: هل تعتمد سورة يوسف على الألف واللام والراء بشكل يغاير سورة مريم التي تبرز فيها أصوات العين والياء والزاي؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Controls */}
      {activeSection === 'controls' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أدوات التحكم وخيارات الترتيب والعرض:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. اختيار السور المقارنة',
                desc: 'محدد متعدد للسور لاختيار سورتين أو ثلاث مع إمكانية التبديل السريع بين السور المكية والمدنية أو سور العائلة الواحدة.'
              },
              {
                title: '2. نمط العرض: تكرار مطلق vs نسبة مئوية',
                desc: 'التبديل بين التكرارات الحقيقية للحرف (مثلاً 500 ألف في البقرة مقابل 10 في الكوثر) أو النسب المئوية المتوازنة (مثلاً 14.2% مقابل 23.8%).'
              },
              {
                title: '3. أنماط ترتيب الحروف على المحور الأفقي',
                desc: 'دعم 4 أنماط ترتيبية: (1) الترتيب الهجائي المشرقي (أ، ب، ت، ث...)، (2) الترتيب الأبجدي التاريخي (أبجد هوز...)، (3) ترتيب التردد في القرآن كاملاً، (4) فرز تنازلي وفق فارق الكثافة بين السور.'
              }
            ].map((c, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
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
            المنهجية والمعادلات الرياضية:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معادلة الكثافة النسبية للحرف:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>Pct(L, Surah) = (Count(L, Surah) ÷ TotalChars(Surah)) × 100%</p>
              <p>Delta_Pct(L) = Pct(L, Surah_A) - Pct(L, Surah_B)</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات ومقارنات استكشافية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. مقارنة سورة مريم (19) وسورة يوسف (12)',
                desc: 'مقارنة تكرار حرفي العين والزاي يظهر قفزة بارزة في سورة مريم ترتبط بفواصل آياتها الرنانة («رَضِيًّا»، «سَوِيًّا»، «عِتِيًّا»).'
              },
              {
                title: '2. مقارنة سورة ق (50) وسورة ص (38)',
                desc: 'فحص كثافة حرف القاف في سورة ق وحرف الصاد في سورة ص نسبة إلى باقي الحروف.'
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
            كيف تقرأ الرسوم البيانية؟
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            عند المقارنة بالنسب المئوية، العمود الأعلى يمثل كثافة حضور أكبر للحرف بغض النظر عن طول السورة. تباعد العمودين بأكثر من 2% يعد علامة إحصائية دالة على خصوصية صوتية للسورة.
          </p>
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
              <li>• <strong>تأثير العينة الصغيرة في السور القصيرة:</strong> في سورة من 3 آيات كالكوثر، الحرف الواحد يمثل أكثر من 2.3% من حجم السورة، بينما في البقرة الحرف الواحد يمثل 0.0039%؛ لذا يجب أخذ حجم السورة بعين الاعتبار عند مقارنة النسب القصوى.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
