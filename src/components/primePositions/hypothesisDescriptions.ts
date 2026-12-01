import {
  getPropertyDescriptor,
  HYPOTHESIS_OPERATORS,
  HypothesisCondition,
  HypothesisConditionOperator,
  HypothesisDefinition,
  HypothesisEvaluationResult,
  HypothesisIntegrityAssessment,
  HypothesisIntegrityIssueCode,
  NumericPropertyKey,
} from '../../utils/primePositionsEngine';
import {
  describeTargetPopulation,
  PROPERTY_UX_META,
} from './relationDescriptions';

const BLOCKING_ISSUE_CODES = new Set<HypothesisIntegrityIssueCode>([
  'no_conditions',
  'invalid_scope_surah',
  'unsupported_property_for_kind',
  'invalid_divisor',
  'invalid_target_value',
  'self_property_comparison',
]);

export function isHypothesisIssueBlockingError(code?: HypothesisIntegrityIssueCode): boolean {
  return code !== undefined && BLOCKING_ISSUE_CODES.has(code);
}

export interface HypothesisOperatorUXMeta {
  plainLabel: string;
  questionMeaning: string;
  example: string;
  inputHint?: string;
}

export const HYPOTHESIS_OPERATOR_UX_META: Record<
  HypothesisConditionOperator,
  HypothesisOperatorUXMeta
> = {
  is_prime: {
    plainLabel: 'عدد أولي (is prime)',
    questionMeaning:
      'هل قيمة هذه الخاصية عدد أولي (لا يقبل القسمة إلا على 1 ونفسه، مثل 2، 3، 5، 7، 11)؟',
    example: 'مثال: يتحقق عند 3 أو 5 أو 7، ولا يتحقق عند 1 أو 4 أو 6.',
  },
  is_not_prime: {
    plainLabel: 'ليس عدداً أولياً (not prime)',
    questionMeaning:
      'هل قيمة هذه الخاصية عدد غير أولي (مثل 1 أو الأعداد المركبة 4، 6، 8، 9...)؟',
    example: 'مثال: يتحقق عند 1 أو 4 أو 9، ولا يتحقق عند 2 أو 3 أو 5.',
  },
  eq: {
    plainLabel: 'يساوي قيمة محددة (=)',
    questionMeaning: 'هل قيمة هذه الخاصية تساوي تماماً الرقم الذي تحدده؟',
    example: 'مثال: يتحقق للشرط «= 7» فقط عندما تكون قيمة الخاصية 7.',
    inputHint: 'أدخل الرقم الصحيح المطلوب مساواته في حقل «القيمة».',
  },
  gt: {
    plainLabel: 'أكبر من (>)',
    questionMeaning: 'هل قيمة هذه الخاصية أكبر من الرقم الذي تحدده؟',
    example: 'مثال: للشرط «> 10»، تتحقق القيمة 11 وما فوقها، ولا تتحقق 10.',
    inputHint: 'أدخل الحد الأدنى غير المشمول في حقل «القيمة».',
  },
  lt: {
    plainLabel: 'أصغر من (<)',
    questionMeaning: 'هل قيمة هذه الخاصية أصغر من الرقم الذي تحدده؟',
    example: 'مثال: للشرط «< 5»، تتحقق القيم 1 و2 و3 و4، ولا تتحقق 5.',
    inputHint: 'أدخل الحد الأعلى غير المشمول في حقل «القيمة».',
  },
  divisible_by: {
    plainLabel: 'يقبل القسمة على قاسم (دون باقٍ)',
    questionMeaning:
      'هل تقبل قيمة هذه الخاصية القسمة على القاسم الذي تختاره دون أي باقٍ (أي من مضاعفاته)؟',
    example: 'مثال: عند اختيار القاسم 3، تتحقق القيم 3 و6 و9 لأن الباقي صفر.',
    inputHint: 'أدخل عدداً صحيحاً موجباً (1 أو أكبر) في حقل «القاسم».',
  },
  mod_eq: {
    plainLabel: 'باقي القسمة على قاسم يساوي قيمة',
    questionMeaning:
      'عند قسمة قيمة الخاصية على القاسم، هل يساوي الباقي الرقم المحدد؟',
    example: 'مثال: باقي قسمة 7 على 3 يساوي 1 (لأن 7 = 2×3 + 1).',
    inputHint: 'أدخل «القاسم» (≥ 1) وأدخل الباقي المطلوب في حقل «القيمة».',
  },
  eq_property: {
    plainLabel: 'يساوي خاصية أخرى للعنصر نفسه',
    questionMeaning:
      'هل تتساوى قيمة هذه الخاصية مع قيمة خاصية عددية أخرى للعنصر نفسه؟',
    example:
      'مثال: فحص ما إذا كان رقم الآية داخل السورة يساوي عدد كلماتها.',
    inputHint: 'اختر الخاصية المقابلة للمقارنة معها من القائمة المجاورة.',
  },
};

export interface LogicalOperatorUXMeta {
  shortTitle: string;
  ruleLabel: string;
  explanation: string;
  example: string;
}

export const LOGICAL_OPERATOR_UX_META: Record<'AND' | 'OR', LogicalOperatorUXMeta> = {
  AND: {
    shortTitle: 'تحقق جميع الشروط معاً — و (AND)',
    ruleLabel: 'و (AND)',
    explanation:
      'لا يدخل العنصر ضمن «الحالات المحققة» إلا إذا اجتاز جميع الشروط في القائمة معاً. إذا أخفق في شرط واحد فقط يُحسب من الحالات المخالفة.',
    example:
      'مثال: إذا اخترت «عدد الكلمات > 10» و«عدد الحروف أولي»، يجب أن يكون العنصر فوق 10 كلمات وأن يكون عدد حروفه أولياً في آنٍ واحد.',
  },
  OR: {
    shortTitle: 'تحقق شرط واحد على الأقل — أو (OR)',
    ruleLabel: 'أو (OR)',
    explanation:
      'يدخل العنصر ضمن «الحالات المحققة» متى حقّق شرطاً واحداً على الأقل من القائمة. ولا يُحسب من الحالات المخالفة إلا إذا أخفق في جميع الشروط.',
    example:
      'مثال: إذا اخترت «عدد الكلمات > 10» أو «عدد الحروف أولي»، يكفي تحقق أحدهما فقط لنجاح العنصر.',
  },
};

export function describeHypothesisKind(hyp: HypothesisDefinition): {
  kindLabel: string;
  summary: string;
} {
  if (hyp.conditions.length <= 1) {
    return {
      kindLabel: 'فرضية أحادية الشرط',
      summary: 'تفحص شرطاً رياضياً واحداً على كل عنصر ضمن النطاق المحدد.',
    };
  }
  if (hyp.logicalOperator === 'AND') {
    return {
      kindLabel: `فرضية مركبة بـ «و» (${hyp.conditions.length} شروط معاً)`,
      summary:
        'تجمع جميع الشروط بقاعدة واحدة (AND): يجب نجاح العنصر في كل الشروط معاً.',
    };
  }
  return {
    kindLabel: `فرضية مركبة بـ «أو» (${hyp.conditions.length} شروط بديلة)`,
    summary:
      'تجمع جميع الشروط بقاعدة واحدة (OR): يكفي نجاح العنصر في شرط واحد على الأقل.',
  };
}

export interface HypothesisPresetDetail {
  id: string;
  label: string;
  whatItTests: string;
  whyUseful: string;
  createDraft: () => HypothesisDefinition;
  matchesShape: (hyp: HypothesisDefinition) => boolean;
}

export const HYPOTHESIS_PRESET_DETAILS: HypothesisPresetDetail[] = [
  {
    id: 'single_word_chars_prime',
    label: 'أولية عدد حروف الكلمة ذات الموضع الأولي (شرط واحد)',
    whatItTests:
      'يفحص الكلمات الواقعة في مواضع محلية أولية داخل الفاتحة: هل عدد حروف الكلمة عدد أولي؟',
    whyUseful:
      'نقطة بداية واضحة لفرضية أحادية الشرط؛ تفحص خاصية ذاتية مستقلة عن رقم الموضع.',
    createDraft: () => ({
      id: `hyp_preset_1_${Date.now()}`,
      title: 'أولية عدد حروف الكلمة عند أولية موضعها المحلي',
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [
        { id: `cond_p1_${Date.now()}`, property: 'word_char_count', operator: 'is_prime' },
      ],
    }),
    matchesShape: (hyp) =>
      hyp.elementKind === 'word' &&
      hyp.scope === 'surah' &&
      (hyp.surahNumber ?? 1) === 1 &&
      hyp.coordinateMode === 'local' &&
      hyp.onlyPrimePositioned === true &&
      hyp.conditions.length === 1 &&
      hyp.conditions[0].property === 'word_char_count' &&
      hyp.conditions[0].operator === 'is_prime',
  },
  {
    id: 'and_verse_prime_words_and_long',
    label: 'آيات بموضع أولي: كلماتها أولية وحروفها > 20 (ربط «و» AND)',
    whatItTests:
      'يفحص الآيات ذات الأرقام الأولية في كامل القرآن بشرطين معاً: عدد كلماتها أولي، وعدد حروفها أكبر من 20.',
    whyUseful:
      'يوضّح دور الربط المشترك «و (AND)»: أي آية يفوتها أحد الشرطين تنتقل فوراً إلى قائمة الاستثناءات.',
    createDraft: () => ({
      id: `hyp_preset_2_${Date.now()}`,
      title: 'آيات بموضع أولي يجمع عدد كلماتها الأولية مع طول يفوق 20 حرفاً',
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [
        { id: `cond_p2a_${Date.now()}`, property: 'verse_word_count', operator: 'is_prime' },
        { id: `cond_p2b_${Date.now()}`, property: 'verse_char_count', operator: 'gt', targetValue: 20 },
      ],
    }),
    matchesShape: (hyp) =>
      hyp.elementKind === 'verse' &&
      hyp.scope === 'quran' &&
      hyp.coordinateMode === 'local' &&
      hyp.onlyPrimePositioned === true &&
      hyp.logicalOperator === 'AND' &&
      hyp.conditions.length === 2 &&
      hyp.conditions[0].property === 'verse_word_count' &&
      hyp.conditions[0].operator === 'is_prime' &&
      hyp.conditions[1].property === 'verse_char_count' &&
      hyp.conditions[1].operator === 'gt' &&
      hyp.conditions[1].targetValue === 20,
  },
  {
    id: 'or_fatihah_words_prime_or_first',
    label: 'كلمات الفاتحة: حروفها أولية أو هي أول كلمة بالآية (ربط «أو» OR)',
    whatItTests:
      'يفحص جميع كلمات الفاتحة: هل عدد حروفها أولي، أو ترتيبها داخل الآية يساوي 1؟',
    whyUseful:
      'يُبرز الفرق بين «و» و«أو»: الكلمة الأولى في الآية تنجح حتى لو لم يكن عدد حروفها أولياً.',
    createDraft: () => ({
      id: `hyp_preset_3_${Date.now()}`,
      title: 'كلمات الفاتحة ذات الحروف الأولية أو الموضع الأول في الآية',
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      logicalOperator: 'OR',
      conditions: [
        { id: `cond_p3a_${Date.now()}`, property: 'word_char_count', operator: 'is_prime' },
        { id: `cond_p3b_${Date.now()}`, property: 'word_index_in_verse', operator: 'eq', targetValue: 1 },
      ],
    }),
    matchesShape: (hyp) =>
      hyp.elementKind === 'word' &&
      hyp.scope === 'surah' &&
      (hyp.surahNumber ?? 1) === 1 &&
      hyp.onlyPrimePositioned === false &&
      hyp.logicalOperator === 'OR' &&
      hyp.conditions.length === 2 &&
      hyp.conditions[0].property === 'word_char_count' &&
      hyp.conditions[0].operator === 'is_prime' &&
      hyp.conditions[1].property === 'word_index_in_verse' &&
      hyp.conditions[1].operator === 'eq' &&
      hyp.conditions[1].targetValue === 1,
  },
  {
    id: 'eq_prop_verse_pos_surah',
    label: 'رقم الآية الأولي داخل السورة يساوي رقم السورة (مقارنة خاصيتين)',
    whatItTests:
      'يفحص الآيات الواقعة في مواضع محلية أولية في كامل القرآن: هل رقم الآية يساوي رقم السورة؟',
    whyUseful:
      'يعرض شرط «يساوي خاصية أخرى» وكيفية ظهور تنبيه التجميع الهرمي عند إدخال خاصية على مستوى السورة.',
    createDraft: () => ({
      id: `hyp_preset_4_${Date.now()}`,
      title: 'تطابق رقم الآية الأولي داخل السورة مع رقم السورة',
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [
        {
          id: `cond_p4_${Date.now()}`,
          property: 'verse_local_pos',
          operator: 'eq_property',
          targetProperty: 'surah_number',
        },
      ],
    }),
    matchesShape: (hyp) =>
      hyp.elementKind === 'verse' &&
      hyp.scope === 'quran' &&
      hyp.coordinateMode === 'local' &&
      hyp.onlyPrimePositioned === true &&
      hyp.conditions.length === 1 &&
      hyp.conditions[0].property === 'verse_local_pos' &&
      hyp.conditions[0].operator === 'eq_property' &&
      hyp.conditions[0].targetProperty === 'surah_number',
  },
];

export interface ConditionNaturalSummary {
  conditionId: string;
  index: number;
  text: string;
  isIncompleteOrInvalid: boolean;
  issueMessage?: string;
}

export function formatSingleConditionNatural(
  cond: HypothesisCondition,
  index: number,
  integrity?: HypothesisIntegrityAssessment
): ConditionNaturalSummary {
  const propLabel =
    PROPERTY_UX_META[cond.property]?.plainLabel ?? getPropertyDescriptor(cond.property).label;
  const issue = integrity?.issues.find((i) => i.conditionId === cond.id);
  const hasInvalidDivisor =
    cond.operator === 'divisible_by' || cond.operator === 'mod_eq'
      ? cond.divisor === undefined ||
        !Number.isFinite(cond.divisor) ||
        !Number.isInteger(cond.divisor) ||
        cond.divisor < 1
      : false;
  const hasInvalidTargetVal =
    cond.operator === 'eq' ||
    cond.operator === 'gt' ||
    cond.operator === 'lt' ||
    cond.operator === 'mod_eq'
      ? cond.targetValue === undefined || !Number.isFinite(cond.targetValue)
      : false;

  const isIncompleteOrInvalid = Boolean(
    hasInvalidDivisor ||
      hasInvalidTargetVal ||
      isHypothesisIssueBlockingError(issue?.code)
  );

  if (hasInvalidDivisor) {
    return {
      conditionId: cond.id,
      index,
      text: `«${propLabel}» — شرط غير مكتمل: يلزم إدخال قاسم صحيح موجب (≥ 1)`,
      isIncompleteOrInvalid: true,
      issueMessage: issue?.message,
    };
  }
  if (hasInvalidTargetVal) {
    return {
      conditionId: cond.id,
      index,
      text: `«${propLabel}» — شرط غير مكتمل: يلزم إدخال قيمة رقمية صالحة`,
      isIncompleteOrInvalid: true,
      issueMessage: issue?.message,
    };
  }

  let text: string;
  switch (cond.operator) {
    case 'is_prime':
      text = `أن يكون «${propLabel}» عدداً أولياً`;
      break;
    case 'is_not_prime':
      text = `أن يكون «${propLabel}» عدداً غير أولي`;
      break;
    case 'eq':
      text = `أن يساوي «${propLabel}» القيمة ${(cond.targetValue ?? 0).toLocaleString()}`;
      break;
    case 'gt':
      text = `أن يكون «${propLabel}» أكبر من ${(cond.targetValue ?? 0).toLocaleString()}`;
      break;
    case 'lt':
      text = `أن يكون «${propLabel}» أصغر من ${(cond.targetValue ?? 0).toLocaleString()}`;
      break;
    case 'divisible_by':
      text = `أن يقبل «${propLabel}» القسمة على ${(cond.divisor ?? 1).toLocaleString()} دون باقٍ`;
      break;
    case 'mod_eq':
      text = `أن يكون باقي قسمة «${propLabel}» على ${(cond.divisor ?? 1).toLocaleString()} يساوي ${(cond.targetValue ?? 0).toLocaleString()}`;
      break;
    case 'eq_property': {
      const targetKey: NumericPropertyKey = cond.targetProperty ?? cond.property;
      const targetLabel =
        PROPERTY_UX_META[targetKey]?.plainLabel ?? getPropertyDescriptor(targetKey).label;
      if (targetKey === cond.property) {
        return {
          conditionId: cond.id,
          index,
          text: `مقارنة «${propLabel}» بنفسها — غير صالحة لأنها متطابقة دائماً`,
          isIncompleteOrInvalid: true,
          issueMessage: issue?.message,
        };
      }
      text = `أن يساوي «${propLabel}» قيمة «${targetLabel}»`;
      break;
    }
  }

  return {
    conditionId: cond.id,
    index,
    text,
    isIncompleteOrInvalid: isHypothesisIssueBlockingError(issue?.code),
    issueMessage: issue?.message,
  };
}

export interface HypothesisNaturalPreview {
  isReady: boolean;
  populationPhrase: string;
  populationMeta: ReturnType<typeof describeTargetPopulation>;
  kindInfo: ReturnType<typeof describeHypothesisKind>;
  conditionSummaries: ConditionNaturalSummary[];
  connectorSentence: string;
  fullPreviewSentence: string;
  isStructuredListPreferred: boolean;
}

export function formatHypothesisNaturalPreview(
  hyp: HypothesisDefinition,
  integrity: HypothesisIntegrityAssessment,
  surahNameLookup?: (surahNumber: number) => string
): HypothesisNaturalPreview {
  const populationMeta = describeTargetPopulation(hyp, surahNameLookup);
  const kindInfo = describeHypothesisKind(hyp);
  const conditionSummaries = hyp.conditions.map((cond, idx) =>
    formatSingleConditionNatural(cond, idx, integrity)
  );
  const hasIncompleteCondition = conditionSummaries.some((c) => c.isIncompleteOrInvalid);
  const isReady = integrity.status !== 'invalid_input' && !hasIncompleteCondition;

  const connectorSentence =
    hyp.conditions.length <= 1
      ? 'تفحص الفرضية هذا الشرط الواحد على كل عنصر:'
      : hyp.logicalOperator === 'AND'
        ? `تجمع الفرضية جميع الشروط الـ ${hyp.conditions.length} برابط «و» (AND) — أي يجب تحققها جميعاً معاً:`
        : `تجمع الفرضية جميع الشروط الـ ${hyp.conditions.length} برابط «أو» (OR) — أي يكفي تحقق شرط واحد على الأقل:`;

  const isStructuredListPreferred = hyp.conditions.length > 2 || hasIncompleteCondition;

  let fullPreviewSentence: string;
  if (!isReady) {
    fullPreviewSentence = `الفرضية تستهدف ${populationMeta.targetPhrase}، لكنها غير مكتملة بعد — راجع الشروط المظللة قبل التشغيل.`;
  } else if (conditionSummaries.length === 1) {
    fullPreviewSentence = `سنختبر بالنسبة إلى ${populationMeta.targetPhrase}: ${conditionSummaries[0].text}.`;
  } else if (conditionSummaries.length === 2) {
    const joiner = hyp.logicalOperator === 'AND' ? ' و' : ' أو ';
    fullPreviewSentence = `سنختبر بالنسبة إلى ${populationMeta.targetPhrase}: ${conditionSummaries[0].text}${joiner}${conditionSummaries[1].text}.`;
  } else {
    const rulePhrase =
      hyp.logicalOperator === 'AND'
        ? `تحقق جميع الشروط الـ ${conditionSummaries.length} التالية معاً (و / AND)`
        : `تحقق شرط واحد على الأقل من الشروط الـ ${conditionSummaries.length} التالية (أو / OR)`;
    fullPreviewSentence = `سنختبر بالنسبة إلى ${populationMeta.targetPhrase}: ${rulePhrase}.`;
  }

  return {
    isReady,
    populationPhrase: populationMeta.targetPhrase,
    populationMeta,
    kindInfo,
    conditionSummaries,
    connectorSentence,
    fullPreviewSentence,
    isStructuredListPreferred,
  };
}

export function formatHypothesisPlainInterpretation(params: {
  committed: HypothesisDefinition;
  result: HypothesisEvaluationResult;
  hasElements: boolean;
  denominatorLabel: string;
}): {
  logicInterpretation: string;
  exceptionMeaning: string;
  methodologicalBoundary: string;
} {
  const { committed, result, hasElements, denominatorLabel } = params;
  const count = committed.conditions.length;

  let logicInterpretation: string;
  let exceptionMeaning: string;

  if (result.integrity.status === 'invalid_input' || !hasElements) {
    logicInterpretation =
      result.integrity.status === 'invalid_input'
        ? 'تعذر احتساب نتيجة صالحة بسبب وجود مدخل غير مكتمل أو غير صالح في تعريف الفرضية المنفذة.'
        : 'النطاق المختار يحتوي على 0 عنصر قابل للفحص (المقام = 0)، ولذلك تبقى النسبة غير متاحة ولا يُظهر المحرك نسبة صفرية وهمية.';
    exceptionMeaning =
      'راجع إعدادات النطاق أو الموضع أو أكمل الشروط الناقصة في المسودة ثم أعد التشغيل.';
  } else if (count === 1) {
    logicInterpretation = `من بين ${result.totalEvaluated.toLocaleString()} عنصر (${denominatorLabel})، استوفى ${result.matchedCount.toLocaleString()} عنصراً الشرط المطلوب بنسبة ${result.matchRate.toFixed(2)}%.`;
    exceptionMeaning = `العناصر المخالفة (${result.failedCount.toLocaleString()}) هي الحالات التي لم ينطبق عليها الشرط داخل النطاق نفسه، وتُعرض كاملة لتقييم الفرضية بموضوعية.`;
  } else if (committed.logicalOperator === 'AND') {
    logicInterpretation = `بما أن الشروط الـ ${count} مرتبطة بـ «و (AND)»، فكل حالة محققة (${result.matchedCount.toLocaleString()} من ${result.totalEvaluated.toLocaleString()}) اجتازت جميع الشروط معاً بنسبة ${result.matchRate.toFixed(2)}%.`;
    exceptionMeaning = `أي عنصر في قائمة الاستثناءات (${result.failedCount.toLocaleString()}) قد يكون نجح في بعض الشروط وأخفق في شرط واحد على الأقل؛ وتوضح الشارات أسفل كل حالة أي الشروط نجح وأيها أخفق.`;
  } else {
    logicInterpretation = `بما أن الشروط الـ ${count} مرتبطة بـ «أو (OR)»، فكل حالة محققة (${result.matchedCount.toLocaleString()} من ${result.totalEvaluated.toLocaleString()}) نجحت في شرط واحد على الأقل بنسبة ${result.matchRate.toFixed(2)}%.`;
    exceptionMeaning = `العناصر المخالفة (${result.failedCount.toLocaleString()}) أخفقت في جميع الشروط الـ ${count} معاً دون استثناء.`;
  }

  const methodologicalBoundary = result.integrity.isIndependentDiscovery
    ? 'النتيجة المعروضة وصف حسابي دقيق للبيانات ضمن النطاق المختار فقط، ولا تعني وحدها سبباً مقصوداً أو دلالة إحصائية من دون مقارنة مرجعية ومراجعة السياق.'
    : 'هذه الفرضية تتضمن تداخلاً منطقياً مع شرط التصفية أو علاقة حتمية بالتعريف، لذا لا تُعامل نسبتها بوصفها اكتشافاً مستقلاً.';

  return {
    logicInterpretation,
    exceptionMeaning,
    methodologicalBoundary,
  };
}

export function getHypothesisOperatorMeta(op: HypothesisConditionOperator): HypothesisOperatorUXMeta {
  return (
    HYPOTHESIS_OPERATOR_UX_META[op] ?? {
      plainLabel: HYPOTHESIS_OPERATORS.find((o) => o.value === op)?.label ?? op,
      questionMeaning: '',
      example: '',
    }
  );
}
