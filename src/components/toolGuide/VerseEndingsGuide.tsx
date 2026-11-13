/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Verse Endings & Acoustic Rhymes Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Music,
  Volume2,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  List,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type VerseEndingsSection = 'overview' | 'subtabs' | 'patterns' | 'methodology' | 'scenarios' | 'caveats';

export const VerseEndingsGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<VerseEndingsSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والإيقاع القرآني', icon: Music },
          { id: 'subtabs', label: 'الأقسام والتبويبات الثلاثة', icon: Layers },
          { id: 'patterns', label: 'أنماط القوافي (أحادية، ثنائية، متعددة)', icon: Volume2 },
          { id: 'methodology', label: 'المنهجية وحساب الانتظام', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وأمثلة قرآنية', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as VerseEndingsSection)}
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
              <Music className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو مختبر «فواصل الآيات والإيقاع الصوتي» (Verse Endings Lab)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                مختبر لساني صوتي مخصص لدراسة فواصل الآيات (رؤوس الآي) التي تُبنى عليها هندسة الوقف والنغم القرآني. يستخرج المختبر الحرف الأخير ونمط القافية لكل آية من آيات القرآن الـ 6,236، ويحلل درجة التجانس الصوتي والانتظام الإيقاعي داخل كل سورة، متيحاً تصنيف السور إلى: أحادية القافية (Monorhyme)، ثنائية القافية (Birhyme)، أو متعددة القوافي (Multirhyme).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-[#B8935F]" />
                <span>أحرف الفواصل الستة المهيمنة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تاريخياً، تنتهي أكثر من 80% من آيات القرآن الكريم بواحد من ستة أحرف: النون، الميم، الألف، الراء، الدال، والياء (المجموعة في: رمانة ليد / مرادين)، وتتصدر النون والميم قائمة الفواصل المطلقة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية البلاغية والأسلوبية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                رصد تحولات الإيقاع داخل السورة الواحدة: كيف تتحول الفاصلة عند الانتقال من القصص إلى الوعد والوعيد، أو من السرد التاريخي إلى الأحكام التشريعية.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Subtabs */}
      {activeSection === 'subtabs' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الأقسام التحليلية الثلاثة في المختبر:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. شريط الفواصل التتابعي (Sequential Ribbon View)',
                desc: 'شريط لوني تتابعي يرتب آيات السورة الواحدة آيةً بآية، حيث يمثل كل مربع فاصلة آية ملونة بحسب حرف نهايتها. يكشف فورياً متى يثبت الإيقاع ومتى ينكسر أو يتحول لنغمة أخرى.'
              },
              {
                title: '2. التوزيع الإحصائي لقوافي السورة (Distribution & Dominance)',
                desc: 'مخطط بياني يوضح نسب تكرار أحرف الفواصل داخل السورة المختارة، مع مؤشر هيمنة القافية الرئيسية (Dominant Rhyme %) ومؤشر الانتظام الإيقاعي.'
              },
              {
                title: '3. أطلس فواصل القرآن الـ 114 (Atlas of Quranic Rhymes)',
                desc: 'جدول شامل يفرز ويصنف سور القرآن الـ 114 بالكامل بحسب طبيعة القافية (أحادية، ثنائية، متعددة)، مع إمكانية البحث والفرز وفق نسبة الانضباط النغمي.'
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

      {/* SECTION 3: Patterns */}
      {activeSection === 'patterns' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الأنماط الثلاثة لقوافي السور:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'السور أحادية القافية (Monorhyme Surahs):',
                desc: 'سور تنتهي جميع آياتها بنسبة 100% (أو أكثر من 90%) بحرف فاصلة واحد، مثل: سورة القمر (55 آية تنتهي بالراء)، سورة النجم والضحى وعبس (الألف المقصورة)، سورة الكوثر والعصر (الراء)، وسورة الناس (السين).'
              },
              {
                title: 'السور ثنائية القافية (Birhyme Surahs):',
                desc: 'سور يتناوب فيها حرفان مهيمنان بنسبة تقارب 95%، وأشهر نموذج لها: سورة الرحمن (تنتهي بنون وميم حصراً بتناوب معجز: «ءَالاءِ رَبِّكُمَا تُكَذِّبَانِ» و«مُدْهَآمَّتَانِ»)، وسورة مريم (تنتهي بالياء والألف ثم النون).'
              },
              {
                title: 'السور متعددة القوافي (Multirhyme Surahs):',
                desc: 'السور الطويلة والمتوسطة (كالبقرة، آل عمران، التوبة، الأنعام) التي تنتقل بين قوافي النون والميم والدال والراء وفق تنوع الموضوعات بين تشريع وقصص ومواعظ.'
              }
            ].map((p, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {p.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {p.desc}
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
            المنهجية ومعادلة الانتظام الإيقاعي:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>مؤشر هيمنة القافية الرئيسية (Rhyme Dominance Index):</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>RhymeDominance = (تكرار حرف الفاصلة الأوفر حظاً ÷ إجمالي عدد آيات السورة) × 100%</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              إذا كانت النسبة ≥ 90% تُصنف السورة كأحادية القافية، وإذا كان مجموع أعلى حرفين ≥ 85% تُصنف كثنائية القافية.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وأمثلة قرآنية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. انضباط سورة القمر التام (55 آية على الراء)',
                desc: 'كل آية في سورة القمر تنتهي بحرف الراء المشدد أو المنون الساكن («مُسْتَمِرّ»، «مُسْتَقِرّ»، «مُدَّكِر»، «نُكُر»)، مما يعطي السورة وقعاً نذيرياً صارماً.'
              },
              {
                title: '2. التناوب الموسيقي في سورة الرحمن (78 آية)',
                desc: 'تتوزع آيات الرحمن الـ 78 بين 59 آية بالنون (معظمها لازمة «تُكَذِّبَانِ») و19 آية بالميم، بنسبة انضباط ثنائي تبلغ 100%.'
              },
              {
                title: '3. تفاعلية النقر لمعاينة الآيات (Rhyme Verses Modal)',
                desc: 'النقر على أي عمود في بار تشارت الفواصل يفتح نافذة تسرد جميع الآيات المنتهية بتلك الفاصلة مع إمكانية قراءتها فورياً.'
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
              <li>• <strong>الفاصلة القرآنية تختلف عن القافية الشعرية:</strong> الفاصلة القرآنية مبنية على رؤوس الآي التوقيفية وتتسع لما لا يتسع له الشعر كتقارب النون والميم (السجع المتوازي) وجواز مد العارض للسكون.</li>
              <li>• <strong>أثر اختلاف عد الآي على الفواصل:</strong> بعض الآيات التي تعد فاصلة في الكوفي لا تعد كذلك في المدني والعكس؛ لذا ترتبط إحصاءات الفواصل بالرواية النشطة.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
