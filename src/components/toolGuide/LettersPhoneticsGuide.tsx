/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Phonetic Radar Analysis Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Radar,
  Volume2,
  Scale,
  Sparkles,
  Layers,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  Music,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type PhoneticsGuideSection = 'overview' | 'qualities' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const LettersPhoneticsGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeSection, setActiveSection] = useState<PhoneticsGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والأساس الصوتي', icon: Volume2 },
          { id: 'qualities', label: 'صفات الحروف ومحاور الرادار', icon: Layers },
          { id: 'controls', label: 'أدوات التحكم والعرض', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية والحساب الرياضي', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات صوتية ومقارنات', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as PhoneticsGuideSection)}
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
              <Volume2 className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو مختبر «الخصائص الصوتية ومخطط الرادار التجويدي» (Phonetics Lab)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة التي تنقل التحليل القرآني من العد الحرفي الصامت إلى الفضاء الصوتي النطقي (Acoustic & Phonetic Space). تُصنّف الأداة حروف كل سورة وفق صفات الحروف التجويدية التراثية (الهمس والجهر، الشدة والرخاوة والتوسط، الاستعلاء والاستفال، الإطباق والانفتاح، القلقلة، الصفير، اللين، والغنة)، وتجسدها في مخطط راداري متعدد الأبعاد (Radar Chart) يعكس البصمة الصوتية الدقيقة للسورة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Music className="w-4 h-4 text-[#B8935F]" />
                <span>الأساس التراثي العلمي:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تستند تصنيفات الصفات إلى مقدمة ابن الجزري وعلم التجويد وأصوات العربية لسيبويه وابن جني، حيث يُربط كل حرف بصفاته الصوتية الذاتية اللازمة التي تميزه عن غيره.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية البلاغية والأسلوبية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                كشف التوافق المعجز بين المعنى والغلاف الصوتي: فالسور ذات المشاهد القيامية والإنذارية تتضخم فيها أقطار الشدة والقلقلة والاستعلاء، بينما تتسع أقطار اللين والرخاوة في سور الرحمة والسكينة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Qualities */}
      {activeSection === 'qualities' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            صفات الحروف ومحاور مخطط الرادار:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. الجهر مقابل الهمس (Vocal Fold Vibration):',
                desc: 'حروف الهمس العشرة المجمعة في «فحثه شخص سكت» (ف، ح، ث، هـ، ش، خ، ص، س، ك، ت) التي يجري معها النَفَس، مقابل بقية الحروف المجهورة الـ 18.'
              },
              {
                title: '2. الشدة مقابل الرخاوة والتوسط (Sound Interruption):',
                desc: 'حروف الشدة الثمانية «أجد قط بكت» التي ينحبس معها الصوت، وحروف التوسط الخمسة «لن عمر»، وحروف الرخاوة الـ 15 التي يجري معها الصوت.'
              },
              {
                title: '3. الاستعلاء مقابل الاستفال (Tongue Elevation):',
                desc: 'حروف الاستعلاء والتفخيم السبعة «خص ضغط قظ» التي يرتفع معها أقصى اللسان إلى الحنك الأعلى، مقابل الحروف المستفلة المرققة.'
              },
              {
                title: '4. الإطباق مقابل الانفتاح (Tongue Adhesion):',
                desc: 'أقوى الحروف صوتاً وأشدها تفخيماً الأربعة: (ص، ض، ط، ظ)، حيث ينطبق اللسان على الغار الأعلى.'
              },
              {
                title: '5. الصفات التكميلية الخاصة:',
                desc: 'القلقلة «قطب جد»، الصفير (ص، ز، س)، الغنة (الميم والنون)، الانحراف (اللام والراء)، التفشي (الشين)، والاستطالة (الضاد).'
              }
            ].map((q, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {q.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {q.desc}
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
            خيارات العرض والمقارنة الرادارية:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            يتيح المختبر اختيار سورة واحدة لعرض بصمتها الرادارية المستقلة مع خط مرجعي لمتوسط القرآن كاملاً (Baseline Baseline Reference)، أو تراكب سورتين لمقارنة التباين الصوتي بينهما بصرياً.
          </p>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية وحساب محاور الرادار:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>معادلة وزن الصفة الصوتية:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono mt-2 leading-relaxed">
              <p>Score(Quality) = (مجموع تكرارات الحروف التي تحمل الصفة في السورة ÷ إجمالي حروف السورة) × 100%</p>
            </div>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              تُقاس كل صفة كنسبة مئوية من 0 إلى 100%، مما يسمح بتمثيل كافة الصفات على مقياس قطري نصف قطري موحد في الرادار.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات ومقارنات صوتية بارزة:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. سورة العاديات — أصوات الصهيل والقدح والركض',
                desc: 'تضخم هائل في محاور القلقلة «قطب جد» والصفير والهمس («فَالْمُورِيَاتِ قَدْحًا»، «فَالْمُغِيرَاتِ صُبْحًا») بما يطابق صوتياً مشهد الخيل المغيرة.'
              },
              {
                title: '2. سورة مريم — رادار اللين والهمس',
                desc: 'اتساع غير مسبوق في محاور الرخاوة واللين والهمس بما يلائم جرس الدعاء الخفي والمناجاة («ذِكْرُ رَحْمَتِ رَبِّكَ عَبْدَهُ زَكَرِيَّا * إِذْ نَادَى رَبَّهُ نِدَاءً خَفِيًّا»).'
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
              <li>• <strong>صفات الحروف ليست مستقلة إحصائياً:</strong> الحرف الواحد يحمل أكثر من صفة (فالطاء مثلاً مجهورة، شديدة، مستعلية، مطبقة، ومقلقلة)؛ وبالتالي فإن ارتفاع تكرار حرف الطاء سيرفع أقطاراً متعددة في الرادار تلقائياً.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
