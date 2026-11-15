import { LexicalNormalizationLevel } from './lexicalFilters';

export interface LexicalNormalizationLevelInfo {
  id: LexicalNormalizationLevel;
  label: string;
  isDefaultEngine: boolean;
  shortDefinition: string;
  detailedRules: string[];
}

export interface LexicalNormalizationQuranExample {
  id: string;
  category: string;
  mergeOutcome: 'merged_in_l5' | 'disambiguated_in_l5' | 'independent_in_both';
  mergeOutcomeLabel: string;
  ruleResponsible: string;
  tokens: Array<{
    ref: string;
    raw: string;
    l3: string;
    l5: string;
  }>;
}

export const LEXICAL_NORMALIZATION_LEVELS: Record<
  LexicalNormalizationLevel,
  LexicalNormalizationLevelInfo
> = {
  L3: {
    id: 'L3',
    label: 'التطبيع الإملائي القياسي',
    isDefaultEngine: true,
    shortDefinition:
      'يحوّل الرسم العثماني إلى الإملاء القياسي الحديث دون تجريد السوابق أو دمج الأدوات، فتبقى كل صورة إملائية نوعاً مستقلاً.',
    detailedRules: [
      'إزالة التشكيل وعلامات الوقف والضبط المصحفي والتطويل.',
      'توحيد همزة الوصل (ٱ ← ا) والألف الخنجرية، والياء الورشية المردودة (ے ← ي)، والواوات العثمانية المنقلبة (مثل: ٱلصَّلَوٰةَ ← الصلاة)، والتاءات المفتوحة القياسية (مثل: رحمت ← رحمة).',
      'الإبقاء على السوابق المتصلة (و، ف، ب، ل، ت، ال) كما هي دون حذف أو دمج.'
    ]
  },
  L5: {
    id: 'L5',
    label: 'التوحيد المعجمي المحدود',
    isDefaultEngine: false,
    shortDefinition:
      'يبني على الإملاء القياسي ثم يوحّد سوابق فئات مغلقة محددة (لفظ الجلالة، الموصولات، الإشارة، الضمائر، وأدوات محددة) مع صيانة الفروق التشكيلية.',
    detailedRules: [
      'يشترك مع التطبيع الإملائي القياسي في تحويل الرسم العثماني إلى الإملاء الحديث.',
      'يدمج سوابق لفظ الجلالة (الله، والله، بالله، لله، تالله...)، والأسماء الموصولة وأسماء الإشارة (الذين، الذي، التي، ذلك، هذا...)، والضمائر المنفصلة مع الواو والفاء (هو، هي، هم، نحن)، وبعض الأدوات (لا، ما، إن، أن، إذ، ثم).',
      'يقرأ التشكيل الأصلي قبل تجريده لحفظ الفروق المعجمية: مثل التمييز بين الفعلين (هَمَّ، وَهَمَّ) والضمير (هم)، وبين (إِذًۭا ← إذن) و(إِذَا) الشرطية، وبين (إِنْ) و(أَنْ).',
      'لا يمس الأسماء والأفعال العامة (مثل: الكتاب/والكتاب، قال/قالوا) ولا يستخرج الجذور الثلاثية.'
    ]
  }
};

export const LEXICAL_NORMALIZATION_TEXT_DISCLAIMER =
  'ملاحظة منهجية: اختيار مستوى التطبيع لا يغيّر النص القرآني ولا رسم المصحف إطلاقاً، وإنما يضبط طريقة معاملة الاختلافات الكتابية والسوابق عند العدّ والتحليل الإحصائي.';

export const LEXICAL_NORMALIZATION_STATS_IMPACT =
  'الأثر الإحصائي: يبقى إجمالي الكلمات (Tokens) ثابتاً في كلا المستويين (77,430 في حفص، و77,425 في ورش)، بينما يقل عدد الأنواع المعجمية (Types) قليلاً عند التوحيد المعجمي المحدود (حفص: من 14,878 إلى 14,845؛ ورش: من 15,135 إلى 15,101)، لكنه يؤثر بوضوح في رتب الكلمات عالية التواتر ومؤشرات التنوع (HD-D وMTLD وإنتروبيا شانون)؛ ففي سورة البقرة (حفص) مثلاً ينخفض MTLD من 205.54 إلى 159.45 وتتغير بعض رتب التنوع بين العناقيد.';

export const LEXICAL_NORMALIZATION_EXAMPLES: LexicalNormalizationQuranExample[] = [
  {
    id: 'allah-forms',
    category: 'لفظ الجلالة وسوابقه',
    mergeOutcome: 'merged_in_l5',
    mergeOutcomeLabel: 'تبقى 5 أنواع مستقلة في القياسي، وتُدمج في نوع واحد (الله) في المحدود',
    ruleResponsible: 'قائمة توحيد لفظ الجلالة وسوابقه في التوحيد المعجمي المحدود',
    tokens: [
      { ref: 'الفاتحة 1:1', raw: 'ٱللَّهِ', l3: 'الله', l5: 'الله' },
      { ref: 'الفاتحة 1:2', raw: 'لِلَّهِ', l3: 'لله', l5: 'الله' },
      { ref: 'البقرة 2:8', raw: 'بِٱللَّهِ', l3: 'بالله', l5: 'الله' },
      { ref: 'البقرة 2:19', raw: 'وَٱللَّهُ', l3: 'والله', l5: 'الله' },
      { ref: 'يوسف 12:73', raw: 'تَٱللَّهِ', l3: 'تالله', l5: 'الله' }
    ]
  },
  {
    id: 'relatives-pronouns',
    category: 'الموصولات والضمائر مع الواو والفاء واللام',
    mergeOutcome: 'merged_in_l5',
    mergeOutcomeLabel: 'تبقى مستقلة حسب السابقة في القياسي، وتُدمج تحت أصلها في المحدود',
    ruleResponsible: 'توحيد الأسماء الموصولة والضمائر المنفصلة في الفئات المغلقة',
    tokens: [
      { ref: 'الفاتحة 1:7', raw: 'ٱلَّذِينَ', l3: 'الذين', l5: 'الذين' },
      { ref: 'البقرة 2:4', raw: 'وَٱلَّذِينَ', l3: 'والذين', l5: 'الذين' },
      { ref: 'البقرة 2:79', raw: 'لِّلَّذِينَ', l3: 'للذين', l5: 'الذين' },
      { ref: 'البقرة 2:29', raw: 'هُوَ', l3: 'هو', l5: 'هو' },
      { ref: 'البقرة 2:29', raw: 'وَهُوَ', l3: 'وهو', l5: 'هو' },
      { ref: 'البقرة 2:184', raw: 'فَهُوَ', l3: 'فهو', l5: 'هو' }
    ]
  },
  {
    id: 'diacritic-disambiguation',
    category: 'صيانة الفروق التشكيلية والدلالية',
    mergeOutcome: 'disambiguated_in_l5',
    mergeOutcomeLabel: 'يُفقد التمييز في القياسي لتجريده الحركات، ويُصان في المحدود قبل التجريد',
    ruleResponsible: 'حفظ دلالة التشكيل قبل التجريد للفصل بين الفعل والضمير وبين (إِذًا) و(إِذَا)',
    tokens: [
      { ref: 'يوسف 12:24', raw: 'وَهَمَّ', l3: 'وهم', l5: 'وهم' },
      { ref: 'البقرة 2:25', raw: 'وَهُمْ', l3: 'وهم', l5: 'هم' },
      { ref: 'المائدة 5:11', raw: 'هَمَّ', l3: 'هم', l5: 'هَمَّ' },
      { ref: 'البقرة 2:4', raw: 'هُمْ', l3: 'هم', l5: 'هم' },
      { ref: 'النساء 4:53', raw: 'فَإِذًۭا', l3: 'فإذا', l5: 'إذن' },
      { ref: 'البقرة 2:200', raw: 'فَإِذَا', l3: 'فإذا', l5: 'إذا' }
    ]
  },
  {
    id: 'general-words-unmerged',
    category: 'حدود التوحيد (الأسماء والأفعال العامة)',
    mergeOutcome: 'independent_in_both',
    mergeOutcomeLabel: 'تبقى أنواعاً مستقلة في كلا المستويين (لا تجذير ولا تجريد عام)',
    ruleResponsible: 'حماية أصول الكلمات العامة ومنع حذف السوابق خارج الفئات المغلقة',
    tokens: [
      { ref: 'البقرة 2:2', raw: 'ٱلْكِتَٰبُ', l3: 'الكتاب', l5: 'الكتاب' },
      { ref: 'البقرة 2:177', raw: 'وَٱلْكِتَٰبِ', l3: 'والكتاب', l5: 'والكتاب' },
      { ref: 'البقرة 2:30', raw: 'قَالَ', l3: 'قال', l5: 'قال' },
      { ref: 'البقرة 2:11', raw: 'قَالُوٓا۟', l3: 'قالوا', l5: 'قالوا' }
    ]
  }
];

export function getLexicalNormalizationLabel(level: LexicalNormalizationLevel): string {
  return LEXICAL_NORMALIZATION_LEVELS[level].label;
}
