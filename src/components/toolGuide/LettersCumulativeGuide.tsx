/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Cumulative Letter Distribution Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  TrendingUp,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  LineChart as LineChartIcon,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { ARABIC_LETTER_NAMES } from '../../utils/arabic';

type CumulativeGuideSection = 'overview' | 'curve' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const LettersCumulativeGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeSection, setActiveSection] = useState<CumulativeGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف', icon: TrendingUp },
          { id: 'curve', label: 'تفسير المنحنى التراكمي', icon: LineChartIcon },
          { id: 'controls', label: 'الخيارات وأدوات التحكم', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية والمعادلات', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وقفزات تراكمية', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as CumulativeGuideSection)}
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
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو مختبر «التوزيع التراكمي للحروف» (Cumulative Letter Distribution)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة الديناميكية التي تتبع النمو التراكمي المستمر (Cumulative Growth) لأي حرف هجائي على امتداد مسار المصحف الشريف من السورة 1 (الفاتحة) حتى السورة 114 (الناس). يرسم المختبر منحنى النمو الصاعد (S-Curve / Cumulative Step Curve) ومعدل الميل، مما يكشف عن استقرار كثافة الحرف، أو تباطؤه، أو تسارعه عبر تتابع السور.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <LineChartIcon className="w-4 h-4 text-[#B8935F]" />
                <span>دالة التوزيع التراكمي (CDF):</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يحسب المختبر دالة التراكم التتابعي للحرف المختار: كل نقطة في الرسم البياني تمثل إجمالي تكرارات الحرف من بداية المصحف حتى السورة الحالية، مع مقارنتها بمنحنى النمو المتوقع النظري.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية التحليلية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                معرفة أين يتركز ثقل الحرف في القرآن، وتحديد نقاط التحول والانعطاف (Inflection Points) في تراكم الحروف الهجائية ومقارنتها بترتيب النزول.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Curve */}
      {activeSection === 'curve' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            كيف تقرأ وتفسر المنحنى التراكمي؟
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'الميل الحاد في البداية (Sharp Early Slope):',
                desc: 'يشهد المنحنى صعوداً حاداً شديد الانحدار في السور السبع الأولى (البقرة، آل عمران، النساء، المائدة، الأنعام، الأعراف، التوبة) نظراً لضخامة حجم هذه السور التي تحوي وحدها ثلث حروف القرآن تقريباً.'
              },
              {
                title: 'الاعتدال الخطي في الوسط (Linear Progression):',
                desc: 'من سورة يونس (10) حتى سورة الحجرات (49)، يأخذ المنحنى مساراً تصاعدياً متزناً يعكس تجانساً عالياً في ترددات الحرف عبر سور النصف الأول والثاني.'
              },
              {
                title: 'تسطح المنحنى في أواخر المصحف (Plateau in Mufassal):',
                desc: 'في قسم المفصل (من ق إلى الناس)، يميل المنحنى إلى التسطح التدريجي لأن السور قصيرة جداً وتضيف أعداداً قليلة من الحروف لكل خطوة على المحور السيني.'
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

      {/* SECTION 3: Controls */}
      {activeSection === 'controls' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            خيارات التحكم والعرض:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            محدد الحرف الهجائي لاختيار أي حرف من الحروف الـ 28، مع إمكانية التبديل بين: (1) التراكم بالأعداد المطلقة، (2) التراكم بالنسب المئوية (من 0% إلى 100%)، و(3) مقارنة منحنى الحرف مع منحنى نمو إجمالي حروف القرآن لمعاينة الانحراف الإيجابي أو السلبي.
          </p>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية والحساب الرياضي:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معادلة التراكم الرياضي:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>CumCount(L, k) = ∑ [Count(L, Surah_i)] من i = 1 إلى k</p>
              <p>CumPct(L, k) = (CumCount(L, k) ÷ Total(L in Quran)) × 100%</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وقفزات تراكمية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. قفزة حرف الميم والحاء في سور الحواميم',
                desc: 'ملاحظة تسارع صعود منحنى حرفي الحاء والميم عند الوصول إلى السور 40 حتى 46 (الحواميم السبع).'
              },
              {
                title: '2. منحنى حرف الصاد في سورتي الأعراف وص',
                desc: 'ملاحظة القفزات المفصلية في تراكم حرف الصاد الذي يرتفع بحدة في الأعراف ومريم وص مقارنة ببقية السور.'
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
              <li>• <strong>الترتيب المصحفي توقيفي تركيبي:</strong> المنحنى التراكمي يعبر عن هندسة الترتيب المصحفي الحالي، ولا يعكس التسلسل الزمني لسنوات البعثة النبوية؛ لذا لا يُفسر المنحنى كتطور تاريخي لنزول الحروف.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
