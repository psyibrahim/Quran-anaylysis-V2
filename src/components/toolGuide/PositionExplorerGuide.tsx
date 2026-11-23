/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Quranic Position & Absolute Coordinates Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Compass,
  Hash,
  Sparkles,
  SlidersHorizontal,
  AlertTriangle
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

type PositionGuideSection = 'overview' | 'coordinates' | 'modes' | 'scenarios' | 'caveats';

export const PositionExplorerGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeSection, setActiveSection] = useState<PositionGuideSection>('overview');

  return (
    <div className="space-y-6 text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والمفهوم الرياضي', icon: Compass },
          { id: 'coordinates', label: 'الإحداثيات الثلاثية المطلقة', icon: Hash },
          { id: 'modes', label: 'أنماط الاستعلام والبحث', icon: SlidersHorizontal },
          { id: 'scenarios', label: 'تطبيقات وشواهد عملية', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as PositionGuideSection)}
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
              <Compass className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                ما هو «مستكشف المواضع القرآنية والفهارس المطلقة»؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                هو الأداة الطبوغرافية الرقمية للقرآن الكريم. يتعامل مع النص القرآني كشريط بيانات مستمر متصل خاضع لنظام إحداثيات خطي دقيق (Linear Coordinate System). ترقم الأداة كل حرف من الحرف رقم 1 إلى الحرف الأخير في المصحف المختار، وكل كلمة من الكلمة 1 إلى الكلمة الأخيرة، وكل آية من 1 إلى آخر آية في عدّ المصحف النشط (6,236 في الكوفي و6,214 في المدني)، متيحةً الاستعلام العكسي الفوري وتحديد مواقع الحروف والكلمات والآيات وفهارسها المطلقة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Hash className="w-4 h-4 text-[#B8935F]" />
                <span>نطاق الفهرسة الثلاثية الحتمية:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                1. <strong>فهرس الحروف المطلق (1..325,754 في الكوفي / 1..325,242 في المدني):</strong> موضع كل محرف في مسار المصحف المختار كاملاً.
                <br />2. <strong>فهرس الكلمات المطلق (1..77,430 في الكوفي / 1..77,425 في المدني):</strong> موضع كل لفظة معجمية.
                <br />3. <strong>فهرس الآيات المطلق (1..6,236 في الكوفي / 1..6,214 في المدني):</strong> موضع كل آية بالنسبة للمصحف المختار كاملاً.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#B8935F]" />
                <span>المشكلة البحثية التي تحلها الأداة:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                إنهاء الجدل والخلط في تحديد مواضع الكلمات والحروف، وتوفير مرجع قطعي للباحثين في التوزيعات التراكمية، ومواضع الكلمات النادرة، وحساب المسافات والفهارس بين السور والآيات بدقة تامة.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Coordinates */}
      {activeSection === 'coordinates' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الإحداثيات الثلاثية المطلقة والنسبية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'الإحداثي العام (Global Absolute Coordinate)',
                desc: 'رقم ترتيبي مستمر من بداية سورة الفاتحة (الحرف 1، الكلمة 1، الآية 1) حتى نهاية سورة الناس دون انقطاع، مما يمكن من تحديد الموقع الدقيق لأي عنصر كإحداثي فيزيائي.'
              },
              {
                title: 'الإحداثي المحلي داخل السورة (Local Surah Coordinate)',
                desc: 'موقع العنصر بالنسبة للسورة الحالية (مثل الكلمة رقم 45 من سورة يوسف، أو الحرف رقم 320 من سورة مريم).'
              },
              {
                title: 'الإحداثي الموضعي داخل الآية (Intra-Verse Position)',
                desc: 'موقع الكلمة أو الحرف داخل متن الآية المحددة (مثل الكلمة الثالثة من الآية 19 في سورة الكهف).'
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

      {/* SECTION 3: Search Modes */}
      {activeSection === 'modes' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            أنماط الاستعلام الخمسة المدعومة:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. استعلام موضع الحرف (Character Index Query)',
                desc: 'إدخال رقم الحرف (مثلاً 162,877) -> يستخرج المحرك الحرف، السورة، الآية، موقعه داخل الآية، وسياق الكلمة الحاضنة.'
              },
              {
                title: '2. استعلام موضع الكلمة (Word Index Query)',
                desc: 'إدخال رقم الكلمة (مثلاً 38,715) -> يستخرج نص الكلمة، الآية، السورة، وموضعها الإحصائي الدقيق.'
              },
              {
                title: '3. استعلام موضع الآية (Verse Index Query)',
                desc: 'إدخال رقم الآية المطلق (مثلاً 2,179) -> يستخرج اسم السورة، رقم الآية النسبي، ونصها الكامل مع عدد كلماتها وحروفها.'
              },
              {
                title: '4. استعلام نص الكلمة وحصر المواضع (Word Text Search)',
                desc: 'كتابة أي كلمة (مثل «وليتلطف» أو «الرحمن») -> يستعرض جدولاً تفصيلياً بجميع مواضع ورودها وفهارسها المطلقة في القرآن.'
              },
              {
                title: '5. استعلام النطاق والمجال (Range Query)',
                desc: 'تحديد نقطة بداية ونهاية (مثلاً من الكلمة 10,000 إلى 12,000) -> يحلل المقطع ويحسب كثافته الحرفية وخصائصه الإحصائية.'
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


      {/* SECTION 5: Scenarios */}
      {activeSection === 'scenarios' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            تطبيقات وشواهد بحثية عملية:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. فحص موضع كلمة «وَلْيَتَلَطَّفْ» في سورة الكهف',
                desc: 'البحث عن كلمة «وليتلطف» في وضع استعلام النص يظهر موضعها الدقيق في الكهف: 19، ويكشف بعدها عن بداية النصف الثاني من المصحف.'
              },
              {
                title: '2. حساب البعد بين فواتح السور',
                desc: 'استخدام استعلام النطاق لحساب المسافة الدقيقة بين فواتح الحواميم السبع (غافر، فصلت، الشورى، الزخرف، الدخان، الجاثية، الأحقاف).'
              },
              {
                title: '3. رصد الكلمات النادرة ومسافات تكرارها',
                desc: 'البحث عن كلمات لم ترد إلا مرتين في القرآن (مثل «سَلْسَبِيلًا») ومعرفة المسافة بالحروف والكلمات بين الموضعين.'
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
              <li>• <strong>فهرس الحروف نسبي للمعيار النشط:</strong> عند احتساب الألفات الخنجرية يزاح فهرس كل حرف في القرآن بمقدار الخنجريات السابقة له؛ لذا يجب توثيق المعيار النشط عند الاستشهاد بأي فهرس حرفي.</li>
              <li>• <strong>الحذر من الإعجاز العددي التعسفي:</strong> الإحداثيات الرياضية هي أدوات وصفية هندسية قطعية لتوثيق النص، ولا يجوز بناء نبوءات أو استنتاجات غيبية على تطابق الأرقام.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
