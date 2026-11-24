/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Meccan vs Medinan Structural Lab Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  BarChart3,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type MeccanMedinanSection = 'overview' | 'macro_contrast' | 'letters_diff' | 'methodology' | 'scenarios' | 'caveats';

export const MeccanMedinanGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<MeccanMedinanSection>('overview');

  return (
    <div className="space-y-6 text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف المقارن', icon: ArrowLeftRight },
          { id: 'macro_contrast', label: 'المقارنة الهيكلية الكبرى', icon: BarChart3 },
          { id: 'letters_diff', label: 'فروق تردد الحروف الـ 28', icon: Scale },
          { id: 'methodology', label: 'المنهجية ومعايير التصنيف', icon: Layers },
          { id: 'scenarios', label: 'تطبيقات وشواهد إحصائية', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as MeccanMedinanSection)}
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
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو «مختبر مقارنة المكي والمدني إحصائياً» (Meccan vs Medinan Lab)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة المخصصة للتحليل الإحصائي المقارن بين مرحلتي التنزيل القرآني: <strong>العهد المكي (86 سورة)</strong> و<strong>العهد المدني (28 سورة)</strong>. يترجم المختبر الملاحظات البلاغية والتاريخية التراثية حول خصائص الخطاب المكي (الإنذار، قصر الآيات، توكيد العقيدة) والخطاب المدني (التشريع، طول الآيات، بناء المجتمع) إلى بيانات رياضية قطعية ومخططات تفاعلية تقارن الأحجام والنسب وترددات الحروف الـ 28.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#B8935F]" />
                <span>التباين العددي في السور والآيات:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                • <strong>في المصحف الكوفي (حفص){activeMushaf === 'kufi' ? ' — النشط حالياً' : ''}:</strong> المكي 86 سورة (75.4%) وتضم 4,613 آية، والمدني 28 سورة (24.6%) وتضم 1,623 آية.
                <br />• <strong>في المصحف المدني (ورش){activeMushaf === 'madani' ? ' — النشط حالياً' : ''}:</strong> المكي 86 سورة (75.4%) وتضم 4,593 آية، والمدني 28 سورة (24.6%) وتضم 1,621 آية.
                <br />ورغم أن المدني يمثل ربع السور فقط (24.6%)، فإنه يضم نحو 38.7% من الكلمات وأكثر من 39.4% من حروف القرآن الكريم بسبب طول الآيات.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية الأسلوبية والتاريخية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                رصد التغير الأسلوبي والإيقاعي: كيف يتغير متوسط طول الآية بالحروف والكلمات بين مكة والمدينة؟ وما هي الحروف التي ترتفع كثافتها في العهد المدني مقارنة بالمكي؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Macro Contrast */}
      {activeSection === 'macro_contrast' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المقارنة الهيكلية الكبرى (المؤشرات والمقاييس):
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. متوسط طول الآية بالكلمات (Words per Ayah):',
                desc: 'وفق متوسط السور في المختبر: في حفص الكوفي يبلغ المتوسط 8.10 كلمات/آية للمكي مقابل 16.93 كلمة/آية للمدني (وبالمتوسط المرجّح الإجمالي: 10.28 مقابل 18.48 كلمة/آية). وفي ورش المدني يبلغ 8.14 كلمات/آية للمكي مقابل 16.96 كلمة/آية للمدني (وبالمتوسط المرجّح: 10.33 مقابل 18.50 كلمة/آية)، مما يوثق التباين بين الإيقاع المكي المتسارع والسرد المدني التشريعي المفصل.'
              },
              {
                title: '2. متوسط طول الآية بالحروف (Chars per Ayah):',
                desc: 'وفق متوسط السور: في حفص الكوفي 33.54 حرفاً/آية للمكي مقابل 72.88 حرفاً/آية للمدني (وفي ورش المدني 33.66 مقابل 73.00 حرفاً/آية)، بينما يبلغ المتوسط المرجّح الإجمالي في حفص 42.75 حرفاً في المكي مقابل 79.22 حرفاً في المدني (وفي ورش 42.85 مقابل 79.23 حرفاً).'
              },
              {
                title: '3. مؤشر التنوع المعجمي الشامل:',
                desc: 'يرتفع التنوع المعجمي النسبي في السور المكية القصيرة نظراً لتنوع القوافي والموضوعات.'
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

      {/* SECTION 3: Letters Diff */}
      {activeSection === 'letters_diff' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            فروق تردد الحروف الـ 28 بين المكي والمدني:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>مخطط الفروق الحرفية (Letter Delta Bar Chart):</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              يعرض المختبر رسماً بيانياً لفارق نسبة كل حرف: Delta = Pct(Mec) - Pct(Med).
              <br />• <strong>الحروف التي ترتفع نسبتها في المكي:</strong> حروف القلقلة، الراء، والعين، نظراً لكثرة الفواصل الصوتية المتكررة والمشاهد الأخروية.
              <br />• <strong>الحروف التي ترتفع نسبتها في المدني:</strong> حروف المد والألف واللام، لارتباطها بالأحكام والأسماء المعرفة بأل وألفاظ التشريع.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية المعتمدة في تصنيف المكي والمدني:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#B8935F]" />
              <span>الضابط الزمني التراثي (المعتمد في مصحف مجمع الملك فهد):</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              يعتمد المختبر القاعدة التراثية المحققة لجمهور المفسرين وعلماء علوم القرآن:
              <br />• <strong>المكي:</strong> ما نزل قبل الهجرة النبوية الشريفة إلى المدينة المنورة، وإن كان نزوله خارج مكة.
              <br />• <strong>المدني:</strong> ما نزل بعد الهجرة، وإن كان نزوله في مكة (كعام الفتح أو حجة الوداع).
            </p>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وشواهد إحصائية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. شواهد النداء: «يا أيها الذين آمنوا» مقابل «يا أيها الناس»',
                desc: 'نداء «يَا أَيُّهَا الَّذِينَ آمَنُوا» ورد 89 مرة في القرآن، جميعها مدنية حصراً. في المقابل يهيمن نداء «يَا أَيُّهَا النَّاسُ» في السور المكية.'
              },
              {
                title: '2. سجدات التلاوة: 15 سجدة معظمها مكي',
                desc: 'تتمركز سجدات التلاوة في السور المكية لمقام الخضوع والاستسلام لعظمة التنزيل أمام إنكار المشركين.'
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
              <li>• <strong>وجود آيات مدنية في سور مكية (والعكس):</strong> تسمية السورة «مكية» أو «مدنية» مبني على الأكثرية أو المطلع التوقيفي، وبعض السور المكية تحوي آيات مدنية نزلت لاحقاً (مثل خواتيم سورة المزمل). التحليل المعروض هنا يأخذ بتصنيف السورة الكلي المعتمد مصحفياً.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
