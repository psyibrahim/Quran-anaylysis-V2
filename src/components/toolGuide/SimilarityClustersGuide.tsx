/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Similarity Clusters & 2D Projection Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Layers,
  Sparkles,
  Scale,
  Compass,
  AlertTriangle,
  ScatterChart,
  SlidersHorizontal,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { SAHABA_CLUSTERS } from '../../data/sahabaClusters';

type ClustersGuideSection = 'overview' | 'sahaba_clusters' | 'controls' | 'methodology' | 'scenarios' | 'caveats';

export const SimilarityClustersGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { activeMushaf } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<ClustersGuideSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف العنقودي', icon: Layers },
          { id: 'sahaba_clusters', label: 'عناقيد مصحف الصحابة التراثية', icon: Compass },
          { id: 'controls', label: 'خيارات العرض والتصفية', icon: SlidersHorizontal },
          { id: 'methodology', label: 'المنهجية وتجميع البيانات', icon: Scale },
          { id: 'scenarios', label: 'تطبيقات وأنماط التجمع', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as ClustersGuideSection)}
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
              <Layers className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو مختبر «عناقيد التشابه والتوزيع الفضائي» (Similarity Clusters)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة الإحصائية المتقدمة لتجميع سور القرآن الكريم الـ 114 في عناقيد متجانسة (Clustering). يعتمد المختبر على خطين تحليليين متكاملين: (1) <strong>التحليل العنقودي الرياضي الحديث:</strong> إسقاط السور في فضاء ثنائي الأبعاد ورصد السور التي تتكتل معاً لاشتراكها في صفات حرفية ومعجمية متماثلة، و(2) <strong>عناقيد مصحف الصحابة التراثية:</strong> دراسة الأقسام الأربعة الكبرى المأثورة في تقسيم المصحف (السبع الطوال، المئين، المثاني، والمفصل).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[#B8935F]" />
                <span>عناقيد الصحابة الكبرى:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                استناداً للحديث النبوي: «أُعطيتُ مكانَ التوراةِ السبعَ الطِّوال، وأُعطيتُ مكانَ الزبورِ المِئين، وأُعطيتُ مكانَ الإنجيلِ المَثاني، وفُضِّلتُ بالمُفَصَّل»، يدرس المختبر الخصائص الإحصائية لكل قسم من هذه الأقسام الأربعة بدقة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>الغاية التحليلية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                التحقق مما إذا كانت الأقسام التراثية المأثورة تمثل بالفعل مجموعات إحصائية ذات خصائص متباينة في الكثافة المعجمية وطول الآيات وتوزيع الحروف.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Sahaba Clusters */}
      {activeSection === 'sahaba_clusters' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الأقسام الأربعة لمصحف الصحابة:
          </h4>

          <div className="space-y-3">
            {[
              {
                name: '1. السبع الطوال (The Seven Long Surahs):',
                desc: 'من سورة البقرة إلى التوبة (أو يونس). تمثل نحو ثلث القرآن الكريم، وتتميز بآياتها الطويلة وتفصيل الأحكام التشريعية والتاريخية.'
              },
              {
                name: '2. المِئِين (Surahs with ~100 Verses):',
                desc: 'السور التي تزيد آياتها على مائة آية أو تقاربها (من يونس إلى الشعراء تقريباً)، وتمتاز بسرد قصص الأنبياء والتأمل في سنن الأمم.'
              },
              {
                name: '3. المَثاني (The Oft-Repeated Pairs):',
                desc: 'السور التي ثنّت المئين وتليها في الطول (تقريباً من النمل إلى الحجرات)، حيث تتكرر فيها المواعظ والعبر والأمثال.'
              },
              {
                name: '4. المُفَصَّل (The Distinct / Short Surahs):',
                desc: 'من سورة ق (أو الحجرات) إلى سورة الناس. سُمي مفصلاً لكثرة الفصل بين سوره بالبسملة، وينقسم إلى: طوال المفصل، أوساط المفصل، وقصار المفصل.'
              }
            ].map((c, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {c.name}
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
            أدوات التصفية وعرض العناقيد:
          </h4>
          <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
            تصفية السور وفق عنقود الصحابة المختار، مع استعراض بطاقات تفصيلية توضح متوسطات الكلمات، الحروف، ونسب التنوع المعجمي لكل عنقود، مع إمكانية فرز سور العنقود وعزلها للدراسة المستقلة.
          </p>
        </div>
      )}

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            المنهجية: المتوسطات الإحصائية لكل عنقود:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>مؤشرات المقارنة بين العناقيد:</span>
            </h5>
            <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              <p>• <strong>متوسط طول الآية:</strong> ينحدر بانتظام من الطوال (~22 كلمة/آية) إلى المفصل (~8 كلمات/آية).</p>
              <p>• <strong>معدل التنوع المعجمي TTR:</strong> يرتفع باطراد عكسي من الطوال (~35%) إلى المفصل (~75%).</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات ومقارنات عنقودية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. المفصل مقابل السبع الطوال: التباين في بنية الآيات',
                desc: 'مقارنة قسم المفصل (65 سورة) بالسبع الطوال (7 سور) تكشف أن قسم المفصل يحوي عدداً أكبر من السور ولكن بكلمات أقل، مع قفزة هائلة في تنوع الإيقاع النغمي.'
              },
              {
                title: '2. سورة الفاتحة — عنقود مستقل أم رأس السبع الطوال؟',
                desc: 'دراسة موقع الفاتحة الاستثنائي في التصنيف التراثي كأم الكتاب ومفتاح المصحف.'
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
              <li>• <strong>حدود الأقسام التراثية مرنة اصطلاحاً:</strong> اختلف علماء التراث في بداية ونهاية بعض الأقسام (كالخلاف هل يبدأ المفصل من الحجرات أو من سورة ق)؛ لذا يقدم المختبر التقسيم الأكثر شهرة ومأثورية مع بيان مرونته.'</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
