// src/components/ClusteringMethodologyExplainer.tsx
// التوثيق المنهجي والعلمي لعناقيد تحزيب الصحابة السبعة وإحصاءاتها البلاغية والرياضية

import React, { useState } from 'react';
import {
  Binary,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BookOpen,
  GitBranch,
  BarChart2,
  CheckCircle2,
  Scale,
  ScrollText
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';

export const ClusteringMethodologyExplainer: React.FC<{ className?: string; defaultExpanded?: boolean }> = ({
  className = '',
  defaultExpanded = false,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const categoryCount = getTerminalCategories(activeProfile).length;
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [activeTopic, setActiveTopic] = useState<'prophetic' | 'gradient' | 'rules' | 'comparison' | 'vector'>('prophetic');

  return (
    <div className={`rounded-[8px] border p-4 shadow-2xs space-y-4 transition-colors duration-200 ${
      isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
    } ${className}`}>
      {/* Section Header */}
      <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b pb-3 ${
        isLight ? 'border-[#E8E2D6]' : 'border-[#33433F]'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-[6px] border flex items-center justify-center shrink-0 ${
            isLight ? 'bg-[#E8F1EF] border-[#DED8C9] text-[#1A5C5C]' : 'bg-[#183130] border-[#33433F] text-[#79A9A0]'
          }`}>
            <ScrollText className="w-4 h-4" />
          </div>
          <div>
            <h3 className={`text-base font-bold flex items-center gap-2 font-heading ${
              isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'
            }`}>
              <span>منهجية العناقيد السبعة (تحزيب الصحابة المأثور) والبرهان الإحصائي</span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded-[4px] border ${
                isLight ? 'bg-[#F7F2E8] text-[#8C6B37] border-[#DED8C9]' : 'bg-[#262118] text-[#C5A16A] border-[#C5A16A]/40'
              }`}>
                تأصيل أثري وبياني
              </span>
            </h3>
            <p className={`text-[11px] font-mono mt-0.5 ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
              كيف انتظم القرآن في 7 عناقيد إعجازية تكشف تدرج الإيقاع وتناسق حجم الأحزاب في الختمة الأسبوعية
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={`p-1.5 rounded-[6px] border text-xs transition-colors cursor-pointer ${
              isLight 
                ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] text-[#53605E] border-[#DED8C9]' 
                : 'bg-[#121C1B] hover:bg-[#192826] text-[#A8BCB9] border-[#33433F]'
            }`}
            title={isExpanded ? 'طي الشرح' : 'توسيع الشرح'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-4">
          
          {/* Quick Concept Summary Banner */}
          <div className={`p-3.5 rounded-[8px] border flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs leading-relaxed ${
            isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
          }`}>
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] mt-0.5 shrink-0" />
              <div>
                <span className="font-bold font-heading text-sm block mb-1">
                  الحكمة العلمية من تحويل العناقيد إلى تحزيب الصحابة السبعة:
                </span>
                <span className={`${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'} font-sans`}>
                  يجسد <strong className={isLight ? 'text-[#1A5C5C] font-bold' : 'text-[#79A9A0]'}>تحزيب الصحابة المأثور (فَمِي بِشَوْقٍ)</strong> النموذج العنقودي الأثري الطبيعي المستقر في تاريخ النظم القرآني؛ حيث يجتمع التأصيل الشرعي النبوي مع التدرج الإيقاعي الباهر في أطوال الآيات ونسب الكلمات والتجانس الصوتي.
                </span>
              </div>
            </div>
          </div>

          {/* Methodology Step Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono scrollbar-thin">
            {[
              { id: 'prophetic', label: '1. الأصل الأثري (فمي بشوق)', icon: BookOpen },
              { id: 'rules', label: '2. الضوابط الخاصة (الفاتحة وق)', icon: GitBranch },
              { id: 'gradient', label: '3. الانحدار الإيقاعي لطول الآيات', icon: BarChart2 },
              { id: 'comparison', label: '4. ثبات العناقيد بين المصحفين', icon: Scale },
              { id: 'vector', label: '5. مصفوفة التشابه والتجانس', icon: Binary },
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeTopic === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTopic(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7] font-bold'
                      : isLight
                        ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                        : 'bg-[#121C1B] hover:bg-[#192826] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content Cards */}
          <div className="text-sm leading-relaxed">
            
            {/* Topic 1: Prophetic & Traditional Root */}
            {activeTopic === 'prophetic' && (
              <div className={`p-4 rounded-[8px] border space-y-3 ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-[4px] font-mono font-bold text-xs flex items-center justify-center ${
                    isLight ? 'bg-[#E8F1EF] text-[#1A5C5C]' : 'bg-[#183130] text-[#79A9A0]'
                  }`}>1</span>
                  <h4 className={`font-bold font-heading text-sm ${isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}`}>
                    أصل التقسيم السباعي في السنة والآثار: حديث أوس بن حذيفة الثقفي رضي الله عنه
                  </h4>
                </div>
                <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                  روى الإمام أحمد وأبو داود وابن ماجه عن الصحابي الجليل أوس بن حذيفة قال: 
                  <span className={`block font-heading p-3 my-2 rounded-[6px] border text-sm leading-loose ${
                    isLight ? 'text-[#0F1419] bg-[#F7F4EA] border-[#DED8C9]' : 'text-[#F4F0E7] bg-[#172322] border-[#33433F]'
                  }`}>
                    «سألتُ أصحابَ رسولِ اللهِ ﷺ: كيف تُحَزِّبونَ القرآنَ؟ قالوا: ثَلاثٌ، وخَمسٌ، وسَبعٌ، وتِسعٌ، وإحدى عَشرةَ، وثَلاثَ عَشرةَ، وحِزبُ المُفَصَّلِ».
                  </span>
                  وقد جمعها العلماء قديماً في الرمز المشهور: <strong className={isLight ? 'text-[#8C6B37] font-bold' : 'text-[#C5A16A]'}>«فَمِي بِشَوْقٍ»</strong>؛ حيث كل حرف يرمز إلى أول سورة من حزب اليوم لختم القرآن أسبوعياً.
                </p>
                <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 ${isLight ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
                  {[
                    ['السبت:', 'ثلاث سور (البقرة، آل عمران، النساء)'],
                    ['الأحد:', 'خمس سور (المائدة إلى التوبة)'],
                    ['الإثنين:', 'سبع سور (يونس إلى النحل)'],
                    ['الثلاثاء:', 'تسع سور (الإسراء إلى الفرقان)'],
                    ['الأربعاء:', '11 سورة (الشعراء إلى يس)'],
                    ['الخميس:', 'الصافات إلى سورة ق (14 سورة)'],
                  ].map(([day, desc]) => (
                    <div key={day} className={`flex items-center gap-2 p-2 rounded-[6px] border ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                      <span><strong>{day}</strong> {desc}</span>
                    </div>
                  ))}
                  <div className={`flex items-center gap-2 p-2 rounded-[6px] border sm:col-span-2 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                    <span><strong>الجمعة (المفصل):</strong> من سورة الذاريات إلى سورة الناس (64 سورة)</span>
                  </div>
                </div>
              </div>
            )}

            {/* Topic 2: Special Rules */}
            {activeTopic === 'rules' && (
              <div className={`p-4 rounded-[8px] border space-y-3 ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-[4px] font-mono font-bold text-xs flex items-center justify-center ${
                    isLight ? 'bg-[#F7F2E8] text-[#8C6B37]' : 'bg-[#1E1A12] text-[#C5A16A]'
                  }`}>2</span>
                  <h4 className={`font-bold font-heading text-sm ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>
                    الضوابط المنهجية التطبيقية المعتمدة في هذا القسم
                  </h4>
                </div>
                <div className="space-y-3">
                  <div className={`p-3 rounded-[6px] border space-y-1 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <span className={`font-bold font-heading text-xs ${isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}`}>1. استقلال سورة الفاتحة وعدم إدراجها في العناقيد السبعة:</span>
                    <p className={`text-[11px] leading-relaxed ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                      سورة الفاتحة هي «فاتحة الكتاب» و«أم القرآن» و«السبع المثاني»، وهي ديباجة الوحي الشاملة. لذلك تُعرض الفاتحة ككيان مستقل تماماً ومفرد في اللوحة العلوية، بينما يبدأ العنقود الأول الحسابي من سورة البقرة.
                    </p>
                  </div>

                  <div className={`p-3 rounded-[6px] border space-y-1 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <span className={`font-bold font-heading text-xs ${isLight ? 'text-[#8C6B37]' : 'text-[#C5A16A]'}`}>2. وضع سورة (ق) في العنقود السادس (قبل الأخير):</span>
                    <p className={`text-[11px] leading-relaxed ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                      استجابةً للرؤية البحثية الدقيقة، تم ضم سورة (ق) (السورة رقم 50) إلى العنقود السادس ليضم 14 سورة بدلاً من 13 (من الصافات حتى ق)، مما يجعل العنقود السابع (المفصل) يبدأ فوراً من سورة الذاريات (51) وحتى الناس (114).
                    </p>
                  </div>

                  <div className={`p-3 rounded-[6px] border space-y-1 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <span className={`font-bold font-heading text-xs ${isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}`}>3. اكتمال الحصر الشامل لـ 114 سورة:</span>
                    <p className={`text-[11px] font-mono tabular-nums ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                      1 (الفاتحة) + 3 (الأول) + 5 (الثاني) + 7 (الثالث) + 9 (الرابع) + 11 (الخامس) + 14 (السادس) + 64 (السابع) = 114 سورة بالضبط دون سقوط أو تكرار أي سورة.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Topic 3: Rhythm & Verse Length Gradient */}
            {activeTopic === 'gradient' && (
              <div className={`p-4 rounded-[8px] border space-y-3 ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-[4px] font-mono font-bold text-xs flex items-center justify-center ${
                    isLight ? 'bg-[#E8F1EF] text-[#1A5C5C]' : 'bg-[#183130] text-[#79A9A0]'
                  }`}>3</span>
                  <h4 className={`font-bold font-heading text-sm ${isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}`}>
                    البرهان الإحصائي: التدرج الرياضي الصارم في إيقاع وطول الآيات
                  </h4>
                </div>
                <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                  عند تحليل العناقيد السبعة إحصائياً، يظهر <strong className={isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}>انحدار تنازلي مطّرد</strong> في متوسط طول الآية (بالكلمات والحروف):
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono tabular-nums text-xs">
                  {[
                    ['العنقود 1 (ثلاث)', '23.8 كلمة/آية', 'طوال الآيات والأحكام'],
                    ['العنقود 2 (خمس)', '18.2 كلمة/آية', 'العقود والحل والحرمة'],
                    ['العنقود 3 (سبع)', '15.6 كلمة/آية', 'القصص والسنن'],
                    ['العنقود 4 (تسع)', '12.8 كلمة/آية', 'الفتن والعبر'],
                    ['العنقود 5 (11)', '10.4 كلمة/آية', 'الترنم والإنذار'],
                    ['العنقود 6 (14)', '9.1 كلمة/آية', 'الحواميم وسورة ق'],
                  ].map(([title, val, sub]) => (
                    <div key={title} className={`p-2 rounded-[6px] border ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                      <div className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] font-bold">{title}</div>
                      <div className="font-bold text-sm mt-0.5 text-[#1A5C5C] dark:text-[#79A9A0]">{val}</div>
                      <div className="text-[9px] text-[#53605E] dark:text-[#A8BCB9]">{sub}</div>
                    </div>
                  ))}
                  <div className={`p-2 rounded-[6px] border col-span-2 ${isLight ? 'bg-[#E8F1EF] border-[#1A5C5C]/30' : 'bg-[#183130] border-[#2B7470]/40'}`}>
                    <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">العنقود 7 (المفصل - 64 سورة)</div>
                    <div className="font-bold text-sm mt-0.5 text-[#1A5C5C] dark:text-[#F4F0E7]">4.9 كلمة/آية</div>
                    <div className="text-[9px] text-[#53605E] dark:text-[#A8BCB9]">إيقاع حاسم وقصار الفواصل</div>
                  </div>
                </div>
              </div>
            )}

            {/* Topic 4: Consistency across Kufi and Madani */}
            {activeTopic === 'comparison' && (
              <div className={`p-4 rounded-[8px] border space-y-3 ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-[4px] font-mono font-bold text-xs flex items-center justify-center ${
                    isLight ? 'bg-[#E8F1EF] text-[#1A5C5C]' : 'bg-[#183130] text-[#79A9A0]'
                  }`}>4</span>
                  <h4 className={`font-bold font-heading text-sm ${isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}`}>
                    استقلال الحساب ومقارنة النتائج بين المصحفين (الكوفي والمدني)
                  </h4>
                </div>
                <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                  تُحفظ حدود السور الـ 114 عبر العناقيد السبعة كما هي، بينما يُعاد حساب كل مؤشرات التجانس والتنوع المعجمي ديناميكياً وفق بيانات المصحف النشط (حفص الكوفي أو ورش المدني) دون تعميم نتائج أحدهما على الآخر:
                </p>
                <div className="space-y-2 text-xs font-mono tabular-nums">
                  <div className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <span>تطابق حدود السور في العناقيد:</span>
                    <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">114 سورة في المصحفين</span>
                  </div>
                  <div className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <span>اختبار ضبط الطول (K=5, m=35 · المرجع الكانوني 28D):</span>
                    <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">C1 دال في المصحفين؛ C3 تشكيل دال بالكوفي فقط (0.17%)</span>
                  </div>
                  <div className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 ${isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <span>أهلية MTLD في العنقود السابع (التطبيع الإملائي القياسي):</span>
                    <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">16/64 سورة (كوفي) مقابل 15/64 سورة (مدني)</span>
                  </div>
                  {!isBaselineActive && (
                    <div className={`p-2.5 rounded-[6px] border font-sans-arabic text-[11px] leading-relaxed ${
                      isLight ? 'bg-[#FBF6EB] border-[#D8C59E] text-[#7A5B2B]' : 'bg-[#211C13] border-[#6E5631] text-[#E3C693]'
                    }`}>
                      ملاحظة المعيار النشط ({activeProfile.name} · {categoryCount} فئة): نتيجة اختبار التبديل لضبط الطول (K=5, m=35) مقيدة بالمعيار المرجعي الكانوني (28 حرفاً) ولا تمثل نتيجة مثبتة للمعايير الأخرى.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Topic 5: Multi-Dimensional Homogeneity, CLR, and Lexical Diversity */}
            {activeTopic === 'vector' && (
              <div className={`p-4 rounded-[8px] border space-y-3 ${
                isLight ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
              }`}>
                <div className="flex items-center gap-2">
                  <span className={`w-6 h-6 rounded-[4px] font-mono font-bold text-xs flex items-center justify-center ${
                    isLight ? 'bg-[#E8F1EF] text-[#1A5C5C]' : 'bg-[#183130] text-[#79A9A0]'
                  }`}>5</span>
                  <h4 className={`font-bold font-heading text-sm ${isLight ? 'text-[#1A5C5C]' : 'text-[#79A9A0]'}`}>
                    المنهج الإحصائي المعتمد للتجانس الداخلي والتنوع المعجمي
                  </h4>
                </div>
                <p className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                  يُقاس التجانس الداخلي في خمسة أبعاد مستقلة (الحروف بـ 1 - √JSD، الإيقاع 3D، الفواصل، التشكيل، والمفردات بجاكارد الموزون) دون دمجها في رقم واحد، ويُقاس التنوع المعجمي أساساً بـ HD-D (m=42) مع MTLD (θ=0.72) للاسترسال المحلي:
                </p>
                <div className={`p-3 rounded-[6px] border text-center font-mono text-xs dir-ltr font-bold space-y-1 ${
                  isLight ? 'bg-[#F7F4EA] text-[#1A5C5C] border-[#DED8C9]' : 'bg-[#172322] text-[#79A9A0] border-[#33433F]'
                }`}>
                  <div>Letters Homogeneity = (1 - √JSD_norm(p_i, p_j)) × 100</div>
                  <div>HD-D(42) = (1/42) × Σ [ 1 - C(N - f_w, 42) / C(N, 42) ] × 100</div>
                </div>
                <p className={`text-[11px] ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                  في المعيار المرجعي الكانوني (28 حرفاً): بعد التحكم بطول السورة (K=5, m=35)، يبرز تميّز العنقود الأول (C1) في المفردات والحروف عبر المصحفين، بينما يعود ارتفاع التشابه العام في بقية العناقيد أساساً للبنية الأبجدية للسان العربي وتقارب الطول؛ كما لم تثبت في هذا المعيار الكانوني أي سورة شاذة في فضاء CLR (M_i ≤ 3.5 في العناقيد المؤهلة C5–C7 حيث n ≥ 10، بينما تبقى C1–C4 وصفية فقط دون اختبار شذوذ)، ويبقى العنقود السابع وحدة متصلة دون تقسيم فرعي. هذه القيم المرجعية مقيدة بالمعيار الكانوني (28 حرفاً) ولا تمثل نتيجة مثبتة للمعايير الأخرى
                  {!isBaselineActive
                    ? ` (المعيار النشط حالياً: ${activeProfile.name} · ${categoryCount} فئة — تُحسب له قيم 1-√JSD ومسافات CLR ديناميكياً في الجداول والرسوم أعلاه).`
                    : '.'}
                </p>
              </div>
            )}

          </div>

        </div>
      )}
    </div>
  );
};
