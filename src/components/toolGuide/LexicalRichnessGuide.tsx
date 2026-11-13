/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Zipf's Law & Lexical Richness Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  TrendingDown,
  Brain,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  Award,
  Hash,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type LexicalGuideSection = 'overview' | 'zipf_law' | 'atlas' | 'methodology' | 'scenarios' | 'caveats';

export const LexicalRichnessGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const { isBaselineActive } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<LexicalGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والتنوع المعجمي', icon: Brain },
          { id: 'zipf_law', label: 'قانون زيف ومنحنى الرتبة', icon: TrendingDown },
          { id: 'atlas', label: 'أطلس التنوع ومؤشرات هيردان وغيرو', icon: Award },
          { id: 'methodology', label: 'المنهجية والمعادلات الرياضية', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وكلمات الهابكس', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as LexicalGuideSection)}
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
              <Brain className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو «مختبر زيف والتنوع المعجمي القرآني» (Lexical Richness Lab)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                مختبر لساني رياضي متقدم يختبر انطباق القوانين اللسانية الكونية — وعلى رأسها «قانون زيف» (Zipf's Law) — على النص القرآني الشريف. يقيس المختبر الثراء المعجمي للسور، ويحلل العلاقة العكسية بين رتبة الكلمة وتكرارها في الفضاء اللوغاريتمي المزدوج (Log-Log Scale)، كما يحسب مؤشرات التنوع المعجمي المقاومة لتأثير حجم النص (Herdan's C & Guiraud's R)، ويرصد مفردات الهابكس ليغومينا (Hapax Legomena) التي لم ترد في السورة إلا مرة واحدة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#B8935F]" />
                <span>معالجة انحياز حجم النص (Text Length Bias):</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                مقياس TTR العادي ينخفض تلقائياً في النصوص الطويلة؛ لذا يقدم هذا المختبر مؤشر هيردان اللوغاريتمي C ومؤشر غيرو الجذري R اللذين يقيسان كفاءة التوليد المعجمي باستقلالية تامة عن طول السورة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية العلمية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                التحقق الكمي من الفصاحة والاتزان المعجمي القرآني: كيف تتصرف كلمات القرآن عند إخضاعها للانحدار الخطي العادي (OLS Regression)؟ وهل ينطبق قانون زيف بدقة إحصائية عالية؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Zipf's Law */}
      {activeSection === 'zipf_law' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            قانون زيف (Zipf's Law) والانحدار الخطي اللوغاريتمي:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 text-[#B8935F]" />
              <span>الصياغة الرياضية لقانون زيف:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>f(r) ∝ 1 / r^α &rarr; log(f) = log(C) - α × log(r)</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              ينص القانون على أن تكرار الكلمة يتناسب عكسياً مع رتبتها: الكلمة ذات الرتبة 1 تتكرر ضعف الكلمة ذات الرتبة 2، وثلاثة أضعاف الرتبة 3. في الفضاء اللوغاريتمي المزدوج (Log-Log Scale)، يتحول هذا التوزيع إلى خط مستقيم ميله (-α). يحسب المختبر معامل الارتباط R² وقيمة الميل α لكل سورة.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">المنحنى التجريبي (Empirical):</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9]">تكرارات كلمات السورة الفعلية مرتبة تنازلياً.</p>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">خط انحدار OLS (Fit):</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9]">أفضل خط انحدار تربيعي ملائم للمنحنى الفعلي.</p>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">المسار النظري (Zipf α=1):</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9]">الخط النظري المثالي لقانون زيف الكلاسيكي.</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Atlas */}
      {activeSection === 'atlas' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أطلس التنوع المعجمي والمؤشرات الرياضية الثلاثة:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. مؤشر هيردان (Herdan\'s C):',
                formula: 'C = log(V) ÷ log(N)',
                desc: 'المقياس الذهبي في اللسانيات الحاسوبية لقياس الثراء المعجمي بمعزل عن طول النص. يتراوح عادة في السور القرآنية بين 0.75 و0.95، وكلما اقترب من 1 دل على اتساع معجمي استثنائي.'
              },
              {
                title: '2. مؤشر غيرو (Guiraud\'s R):',
                formula: 'R = V ÷ √N',
                desc: 'مقياس يقسم المفردات الفريدة على الجذر التربيعي للكلمات الإجمالية، وهو ممتاز للمقارنة بين السور المتوسطة والطويلة.'
              },
              {
                title: '3. هابكس ليغومينا (Hapax Legomena - V1):',
                formula: 'V1 = الكلمات التي وردت مرة واحدة بالضبط في السورة',
                desc: 'تمثل كلمات الهابكس عماد التجديد اللفظي في النص، وتصل نسبتها في بعض السور إلى أكثر من 70% من إجمالي المفردات الفريدة.'
              }
            ].map((item, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                    {item.title}
                  </h5>
                  <span className="font-mono text-xs text-[#B8935F]">{item.formula}</span>
                </div>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية: التجريد المعجمي (Lemmatization) واستبعاد الكلمات الوظيفية:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>خيارات ضبط المعجم في المختبر:</span>
            </h5>
            <ul className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              <li>• <strong>توحيد اللمات (Unify Lemmas):</strong> تجريد أل التعريف والضمائر المتصلة (مثلاً: «الكتاب» و«كتابه» تؤول كلاهما إلى اللفظة الموحدة «كتاب»).</li>
              <li>• <strong>استبعاد كلمات الربط (Exclude Stopwords):</strong> تصفية حروف الجر والعطف وأسماء الإشارة والضمائر المنفصلة للتركيز على المفردات الدلالية الحاملة للمحتوى.</li>
            </ul>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وسيناريوهات بحثية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. انطباق قانون زيف في سورة يوسف (R² > 0.98)',
                desc: 'تحقق سورة يوسف انطباقاً مذهلاً على قانون زيف بانحدار خطي شبه تام يثبت الانسجام المعجمي للسرد القصصي المطول.'
              },
              {
                title: '2. ثراء سورة الكهف بمؤشر هيردان (C = 0.88)',
                desc: 'تجمع سورة الكهف 4 قصص كبرى بمفردات معجمية شديدة التنوع مما يرفع مؤشر هيردان وغيرو إلى قمم المقاييس القرآنية.'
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
              <li>• <strong>قانون زيف قانون إحصائي كوني:</strong> ينطبق قانون زيف على معظم اللغات والنصوص الطبيعية؛ لذا لا يُتخذ انطباقه وحده كدليل إعجاز عددي منفرد، بل كدليل على اتساق النص القرآني مع نواميس البلاغة والفصاحة اللسانية.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
