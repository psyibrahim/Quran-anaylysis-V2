import { formatSurahName } from '../../utils/arabic';
import {
  getPropertyDescriptor,
  NumericPropertyKey,
  PrimeElementKind,
  RelationOperator,
  RelationQueryConfig,
} from '../../utils/primePositionsEngine';

export interface PropertyUXMeta {
  plainLabel: string;
  groupLabel: string;
  description: string;
  example: string;
  distinction?: string;
}

export const PROPERTY_UX_META: Record<NumericPropertyKey, PropertyUXMeta> = {
  // Surah-level
  surah_number: {
    plainLabel: 'رقم السورة في المصحف',
    groupLabel: 'خصائص السورة',
    description: 'الترتيب التسلسلي للسورة في المصحف من الفاتحة (1) إلى الناس (114).',
    example: 'مثال: سورة البقرة رقمها 2، وسورة الفلق رقمها 113.',
  },
  surah_total_verses: {
    plainLabel: 'عدد آيات السورة',
    groupLabel: 'خصائص السورة',
    description: 'مجموع الآيات الكامل داخل السورة (وفق الرواية والمصحف النشط).',
    example: 'مثال: سورة الكوثر عدد آياتها 3، وسورة البقرة 286.',
  },
  surah_total_words: {
    plainLabel: 'عدد كلمات السورة',
    groupLabel: 'خصائص السورة',
    description: 'مجموع الكلمات الكامل داخل السورة وفق معيار عدّ الكلمات النشط.',
    example: 'مثال: سورة الفاتحة مجموع كلماتها 29 كلمة في عدّ حفص.',
  },
  surah_total_chars: {
    plainLabel: 'عدد حروف السورة',
    groupLabel: 'خصائص السورة',
    description: 'مجموع الوحدات الحرفية في السورة كاملة وفق المعيار الإحصائي النشط.',
    example: 'مثال: يقيس الطول الحرفي الإجمالي للسورة كاملة.',
  },

  // Verse-level
  verse_local_pos: {
    plainLabel: 'رقم الآية داخل السورة (الترتيب المحلي)',
    groupLabel: 'خصائص الآية',
    description: 'ترتيب الآية بدءاً من 1 في كل سورة على حدة.',
    example: 'مثال: أول آية في سورة البقرة رقمها المحلي 1.',
    distinction: 'الفرق: الترتيب المحلي يبدأ من 1 في كل سورة، بينما العام يكمل العدّ من أول المصحف.',
  },
  verse_global_pos: {
    plainLabel: 'رقم الآية في المصحف (الترتيب العام)',
    groupLabel: 'خصائص الآية',
    description: 'ترتيب الآية التراكمي من بداية المصحف (من 1 في الفاتحة إلى نهاية الناس).',
    example: 'مثال: الآية 1 من سورة البقرة ترتيبها العام في المصحف #8 (بعد 7 آيات من الفاتحة).',
    distinction: 'الفرق: الترتيب العام تراكمي عبر المصحف كله، بخلاف الترتيب المحلي داخل السورة.',
  },
  verse_word_count: {
    plainLabel: 'عدد كلمات الآية',
    groupLabel: 'خصائص الآية',
    description: 'عدد الكلمات الموجودة داخل هذه الآية فقط.',
    example: 'مثال: آية «ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ» عدد كلماتها 4.',
  },
  verse_char_count: {
    plainLabel: 'عدد حروف الآية',
    groupLabel: 'خصائص الآية',
    description: 'مجموع الوحدات الحرفية داخل هذه الآية وفق المعيار النشط.',
    example: 'مثال: يقيس طول الآية بعدد حروفها.',
  },

  // Word-level
  word_local_pos: {
    plainLabel: 'ترتيب الكلمة داخل السورة (محلي)',
    groupLabel: 'خصائص الكلمة',
    description: 'الرقم التسلسلي للكلمة من بداية السورة حتى نهايتها.',
    example: 'مثال: الكلمة الخامسة في السورة قيمتها 5 مهما كان رقم آيتها.',
    distinction: 'الفرق: الترتيب المحلي يُعدّ من أول السورة، والعام من أول المصحف، والترتيب بالآية يعود إلى 1 مع كل آية.',
  },
  word_global_pos: {
    plainLabel: 'ترتيب الكلمة في المصحف (عام)',
    groupLabel: 'خصائص الكلمة',
    description: 'الرقم التسلسلي التراكمي للكلمة من أول كلمة في سورة الفاتحة.',
    example: 'مثال: أول كلمة في سورة البقرة ترتيبها العام #30 بعد 29 كلمة في الفاتحة.',
    distinction: 'الفرق: يتراكم عبر المصحف كله، على عكس الترتيب المحلي داخل السورة أو داخل الآية.',
  },
  word_index_in_verse: {
    plainLabel: 'ترتيب الكلمة داخل الآية',
    groupLabel: 'خصائص الكلمة',
    description: 'موقع الكلمة داخل آيتها فقط (1 للأولى، 2 للثانية، ويعود إلى 1 في الآية التالية).',
    example: 'مثال: في «بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ»، كلمة «ٱللَّهِ» ترتيبها 2 داخل الآية.',
    distinction: 'الفرق: يُقاس داخل الآية الواحدة فقط، بخلاف ترتيب الكلمة من بداية السورة أو المصحف.',
  },
  word_char_count: {
    plainLabel: 'عدد حروف الكلمة',
    groupLabel: 'خصائص الكلمة',
    description: 'عدد الوحدات الحرفية التي تتكون منها الكلمة وفق المعيار الإحصائي النشط.',
    example: 'مثال: كلمة «ٱلْحَمْدُ» تتكون من 5 حروف.',
  },

  // Letter-level
  letter_local_pos: {
    plainLabel: 'ترتيب الحرف داخل السورة (محلي)',
    groupLabel: 'خصائص الحرف',
    description: 'الرقم التسلسلي للحرف من بداية السورة حتى نهايتها.',
    example: 'مثال: عاشر حرف في السورة قيمته 10.',
    distinction: 'الفرق: يُعدّ من بداية السورة، بينما العام من بداية المصحف، وداخل الآية/الكلمة يبدأ من 1 في كل منهما.',
  },
  letter_global_pos: {
    plainLabel: 'ترتيب الحرف في المصحف (عام)',
    groupLabel: 'خصائص الحرف',
    description: 'الرقم التسلسلي التراكمي للحرف من بداية المصحف كاملاً.',
    example: 'مثال: يمتد من الحرف #1 في الفاتحة إلى آخر حرف في سورة الناس.',
    distinction: 'الفرق: ترقيم تراكمي عبر المصحف كله وليس داخل سورة أو آية أو كلمة واحدة.',
  },
  letter_index_in_verse: {
    plainLabel: 'ترتيب الحرف داخل الآية',
    groupLabel: 'خصائص الحرف',
    description: 'موقع الحرف من بداية الآية التي يقع فيها (يعود إلى 1 مع بداية كل آية).',
    example: 'مثال: الحرف العاشر في الآية قيمته 10.',
    distinction: 'الفرق: يبدأ العدّ من أول كل آية، بخلاف موضع الحرف داخل الكلمة أو السورة.',
  },
  letter_index_in_word: {
    plainLabel: 'ترتيب الحرف داخل الكلمة',
    groupLabel: 'خصائص الحرف',
    description: 'موقع الحرف داخل كلمته فقط (1 للحرف الأول، 2 للثاني... حتى آخر حرف فيها).',
    example: 'مثال: في كلمة من 4 حروف، يأخذ الحرف الأخير فيها الترتيب 4.',
    distinction: 'الفرق: يقيس موقع الحرف داخل الكلمة وحدها، لا داخل الآية ولا السورة.',
  },
};

export interface OperatorUXMeta {
  plainLabel: string;
  questionMeaning: string;
  example: string;
  formulaPattern: (aLabel: string, bLabel: string) => string;
  note?: string;
}

export const OPERATOR_UX_META: Record<RelationOperator, OperatorUXMeta> = {
  eq: {
    plainLabel: 'تساوي (=)',
    questionMeaning: 'هل القيمة الأولى تساوي القيمة الثانية تماماً؟',
    example: 'مثال: يتحقق الشرط إذا كانت القيمة الأولى 5 والقيمة الثانية 5.',
    formulaPattern: (a, b) => `${a} = ${b}`,
  },
  gt: {
    plainLabel: 'أكبر من (>)',
    questionMeaning: 'هل القيمة الأولى أكبر من القيمة الثانية؟',
    example: 'مثال: يتحقق الشرط إذا كانت الأولى 7 والثانية 4 (7 > 4).',
    formulaPattern: (a, b) => `${a} > ${b}`,
  },
  lt: {
    plainLabel: 'أصغر من (<)',
    questionMeaning: 'هل القيمة الأولى أصغر من القيمة الثانية؟',
    example: 'مثال: يتحقق الشرط إذا كانت الأولى 3 والثانية 8 (3 < 8).',
    formulaPattern: (a, b) => `${a} < ${b}`,
  },
  multiple_of: {
    plainLabel: 'مضاعف للثانية (تقبل القسمة عليها)',
    questionMeaning: 'هل القيمة الأولى من مضاعفات القيمة الثانية (تُقسم عليها دون باقٍ)؟',
    example: 'مثال: 12 مضاعف لـ 4 لأن 12 ÷ 4 = 3 والباقي صفر.',
    formulaPattern: (a, b) => `${a} مضاعف لـ ${b} (${a} ÷ ${b} دون باقٍ)`,
  },
  divides: {
    plainLabel: 'قاسم للثانية (تقسمها دون باقٍ)',
    questionMeaning: 'هل القيمة الأولى تقسم القيمة الثانية دون باقٍ (أي الثانية مضاعف للأولى)؟',
    example: 'مثال: 3 قاسم لـ 12 لأن 12 ÷ 3 = 4 والباقي صفر.',
    formulaPattern: (a, b) => `${a} قاسم لـ ${b} (${b} ÷ ${a} دون باقٍ)`,
  },
  both_prime: {
    plainLabel: 'كلاهما عدد أولي معاً',
    questionMeaning: 'هل القيمة الأولى عدد أولي والقيمة الثانية عدد أولي في الوقت نفسه؟',
    example: 'مثال: يتحقق عند (3 و 5) ولا يتحقق عند (3 و 4) لأن 4 غير أولي.',
    formulaPattern: (a, b) => `(${a}) عدد أولي ∧ (${b}) عدد أولي`,
  },
  second_is_prime: {
    plainLabel: 'الخاصية الثانية عدد أولي (تجاهل الأولى)',
    questionMeaning: 'هل القيمة الثانية وحدها عدد أولي؟ (هذا الخيار لا يربط بين الخاصيتين فعلياً).',
    example: 'مثال: يتحقق متى كانت القيمة الثانية 2 أو 3 أو 5 أو 7... بصرف النظر عن الأولى.',
    formulaPattern: (_a, b) => `${b} عدد أولي (دون استخدام الخاصية الأولى)`,
    note: 'تنبيه: هذا الخيار يفحص خاصية واحدة فقط ويتجاهل الخاصية الأولى؛ لاختبار خاصية منفردة يُنصح باستخدام «مختبر الفرضيات».',
  },
  sum_is_prime: {
    plainLabel: 'مجموعهما عدد أولي (أ + ب أولي)',
    questionMeaning: 'هل حاصل جمع القيمة الأولى مع القيمة الثانية ينتج عدداً أولياً؟',
    example: 'مثال: 2 + 3 = 5 (عدد أولي ✓)، أما 3 + 5 = 8 (غير أولي ✗).',
    formulaPattern: (a, b) => `(${a} + ${b}) عدد أولي`,
  },
  diff_is_prime: {
    plainLabel: 'الفرق بينهما عدد أولي (|أ − ب| أولي)',
    questionMeaning: 'هل الفرق المطلق (الموجب) بين القيمتين ينتج عدداً أولياً؟',
    example: 'مثال: |7 − 4| = 3 (عدد أولي ✓)، أما |7 − 3| = 4 (غير أولي ✗).',
    formulaPattern: (a, b) => `|${a} − ${b}| عدد أولي`,
  },
};

export interface PresetUXMeta {
  id: string;
  label: string;
  whatItTests: string;
  whyUseful: string;
  config: RelationQueryConfig;
}

export const RELATION_PRESET_DETAILS: PresetUXMeta[] = [
  {
    id: 'word_pos_eq_chars',
    label: 'موضع الكلمة الأولي المحلي = عدد حروفها',
    whatItTests:
      'يفحص كل كلمة يقع ترتيبها داخل السورة في موضع أولي (2، 3، 5، 7...) ويسأل: هل رقم موضعها في السورة يساوي عدد حروفها؟',
    whyUseful:
      'يوضح المقارنة المباشرة بين موضع الكلمة وخصيصتها الذاتية (عدد الحروف)، وتقل المطابقة بطبيعة الحال في السور الطويلة لأن الترتيب يكبر بينما طول الكلمة محدود.',
    config: {
      elementKind: 'word',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_local_pos',
      propertyB: 'word_char_count',
      operator: 'eq',
    },
  },
  {
    id: 'verse_words_chars_both_prime',
    label: 'آية بموضع أولي: عدد كلماتها وعدد حروفها أوليان',
    whatItTests:
      'يفحص الآيات الواقعة في أرقام آيات أولية داخل كل سورة ويسأل: هل عدد كلماتها وعدد حروفها كلاهما عددان أوليان معاً؟',
    whyUseful:
      'يُبرز كيف تقارن الأداة بين خاصيتين مستقلتين للآية، وكيف تقارن النتيجة بخط الأساس (الآيات غير الأولية في الموضع).',
    config: {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_word_count',
      propertyB: 'verse_char_count',
      operator: 'both_prime',
    },
  },
  {
    id: 'surah_num_eq_prime_verse',
    label: 'رقم السورة = رقم الآية الأولي',
    whatItTests:
      'يفحص الآيات ذات الأرقام الأولية داخل كل سورة ويسأل: هل رقم الآية داخل السورة يساوي رقم ترتيب السورة نفسها في المصحف؟',
    whyUseful:
      'مثال واضح على اختبار العلاقة بين خاصية للآية وخاصية موروثة من السورة، وكيف يظهر تنبيه التجميع الهرمي عندما تقترن خاصية السورة بالآيات.',
    config: {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'surah_number',
      propertyB: 'verse_local_pos',
      operator: 'eq',
    },
  },
  {
    id: 'letter_ends_word_fatihah',
    label: 'الحرف بموضع أولي يختم كلمته (ترتيبه = عدد حروفها)',
    whatItTests:
      'يفحص الحروف الواقعة في مواضع أولية داخل سورة الفاتحة ويسأل: هل ترتيب الحرف داخل كلمته يساوي إجمالي عدد حروف تلك الكلمة (أي هل هو آخر حرف فيها)؟',
    whyUseful:
      'يشرح الفرق بين «الترتيب داخل السورة» (المُستعمل للتصفية) و«الترتيب داخل الكلمة» و«طول الكلمة»، كما يوضح تنبيه العينة الصغيرة والتجميع الهرمي.',
    config: {
      elementKind: 'letter',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'letter_index_in_word',
      propertyB: 'word_char_count',
      operator: 'eq',
    },
  },
];

const ELEMENT_KIND_PLURAL: Record<PrimeElementKind, string> = {
  surah: 'السور',
  verse: 'الآيات',
  word: 'الكلمات',
  letter: 'الحروف',
};

export interface RelationQuestionFormulation {
  targetPhrase: string;
  conditionPhrase: string;
  fullSentence: string;
  mathFormula: string;
  scopeSummary: string;
  isComplexOrSpecial: boolean;
}

export function describeTargetPopulation(
  config: Pick<
    RelationQueryConfig,
    'elementKind' | 'scope' | 'surahNumber' | 'coordinateMode' | 'onlyPrimePositioned'
  >,
  surahNameLookup?: (surahNumber: number) => string
): {
  elementLabel: string;
  scopeLabel: string;
  coordinateLabel: string;
  filterLabel: string;
  targetPhrase: string;
} {
  const elementLabel = ELEMENT_KIND_PLURAL[config.elementKind];
  const resolvedSurah =
    config.scope === 'surah'
      ? surahNameLookup
        ? surahNameLookup(config.surahNumber ?? 1)
        : `السورة رقم ${config.surahNumber ?? 1}`
      : 'القرآن كاملاً';
  const scopeLabel = config.scope === 'quran' ? 'القرآن كاملاً' : resolvedSurah;
  const coordinateLabel =
    config.elementKind === 'surah'
      ? 'ترتيب السورة في المصحف'
      : config.coordinateMode === 'local'
        ? 'الموضع المحلي (داخل السورة)'
        : 'الموضع العام (في المصحف)';
  const filterLabel = config.onlyPrimePositioned
    ? config.elementKind === 'surah'
      ? 'السور ذات الأرقام الأولية فقط'
      : config.coordinateMode === 'local'
        ? 'المواضع المحلية الأولية فقط'
        : 'المواضع العامة الأولية فقط'
    : 'جميع العناصر (دون تصفية بالأولية)';

  let posFilterClause = 'كافةً';
  if (config.onlyPrimePositioned) {
    if (config.elementKind === 'surah') {
      posFilterClause = 'التي أرقامها أعداد أولية';
    } else if (config.coordinateMode === 'local') {
      posFilterClause = 'الواقعة في مواضع محلية أولية';
    } else {
      posFilterClause = 'الواقعة في مواضع عامة أولية';
    }
  }

  const scopeClause =
    config.scope === 'quran'
      ? config.elementKind === 'surah'
        ? 'في المصحف'
        : 'في القرآن كاملاً'
      : `داخل ${resolvedSurah}`;

  const targetPhrase = `${elementLabel} ${posFilterClause} ${scopeClause}`;

  return {
    elementLabel,
    scopeLabel,
    coordinateLabel,
    filterLabel,
    targetPhrase,
  };
}

export function formatRelationQuestion(
  config: RelationQueryConfig,
  surahNameLookup?: (surahNumber: number) => string
): RelationQuestionFormulation {
  const metaA = PROPERTY_UX_META[config.propertyA];
  const metaB = PROPERTY_UX_META[config.propertyB];
  const descA = getPropertyDescriptor(config.propertyA);
  const descB = getPropertyDescriptor(config.propertyB);
  const labelA = metaA?.plainLabel ?? descA.shortLabel;
  const labelB = metaB?.plainLabel ?? descB.shortLabel;
  const shortA = descA.shortLabel;
  const shortB = descB.shortLabel;

  const target = describeTargetPopulation(config, surahNameLookup);
  const opMeta = OPERATOR_UX_META[config.operator];

  let conditionPhrase: string;
  let isComplexOrSpecial = false;

  switch (config.operator) {
    case 'eq':
      conditionPhrase = `هل «${labelA}» يساوي «${labelB}»؟`;
      break;
    case 'gt':
      conditionPhrase = `هل «${labelA}» أكبر من «${labelB}»؟`;
      break;
    case 'lt':
      conditionPhrase = `هل «${labelA}» أصغر من «${labelB}»؟`;
      break;
    case 'multiple_of':
      conditionPhrase = `هل «${labelA}» من مضاعفات «${labelB}» (يقبل القسمة عليه دون باقٍ)؟`;
      isComplexOrSpecial = true;
      break;
    case 'divides':
      conditionPhrase = `هل «${labelA}» قاسم لـ «${labelB}» (يقسمه دون باقٍ)؟`;
      isComplexOrSpecial = true;
      break;
    case 'both_prime':
      conditionPhrase = `هل كلٌّ من «${labelA}» و«${labelB}» عدد أولي في الوقت نفسه؟`;
      isComplexOrSpecial = true;
      break;
    case 'second_is_prime':
      conditionPhrase = `هل «${labelB}» عدد أولي؟ (ملاحظة: «${labelA}» لا تدخل في الشرط)`;
      isComplexOrSpecial = true;
      break;
    case 'sum_is_prime':
      conditionPhrase = `هل مجموع «${labelA}» و«${labelB}» عدد أولي؟`;
      isComplexOrSpecial = true;
      break;
    case 'diff_is_prime':
      conditionPhrase = `هل الفرق المطلق بين «${labelA}» و«${labelB}» عدد أولي؟`;
      isComplexOrSpecial = true;
      break;
  }

  const fullSentence = `سنختبر بالنسبة إلى ${target.targetPhrase}: ${conditionPhrase}`;
  const mathFormula = opMeta.formulaPattern(shortA, shortB);
  const scopeSummary = `${target.elementLabel} · ${target.scopeLabel} · ${target.coordinateLabel} · ${target.filterLabel}`;

  return {
    targetPhrase: target.targetPhrase,
    conditionPhrase,
    fullSentence,
    mathFormula,
    scopeSummary,
    isComplexOrSpecial,
  };
}

export function formatSurahDisplayName(
  surahNumber: number,
  surahName?: string
): string {
  if (!surahName) return `السورة رقم ${surahNumber}`;
  return formatSurahName(surahName);
}

export function findMatchingPresetDetail(config: RelationQueryConfig): PresetUXMeta | null {
  return (
    RELATION_PRESET_DETAILS.find(
      (p) =>
        p.config.elementKind === config.elementKind &&
        p.config.scope === config.scope &&
        (p.config.scope !== 'surah' ||
          (p.config.surahNumber ?? 1) === (config.surahNumber ?? 1)) &&
        p.config.coordinateMode === config.coordinateMode &&
        p.config.onlyPrimePositioned === config.onlyPrimePositioned &&
        p.config.propertyA === config.propertyA &&
        p.config.propertyB === config.propertyB &&
        p.config.operator === config.operator
    ) ?? null
  );
}
