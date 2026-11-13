/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Surah Comparator Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  GitCompare,
  ArrowLeftRight,
  Radar,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type ComparatorGuideSection = 'overview' | 'tabs_guide' | 'methodology' | 'scenarios' | 'interpretation' | 'caveats';

export const SurahComparatorGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const [activeSection, setActiveSection] = useState<ComparatorGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف المقارن', icon: GitCompare },
          { id: 'tabs_guide', label: 'المحاور والتبويبات التحليلية', icon: Layers },
          { id: 'methodology', label: 'المعادلات ومؤشرات التشابه', icon: Scale },
          { id: 'scenarios', label: 'مقارنات تطبيقية قرآنية', icon: Sparkles },
          { id: 'interpretation', label: 'تفسير مخطط الرادار والفروق', icon: Compass },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as ComparatorGuideSection)}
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
              <GitCompare className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هي أداة «مقارنة السور الشاملة والمخطط الراداري»؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هي المختبر المقارن الثنائي والثلاثي المتكامل في المشروع. تتيح وضع سورتين أو ثلاث سور جنباً إلى جنب لمقارنة بصماتها الرياضية، ترددات حروفها الهجائية الـ 28، تراكب مفرداتها المعجمية المشتركة والفريدة، ومقارنة تراكيبها متعددة الأبعاد عبر مخطط الرادار الصوتي والهيكلي، مع عرض آيات السور متقابلة للفحص الدقيق.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-[#B8935F]" />
                <span>أنواع المقارنة المتاحة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                (1) مقارنة الحجم والبنية (الآيات والكلمات والحروف ومتوسط طول الآية)، (2) جدول الحروف الـ 28 مع نسب الفروق المئوية (Delta %)، (3) المعجم المشترك والمنفرد بمؤشر جاكارد وجيب التمام، (4) مخطط الرادار الصوتي الشامل، (5) عرض الآيات المتقابل (Split View).
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>القيمة البحثية المضافة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                التحقق التجريبي من تشابه أو تباعد السور: هل سور العائلة الواحدة (كالحواميم السبع) متطابقة صوتياً في الرادار؟ ما حجم التماثل المعجمي بين السور المتجاورة أو السور متماثلة الموضوع؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Tabs Guide */}
      {activeSection === 'tabs_guide' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            دليل التبويبات التحليلية داخل مقارن السور:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. التبويب العام (Overview):',
                desc: 'بطاقات المقارنة الأساسية: عدد الآيات، إجمالي الكلمات، إجمالي الحروف، التنوع المعجمي TTR، ومتوسط طول الآية بالسورة الأولى والثانية مع حساب الفارق الحسابي والنسبي.'
              },
              {
                title: '2. جدول الحروف والبار تشارت (Letters Comparison):',
                desc: 'جدول تفصيلي يدرج الحروف الـ 28 مع تكرار كل حرف ونسبته المئوية في كل سورة، وفارق النسبة (Delta %). يدعم الترتيب الهجائي، الأبجدي، أو وفق تكرار الحرف في المصحف كاملاً.'
              },
              {
                title: '3. المعجم المشترك والفريد (Words & Vocabulary):',
                desc: 'تحليل تداخل المفردات: (1) المفردات المشتركة بين السورتين مع تكرارها، (2) المفردات الخاصة بالسورة الأولى، (3) المفردات الخاصة بالسورة الثانية، مع شريط أدوات تصفية الكلمات الوظيفية وحروف الجر والعطف.'
              },
              {
                title: '4. مخطط الرادار الصوتي والهيكلي (Radar Analysis):',
                desc: 'رسم راداري متعدد المحاور يعكس بصمة السورة في صفات الحروف (الجهر، الهمس، الاستعلاء، الاستفال، الشدة، الرخاوة، القلقلة، والمد)، مما يكشف فورياً التطابق أو التباين الإيقاعي.'
              },
              {
                title: '5. عرض الآيات المتقابل (Split View Ayahs):',
                desc: 'عرض متزامن لمتن السورتين آيةً بآية مع إمكانية التمرير المستقل والتلوين الصوتي للكلمات.'
              }
            ].map((t, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {t.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {t.desc}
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
              <span>معادلات قياس التشابه المعجمي والحرفي:</span>
            </h5>
            <div className="space-y-2 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>• فارق نسبة الحرف: Delta(L) = P_A(L) - P_B(L)</p>
              <p>• معامل تشابه جاكارد للمعجم: J(A, B) = |A ∩ B| ÷ |A ∪ B|</p>
              <p>• تشابه جيب التمام للحروف: CosSim(u, v) = (u · v) ÷ (||u|| × ||v||)</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              يضمن تطبيع التكرارات بنسب مئوية عادلة عدم تحيز المقارنة لحجم السورة، فلا تطغى السورة الطويلة (كالبقرة) على السورة القصيرة (كالكوثر) في أوزان الحروف.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 4: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            مقارنات تطبيقية قرآنية مقترحة:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. مقارنة الزهراوان: البقرة (2) وآل عمران (3)',
                desc: 'سورتان مدنيتان طويلتان تبدآن بـ «الم». مقارنة الرادار الصوتي يظهر تطابقاً مذهلاً في نسب حروف الهمس والاستعلاء، بينما يرتفع تكرار لفظ الجلالة وأسماء الأنبياء في آل عمران.'
              },
              {
                title: '2. مقارنة سورتي الحواميم: غافر (40) وفصلت (41)',
                desc: 'سورتان متتاليتان من عائلة «حم». تكشف الأداة تقارب منحنى حرفي الحاء والميم إلى جانب تطابق إيقاع الفواصل.'
              },
              {
                title: '3. مقارنة سورة الفلق (113) والناس (114) — المعوذتان',
                desc: 'مقارنة أصوات الصفير (السين والصاد) وتكرار الحروف الحلقية بين سورتي الاستعاذة القصيرتين.'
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
            كيف تقرأ الرادار وفروق النسب المئوية؟
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">تراكب أشكال الرادار:</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                كلما تطابقت المضلعات الملونة داخل الرادار دل ذلك على وحدة البصمة الصوتية وتجانس النسيج اللفظي بين السور المقارنة.
              </p>
            </div>
            <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <strong className="text-[#1A5C5C] dark:text-[#C5A16A] block mb-1">قيم Delta % في جدول الحروف:</strong>
              <p className="text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                القيم القريبة من الصفر تعني تماثل التردد النسبي للحرف، بينما تكشف الفروق الأكبر من 1.5% عن تميز إحصائي صريح لأحد السور في استخدام هذا الحرف.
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
              <span>المحاذير المنهجية:</span>
            </h5>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>• <strong>التشابه الحرفي لا يستلزم التطابق الدلالي:</strong> قد تتشابه سورتان في توزيع الحروف أو المعجم المشترك لاشتراكهما في مفردات التوحيد أو الطبيعة، دون أن يعني ذلك تطابق سياق الخطاب أو الأحكام.</li>
              <li>• <strong>أثر كلمات الربط على معامل جاكارد:</strong> إذا لم يتم تفعيل تصفية الكلمات الوظيفية، سترتفع نسبة التشابه المعجمي بسبب الكلمات الشائعة (في، من، على، ما، إن).</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
