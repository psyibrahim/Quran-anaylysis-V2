/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Openings & Surah Families Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Sparkles,
  Layers,
  Scale,
  Compass,
  AlertTriangle,
  Flame,
  SlidersHorizontal,
  BookOpen,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type OpeningsGuideSection = 'overview' | 'muqattaat' | 'hawameem' | 'families' | 'methodology' | 'caveats';

export const OpeningsFamiliesGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeSection, setActiveSection] = useState<OpeningsGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف وفواتح السور', icon: Sparkles },
          { id: 'muqattaat', label: 'الحروف المقطعة (29 سورة)', icon: Layers },
          { id: 'hawameem', label: 'مختبر الحواميم السبع', icon: Flame },
          { id: 'families', label: 'عوائل السور (المسبحات والطواسين)', icon: BookOpen },
          { id: 'methodology', label: 'المنهجية والتحليل الحرفي', icon: Scale },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as OpeningsGuideSection)}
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
                ما هو «مختبر عوائل السور وفواتح الحروف المقطعة»؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة المخصصة لدراسة إحدى أعظم الظواهر البنيوية في القرآن الكريم: <strong>فواتح السور والحروف النورانية المقطعة</strong> (الم، الر، طسم، حم، كهيعص، يس، ص، ق، ن) التي تفتتح 29 سورة، إلى جانب <strong>عوائل السور الشقيقة</strong> التي تشترك في مطالع متماثلة أو موضوعات متعانقة، كالحواميم السبع المتتالية (آل حم)، والمسبحات الخمس، والطواسين الثلاث، والقلاقل الأربع.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#B8935F]" />
                <span>الحروف النورانية الـ 14:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تتألف الحروف المقطعة من نصف حروف الهجاء تماماً (14 حرفاً من أصل 28) مجموعة في العبارة التراثية المشهورة: «نَصٌّ حَكِيمٌ قَاطِعٌ لَهُ سِرٌّ» أو «طَلَبَ حَقٌّ سَنَدَهُ مَعَ نَصٍّ»، وتحوي أعدل نسب الصفات الصوتية.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>فرضية العلاقة بين الفاتحة ومتن السورة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يتيح المختبر اختبار الفرضية الرياضية اللغوية: هل تتمتع حروف الفاتحة المقطعة (كالألف واللام والميم في البقرة، أو القاف في سورة ق) بكثافة ترددية غير اعتيادية داخل متن السورة التي تصدرتها؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Muqattaat */}
      {activeSection === 'muqattaat' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تبويب الحروف المقطعة (29 سورة) والخريطة الحرارية للآيات:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'توزيع فواتح الحروف المقطعة:',
                desc: 'تتوزع على 29 سورة: (1) الأحادية: [ص، ق، ن]، (2) الثنائية: [طه، طس، يس، حم]، (3) الثلاثية: [الم، الر، طسم]، (4) الرباعية: [المص، المر]، (5) الخماسية: [كهيعص، حمعسق].'
              },
              {
                title: 'خريطة الآيات الحرارية (Muqattaat Verse Heatmap):',
                desc: 'مصفوفة تفاعلية ترسم كل آية من آيات السورة المحددة وتلونها بحسب كثافة حروف الفاتحة فيها، مما يكشف عن البؤر ذات التركيز الصوتي الأكبر في متن السورة.'
              },
              {
                title: 'مقارنة نسبة الحروف النورانية مقابل بقية الحروف:',
                desc: 'مخطط شريطي يقارن الحضور النسبي لحروف الفاتحة المقطعة في السورة مقابل متوسط تكرارها في المصحف كاملاً.'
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

      {/* SECTION 3: Hawameem */}
      {activeSection === 'hawameem' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            مختبر الحواميم السبع (غافر إلى الأحقاف):
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#B8935F]" />
              <span>تاج القرآن وديباجه (السور 40 - 46):</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              سبع سور مكية جاءت متوالية في ترتيب المصحف وتبدأ جميعها بـ «حم»: (1) غافر، (2) فصلت، (3) الشورى، (4) الزخرف، (5) الدخان، (6) الجاثية، (7) الأحقاف. يوفر المختبر أدوات مخصصة لمقارنة تردد حرفي الحاء والميم عبر السور السبع، مع خريطة حرارية لمصفوفة تشابه الحواميم (7×7) ومخطط تناظر أطوالها.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 4: Families */}
      {activeSection === 'families' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            عوائل السور القرآنية الأخرى:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              { family: '1. المسبحات (5 سور)', desc: 'السور التي تبدأ بصيغة التسبيح: الحديد والحشر والصف (سبّح بالماضي)، والجمعة والتغابن (يسبّح بالمضارع).' },
              { family: '2. الطواسين (3 سور)', desc: 'الشعراء والنمل والقصص التي تبدأ بـ «طسم» و«طس» وتتشارك في السرد الموسع لقصة موسى عليه السلام.' },
              { family: '3. عائلة «الر» (5 سور)', desc: 'يونس، هود، يوسف، إبراهيم، والحجر، وتمتاز بطابع قصصي وتأملي عميق.' },
              { family: '4. القلاقل (4 سور)', desc: 'الكافرون، الإخلاص، الفلق، والناس، وتبدأ جميعها بفعل الأمر «قُلْ» وتعد سور التوحيد والاستعاذة.' }
            ].map((f, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {f.family}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 5: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية: حساب كثافة حروف الفاتحة في متن السورة:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>مؤشر الكثافة النسبية لحروف الفاتحة (Opening Letter Density):</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>OpeningDensity = (مجموع تكرار حروف الفاتحة في السورة ÷ إجمالي حروف السورة) × 100%</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              تُحسب كثافة الحروف النورانية لكل آية وتُدرج على الخريطة الحرارية بألوان متدرجة تكشف التباين بين مقدمة السورة ومقاطعها الختامية.
            </p>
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
              <li>• <strong>الحروف المقطعة سر إلهي:</strong> قال الشعبي وجماعة من السلف: «الحروف المقطعة سر القرآن». التحليل الرياضي يرصد الترددات الإحصائية لحروف الفواتح كقرائن وصفية موضوعية، ولا يدعي فض مغاليق المعنى الغيبي الذي استأثر الله تعالى بعلمه.</li>
              <li>• <strong>تجنب الحسابات الملفقة (Numerology Warning):</strong> يرفض المختبر بصورة قاطعة عمليات جمع الجُمّل والتلفيقات الحسابية غير المنضبطة بقواعد الإحصاء الرياضي الرصين.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
