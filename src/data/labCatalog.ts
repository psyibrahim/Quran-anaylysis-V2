import React from 'react';
import {
  BookOpen,
  Compass,
  BarChart3,
  GitCompare,
  Scale,
  Table,
  Flame,
  Layers,
  Sparkles,
  TrendingUp,
  Music,
  Brain,
  Network,
  Share2,
  ArrowRightLeft,
  Hash,
  SlidersHorizontal,
  FileText
} from 'lucide-react';
import { ActiveTab } from '../types';

export interface LabToolItem {
  id: ActiveTab | 'methodology-reference';
  label: string;
  desc: string;
  researchBrief: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  isMethodology?: boolean;
}

export interface LabGroupItem {
  id: ActiveTab;
  label: string;
  desc: string;
  researchBrief: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export interface LabGroupDefinition {
  id: string;
  label: string;
  shortLabel: string;
  shortSummary: string;
  scopeSummary: string;
  icon: React.ComponentType<{ className?: string }>;
  items: LabGroupItem[];
}

export interface HomeLabGroupDefinition {
  id: string;
  label: string;
  shortLabel: string;
  shortSummary: string;
  scopeSummary: string;
  icon: React.ComponentType<{ className?: string }>;
  items: LabToolItem[];
}

export const LAB_GROUPS: LabGroupDefinition[] = [
  {
    id: 'quran',
    label: 'المصحف والسور',
    shortLabel: 'السور',
    shortSummary: 'قراءة المصحف، فهرس السور، المواضع، الإحصاءات',
    scopeSummary: 'قراءة المتن القرآني وفهرسة السور والمواضع العددية والمؤشرات الكلية.',
    icon: BookOpen,
    items: [
      {
        id: 'quran-reader',
        label: 'قراءة المصحف',
        desc: 'المتن القرآني الكامل مع التدبر والعد الآياتي',
        researchBrief: 'يعرض النص القرآني كاملاً برسم الرواية المختارة مع الانتقال الفوري بين السور والآيات وربط كل سورة ببصمتها الإحصائية.',
        keywords: ['قراءة', 'المصحف', 'آية', 'سورة', 'تلاوة', 'حفص', 'ورش'],
        icon: BookOpen,
      },
      {
        id: 'explorer',
        label: 'فهرس السور',
        desc: 'فهرس وبحث سور القرآن الـ 114 وبياناتها الوصفية',
        researchBrief: 'يتيح استعراض السور الـ 114 وفرزها وفق الطول والترتيب النزولي والمكي والمدني مع معاينة البصمة التفصيلية لكل سورة.',
        keywords: ['فهرس', 'السور', 'بحث', 'تصنيف', 'نزول', 'مكي', 'مدني'],
        icon: Compass,
      },
      {
        id: 'position-explorer',
        label: 'فهرس المواضع القرآنية',
        desc: 'الوصول المباشر لمواضع الحروف والكلمات والآيات والنطاقات',
        researchBrief: 'يمكّن من تتبع الموقع الدقيق لأي حرف أو كلمة أو آية على مستوى السورة والمصحف وحساب النطاقات والفواصل الرقمية.',
        keywords: ['مواضع', 'موقع', 'ترتيب', 'نطاق', 'حرف', 'كلمة', 'آية'],
        icon: Hash,
      },
      {
        id: 'prime-positions',
        label: 'فهرس المواضع الأولية',
        desc: 'استكشاف السور والآيات والكلمات والحروف ذات المواضع الأولية والعلاقات العددية',
        researchBrief: 'يفحص المواضع ذات الأعداد الأولية عبر مستويات السورة والآية والكلمة والحرف ويرصد أنماط التوزع العددي بينها.',
        keywords: ['أولية', 'أعداد أولية', 'مواضع', 'علاقات عددية'],
        icon: Sparkles,
      },
      {
        id: 'dashboard',
        label: 'لوحة الإحصاءات',
        desc: 'المؤشرات العامة والموازين الكلية للسور والآيات',
        researchBrief: 'يجمع المؤشرات الكلية للقرآن الكريم وتوزيعات السور والأحرف والكلمات في لوحة قياس موحدة للمقارنة السريعة.',
        keywords: ['لوحة', 'إحصاءات', 'مؤشرات', 'موازين', 'ملخص'],
        icon: BarChart3,
      },
    ],
  },
  {
    id: 'mushaf',
    label: 'المصاحف والمقارنات',
    shortLabel: 'المصاحف',
    shortSummary: 'مقارنة المصحفين، الفوارق، المكي والمدني، السور والكلمات',
    scopeSummary: 'المقابلة النصية بين الروايات وموازنة خصائص السور والكلمات.',
    icon: Scale,
    items: [
      {
        id: 'mushaf-direct',
        label: 'مقارنة آيات المصحفين',
        desc: 'مقابلة نصية متزامنة بين المتن الكوفي والمتن المدني آية بآية',
        researchBrief: 'يقابل بين المصحف الكوفي (حفص) والمدني (ورش) آية بآية مع إبراز مواضع الانزياح في العد واللفظ والرسم.',
        keywords: ['مصاحف', 'مقارنة', 'كوفي', 'مدني', 'حفص', 'ورش', 'آيات'],
        icon: Scale,
      },
      {
        id: 'mushaf-diff-table',
        label: 'جدول فوارق المصاحف',
        desc: 'فهرس وحصر فوارق العدين ورؤوس الآي بين الروايتين',
        researchBrief: 'يحصر الفوارق البنيوية ورؤوس الآي بين العد الكوفي والعد المدني في جدول قابل للتصفية والانتقال المباشر.',
        keywords: ['فوارق', 'جدول', 'رؤوس الآي', 'عد', 'رواية'],
        icon: Table,
      },
      {
        id: 'meccan-medinan',
        label: 'مقارنة المكي والمدني',
        desc: 'التحليل المقارن بين خصائص السور المكية والمدنية',
        researchBrief: 'يقارن بين السور المكية والمدنية في متوسط طول الآية والتنوع المعجمي وتواتر الحروف وأنماط الفواصل.',
        keywords: ['مكي', 'مدني', 'نزول', 'مقارنة', 'خصائص'],
        icon: BarChart3,
      },
      {
        id: 'comparator',
        label: 'مقارنة السور',
        desc: 'مقارنة إحصائية مباشرة بين سورتين مختارتين',
        researchBrief: 'يضع سورتين أو أكثر في ميزان تحليلي واحد لمقارنة التوزيع الحرفي والأطوال والتقارب الإحصائي بينهما.',
        keywords: ['مقارنة', 'سورتين', 'سورة', 'تطابق', 'فروق'],
        icon: GitCompare,
      },
      {
        id: 'word-comparator',
        label: 'مقارنة الكلمات',
        desc: 'المقارنة الإحصائية الخام للكلمات والألفاظ والتزامن النصي',
        researchBrief: 'يرصد تكرارات الكلمات والعبارات وتزامن حضورها وتوزعها عبر السور والآيات مع ضبط الصيغ والاستثناءات.',
        keywords: ['كلمات', 'ألفاظ', 'تزامن', 'تكرار', 'تعايش', 'بحث'],
        icon: ArrowRightLeft,
      },
    ],
  },
  {
    id: 'letters',
    label: 'الحروف والتشكيل',
    shortLabel: 'الحروف',
    shortSummary: 'خريطة الحروف، القيم القصوى، التشكيل، التوزيع التراكمي',
    scopeSummary: 'تحليل التوزيع الكمي للحروف الهجائية وحركات الضبط عبر السور.',
    icon: Flame,
    items: [
      {
        id: 'letters-heatmap',
        label: 'خريطة الحروف',
        desc: 'مصفوفة التردد الحسابي للحروف الـ 28 عبر كل السور',
        researchBrief: 'يعرض مصفوفة بصرية لتكرار كل حرف عربي ونسبته في جميع السور، مع كشف مواضع الغياب والكثافة القصوى.',
        keywords: ['خريطة', 'حروف', 'تردد', 'مصفوفة', 'حرارية', 'هجائية'],
        icon: Flame,
      },
      {
        id: 'letters-extremes',
        label: 'القيم القصوى للحروف',
        desc: 'أعلى وأدنى تكرار ونسب لكل حرف من حروف المعجم',
        researchBrief: 'يستخرج السور الأعلى والأدنى حضوراً لكل حرف مع رصد السور الخالية من الحرف ومقارنتها بالمتوسط العام.',
        keywords: ['قيم قصوى', 'أعلى', 'أدنى', 'غياب', 'حروف'],
        icon: Layers,
      },
      {
        id: 'letters-diacritics',
        label: 'حركات التشكيل',
        desc: 'إحصاء الحركات والتنوين والسكون والشدات',
        researchBrief: 'يحلل طيف الحركات الإعرابية والتنوين والسكون والشدة في كل سورة ويقيس كثافة التشكيل عبر المقاطع.',
        keywords: ['تشكيل', 'حركات', 'فتحة', 'ضمة', 'كسرة', 'تنوين', 'شدة', 'سكون'],
        icon: BookOpen,
      },
      {
        id: 'letters-cumulative',
        label: 'التوزيع التراكمي',
        desc: 'المنحنى التراكمي الرياضي لتدفق الحروف عبر القرآن',
        researchBrief: 'يتابع مسار التراكم العددي للحروف عبر ترتيب المصحف أو النزول لكشف نقاط الانعطاف وتوازن التدفق.',
        keywords: ['تراكمي', 'منحنى', 'تدفق', 'مسار', 'توزيع'],
        icon: TrendingUp,
      },
    ],
  },
  {
    id: 'linguistics',
    label: 'اللسانيات والإيقاع',
    shortLabel: 'اللسانيات',
    shortSummary: 'فواصل الآيات، المخارج والأصوات، عوائل السور، قانون زيف',
    scopeSummary: 'دراسة الفواصل الصوتية والمخارج والفواتح وقوانين البنية المعجمية.',
    icon: Music,
    items: [
      {
        id: 'verse-endings',
        label: 'فواصل الآيات والإيقاع',
        desc: 'حروف الروي وتجانس الفواصل الصوتية والإيقاع',
        researchBrief: 'يرسم الطيف الصوتي لخواتيم الآيات ويقيس تجانس الروي وتدرج الأطوال الإيقاعية داخل السور.',
        keywords: ['فواصل', 'إيقاع', 'روي', 'قافية', 'خواتيم', 'آيات'],
        icon: Music,
      },
      {
        id: 'letters-phonetics',
        label: 'مخارج وأصوات الحروف',
        desc: 'رادار المخارج والصفات الصوتية والتجانس الصوتي',
        researchBrief: 'يصنف حروف السور وفق المخارج الصوتية والصفات التجويدية (الجهر والهمس والشدة والرخاوة) عبر رسوم رادارية.',
        keywords: ['مخارج', 'أصوات', 'صفات', 'تجويد', 'رادار', 'صوتيات'],
        icon: Sparkles,
      },
      {
        id: 'openings-families',
        label: 'عوائل السور وفواتح الحروف',
        desc: 'الفواتح الـ 29 وعوائل آل حم والمسبحات والطواسين',
        researchBrief: 'يختبر العلاقة الإحصائية بين الحروف المقطعة في فواتح السور وبنية الحروف الداخلية لعوائل السور المتآخية.',
        keywords: ['فواتح', 'حروف مقطعة', 'عوائل', 'حواميم', 'مسبحات', 'طواسين'],
        icon: Sparkles,
      },
      {
        id: 'lexical-richness',
        label: 'مختبر زيف، والتنوع المعجمي',
        desc: 'قانون زيف اللساني، التنوع المفرداتي، والتناسب الذهبي',
        researchBrief: 'يقيس الثراء المعجمي وتكرار الرتب وفق قانون زيف ومنحنيات التنوع المفرداتي عبر السور والأحزاب.',
        keywords: ['زيف', 'تنوع معجمي', 'مفردات', 'ثراء', 'ذهبي', 'لسانيات'],
        icon: Brain,
      },
    ],
  },
  {
    id: 'similarity',
    label: 'التشابه والتنقيب',
    shortLabel: 'التشابه',
    shortSummary: 'مصفوفة التشابه، العناقيد، المتشابهات، الترددات القرآنية',
    scopeSummary: 'قياس التقارب الإحصائي بين السور وتصنيفها وتقصي المتشابهات والترددات.',
    icon: Network,
    items: [
      {
        id: 'similarity-matrix',
        label: 'مصفوفة تشابه السور',
        desc: 'مصفوفة ومستكشف التشابه الصرفي والإحصائي 114×114',
        researchBrief: 'يُظهر شبكة الارتباطات والتشابه الكمي بين السور الـ 114 في مصفوفة تفاعلية مع استكشاف أقرب النظائر لكل سورة.',
        keywords: ['مصفوفة', 'تشابه', '114', 'ارتباط', 'شبكة', 'نظائر'],
        icon: Network,
      },
      {
        id: 'similarity-clusters',
        label: 'عناقيد وتصنيف السور',
        desc: 'عناقيد تحزيب الصحابة المأثور (فَمِي بِشَوْقٍ) والتدرج الإيقاعي',
        researchBrief: 'يحلل تقسيمات السور إلى عناقيد رياضية ويقارنها بتحزيب الصحابة المأثور وتدرجات التجانس الإحصائي.',
        keywords: ['عناقيد', 'تصنيف', 'تحزيب', 'فمي بشوق', 'تجمع'],
        icon: Share2,
      },
      {
        id: 'mutashabihat-lab',
        label: 'مختبر المتشابهات',
        desc: 'مقارنة المتشابهات اللفظية والزيادة والنقصان وضوابط التمييز والمراجعة',
        researchBrief: 'يعرض الآيات المتشابهة لفظياً مع إبراز مواضع الفروق والزيادة والنقصان وضوابط الضبط والمراجعة.',
        keywords: ['متشابهات', 'لفظية', 'مقارنة', 'حفظ', 'ضوابط', 'مراجعة'],
        icon: Sparkles,
      },
      {
        id: 'word-frequencies',
        label: 'مختبر الترددات القرآنية',
        desc: 'إحصاءات ترددات الكلمات القرآنية ومواضعها وعلاقاتها العددية',
        researchBrief: 'يفهرس التردد الدقيق للكلمات عبر القرآن ومواضع ورودها الأولى والأخيرة والفروق والعلاقات الرقمية بينها.',
        keywords: ['ترددات', 'تكرار', 'كلمات', 'توافق', 'علاقات عددية'],
        icon: BarChart3,
      },
    ],
  },
];

export const STANDARDS_LAB_ITEM: LabToolItem = {
  id: 'statistical-standards',
  label: 'مختبر المعايير الإحصائية',
  desc: 'مركز ضبط منهجيات العد والبسملة والألفات والتمييز الإملائي',
  researchBrief: 'يتيح تخصيص القواعد المنهجية للعد القرآني (كاحتساب البسملة وألفات الوصل والرسم العثماني والإملائي) وتطبيقها حياً على جميع المختبرات.',
  keywords: ['معايير', 'إحصائية', 'منهجية', 'عد', 'بسملة', 'رسم', 'توحيد'],
  icon: SlidersHorizontal,
};

export const METHODOLOGY_REFERENCE_ITEM: LabToolItem = {
  id: 'methodology-reference',
  label: 'المرجع المنهجي — بصمة السور',
  desc: 'التوثيق الرياضي واللساني لقواعد العد والمعادلات المعتمدة',
  researchBrief: 'يعرض المنهجية الرياضية واللغوية التي بُنيت عليها الحسابات ومقاييس التشابه والروايات المعتمدة في المنصة للتحقق والتوثيق البحثي.',
  keywords: ['مرجع', 'منهجي', 'توثيق', 'معادلات', 'أكاديمي'],
  icon: FileText,
  isMethodology: true,
};

export const STANDARDS_HOME_GROUP: HomeLabGroupDefinition = {
  id: 'standards',
  label: 'الضبط المنهجي',
  shortLabel: 'المنهجية',
  shortSummary: 'مختبر المعايير الإحصائية، المرجع المنهجي الشامل',
  scopeSummary: 'ضبط قواعد العد والإملاء الموحدة ومراجعة التوثيق الرياضي واللساني للمنصة.',
  icon: SlidersHorizontal,
  items: [STANDARDS_LAB_ITEM, METHODOLOGY_REFERENCE_ITEM],
};

export const ALL_HOME_GROUPS: HomeLabGroupDefinition[] = [
  ...LAB_GROUPS,
  STANDARDS_HOME_GROUP,
];

export function findLabItemByTab(tab: ActiveTab): {
  group: LabGroupDefinition | null;
  item: LabToolItem;
} {
  if (tab === 'statistical-standards') {
    return { group: null, item: STANDARDS_LAB_ITEM };
  }
  for (const group of LAB_GROUPS) {
    const found = group.items.find((item) => item.id === tab);
    if (found) {
      return { group, item: found };
    }
  }
  if (tab === 'letters-comparator') {
    const lettersGroup = LAB_GROUPS.find((g) => g.id === 'letters') || LAB_GROUPS[0];
    return {
      group: lettersGroup,
      item: {
        id: 'letters-comparator',
        label: 'مقارنة تكرار الحروف',
        desc: 'مقارنة نسب وتكرارات الحروف بين السور',
        researchBrief: 'يقارن توزع الحروف وتكراراتها بين السور المختارة.',
        keywords: ['حروف', 'مقارنة'],
        icon: BarChart3,
      },
    };
  }
  if (tab === 'similarity-closest') {
    const simGroup = LAB_GROUPS.find((g) => g.id === 'similarity') || LAB_GROUPS[0];
    return {
      group: simGroup,
      item: {
        id: 'similarity-closest',
        label: 'أقرب السور',
        desc: 'اكتشاف السور الأقرب إحصائياً',
        researchBrief: 'يعرض أقرب السور تشابهاً في البصمة الرقمية واللفظية.',
        keywords: ['تشابه', 'أقرب'],
        icon: Network,
      },
    };
  }
  return { group: LAB_GROUPS[0], item: LAB_GROUPS[0].items[0] };
}
