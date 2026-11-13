/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Systematic Mushaf Difference Table Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Table,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type DiffTableGuideSection = 'overview' | 'closure' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const MushafDiffTableGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<DiffTableGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والغاية الحصرية', icon: Table },
          { id: 'closure', label: 'الانغلاق الرياضي المحقق (+512 حرفاً)', icon: Scale },
          { id: 'controls', label: 'أدوات الفرز والتصفية والبحث', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية وحساب الدلتا', icon: Layers },
          { id: 'scenarios', label: 'تطبيقات وأبرز السور المفترقة', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as DiffTableGuideSection)}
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
              <Table className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو «جدول الفروق المنهجي للمصاحف» (Systematic Mushaf Diff Table)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الجدول الحصري القياسي الذي يوثق المقارنة الإحصائية الرقمية لسور القرآن الكريم الـ 114 بالكامل بين المصحف الكوفي (رواية حفص) والمصحف المدني (رواية ورش). يعرض الجدول لكل سورة: عدد الآيات في كل مصحف، إجمالي الكلمات، إجمالي الحروف، وفارق الدلتا (Delta) في الآيات والكلمات والحروف، مع زر انتقال فوري لمعاينة السورة في مختبر المقارنة المباشرة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#B8935F]" />
                <span>حصر الانغلاق الإحصائي القطعي:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يوفر الجدول دليلاً حاسوبياً مبرهناً على الانغلاق الرياضي لفروق الروايتين: فارق الآيات الإجمالي هو (-22 آية لصالح الكوفي)، وفارق الحروف الإجمالي (+512 حرفاً لصالح المدني)، وفارق الكلمات الإجمالي (+5 كلمات).
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية التوثيقية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تمكين الباحثين والمحققين وطلاب علوم القرآن من فحص أي سورة ومعرفة ما إذا كانت متطابقة عددياً بنسبة 100% بين المصحفين أو تحوي تفاوتاً في عد الآي أو الكلمات.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Closure */}
      {activeSection === 'closure' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الانغلاق الرياضي المحقق (Mathematical Closure of Differences):
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'فارق الآيات الإجمالي (-22 آية):',
                desc: 'المصحف الكوفي (حفص): 6,236 آية. المصحف المدني (ورش): 6,214 آية. يرجع الفارق بالكامل إلى مذاهب أئمة عد الآي (أهل الكوفة يعدون فواتح الحروف المقطعة آيات مستقلة كـ «الم» و«حم»، بينما يدمجها المدنيون غالباً مع ما بعدها).'
              },
              {
                title: 'فارق الحروف الإجمالي المحقق (+512 حرفاً):',
                desc: 'يزيد المصحف المدني بمقدار 512 حرفاً عثمانياً صريحاً ناتجة عن إثبات بعض ياءات الزوائد، والألفات، ورسم بعض الكلمات بحروف صريحة مقابل تعويضها بالضبط في مصحف الكوفة.'
              },
              {
                title: 'فارق الكلمات الإجمالي المحقق (+5 كلمات):',
                desc: 'فارق 5 كلمات يرجع إلى مواضع فرشية خاصة (مثل قراءة «سَارِعُوا» في آل عمران 133 بدون واو في ورش مقابل «وَسَارِعُوا» في حفص، ومواضع أخرى مماثلة محصورة في كتب القراءات).'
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
            أدوات التصفية والفرز والبحث في الجدول:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            شريط بحث فوري باسم السورة، تصفية السور ذات الفروق فقط (Different only) لعزل السور التي يختلف فيها عدد الآيات أو الحروف، فرز السور بحسب حجم فارق الآيات أو الكلمات، وزر انتقال مباشر يفتح السورة في «مختبر المقارنة المباشرة».
          </p>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية: حساب قيم الدلتا (Delta Calculation):
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معادلات الفارق المعروضة في الجدول:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>• Diff_Ayahs = TotalAyahs(Madani) - TotalAyahs(Kufi)</p>
              <p>• Diff_Words = TotalWords(Madani) - TotalWords(Kufi)</p>
              <p>• Diff_Chars = TotalChars(Madani) - TotalChars(Kufi)</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              تُلوّن القيم الموجبة بالأخضر، والسالبة بالأزرق، والصفرية بالرمادي المحايد للدلالة الفورية على التطابق التام.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أبرز السور المفترقة في عد الآي:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'سورة البقرة: 286 آية (كوفي) مقابل 285 آية (مدني)',
                desc: 'الفارق آية واحدة ناتجة عن عد «الم» آية في الكوفي وعدم عدها في المدني.'
              },
              {
                title: 'سورة آل عمران: 200 آية في المصحفين معاً',
                desc: 'رغم الخلاف في بعض رؤوس الآي الداخلية، إلا أن المجموع الكلي لآيات آل عمران ينتهي إلى 200 آية بالتمام في كلا المصحفين.'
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
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المحاذير المنهجية:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            جدول الفروق لا يمثل تصويباً لمصحف على حساب آخر، فكلا المصحفين متواتر قطعي النقل بإجماع الأمة؛ وإنما الغرض منه توفير الإحصاء الدقيق المنضبط لكل رواية بمتنها المستقل.
          </p>
        </div>
      )}
    </div>
  );
};
