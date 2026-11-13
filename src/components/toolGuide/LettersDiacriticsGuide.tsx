/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Diacritics & Vocalization Lab Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Flame,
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
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type DiacriticsGuideSection = 'overview' | 'marks' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const LettersDiacriticsGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<DiacriticsGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف اللغوي', icon: Flame },
          { id: 'marks', label: 'حركات الضبط والتشكيل', icon: Layers },
          { id: 'controls', label: 'الخيارات وأدوات الفرز', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية والنسب الرياضية', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وأنماط حركية', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as DiacriticsGuideSection)}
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
              <Flame className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو «مختبر التشكيل والضبط الصوتي» (Diacritics Lab)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة الأولى من نوعها المتخصصة في التحليل الإحصائي لطبقة الحركات والضبط المصحفي (Tashkeel / Vocalization Marks). بينما تركز بقية الأدوات على الحروف الصامتة (Consonants)، يغوص هذا المختبر في دراسة الصوائت القصيرة (الحركات الثلاث: الفتحة، الضمة، الكسرة)، وعلامات البنية الصوتية (السكون، الشدة، والتنوين)، وتوزيعها عبر سور القرآن الكريم.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Hash className="w-4 h-4 text-[#B8935F]" />
                <span>إجمالي علامات الضبط في المصحف:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يحتوي المصحف الشريف على أكثر من 300,000 حركة وضبط. تمثل الفتحة الحضور الأوسع تاريخياً بنسبة تقارب 50% من مجمل الحركات، تليها الكسرة ثم الضمة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية النحوية والصوتية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                فحص البنية الإعرابية والصرفية: هل يرتفع معدل الكسرات في السور ذات الإيقاع الخافض أو المقاطع المجرورة؟ وما هي السور ذات الكثافة العالية في الشدات الدالة على التضعيف والمبالغة؟
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Marks */}
      {activeSection === 'marks' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            علامات التشكيل السبع المحصورة في المختبر:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { mark: '1. الفتحة (Fatha - َ)', desc: 'الحركة الأكثر خفة وشيوعاً في اللسان العربي والقرآني، تمثل نحو نصف الصوائت وتمنح النص انسيابية وسرعة إيقاعية.' },
              { mark: '2. الكسرة (Kasra - ِ)', desc: 'ثاني الحركات تكراراً، ترتبط بالإعراب بالجر والنسب الصوتي المنخفض.' },
              { mark: '3. الضمة (Damma - ُ)', desc: 'أثقل الحركات نطقاً وأقلها تكراراً بين الحركات الثلاث، ترتبط بالإعراب بالرفع والأوزان المبنية للمجهول والضمائر.' },
              { mark: '4. السكون (Sukun - ْ)', desc: 'انعدام الحركة ووقفة الصوت، يحدد بنية المقاطع الصوتية المغلقة (CVC).' },
              { mark: '5. الشدة (Shadda - ّ)', desc: 'علامة الإدغام والتضعيف (تكرار الحرف مرتين: ساكن فمتحرك)، تكشف السور ذات التعبير المؤكد المشدد.' },
              { mark: '6. التنوين (Tanween: ً ، ٍ ، ٌ)', desc: 'نون ساكنة زائدة تلحق أواخر الأسماء لفظاً لا خطاً، تكشف معدل التنكير والإيقاع النغمي في فواصل الآيات.' }
            ].map((m, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {m.mark}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {m.desc}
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
            خيارات العرض ومصفوفة السور الـ 114:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            تعرض الأداة جدولاً شاملاً للسور الـ 114 مع نسب الحركات السبع لكل سورة، مع إمكانية الفرز وفق كثافة أي حركة محددة (مثلاً: فرز السور تنازلياً وفق نسبة الشدات أو نسبة الكسرات)، إلى جانب خيار تصدير مصفوفة التشكيل بالكامل بصيغة CSV.
          </p>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية وحساب نسب التشكيل:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معادلة نسبة الحركة المئوية:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>Pct(Diacritic) = (تكرار الحركة في السورة ÷ إجمالي علامات التشكيل في السورة) × 100%</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وأنماط حركية قرآنية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. السور ذات أعلى نسبة شدات (تضعيف وتشديد)',
                desc: 'فرز السور بحسب نسبة الشدة يبرز سوراً مثل الصافات («وَالصَّافَّاتِ صَفًّا * فَالزَّاجِرَاتِ زَجْرًا * فَالتَّالِيَاتِ ذِكْرًا») والنازعات والمرسلات، حيث تعكس الشدات توكيد الفعل وقوة المشهد.'
              },
              {
                title: '2. سورة الإخلاص — هيمنة الضمة الاستثنائية',
                desc: 'تسجل سورة الإخلاص نسبة ضمة مرتفعة جداً قياساً بحجمها («قُلْ هُوَ اللَّهُ أَحَدٌ * اللَّهُ الصَّمَدُ * لَمْ يَلِدْ وَلَمْ يُولَدْ») لاتصالها بضمائر الغيبة وأسماء التنزيه المرفوعة.'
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
              <li>• <strong>الضبط لاحق على الرسم:</strong> حركات التشكيل وُضعت في عهد التابعين لضبط اللحن وليست جزءاً من الرسم العثماني المجرد الأول؛ لذا لا تُخلط إحصاءات التشكيل بإحصاءات الحروف العثمانية الثابتة.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
