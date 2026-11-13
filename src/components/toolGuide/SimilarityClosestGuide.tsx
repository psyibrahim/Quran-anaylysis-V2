/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Closest Surahs Finder Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Sparkles,
  Search,
  Scale,
  Compass,
  AlertTriangle,
  Layers,
  SlidersHorizontal,
  GitCompare,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';

type ClosestGuideSection = 'overview' | 'knn_concept' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const SimilarityClosestGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<ClosestGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف', icon: Sparkles },
          { id: 'knn_concept', label: 'مفهوم الجوار الإحصائي K-NN', icon: Search },
          { id: 'controls', label: 'خيارات التصفية والمعايير', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية والمعادلات الست', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وأزواج الجوار', icon: GitCompare },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as ClosestGuideSection)}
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
                ما هي أداة «مستكشف أقرب السور إحصائياً» (Closest Surahs Finder)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                أداة استكشافية متقدمة تجيب عن السؤال البحثي المباشر: <strong>«ما هي السور الأكثر قرباً وشبهاً بالسورة (س) في كامل القرآن الكريم؟»</strong>. بدلاً من البحث في مصفوفة الـ 114×114 المعقدة، تتيح هذه الأداة اختيار سورة واحدة، ليقوم المحرك بحساب مسافات التشابه بينها وبين السور الـ 113 الأخرى، واستخراج أقرب 5 أو 10 سور (K-Nearest Neighbors) وفق معايير متعددة قابلة للتبديل الفوري.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Search className="w-4 h-4 text-[#B8935F]" />
                <span>خوارزمية الجار الأقرب (K-NN):</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                ترتب الأداة السور تنازلياً بحسب معامل التشابه (من 0% إلى 100%)، وتبرز الفارق بين الجار الأول والثاني، مع زر لمقارنة السورة فورياً في مقارن السور.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-[#B8935F]" />
                <span>تعدد المعايير المنهجية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                قد تكون سورة هي الأقرب حرفياً لسورة أخرى (تطابق الحروف الـ 28)، لكنها ليست الأقرب معجمياً (مفردات مشتركة) أو إيقاعياً (فواصل الآيات)؛ لذا توفر الأداة التبديل بين 6 معايير مستقلة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: KNN Concept */}
      {activeSection === 'knn_concept' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            مفهوم الجوار الإحصائي K-Nearest Neighbors:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'تحديد مركز الجوار (The Anchor Surah):',
                desc: 'السورة التي يختارها الباحث لتكون النقطة المركزية في الفضاء الرياضي ذي الـ 28 بعداً (متجه تكرارات الحروف) أو الفضاء المعجمي.'
              },
              {
                title: 'حساب المسافة الإقليدية وزاوية جيب التمام:',
                desc: 'يقيس المحرك الزاوية بين متجه السورة المركزية ومتجهات باقي سور القرآن. الزاوية الصفرية تعني تطابقاً تاماً (تشابه 100%).'
              },
              {
                title: 'فرز الجيران واستخراج بطاقات الشبه:',
                desc: 'عرض بطاقات السور الأقرب مع مؤشر نسبة الشبه، وتحديد المشترك اللفظي والصوتي، وشارة زمن النزول.'
              }
            ].map((k, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {k.title}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {k.desc}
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
            خيارات التصفية وأدوات التحكم:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            محدد السورة المركزية لاختيار أي سورة من 1 إلى 114، محدد معيار الشبه (الحروف، الكلمات، الفواصل، الطول، الرادار، أو المعيار المركب)، ومحدد عدد الجيران المطلوب عرضهم (أقرب 5، 10، أو 20 سورة)، مع إمكانية حصر البحث داخل السور المكية أو المدنية فقط.
          </p>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية: المعايير الستة المعتمدة لحساب القرب:
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              { id: '1. تشابه الحروف (Cosine on Letters)', desc: 'جيب التمام لمتجهات تكرار الحروف الـ 28 المطبّعة نسبياً.' },
              { id: '2. تشابه المفردات (Jaccard on Words)', desc: 'معامل جاكارد لتقاطع واتحاد المعجم بعد استبعاد كلمات الربط.' },
              { id: '3. تشابه الفواصل (Verse Endings)', desc: 'درجة تماثل أصوات ونغمات رؤوس الآيات.' },
              { id: '4. تقارب الحجم والطول (Length Proximity)', desc: 'النسبة بين أطوال السور بالآيات والكلمات.' },
              { id: '5. التقارب الصوتي الراداري (Phonetic Distance)', desc: 'المسافة الإقليدية بين أوزان صفات الحروف (همس، جهر، قلقلة).' },
              { id: '6. المعيار المركب الموزون (Composite Metric)', desc: 'دمج المعايير الخمسة بأوزان متوازنة تعطي البصمة المتكاملة.' }
            ].map((m, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {m.id}
                </h5>
                <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  {m.desc}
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
            تطبيقات وأزواج الجوار البارزة:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. الجار الأقرب لسورة الفاتحة',
                desc: 'يكشف المحرك عن تقارب وثيق بين سورة الفاتحة وسور مثل الإخلاص والفلق من حيث توازن الحروف ونسب التكرار.'
              },
              {
                title: '2. جيران سورة غافر (أول الحواميم)',
                desc: 'تتصدر سورة فصلت والشورى قائمة أقرب السور لغافر بنسبة تطابق تفوق 97% في معيار الحروف والمعيار المركب.'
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
              <li>• <strong>القرب الرياضي نسبي للمعيار المختار:</strong> قد تكون سورة هي الأقرب وفق معيار تكرار الحروف، لكنها تبتعد في معيار المفردات؛ لذا لا يُطلق حكم عام بالقرب دون تخصيص المعيار المستخدم.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
