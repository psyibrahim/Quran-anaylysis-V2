/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Word Comparator Academic & Operational Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 */

import React, { useState } from 'react';
import {
  Layers,
  Search,
  Scale,
  Sparkles,
  SlidersHorizontal,
  Compass,
  AlertTriangle,
  FileSpreadsheet,
  SplitSquareVertical,
  CheckCircle2
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';

type WordComparatorSection = 'overview' | 'match_modes' | 'controls' | 'methodology' | 'presets' | 'caveats';

export const WordComparatorGuide: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeSection, setActiveSection] = useState<WordComparatorSection>('overview');

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        !isDark ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'التعريف والهدف البحثي', icon: Layers },
          { id: 'match_modes', label: 'نمطا البحث الموحدان', icon: Search },
          { id: 'controls', label: 'الاستبعاد الدقيق والتصفية', icon: SlidersHorizontal },
          { id: 'methodology', label: 'قواعد الإملاء ورسم المصحف', icon: Scale },
          { id: 'presets', label: 'الحزم الجاهزة والشواهد', icon: Sparkles },
          { id: 'caveats', label: 'المحاذير المنهجية', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as WordComparatorSection)}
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
                ما هي «أداة مقارنة الكلمات البحثية المحايدة» (Word Comparator Lab)؟
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                أداة معجمية متقدمة تتيح إجراء مقارنات متزامنة بين كلمتين أو مجموعة كلمات قرآنية عبر المصحف كاملاً. صُممت الأداة بمنهجية حيادية صارمة تمكن الباحث من فحص دعاوى التقابل والتكرار العددي (مثل الدنيا والآخرة، الشمس والقمر)، مع إبراز سياق كل شاهد قرآني عبر نمطي البحث الموحدين فقط: البحث الإملائي ورسم المصحف الحقيقي.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <Search className="w-4 h-4 text-[#B8935F]" />
                <span>التحكم الدقيق في قواعد البحث:</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                الاختيار الواضح بين «البحث الإملائي» (مع 6 ضوابط مستقلة وحفظ مجموعات إعدادات) و«رسم المصحف الحقيقي» الذي يحافظ على الفروق الرسمية مع تجاهل الحركات دائماً.
              </p>
            </div>

            <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#B8935F]" />
                <span>الاستبعاد الفردي على مستوى الشاهد (Granular Token Exclusion):</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                ميزة نوعية فريدة: إذا رغب الباحث في استبعاد موضع محدد (مثلاً كلمة «دنيا» الواردة صفة لا اسماً كقوله «الْحَيَاةَ الدُّنْيَا» في موضع معين)، يمكنه استبعاد ذلك الشاهد بنقرة واحدة لتنقية العينة فورياً دون تشويه المتن الأصلي.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Match Modes */}
      {activeSection === 'match_modes' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            نمطا البحث المعتمدان في التطبيق:
          </h4>

          <div className="space-y-3">
            {[
              {
                mode: '1. البحث الإملائي (orthographic):',
                desc: 'يبحث وفق قواعد التطبيع الإملائي القابلة للتخصيص المستقل عبر 6 ضوابط: توحيد الألفات (أ/إ/آ/ٱ → ا)، توحيد كراسي الهمزة (ؤ/ئ/ـٔ)، توحيد التاء المربوطة مع الهاء، توحيد الألف المقصورة مع الياء، تجاهل التشكيل والعلامات القرآنية، والاختيار بين البحث الجزئي داخل الكلمات أو مطابقة الكلمة الكاملة، مع إمكانية حفظ مجموعات الإعدادات واستعادتها.'
              },
              {
                mode: '2. رسم المصحف الحقيقي (mushaf_rasm):',
                desc: 'يبحث مباشرة في الرسم العثماني التوقيفي للمصحف النشط (حفص أو ورش) محافظاً على ألف الوصل (ٱ) والألف الخنجرية (ـٰ) والياء الممالة (ے) والتاء المبسوطة والمربوطة؛ ويكون حساساً للحركات والشدة عند كتابتها في الاستعلام ويتجاهلها عند غيابها، مع دعم البحث الجزئي داخل الكلمات.'
              }
            ].map((m, idx) => (
              <div 
                key={idx}
                className={`p-3.5 rounded-xl border ${isDark ? 'bg-[#142625] border-[#235251]' : 'bg-[#FAF8F2] border-[#DED8C9]'}`}
              >
                <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1">
                  {m.mode}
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
            أدوات التصفية والاستبعاد والتصدير:
          </h4>

          <div className="space-y-3">
            {[
              {
                title: 'شريط الكلمات المقارنة (Comparison Tokens Bar):',
                desc: 'إضافة وإزالة أي عدد من الكلمات، مع تخصيص لون تمييزي لكل كلمة يظهر في مخطط الأعمدة وجدول الشواهد وسياق الآيات.'
              },
              {
                title: 'جدول الشواهد وسياق الآيات (Concordance Table):',
                desc: 'يعرض كل شاهد قرآني في بطاقة تشمل اسم السورة ورقم الآية، ونص الآية مع تظليل الكلمة المستخرجة باللون المحدد، وزر الانتقال الفوري لقارئ المصحف.'
              },
              {
                title: 'لوحة الاستبعادات (Exclusions Drawer):',
                desc: 'سجل شفاف لكل موضع تم استبعاده يدوياً مع إمكانية استعادته بضغطة زر وتحديث الإحصاءات فورياً.'
              },
              {
                title: 'تصدير التقرير العلمي كملف CSV:',
                desc: 'تنزيل ملف إكسل/CSV كامل يوثق قائمة الشواهد، أرقام الآيات، ونمط البحث المستخدم (إملائي أو رسم المصحف الحقيقي) وتكرارات السور لتوثيق الأوراق البحثية.'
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

      {/* SECTION 4: Methodology */}
      {activeSection === 'methodology' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            منهجية الفصل بين التطبيع الإملائي ورسم المصحف الحقيقي:
          </h4>

          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#162E2D] border-[#235251]' : 'bg-[#F4F0E7] border-[#DED8C9]'}`}>
            <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>سلامة البيانات الأصلية وربط المواضع (Provenance):</span>
            </h5>
            <ul className="space-y-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] mt-2 leading-relaxed">
              <li>• <strong>عدم المساس بالمتن:</strong> تبقى بيانات المصحف الأصلية (حفص 6,236 آية وورش 6,214 آية) محفوظة كما هي دون أي تعديل، ويُحفظ الموضع الحقيقي لكل حرف وكلمة في الآية عند التطبيع.</li>
              <li>• <strong>المَدّة العثمانية والألف الخنجرية في البحث الإملائي:</strong> يعالج المحرك المد العثماني (مثل «ءَا» في «ٱلْءَاخِرَةِ» و«ٱلْقُرْءَانَ») والألف الخنجرية ليمكن العثور عليها بالكتابة الإملائية «الآخرة» و«القرآن» دون دمج كلمات مختلفة.</li>
              <li>• <strong>حفظ الحزم الباحثية:</strong> يستطيع الباحث تخصيص كل قاعدة إملائية على حدة وحفظ مجموعات إعدادات مخصصة محلياً للعودة إليها لاحقاً.</li>
            </ul>
          </div>
        </div>
      )}

      {/* SECTION 5: Presets */}
      {activeSection === 'presets' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
            الحزم البحثية الجاهزة (Presets):
          </h4>

          <div className="space-y-3">
            {[
              {
                title: '1. حزمة «الدنيا والآخرة»',
                desc: 'فحص التكرارات المتقابلة للمصطلحين ومواضع ورودهما متلازمين في الآية نفسها مقابل ورودهما منفردين.'
              },
              {
                title: '2. حزمة «الشمس والقمر»',
                desc: 'مقارنة تكرار الشمس والقمر عبر السور المكية والمدنية وآيات التسخير والكون.'
              },
              {
                title: '3. حزمة «الجنة والنار»',
                desc: 'حصر ألفاظ الثواب والعقاب وسياقات الوعد والوعيد.'
              },
              {
                title: '4. حزمة «الصيف والشتاء»',
                desc: 'فحص الألفاظ الموسمية الفريدة الواردة في سورة قريش.'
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

      {/* SECTION 6: Caveats */}
      {activeSection === 'caveats' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-[#231A14] border-[#4A321E] text-[#E8C29D]' : 'bg-[#FFF8F0] border-[#F0D5BE] text-[#8C4A15]'}`}>
            <h5 className="font-bold text-xs mb-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>المحاذير المنهجية:</span>
            </h5>
            <ul className="space-y-2 text-xs leading-relaxed">
              <li>• <strong>الحياد الإحصائي الصارم:</strong> صُممت الأداة لتمكين الباحث من التحقق العلمي من الأرقام، ولا تتبنى مسبقاً أي دعوى إعجازية غير موثقة؛ فالمعايير واضحة وقابلة للتكرار والفحص المستقل.</li>
              <li>• <strong>اختلاف التكرار بتغير نمط المطابقة:</strong> تكرار كلمة «يوم» مثلاً بالرسم العثماني المجرد يختلف جذرياً عن تكرارها مضافة («يومئذ»، «يومكم»، «أيام»)؛ لذا يجب على الباحث تحديد نمط المطابقة بدقة عند الاستشهاد بأي رقم.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
