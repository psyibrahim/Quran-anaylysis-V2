/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Letters Heatmap (114x28) Academic & Scientific Guide Component
 * Surah Fingerprint Lab — Specialized Comprehensive Documentation
 * 
 * Detailed scientific, methodological, and operational manual for the 114x28
 * Quranic Letter Heatmap Matrix, its metrics, mathematical foundations, 
 * controls, practical reading techniques, and research limitations.
 */

import React, { useState } from 'react';
import { 
  Flame, 
  Grid, 
  Layers, 
  SlidersHorizontal, 
  Compass, 
  Sparkles, 
  AlertTriangle, 
  FileSpreadsheet, 
  ArrowUpDown, 
  BookOpen, 
  Info, 
  HelpCircle, 
  CheckCircle2, 
  BarChart2, 
  Hash, 
  Scale, 
  Search, 
  Zap, 
  Percent,
  ListOrdered
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { getHeatmapStops } from '../../design/heatmapPalette';

type HeatmapGuideSection = 
  | 'overview' 
  | 'matrix_anatomy' 
  | 'metrics_formulas' 
  | 'controls_guide' 
  | 'practical_reading' 
  | 'research_scenarios' 
  | 'standards_caveats';

export const LettersHeatmapGuide: React.FC = () => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeProfile } = useStatisticalStandards();
  const { activeMushafMeta } = useQuranCorpus();
  const [activeSection, setActiveSection] = useState<HeatmapGuideSection>('overview');

  const stops = getHeatmapStops(isLight);

  return (
    <div className="space-y-6 text-xs sm:text-sm font-sans-arabic leading-relaxed">
      
      {/* Sub-Navigation Tabs */}
      <div className={`p-1.5 rounded-xl border flex items-center gap-1 overflow-x-auto shrink-0 ${
        isLight ? 'bg-[#F2ECE1]/60 border-[#DED8C9]' : 'bg-[#102221] border-[#235251]'
      }`}>
        {[
          { id: 'overview', label: 'الأساس العلمي والنظري', icon: Sparkles },
          { id: 'matrix_anatomy', label: 'بنية المصفوفة والخلايا', icon: Grid },
          { id: 'metrics_formulas', label: 'المقاييس والمعادلات', icon: Scale },
          { id: 'controls_guide', label: 'خيارات وأدوات التحكم', icon: SlidersHorizontal },
          { id: 'practical_reading', label: 'كيف تقرأ الخريطة؟', icon: Compass },
          { id: 'research_scenarios', label: 'سيناريوهات بحثية تطبيقية', icon: BarChart2 },
          { id: 'standards_caveats', label: 'معايير العد والتحذيرات', icon: AlertTriangle },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as HeatmapGuideSection)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                isActive 
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-xs' 
                  : isLight 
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

      {/* SECTION 1: Scientific Foundations & Overview */}
      {activeSection === 'overview' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          {/* Hero Banner */}
          <div className={`p-4 sm:p-5 rounded-xl border flex items-start gap-3.5 ${
            isLight ? 'bg-[#F4F0E7] border-[#DED8C9] text-[#0F1419]' : 'bg-[#162E2D] border-[#235251] text-[#F4F0E7]'
          }`}>
            <div className="p-2.5 rounded-xl bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5">
              <Flame className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                التعريف العلمي: خريطة الحروف والمصفوفة الحرارية (114×28)
              </h4>
              <p className="text-xs sm:text-[13px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تُمثّل هذه الأداة أداة استكشافية متقدمة في حقل <strong>الأسلوبية الحاسوبية القرآنية (Computational Stylometrics)</strong> واللسانيات الإحصائية. تقوم الأداة على إسقاط التوزيع الصوتي الكامل لنص القرآن الكريم الشريف على مصفوفة ثنائية الأبعاد تضم <strong>114 صفاً</strong> (تمثل سور القرآن الكريم كاملة) و <strong>28 عموداً</strong> (تمثل الوحدات الهجائية المجردة في معجم اللغة العربية القرآني).
              </p>
            </div>
          </div>

          {/* Core Foundations Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            
            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center gap-2 text-[#1A5C5C] dark:text-[#C5A16A] font-bold text-xs sm:text-sm">
                <Grid className="w-4 h-4 text-[#B8935F]" />
                <h5>لماذا اختير تمثيل 114 صفاً × 28 عموداً؟</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                في دراسات النص القرآني، تُعد السورة هي <strong>الوحدة المعمارية والتركيبية المتكاملة</strong>؛ فلكل سورة شخصيتها اللغوية، ومطلعها، وفواصلها، ونظمها الصوتي الخاص. وبالمثل، تُمثّل الحروف الهجائية الـ 28 أصغر <strong>الوحدات الصوتية الفونيمية (Phonemes)</strong> ذات الأثر الإيقاعي والدلالي. مصفوفة $114 \times 28$ هي الإطار الحتمي الذي يجمع أصغر لبنات البناء الصوتي مع أكبر الوحدات النصية في لوحة استكشافية واحدة غير مجزأة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center gap-2 text-[#1A5C5C] dark:text-[#C5A16A] font-bold text-xs sm:text-sm">
                <Layers className="w-4 h-4 text-[#B8935F]" />
                <h5>القيمة التحليلية للرؤية الكلية (Macroscopic Topology)</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                بدلاً من تفحص كل سورة بمعزل عن الأخرى أو الاكتفاء بالمعدلات الإجمالية العامة للمصحف، تتيح المصفوفة للباحث الانتقال من القراءة الخطية إلى <strong>الإدراك البصري التزامني</strong> لكافة سور التنزيل. يُمكّن هذا من رصد الأنماط الشاملة، مثل تدرج الكثافات بين السور المكية والمدنية، أو سلوك الحروف النادرة، أو كشف السور الشاذة إحصائياً (Statistical Outliers) بنظرة فاحصة واحدة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center gap-2 text-[#1A5C5C] dark:text-[#C5A16A] font-bold text-xs sm:text-sm">
                <Zap className="w-4 h-4 text-[#B8935F]" />
                <h5>دور التشفير اللوني (Sequential Color Encoding)</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يواجه العقل البشري صعوبة في استيعاب جدول يحتوي على <strong>3,192 خلية رقمية</strong> ($114 \times 28$) دفعة واحدة. هنا يأتي دور التشفير الحراري المتدرج؛ حيث يُترجم التردد الرقمي إلى درجات لونية محددة علمياً تنطلق من درجات البيج الرملي عند انعدام الحرف، وتتدرج إلى درجات الأخضر البترولي والأزرق الداكن كلما ارتفعت الكثافة، وصولاً إلى الذهبي عند ذرى الهيمنة، مما يُحوّل الأرقام إلى خريطة تضاريس حسية قابلة للاستكشاف السريع.
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center gap-2 text-[#1A5C5C] dark:text-[#C5A16A] font-bold text-xs sm:text-sm">
                <Percent className="w-4 h-4 text-[#B8935F]" />
                <h5>الفرق الجوهري: التعداد الحقيقي مقابل النسبة المئوية</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                <strong>التعداد الحقيقي:</strong> يعكس الكتلة الحجمية الصرفة، وهو ينحاز حتماً لطول السورة (سورة البقرة تضم أكثر من 25 ألف حرف مقابل 42 حرفاً لسورة الكوثر).<br/>
                <strong>النسبة المئوية (%):</strong> تُطبّع الأرقام بقسمتها على إجمالي حروف السورة، فتجعل السور متساوية الوزن، وتكشف <strong>البصمة الأسلوبية</strong> الحقيقية المجردة عن عامل الحجم والطول.
              </p>
            </div>

          </div>

          {/* Quick Notice Card */}
          <div className={`p-3.5 rounded-xl border flex items-center gap-3 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
          }`}>
            <Info className="w-5 h-5 text-[#B8935F] shrink-0" />
            <div className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">المبدأ الأكاديمي الحاكم:</strong> المصفوفة أداة استكشاف وتوليد فرضيات قائمة على الواقع الإحصائي للنص؛ ولا يجوز الخلط بين كثافة الحرف الترددية وبين أي دلالات غيبية أو استنتاجات لم تُثبت بالاختبارات الإحصائية الصارمة.
            </div>
          </div>

        </div>
      )}

      {/* SECTION 2: Matrix Anatomy & Structure */}
      {activeSection === 'matrix_anatomy' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          <div className="space-y-1">
            <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <Grid className="w-4 h-4 text-[#B8935F]" />
              <span>تشريح بنية المصفوفة وعناصر الخلايا</span>
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              تتألف مصفوفة الحروف الحرارية من ثلاثة أركان رئيسية: الصفوف، الأعمدة، والخلايا المتقاطعة.
            </p>
          </div>

          {/* Anatomy Elements Cards */}
          <div className="space-y-3">
            
            <div className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center justify-between">
                <span>1. الصفوف (114 سورة قرآنية)</span>
                <span className="text-[11px] font-mono font-normal opacity-75">المحور الرأسي (Rows)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يُمثّل كل صف سورة كاملة مرتبة وفق <strong>الترتيب المصحفي التوقيفي (من 1 الفاتحة إلى 114 الناس)</strong>. يحتوي كل صف في بدايته على عمود ثابت مثبت على اليمين (Sticky Column) يتضمن:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2 font-mono text-xs">
                <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <span className="font-bold">رقم السورة:</span> من 1 إلى 114.
                </div>
                <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <span className="font-bold">اسم السورة:</span> بالرسم العثماني.
                </div>
                <div className="p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <span className="font-bold">وسم النزول:</span> مكية [مك] (86) أو مدنية [مد] (28).
                </div>
              </div>
            </div>

            <div className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center justify-between">
                <span>2. الأعمدة (28 فئة هجائية)</span>
                <span className="text-[11px] font-mono font-normal opacity-75">المحور الأفقي (Columns)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تُمثّل الأعمدة الـ 28 فئات الحروف المعجمية الصريحة بعد تطبيق <strong>المعيار الإحصائي النشط</strong> (معالجة الهمزات، الألفات، التاء المربوطة، وتجريد التشكيل). يعرض رأس كل عمود رمز الحرف كبيراً وتحته اسمه اللساني (ألف، باء، تاء...). تتيح الأداة فرز وترتيب هذه الأعمدة وفق 7 أنماط ترتيبية مختلفة.
              </p>
            </div>

            <div className={`p-3.5 rounded-xl border ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] mb-1.5 flex items-center justify-between">
                <span>3. تقاطع الخلايا والقيمة المعروضة</span>
                <span className="text-[11px] font-mono font-normal opacity-75">الخلية (Cell: s, l)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                كل خلية عند تقاطع سورة $s$ مع حرف $l$ تحتوي على رقم يمثل إما <strong>تعداد مرات الظهور</strong> أو <strong>النسبة المئوية (%)</strong>. تمرير مؤشر الفأرة (Hover) فوق أي خلية يُظهر بطاقة بيانات متكاملة تحتوي على: اسم السورة، اسم الحرف، التعداد الدقيق، والنسبة المئوية حتى منزلتين عشريتين.
              </p>
            </div>

          </div>

          {/* Graded Spectrum Scale Table */}
          <div className={`p-4 rounded-xl border space-y-3 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
          }`}>
            <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#B8935F]" />
              <span>مقياس التدرج اللوني السباعي المعتمد (7-Stop Graded Spectrum)</span>
            </h5>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              يعتمد المشروع سلماً لونياً تسلسلياً دقيقاً مستمداً من الهوية اللونية الرسمية لتفادي التشتت البصري:
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1 font-mono text-center">
              {stops.map(stop => (
                <div 
                  key={stop.level}
                  style={{ backgroundColor: stop.bg, color: stop.text, borderColor: stop.border }}
                  className="p-2 rounded-lg border text-xs flex flex-col justify-between shadow-2xs"
                >
                  <div className="font-bold text-sm">{stop.label}</div>
                  <div className="text-[10px] opacity-90 mt-1">المستوى {stop.level}</div>
                  <div className="text-[9px] mt-1 font-sans-arabic">
                    {stop.level === 0 && 'غياب تام (0)'}
                    {stop.level === 1 && 'نادر (<2٪)'}
                    {stop.level === 2 && 'منخفض (2-5٪)'}
                    {stop.level === 3 && 'معتدل (5-8٪)'}
                    {stop.level === 4 && 'مرتفع (8-12٪)'}
                    {stop.level === 5 && 'كثيف (12-16٪)'}
                    {stop.level === 6 && 'ذروة (>16٪)'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Zero vs Missing Values Scientific Note */}
          <div className={`p-4 rounded-xl border flex items-start gap-3 ${
            isLight ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950' : 'bg-emerald-950/20 border-emerald-800 text-emerald-200'
          }`}>
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h5 className="font-bold text-xs sm:text-sm">
                القيم الصفرية: انعدام صوتي حقيقي وليست بيانات مفقودة
              </h5>
              <p className="text-xs leading-relaxed">
                في التحليل الإحصائي الرقمي، يجب التمييز بين القيمة المفقودة (Missing / Null Value) الناتجة عن خلل في الجمع أو نقص في البيانات، وبين <strong>الصفر الرياضي الحقيقي (True Structural Zero)</strong>. لا تحتوي قاعدة بيانات هذا المشروع على أي قيم مفقودة إطلاقاً؛ فالقيمة الصفرية المعروضة بلون المستوى 0 تعني <strong>خلو السورة التام والمؤكد</strong> من ذلك الحرف بالرسم العثماني.
                <br />
                <em>مثال واقعي:</em> حرف الظاء «ظ» يغيب تماماً (0٪) عن 28 سورة كاملة في القرآن (بما فيها الفاتحة، الإخلاص، الفلق، والناس)، وحرف الثاء «ث» ينعدم في 19 سورة، وحرف الطاء «ط» ينعدم في 14 سورة.
              </p>
            </div>
          </div>

        </div>
      )}

      {/* SECTION 3: Statistical Metrics & Mathematical Formulas */}
      {activeSection === 'metrics_formulas' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          <div className="space-y-1">
            <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#B8935F]" />
              <span>المقاييس الإحصائية المعتمدة والمعادلات الرياضية</span>
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              تعتمد الخريطة الحرارية مقياسين رياضيين رئيسيين للتعبير عن حضور الحرف القرآني، يُشتق كلاهما بحتمية رياضية من المتن العثماني.
            </p>
          </div>

          {/* Metric 1: Raw Count */}
          <div className={`p-4 sm:p-5 rounded-xl border space-y-3 ${
            isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
          }`}>
            <div className="flex items-center justify-between border-b pb-2 border-black/10 dark:border-white/10">
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#B8935F]" />
                <span>المقياس الأول: التعداد الحقيقي الخام [ Raw Letter Count: C(s, l) ]</span>
              </h5>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/5 dark:bg-white/5">تعداد صحيح</span>
            </div>

            <div className="space-y-2 text-xs text-[#53605E] dark:text-[#A8BCB9]">
              <p>
                <strong>التعريف:</strong> هو المجموع العددي الإجمالي لمرات ظهور الحرف l في متن السورة s استناداً إلى الرسم العثماني المجرد من علامات الضبط وفق قواعد التعيين في المعيار الإحصائي النشط.
              </p>
              
              {/* Formula Box */}
              <div className="p-3 rounded-lg bg-black/5 dark:bg-black/30 border border-black/10 dark:border-white/10 font-mono text-center text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7] dir-ltr overflow-x-auto">
                {"C(s, l) = ∑ [w ∈ W(s)] ∑ [c ∈ w] I(c = l)"}
              </div>

              <div className="space-y-1 text-[11px] leading-relaxed">
                <div>• W(s): مجموعة كل الكلمات المعجمية التي تؤلف السورة s.</div>
                <div>• w: الكلمة المفردة داخل السورة، و c: المحرف المفرد داخل الكلمة.</div>
                <div>• I(c = l): دالة المطابقة الشرطية المؤشرية؛ وتساوي 1 إذا كان المحرف c يُطابق فئة الحرف l، وتساوي 0 فيما عدا ذلك.</div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#FAF8F2] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#235251] text-[11px]">
                <strong className="text-[#0F1419] dark:text-[#F4F0E7]">حدود الاستنتاج:</strong> التعداد الخام يتناسب طردياً مع حجم السورة؛ فسورة البقرة (أطول سورة) تتصدر بطبيعة الحال معظم الحروف في التعداد الحقيقي (مثلاً: حرف الألف يظهر فيها 4,389 مرة، وحرف اللام يظهر 3,211 مرة). ولذلك، لا يصح علمياً مقارنة السور في الخصائص الأسلوبية بالاعتماد على التعداد الخام وحده.
              </div>
            </div>
          </div>

          {/* Metric 2: Relative Frequency Percentage */}
          <div className={`p-4 sm:p-5 rounded-xl border space-y-3 ${
            isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
          }`}>
            <div className="flex items-center justify-between border-b pb-2 border-black/10 dark:border-white/10">
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <Percent className="w-4 h-4 text-[#B8935F]" />
                <span>المقياس الثاني: التكرار النسبي المئوي [ Relative Percentage: P(s, l) ]</span>
              </h5>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/5 dark:bg-white/5">نسبة مئوية [0, 100]%</span>
            </div>

            <div className="space-y-2 text-xs text-[#53605E] dark:text-[#A8BCB9]">
              <p>
                <strong>التعريف:</strong> هو النسبة المئوية لعدد تكرارات الحرف l مقسوماً على إجمالي كافة الحروف الهجائية المكونة للسورة s. هذا المقياس يُجري <strong>تطبيعاً معيارياً (Normalization)</strong> يحرر الحرف من تأثير طول السورة.
              </p>
              
              {/* Formula Box */}
              <div className="p-3 rounded-lg bg-black/5 dark:bg-black/30 border border-black/10 dark:border-white/10 font-mono text-center text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7] dir-ltr overflow-x-auto">
                {"P(s, l) = [ C(s, l) / N(s) ] × 100%    حيث    N(s) = ∑ [k=1..28] C(s, k)"}
              </div>

              <div className="space-y-1 text-[11px] leading-relaxed">
                <div>• C(s, l): التعداد الخام للحرف l في السورة s.</div>
                <div>• N(s): إجمالي عدد الحروف في السورة s بالكامل (حاصل جمع تكرارات الـ 28 حرفاً في السورة).</div>
                <div>• P(s, l): الوزن النسبي الصوتي للحرف داخل المنظومة الإيقاعية للسورة.</div>
              </div>

              {/* Comparative Numerical Quranic Example */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs space-y-2 text-[#0F1419] dark:text-[#F4F0E7]">
                <div className="font-bold text-[#8C6B37] dark:text-[#E2C391] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>مثال تطبيقي حقيقي مقارن من بيانات المصحف (حرف الألف «ا»):</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="p-2.5 rounded-lg bg-white/60 dark:bg-black/40 border border-black/5">
                    <div className="font-bold font-sans-arabic mb-1 text-[#1A5C5C] dark:text-[#79A9A0]">1. سورة البقرة (رقم 2) — أطول السور:</div>
                    <div>• إجمالي حروف السورة: N₂ = 25,613 حرفاً.</div>
                    <div>• تكرار حرف الألف: C(البقرة، ا) = 4,389 مرة.</div>
                    <div>• النسبة المئوية: P(البقرة، ا) = (4,389 / 25,613) × 100% = <strong>17.13%</strong>.</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/60 dark:bg-black/40 border border-black/5">
                    <div className="font-bold font-sans-arabic mb-1 text-[#8C6B37] dark:text-[#E2C391]">2. سورة الكوثر (رقم 108) — أقصر السور:</div>
                    <div>• إجمالي حروف السورة: N₁₀₈ = 42 حرفاً.</div>
                    <div>• تكرار حرف الألف: C(الكوثر، ا) = 10 مرات.</div>
                    <div>• النسبة المئوية: P(الكوثر، ا) = (10 / 42) × 100% = <strong>23.81%</strong>.</div>
                  </div>
                </div>
                <p className="text-[11px] font-sans-arabic leading-relaxed text-[#53605E] dark:text-[#A8BCB9]">
                  <strong>الخلاصة الإحصائية:</strong> بالرغم من أن سورة البقرة تضم أكثر من 4,300 ألف إضافية على الكوثر، إلا أن الكثافة النسبية لحرف الألف في سورة الكوثر أعلى بكثير ($23.81\%$ مقابل $17.13\%$). هذا التمايز هو ما تكشفه المصفوفة الحرارية فورياً عبر تدرج اللون.
                </p>
              </div>

            </div>
          </div>

        </div>
      )}

      {/* SECTION 4: Interface Controls & Tooling */}
      {activeSection === 'controls_guide' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          <div className="space-y-1">
            <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#B8935F]" />
              <span>دليل خيارات الواجهة وأدوات التحكم التفاعلية</span>
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              شرح تشغيلي لكافة عناصر شريط التحكم في أداة خريطة الحروف:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            
            {/* Control 1: Revelation Filter */}
            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#79A9A0]"></span>
                <h5>1. مرشح زمن النزول (Revelation Filter)</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يحتوي على ثلاثة خيارات مجزأة:
              </p>
              <ul className="space-y-1 text-xs text-[#53605E] dark:text-[#A8BCB9]">
                <li>• <strong>الكل (114):</strong> عرض كافة سور القرآن الكريم دون استثناء.</li>
                <li>• <strong>مكية (86):</strong> تصفية الجدول ليقتصر على السور المكية فقط، لدراسة النمط الإيقاعي والصوتي لعهد مكة.</li>
                <li>• <strong>مدنية (28):</strong> حصر العرض في السور المدنية التشريعية الطويلة.</li>
              </ul>
              <div className="text-[11px] text-[#8C6B37] dark:text-[#E2C391]">
                <strong>تأثيره:</strong> يقوم بتصفية الصفوف دون التأثير على حسابات النسب أو الأعمدة.
              </div>
            </div>

            {/* Control 2: Metric Toggle */}
            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#B8935F]"></span>
                <h5>2. محدد نمط عرض الأرقام (Metric Toggle)</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                يتيح التبديل الفوري بين نمطين:
              </p>
              <ul className="space-y-1 text-xs text-[#53605E] dark:text-[#A8BCB9]">
                <li>• <strong>التعداد الحقيقي:</strong> يُظهر الأعداد الخام الصريحة في كل خلية [ C(s, l) ].</li>
                <li>• <strong>النسبة المئوية (%):</strong> يُظهر النسبة المئوية من إجمالي حروف السورة [ P(s, l) ].</li>
              </ul>
              <div className="text-[11px] text-[#8C6B37] dark:text-[#E2C391]">
                <strong>تأثيره:</strong> يُغيّر الأرقام المعروضة، ومعايير فرز الأعمدة، وسلوك بطاقات التلميح.
              </div>
            </div>

            {/* Control 3: Alphabet Ordering */}
            <div className={`p-4 rounded-xl border space-y-2 md:col-span-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-[#B8935F]" />
                <h5>3. قائمة أنماط ترتيب أعمدة الحروف (7 ترتيبات علمية معتمدة)</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                توفر القائمة المنسدلة 7 أنماط ترتيبية كبرى للأعمدة لتلبية احتياجات الباحثين بمختلف تخصصاتهم:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs pt-1">
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">1. الترتيب الهجائي القياسي (أ، ب، ت، ث...)</strong>
                  <span className="text-[11px] opacity-80">ترتيب نصر بن عاصم القائم على المشابهة في الرسم والنقط.</span>
                </div>
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">2. الترتيب الأبجدي المشرقي (أبجد هوز...)</strong>
                  <span className="text-[11px] opacity-80">الترتيب السامي القديم المعتمد في حساب الجُمَّل بالمشرق (حطي، كلمن، سعفص، قرشت، ثخذ، ضظغ).</span>
                </div>
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">3. الترتيب الأبجدي المغربي (أبجد هوز... صعفض)</strong>
                  <span className="text-[11px] opacity-80">ترتيب أهل المغرب والأندلس (صعفض، قرست، ثخذ، ظغش).</span>
                </div>
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">4. الحروف النورانية أولاً</strong>
                  <span className="text-[11px] opacity-80">يضع الـ 14 حرفاً الواردة في فواتح السور المقطعة في المقدمة، تليها الحروف الـ 14 غير النورانية.</span>
                </div>
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">5. الأكثر شيوعاً قرآنياً (تنازلياً)</strong>
                  <span className="text-[11px] opacity-80">يرتب الأعمدة من الحرف الأعلى تكراراً في كامل القرآن (الألف، اللام، النون...) إلى الأقل.</span>
                </div>
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">6. الأقل شيوعاً قرآنياً (تصاعدياً)</strong>
                  <span className="text-[11px] opacity-80">يرتب الأعمدة من الحرف النادر (الظاء 853 تكراراً، الغين...) إلى الأكثر شيوعاً.</span>
                </div>
                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5 sm:col-span-2 lg:col-span-3">
                  <strong className="block text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">7. الترتيب الصوتي للمخارج (الخليل بن أحمد)</strong>
                  <span className="text-[11px] opacity-80">ترتيب صوتي تشريحي يبدأ من أعمق الحلق صعوداً إلى الشفتين والجوف (ع، ح، هـ، خ، غ... وصولاً إلى م، ب، ف، و، ي، ا).</span>
                </div>
              </div>
            </div>

            {/* Control 4: Column Sorting */}
            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <ArrowUpDown className="w-4 h-4 text-[#B8935F]" />
                <h5>4. الفرز التفاعلي بالسورة بحسب الحرف</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                عند النقر على رأس أي عمود حرف (مثلاً: حرف «ق» أو «ن»)، يُعاد ترتيب السور الـ 114 بالكامل تنازلياً وفقاً لكثافة ذلك الحرف. يظهر شريط أخضر أعلى الجدول يوضح الحرف المفروز ونمط القياس مع زر لإلغاء الفرز والعودة للترتيب المصحفي.
              </p>
            </div>

            {/* Control 5: CSV Export */}
            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#B8935F]" />
                <h5>5. تصدير المصفوفة كاملة كملف Excel / CSV</h5>
              </div>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                زر التصدير في الأعلى يقوم فورياً بإنشاء وتنزيل ملف CSV قياسي يتضمن كامل المصفوفة (رقم السورة، اسمها، نوع النزول، إجمالي الحروف، وتكرارات الحروف الـ 28 كاملة وفق المعيار النشط)، وهو مهيأ للاستيراد المباشر في برمجيات التحليل الإحصائي كـ Python Pandas و R و SPSS.
              </p>
            </div>

          </div>

        </div>
      )}

      {/* SECTION 5: Practical Guide to Reading Heatmaps */}
      {activeSection === 'practical_reading' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          <div className="space-y-1">
            <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#B8935F]" />
              <span>كيف تقرأ وتفسر الخريطة الحرارية عملياً؟</span>
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              دليل منهجي تطبيقي لاستخراج الاستبصارات الأسلوبية وتجنب التفسيرات الخاطئة:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            
            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <span>1. القراءة الرأسية (سلوك الحرف عبر المصحف)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                اختر عموداً معيناً وتتبعه من الأعلى إلى الأسفل:
                <br />
                • إذا كان العمود مشبعاً باللون الأخضر الداكن أو المتوسط على طوله (مثل عمود الألف أو اللام أو الميم)، فهذا يشير إلى أنه <strong>حرف ارتكاز هيكلي مستمر</strong> في لغة القرآن لا يكاد يتقلب عبر السور.
                <br />
                • إذا كان العمود باهتاً في معظمه وتتخلله ومضات داكنة في سور معدودة (مثل عمود الصاد أو القاف)، فهذا يكشف عن <strong>حرف موضوعي أو فاصلي خاص</strong> يرتبط بنظم سورة معينة (كسورة ص أو ق).
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <span>2. القراءة الأفقية (البصمة الصوتية لسورة مفردة)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                اختر صف سورة معينة واقرأ خلاياها أفقياً عبر الـ 28 حرفاً:
                <br />
                • يمنحك الصف <strong>توزيع الطيف الصوتي الكامل للسورة</strong> في لوحة واحدة.
                <br />
                • انظر إلى تباين النغمات: هل ترتكز السورة على حروف رخوة أم شديدة؟ هل حروف الصفير (ص، س، ز) مرتفعة فيها مقارنة بمتوسط المصحف؟
                <br />
                • يمكنك النقر على اسم السورة في أي وقت لفتح نافذة التحليل المتعمق لتلك السورة.
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <span>3. رصد الذرى القصوى (Peak Concentrations)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                ابحث عن الخلايا ذات اللون الأكثر قتامة والمحاطة بإطار بارز (المستوى 6: &gt; 16٪):
                <br />
                • هذه الخلايا تُمثّل <strong>حالات انحياز صوتي استثنائي</strong>، وغالباً ما تتوافق مع فواصل الآيات القرآنية في السور القصيرة؛ مثل هيمنة حرف الألف في سورة الكوثر والعصر، أو هيمنة حرف الياء في السور ذات الفواصل اليائية.
              </p>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                <span>4. تجنب الانخداع البصري بالحجم (Size Optical Illusion)</span>
              </h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                احذر من الوقوع في فخ المقارنة بين سورة قصيرة وسورة طويلة عند تفعيل خيار «النسبة المئوية»:
                <br />
                • في سورة الإخلاص (47 حرفاً)، كل تكرار واحد للحرف يرفع نسبته بأكثر من <strong>2.1%</strong>.
                <br />
                • في سورة البقرة (25,613 حرفاً)، يتطلب رفع نسبة الحرف 2% ظهور الحرف أكثر من <strong>512 مرة</strong>!
                <br />
                • لذا، فإن بلوغ سورة قصيرة للمستوى اللوني السادس لا يعني ضخامة مطلقة، بل تركيزاً محلياً مكثفاً.
              </p>
            </div>

          </div>

        </div>
      )}

      {/* SECTION 6: Applied Research Scenarios */}
      {activeSection === 'research_scenarios' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          <div className="space-y-1">
            <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#B8935F]" />
              <span>سيناريوهات بحثية تطبيقية من واقع النص القرآني</span>
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              نماذج عملية لأسئلة بحثية حقيقية وكيفية استخدام المصفوفة للإجابة عنها بأدلة إحصائية:
            </p>
          </div>

          <div className="space-y-3.5">
            
            {/* Scenario 1 */}
            <div className={`p-4 rounded-xl border space-y-2.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center justify-between">
                <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-[10px] font-mono">1</span>
                  <span>السؤال البحثي: كيف يتوزع حرف الظاء «ظ» (أندر حروف القرآن) وما السور التي ينعدم فيها؟</span>
                </h5>
                <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#E2C391]">دراسة الحروف النادرة</span>
              </div>
              <div className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed space-y-1">
                <div><strong>خطوات الإجراء بالأداة:</strong></div>
                <div className="text-[11px] font-mono bg-black/5 dark:bg-white/5 p-2 rounded-lg">
                  1. اختر ترتيب الحروف: «الأقل شيوعاً في القرآن (تصاعدياً)» ليصبح حرف «ظ» أول عمود على اليمين.<br/>
                  2. انقر على رأس عمود حرف «ظ» لفرز السور بحسب نسبته تنازلياً.
                </div>
                <div>
                  <strong>النتيجة الواقعية المستخلصة:</strong> يتكرر حرف الظاء 853 مرة فقط في كامل المصحف الشريف. تظهر السور خالية تماماً منه في 28 سورة (نسبة 0٪). السورة التي سجلت أعلى نسبة مئوية لحرف الظاء هي <strong>سورة الشرح (رقم 94)</strong> بنسبة 0.98% (ظهور واحد في قوله: ﴿أَنقَضَ ظَهۡرَكَ﴾ من أصل 102 حرفاً).
                </div>
              </div>
            </div>

            {/* Scenario 2 */}
            <div className={`p-4 rounded-xl border space-y-2.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center justify-between">
                <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-[10px] font-mono">2</span>
                  <span>السؤال البحثي: هل تتميز السور ذات الفواتح المقطعة (الحروف النورانية) بتركيب حرفي خاص؟</span>
                </h5>
                <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#E2C391]">فواتح السور المعجمة</span>
              </div>
              <div className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed space-y-1">
                <div><strong>خطوات الإجراء بالأداة:</strong></div>
                <div className="text-[11px] font-mono bg-black/5 dark:bg-white/5 p-2 rounded-lg">
                  1. اختر نمط ترتيب الحروف: «الحروف النورانية ثم بقية الحروف».<br/>
                  2. تفحص النصف الأيمن من الجدول (الأعمدة الـ 14 الأولى التي تمثل الحروف المقطعة: ا، ل، م، ر، ك، هـ، ي، ع، ص، ط، س، ح، ق، ن).
                </div>
                <div>
                  <strong>النتيجة الواقعية المستخلصة:</strong> يُلاحظ بصرياً على الفور أن الأعمدة الـ 14 النورانية تتركز فيها الألوان الداكنة ذات الكثافات العالية (تمثل أكثر من 70% من إجمالي حروف القرآن مجتمعة)، بينما الأعمدة الـ 14 غير النورانية (مثل: ث، ج، خ، ذ، ز، ش، ض، ظ، غ، ف...) يغلب عليها التدرج الفاتح والمنخفض.
                </div>
              </div>
            </div>

            {/* Scenario 3 */}
            <div className={`p-4 rounded-xl border space-y-2.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <div className="flex items-center justify-between">
                <h5 className="font-bold text-xs sm:text-sm text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#1A5C5C] text-white flex items-center justify-center text-[10px] font-mono">3</span>
                  <span>السؤال البحثي: هل يختلف التوزيع الصوتي بين السور المكية والمدنية؟</span>
                </h5>
                <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#E2C391]">الأسلوبية المقارنة</span>
              </div>
              <div className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed space-y-1">
                <div><strong>خطوات الإجراء بالأداة:</strong></div>
                <div className="text-[11px] font-mono bg-black/5 dark:bg-white/5 p-2 rounded-lg">
                  1. بدل مرشح النزول بين «مكية (86)» و «مدنية (28)».<br/>
                  2. لاحظ تماسك كتل الألوان وتجانسها.
                </div>
                <div>
                  <strong>النتيجة الواقعية المستخلصة:</strong> السور المدنية تتميز بدرجة تجانس وتطابق لوني عالية جداً عبر معظم الحروف، نتيجة لطول السور وتنوع مفرداتها وقربها من التوزيع المعجمي العام. في المقابل، تُظهر السور المكية (وخاصة المفصل والقصار) تبايناً حاداً وطفرات لونية ملحوظة (ذرى قصوى وانعدامات)، تعكس الإيقاع القوي للفواصل القرآنية المتقاربة.
                </div>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* SECTION 7: Standards, Counting Rules & Caveats */}
      {activeSection === 'standards_caveats' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          <div className="space-y-1">
            <h4 className="font-bold text-sm sm:text-base text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#B8935F]" />
              <span>معايير العد المعتمدة، وسلسلة الإسناد، والتحذيرات المنهجية</span>
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
              بيان الأسس اللسانية الحاكمة لبناء المصفوفة والحدود الإبستمولوجية لقراءة النتائج:
            </p>
          </div>

          {/* Active Standard Info Banner */}
          <div className={`p-4 rounded-xl border space-y-2 ${
            isLight ? 'bg-amber-50/60 border-amber-300 text-amber-950' : 'bg-amber-950/20 border-amber-800 text-amber-200'
          }`}>
            <div className="flex items-center justify-between font-bold text-xs sm:text-sm">
              <span className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#B8935F]" />
                <span>المعيار الإحصائي النشط حالياً: {activeProfile.name}</span>
              </span>
              <span className="font-mono text-[11px]">{activeMushafMeta?.canonicalName || 'مصحف المدينة المنورة'}</span>
            </div>
            <p className="text-xs leading-relaxed">
              المصفوفة لا تعرض أرقاماً مطلقة معزولة عن منهجيتها؛ بل ترتبط لحظياً بـ <strong>بصمة التكوين الرقمية ({activeProfile.hash})</strong>. أي تغيير يجريه الباحث في شريط المعايير العلوي (مثل معاملة الهمزات أو الألفات الخنجرية أو التاء المربوطة) ينعكس فورياً وديناميكياً على كافة قيم وخلايا المصفوفة.
            </p>
          </div>

          {/* Counting Rules Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            
            <div className={`p-3.5 rounded-xl border space-y-1.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">1. معالجة الهمزات وكراسيها</h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                في المعيار الكانوني المعتمد (Canon 28)، تُدمج الهمزات بشتى صورها (أ، إ، آ، ؤ، ئ، ء) ضمن فئة الألف باعتبارها عائلة رسم واحدة، في حين يتيح معيار فصل الهمزة الصريحة إفراد الهمزة المستقلة بحساب مستقل.
              </p>
            </div>

            <div className={`p-3.5 rounded-xl border space-y-1.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">2. الألفات الخنجرية والمقصورة</h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تُميز المعايير بدقة بين الألف الأصلية المكتوبة في الرسم العثماني (مثل: قَالَ) وبين الألفات الخنجرية الملحقة في الضبط (مثل: مَٰلِكِ، ٱلرَّحْمَٰنِ). الألف المقصورة (ى) تُعامل وفق الرسم كياء أو وفق النطق كألف حسب المعيار المختار.
              </p>
            </div>

            <div className={`p-3.5 rounded-xl border space-y-1.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">3. التاء المربوطة (ة)</h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تُلحق بالتاء في معيار الوصل (باعتبار أصل نطقها عند الحركة)، أو بالهاء في معيار الوقف الصوتي، أو كفئة مستقلة في معايير الرسم المجرد.
              </p>
            </div>

            <div className={`p-3.5 rounded-xl border space-y-1.5 ${
              isLight ? 'bg-white border-[#DED8C9]' : 'bg-[#142625] border-[#235251]'
            }`}>
              <h5 className="font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">4. إزالة التشكيل وعلامات الضبط</h5>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                تُجرّد نصوص الآيات تماماً من الحركات (الفتحة، الضمة، الكسرة، السكون، التنوين) وعلامات الوقف ورؤوس الآيات وسجدات التلاوة، لضمان أن كل وحدة معدودة تنتمي لجوهر الكلمة فقط.
              </p>
            </div>

          </div>

          {/* Academic Caveats & Limitations */}
          <div className={`p-4 rounded-xl border space-y-3 ${
            isLight ? 'bg-[#F4F0E7] border-[#DED8C9]' : 'bg-[#122221] border-[#235251]'
          }`}>
            <h5 className="font-bold text-xs sm:text-sm text-[#8C6B37] dark:text-[#E2C391] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              <span>التحذيرات والضوابط المنهجية الصارمة (Methodological Caveats):</span>
            </h5>
            
            <ul className="space-y-2 text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#8C6B37] dark:text-[#E2C391] shrink-0">•</span>
                <span><strong>التشابه البصري لا يعني بالضرورة التطابق الأسلوبي:</strong> تقارب لون خليتين في سورتين مختلفتين هو مؤشر أولي بحاجة لاختبار إحصائي صارم (مثل اختبار كاي تربيع $\chi^2$ أو المسافة الجيبية Cosine Distance) للتأكد من الدلالة الإحصائية.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#8C6B37] dark:text-[#E2C391] shrink-0">•</span>
                <span><strong>أثر حجم العينة في السور القصيرة:</strong> السور التي يقل عدد حروفها عن 100 حرف تكون نسبها المئوية شديدة الحساسية لكل حرف مفرد، مما يستوجب الحذر عند مقارنتها بالسور المتوسطة أو الطويلة.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#8C6B37] dark:text-[#E2C391] shrink-0">•</span>
                <span><strong>توثيق المعيار لضمان التكرارية (Reproducibility):</strong> لا قيمة علمية لأي رقم يُنشر دون الإشارة إلى معيار العد المعتمد ورواية المصحف (حفص أو ورش) والهاش الرقمي للمعيار.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#8C6B37] dark:text-[#E2C391] shrink-0">•</span>
                <span><strong>أداة استكشاف لا أداة أحكام قطعية:</strong> صُممت هذه الخريطة لفتح آفاق البحث الأسلوبي واللساني، وليست منصة لإطلاق ادعاءات قطعية غير مبرهنة.</span>
              </li>
            </ul>
          </div>

        </div>
      )}

    </div>
  );
};
