/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Direct Mushaf Comparison Lab Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Split,
  GitMerge,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type MushafDirectSection = 'overview' | 'features' | 'shift_ribbon' | 'methodology' | 'scenarios' | 'caveats';

export const MushafDirectGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<MushafDirectSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف المقارن', icon: Split },
          { id: 'features', label: 'أدوات العرض والتلوين التفاضلي', icon: SlidersHorizontal },
          { id: 'shift_ribbon', label: 'شريط الإزاحة التناظري (Shift Ribbon)', icon: GitMerge },
          { id: 'methodology', label: 'المنهجية وتصنيف الفروق', icon: Scale },
          { id: 'scenarios', label: 'شواهد تطبيقية بين حفص وورش', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as MushafDirectSection)}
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
              <Split className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو مختبر «المقارنة المباشرة بين المصحفين» (Direct Mushaf Comparison)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                مختبر نصي وميكرو-إحصائي فائق الدقة يقارن بين نسختين كاملتين معتمدتين لمصحف مجمع الملك فهد الشريف جنباً إلى جنب: <strong>رواية حفص عن عاصم (المصحف الكوفي)</strong> مقابل <strong>رواية ورش عن نافع من طريق الأزرق (المصحف المدني)</strong>. يعرض المختبر كل آية متقابلة، مع تمييز الفروق الإملائية والصرفية والنطقية بالألوان، وتتبع إزاحة أرقام الآيات الناتجة عن اختلاف مدارس عد الآي.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#B8935F]" />
                <span>البيانات النصية المطبقة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                خطوط KFGQPC الحاسوبية المعتمدة لروايتي حفص وورش مع علامات الضبط المصحفي الأصيلة لكل رواية (كالنقطة المدورة فوق الألف لتسهيل الهمز أو إبداله في رواية ورش).
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية التوثيقية والبحثية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                معاينة مواضع الاختلاف الحقيقية حاسوبياً: حصر الفروق المتنية بدقة كاملة، والتأكد من انعدام أي خلل في محاذاة الآيات عند اختلاف الترقيم.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Features */}
      {activeSection === 'features' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أدوات العرض والتلوين التفاضلي والتصفية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. مرشح حالة الآيات (Filter Mode):',
                desc: 'التبديل بين: (1) «الآيات المختلفة فقط» لعزل مواضع الفروق واستبعاد المتطابق، (2) «الآيات المتطابقة تماماً»، أو (3) «عرض جميع الآيات» بالتسلسل الكامل.'
              },
              {
                title: '2. التلوين التفاضلي المتقدم (Coloring Mode):',
                desc: 'تظليل الكلمات المختلفة بلون محدد في النصين لتسهيل الرصد بالعين المجردة مع بطاقة تشريح توضح الفرق الصوتي والإملائي.'
              },
              {
                title: '3. عمق الفحص المقارن (Word Diff Depth):',
                desc: 'التبديل بين فحص الفروق السطحية بالحركات التامة (Diacritics diff) أو فحص الفروق الهيكلية في أصل الحروف (Grapheme diff).'
              }
            ].map((f, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {f.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: Shift Ribbon */}
      {activeSection === 'shift_ribbon' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            شريط الإزاحة التناظري (Mushaf Shift Ribbon):
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <GitMerge className="w-4 h-4 text-[#B8935F]" />
              <span>معضلة إزاحة أرقام الآيات وكيف يحلها الشريط:</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              عندما تختلف رواية ورش عن حفص في عد رؤوس الآي في مطلع سورة (مثل سورة البقرة حيث عُدّت «الم» آية أولى في حفص ولم تُعد في ورش)، يحدث انزياح بمقدار (+1 أو -1) في أرقام الآيات التالية. يقوم شريط الإزاحة الذكي بربط الآيات وفق محتواها النصي الحقيقي وليس مجرد رقمها الشكلي، مما يضمن مقارنة الآية بمثيلتها بدقة متناهية ودون تداخل.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية: تصنيف أنواع الفروق بين المصحفين:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              { type: '1. إبدال وتسهيل الهمز:', desc: 'مثل «يُؤْمِنُونَ» في حفص مقابل «يُومِنُونَ» في ورش بإبدال الهمزة الساكنة واو مد.' },
              { type: '2. الحذف والإثبات في الألفات:', desc: 'مثل «مَٰلِكِ» في حفص مقابل «مَلِكِ» في ورش.' },
              { type: '3. اختلاف حركات الإعراب والتصريف:', desc: 'مثل «يَكْذِبُونَ» بفتح الياء وتخفيف الذال في حفص مقابل «يُكَذِّبُونَ» بضم الياء وتشديد الذال في ورش.' },
              { type: '4. اختلاف ياءات الإضافة والزوائد:', desc: 'فتح الياء وصلاً عند ورش وإسكانها عند حفص مثل «مَحْيَايَ» و«عَهْدِيَ الظَّالِمِينَ».' }
            ].map((d, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {d.type}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {d.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            شواهد تطبيقية بين حفص وورش:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. سورة الفاتحة — الآية الأولى وكلمة «مالك»',
                desc: 'في حفص: البسملة هي الآية رقم 1، والكلمة «مَٰلِكِ». في ورش: البسملة ليست آية أولى في الفاتحة (تبدأ السورة من «الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ» آية 1)، والكلمة «مَلِكِ» بدون ألف خنجرية.'
              },
              {
                title: '2. سورة البقرة — الآية 9 («يخادعون» vs «يخدعون»)',
                desc: 'في حفص: «وَمَا يُخَادِعُونَ إِلَّا أَنْفُسَهُمْ». في ورش: «وَمَا يَخْدَعُونَ إِلَّا أَنْفُسَهُمْ».'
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
              <li>• <strong>اختلاف القراءات تنوع وتكامل لا تضاد:</strong> القراءات القرآنية المتواترة وحي منزل من عند الله نزل بها الروح الأمين على قلب النبي صلى الله عليه وسلم بالأحرف السبعة للتيسير والإعجاز، وتنوعها يثري المعنى التشريعي والبلاغي ولا يمثل أي تناقض متني.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
