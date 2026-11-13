/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Letters Extremes & Absences Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Scale,
  Compass,
  AlertTriangle,
  SlidersHorizontal,
  Hash,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type LettersExtremesSection = 'overview' | 'anatomy' | 'methodology' | 'scenarios' | 'interpretation' | 'caveats';

export const LettersExtremesGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeProfile } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<LettersExtremesSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والغاية', icon: Sparkles },
          { id: 'anatomy', label: 'الأقسام والهيمنة والغياب', icon: TrendingUp },
          { id: 'methodology', label: 'المنهجية ومعايير الحصر', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وسور استثنائية', icon: Hash },
          { id: 'interpretation', label: 'قراءة المؤشرات المتطرفة', icon: Compass },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as LettersExtremesSection)}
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
                ما هو مختبر «أقصى وأدنى الحروف تكراراً وغياباً» (Letters Extremes)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة المخصصة لدراسة القيم المتطرفة (Statistical Extremes) في الأبجدية القرآنية. يركز المختبر على ظاهرتين جوهريتين: (1) <strong>الحروف المهيمنة (Dominant Letters):</strong> الحروف التي تحقق أعلى تكرار وكثافة في كل سورة، و(2) <strong>الحروف الغائبة (Absent Letters):</strong> الحروف الـ 28 التي لم يقع لها أي ذكر في السورة، مع حصر السور الجامعة للحروف الـ 28 كاملة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-[#B8935F]" />
                <span>قمة الهرم الحرفي:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                في الغالبية الساحقة من السور، يشكل حرف الألف الحرف الأكثر تكراراً بنسبة تقارب 13-15%، يليه اللام أو النون أو الميم، ولكن هناك استثناءات نادرة تتقدم فيها حروف أخرى كالياء أو الهاء.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <TrendingDown className="w-4 h-4 text-[#B8935F]" />
                <span>قاع الهرم والغياب الحرفي:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يرصد المختبر الحروف ذات التكرار الصفري (Frequency = 0) بدقة. في السور الجامعة (كالطوال) تكون الحروف الغائبة 0، بينما تتسع دائرة الغياب في السور القصار.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Anatomy */}
      {activeSection === 'anatomy' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الأقسام التحليلية الرئيسية في الأداة:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. شريط الحروف المهيمنة (Most Frequent Letters)',
                desc: 'يعرض الحروف الخمسة الأعلى تكراراً في السورة المحددة مع عدد مرات الورود ونسبة الحضور من إجمالي السورة.'
              },
              {
                title: '2. شريط الحروف الأقل تكراراً (Least Frequent Letters)',
                desc: 'يعرض الحروف التي وردت نادراً (مرة أو مرتين) في السورة مع ذكر مواقعها السياقية.'
              },
              {
                title: '3. مصفوفة الحروف الغائبة (Absent Letters Grid)',
                desc: 'شبكة بصرية للحروف الـ 28 تظلل الحروف التي لم ترد في السورة بلون محدد، مع عداد فوري لعدد الحروف الغائبة (مثلاً: غياب 18 حرفاً في الكوثر، 14 في الإخلاص، 17 في الفلق).'
              },
              {
                title: '4. قائمة السور الجامعة للحروف الـ 28',
                desc: 'جدول حصر السور التي ورد فيها كل حرف من الأبجدية دون أي غياب (تشمل السور الطوال والمتوسطة مثل البقرة، آل عمران، النساء، المائدة، الأنعام، الأعراف، التوبة، يوسف، الحج، النور، الصافات، غافر، وفصلت).'
              }
            ].map((a, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {a.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {a.desc}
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
            المنهجية البرمجية لحصر الحضور والغياب:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>خوارزمية الفرز والتصنيف:</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              تُبنى مصفوفة تكرارات الحروف الـ 28 لكل سورة. يتم استبعاد الحروف ذات Count = 0 ووضعها في قائمة الحروف الغائبة. إذا كان طول قائمة الغياب = 0، تُصنّف السورة فورياً كسورة «جامعة للحروف الـ 28».
            </p>
          </div>
        </div>
      )}

      {/* SECTION 4: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وسور استثنائية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. سورة الفاتحة — السبع المثاني (غياب 7 أحرف)',
                desc: 'يغيب عن سورة الفاتحة 7 أحرف بالضبط تسمى في كتب التراث «السواقط السبعة»: (ث، ج، خ، ز، ش، ظ، ف).'
              },
              {
                title: '2. سورة الكوثر — أقصر سور القرآن (غياب 18 حرفاً)',
                desc: 'تتألف من 42 حرفاً وتغيب عنها 18 حرفاً كاملة، لكنها تحوي تركيزاً فائقاً لحروف الألف، اللام، الراء، والكاف.'
              },
              {
                title: '3. الآية الجامعة لكل الحروف الـ 28 في آية واحدة',
                desc: 'الآية 29 من سورة الفتح («مُحَمَّدٌ رَسُولُ اللَّهِ...») والآية 154 من سورة آل عمران («ثُمَّ أَنْزَلَ عَلَيْكُمْ مِنْ بَعْدِ الْغَمِّ أَمَنَةً...») جمعت كل منهما حروف المعجم الـ 28 كاملة في آية واحدة.'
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
            كيف تفسر القيم المتطرفة؟
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            الغياب الحرفي في السور ليس عجزاً لغوياً بل هو مرآة للطبيعة الصوتية للموضوع، فالسور ذات القوارع والإنذار تهيمن عليها حروف الشدة والجهر وتغيب عنها الحروف الرخوة، والعكس صحيح في سور البشارة والرحمة.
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
              <li>• <strong>احتمال غياب الحرف دالة في طول السورة:</strong> السور القصيرة رياضياً من المؤكد أن تغيب عنها حروف كثيرة نظراً لأن عدد حروفها أقل بكثير من مجموع الأبجدية، فلا يُبنى على ذلك استنتاج إعجازي بمعزل عن قوانين الاحتمالات الإحصائية.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
