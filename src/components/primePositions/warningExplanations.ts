import {
  getPropertyDescriptor,
  getPropertyHierarchyLevel,
  HierarchicalRepetitionAssessment,
  HypothesisCondition,
  HypothesisDefinition,
  HypothesisIntegrityAssessment,
  HypothesisIntegrityIssue,
  NumericPropertyKey,
  PrimeElementKind,
  RelationIntegrityAssessment,
  RelationQueryConfig,
  getPropertiesForElementKind,
} from '../../utils/primePositionsEngine';
import { PROPERTY_UX_META } from './relationDescriptions';

export interface PlainWarningQuickFix {
  label: string;
  hint?: string;
  onApply: () => void;
}

export interface PlainWarningExplanation {
  plainTitle: string;
  plainSummary: string;
  whyText: string;
  exampleText: string;
  howToFixText: string;
  technicalNote?: string;
  quickFix?: PlainWarningQuickFix;
}

const ELEMENT_LEVEL_SINGULAR: Record<PrimeElementKind, string> = {
  surah: 'السورة',
  verse: 'الآية',
  word: 'الكلمة',
  letter: 'الحرف',
};

const ELEMENT_LEVEL_PLURAL: Record<PrimeElementKind, string> = {
  surah: 'السور',
  verse: 'الآيات',
  word: 'الكلمات',
  letter: 'الحروف',
};

function getPlainPropName(key: NumericPropertyKey): string {
  return PROPERTY_UX_META[key]?.plainLabel ?? getPropertyDescriptor(key).shortLabel;
}

function getShortPropName(key: NumericPropertyKey): string {
  return getPropertyDescriptor(key).shortLabel;
}

function pickIndependentPropertyForKind(
  kind: PrimeElementKind,
  exclude: NumericPropertyKey[]
): NumericPropertyKey {
  const excluded = new Set(exclude);
  const preferredOrder: Record<PrimeElementKind, NumericPropertyKey[]> = {
    surah: ['surah_total_verses', 'surah_total_words', 'surah_total_chars', 'surah_number'],
    verse: ['verse_word_count', 'verse_char_count', 'verse_local_pos', 'verse_global_pos'],
    word: ['word_char_count', 'word_index_in_verse', 'word_local_pos', 'word_global_pos'],
    letter: ['letter_index_in_word', 'letter_index_in_verse', 'word_char_count', 'letter_local_pos'],
  };
  for (const key of preferredOrder[kind]) {
    if (!excluded.has(key)) return key;
  }
  const available = getPropertiesForElementKind(kind);
  return available.find((p) => !excluded.has(p.key))?.key ?? available[0].key;
}

function getFilteredPositionLabel(kind: PrimeElementKind, coordMode: 'local' | 'global'): string {
  if (kind === 'surah') return 'رقم السورة';
  if (kind === 'verse') return coordMode === 'local' ? 'رقم الآية داخل السورة' : 'رقم الآية في المصحف';
  if (kind === 'word') return coordMode === 'local' ? 'ترتيب الكلمة داخل السورة' : 'ترتيب الكلمة في المصحف';
  return coordMode === 'local' ? 'ترتيب الحرف داخل السورة' : 'ترتيب الحرف في المصحف';
}

export function buildRelationWarningExplanation(params: {
  config: RelationQueryConfig;
  integrity: RelationIntegrityAssessment;
  onUpdateConfig?: (updater: (prev: RelationQueryConfig) => RelationQueryConfig) => void;
}): PlainWarningExplanation | null {
  const { config, integrity, onUpdateConfig } = params;
  if (integrity.isIndependentDiscovery || integrity.issues.length === 0) {
    return null;
  }

  const issue = integrity.issues[0];
  const labelA = getPlainPropName(config.propertyA);
  const labelB = getPlainPropName(config.propertyB);
  const shortA = getShortPropName(config.propertyA);
  const shortB = getShortPropName(config.propertyB);
  const filteredLabel = getFilteredPositionLabel(config.elementKind, config.coordinateMode);
  const pluralUnit = ELEMENT_LEVEL_PLURAL[config.elementKind];

  const makeFix = (
    label: string,
    hint: string,
    patch: Partial<RelationQueryConfig> | ((prev: RelationQueryConfig) => RelationQueryConfig)
  ): PlainWarningQuickFix | undefined => {
    if (!onUpdateConfig) return undefined;
    return {
      label,
      hint,
      onApply: () =>
        onUpdateConfig((prev) =>
          typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }
        ),
    };
  };

  switch (issue.code) {
    case 'invalid_scope_surah':
      return {
        plainTitle: 'رقم السورة غير موجود في المصحف',
        plainSummary: 'السور في المصحف مرقمة من 1 إلى 114 فقط، والرقم الحالي خارج هذا النطاق.',
        whyText: 'لا يمكن تشغيل الفحص لأن رقم السورة المحدد لا يقابل أي سورة في بيانات المصحف.',
        exampleText: 'مثلاً: السورة 1 هي الفاتحة، والسورة 114 هي الناس؛ أما الرقم 0 أو 115 فلا يوجد له سورة.',
        howToFixText: 'اختر سورة صحيحة من القائمة (من 1 إلى 114) أو وسّع النطاق إلى القرآن كاملاً.',
        technicalNote: issue.message,
        quickFix: makeFix('العودة إلى سورة الفاتحة (1)', 'يضبط النطاق على السورة الأولى', {
          scope: 'surah',
          surahNumber: 1,
        }),
      };

    case 'unsupported_property_for_kind': {
      const safeA = pickIndependentPropertyForKind(config.elementKind, []);
      const safeB = pickIndependentPropertyForKind(config.elementKind, [safeA]);
      return {
        plainTitle: 'الخاصية المختارة لا تناسب نوع العنصر الحالي',
        plainSummary: `أنت تفحص مستوى «${ELEMENT_LEVEL_SINGULAR[config.elementKind]}»، لكن إحدى الخاصيتين تخص مستوىً أصغر غير متاح هنا.`,
        whyText: 'كل عنصر له خصائصه المنطقية؛ فمثلاً لا يمكن سؤال «السورة» عن «عدد حروف الكلمة» لأن السورة تحتوي آلاف الكلمات المختلفة.',
        exampleText: 'عند فحص «الآية» يمكنك اختيار «عدد كلمات الآية» أو «رقم الآية»، لكن لا يمكنك اختيار «ترتيب الحرف داخل الكلمة».',
        howToFixText: 'استبدل الخاصية غير المتوافقة بخاصية من نفس مستوى العنصر أو مستوى أعلى منه.',
        technicalNote: issue.message,
        quickFix: makeFix('ضبط خصائص متوافقة تلقائياً', 'يختار خاصيتين مناسبتين للمستوى الحالي', {
          propertyA: safeA,
          propertyB: safeB,
        }),
      };
    }

    case 'self_property_comparison': {
      const altB = pickIndependentPropertyForKind(config.elementKind, [config.propertyA]);
      const altBLabel = getShortPropName(altB);
      return {
        plainTitle: 'أنت تقارن الخاصية بنفسها!',
        plainSummary: `اخترت «${shortA}» في الطرف الأول والطرف الثاني معاً، لذا النتيجة محسومة سلفاً ولن تكشف علاقة بين خاصيتين.`,
        whyText: 'مقارنة أي رقم بنفسه تعطي نتيجة ثابتة دائماً: المساواة (=) تتحقق بنسبة 100% لأن أي رقم يساوي نفسه، والأكبر أو الأصغر يعطي 0% لأن الرقم لا يكون أكبر من نفسه أبداً.',
        exampleText: `مثلاً: لو قارنت «${shortA}» بنفسها بعلامة (=)، فالقيمة 5 = 5 دائماً، والقيمة 7 = 7 دائماً، فستحصل على 100% في كل الحالات دون أي معلومة جديدة!`,
        howToFixText: `غيّر الخاصية الثانية إلى خاصية أخرى مختلفة مثل «${altBLabel}».`,
        technicalNote: issue.message,
        quickFix: makeFix(`تغيير الثانية إلى «${altBLabel}»`, 'يقارن بين خاصيتين مختلفتين', {
          propertyB: altB,
        }),
      };
    }

    case 'prefilter_second_already_prime': {
      const altB = pickIndependentPropertyForKind(config.elementKind, [
        config.propertyA,
        config.propertyB,
      ]);
      return {
        plainTitle: 'أنت تفحص شرطاً مضموناً مسبقاً بالتصفية!',
        plainSummary: `خيار «المواضع الأولية فقط» استبعد غير الأولي قبل أن يبدأ الفحص، ثم سألت هل «${shortB}» أولي — فستكون النتيجة 100% دائماً.`,
        whyText: `بما أنك قيّدت القائمة بـ «${filteredLabel} الأولية فقط»، فلم يدخل الاختبار أي عنصر موضعه غير أولي. لذلك اختبار أولية الموضع نفسه مرة ثانية لا يختبر شيئاً جديداً.`,
        exampleText: `في سورة الفاتحة، بعد تصفية المواضع الأولية تبقى الأرقام {2، 3، 5، 7} فقط (وتُحذف 1، 4، 6). فإذا سألت بعدها: هل الموضع أولي؟ الإجابة نعم للكل (100%) تلقائياً!`,
        howToFixText: 'إما أن توقف تصفية «المواضع الأولية فقط» لتفحص الكل، أو تختبر أولية خاصية أخرى مستقلة.',
        technicalNote: issue.message,
        quickFix: makeFix('إيقاف «المواضع الأولية فقط»', 'يفحص جميع العناصر في النطاق دون استبعاد مسبق', {
          onlyPrimePositioned: false,
        }),
      };
    }

    case 'prefilter_one_side_already_prime':
      return {
        plainTitle: 'أحد طرفي العلاقة مضمون الأولية مسبقاً',
        plainSummary: `بسبب تفعيل «المواضع الأولية فقط»، صار أحد الطرفين عدداً أولياً دائماً قبل بدء الاختبار، لذا أنت عملياً تفحص الطرف الآخر وحده.`,
        whyText: 'خيار «كلاهما عدد أولي معاً» يقيس تزامن كون خاصيتين أوليتين في نفس الوقت. لكن التصفية المسبقة ضمنت أولية الموضع سلفاً لكل العناصر الداخلة في الفحص.',
        exampleText: 'إذا استبقيت فقط الكلمات في المواضع {2، 3، 5، 7...} ثم سألت «هل الموضع وعدد الحروف أوليان معاً؟»، فالشرط الأول متحقق تلقائياً دائماً والنتيجة تعكس عدد الحروف فقط.',
        howToFixText: 'أوقف خيار «المواضع الأولية فقط» لاختبار تزامن أولية الخاصيتين معاً بشكل مستقل، أو قارن خاصيتين غير الموضع.',
        technicalNote: issue.message,
        quickFix: makeFix('إيقاف «المواضع الأولية فقط»', 'يسمح باختبار الطرفين معاً على كامل العينة', {
          onlyPrimePositioned: false,
        }),
      };

    case 'prefilter_prime_divisor_constraint':
      return {
        plainTitle: 'التصفية الأولية تقيد القسمة في هذا الاتجاه',
        plainSummary: 'لأن الموضع المفلتر عدد أولي مسبقاً، فهو لا يقبل القسمة إلا على 1 وعلى نفسه فقط!',
        whyText: 'العدد الأولي (مثل 7 أو 11 أو 13) لا يُقسم دون باقٍ إلا على 1 أو على العدد نفسه. لذا حصر الفحص في المواضع الأولية يضيّق قابلية القسمة في حالتين هامشيتين فقط.',
        exampleText: 'مثلاً في الموضع الأولي 11: الأرقام الوحيدة التي تقسم 11 هي (1) و(11) فقط. فلا يقبل القسمة على 2 أو 3 أو 4 أو 5 أبداً!',
        howToFixText: 'أوقف تصفية «المواضع الأولية فقط» لفحص قابلية القسمة بحرية، أو اعكس/بدّل الخاصية.',
        technicalNote: issue.message,
        quickFix: makeFix('إيقاف «المواضع الأولية فقط»', 'يلغي القيد الأولي عن قابلية القسمة', {
          onlyPrimePositioned: false,
        }),
      };

    case 'prefilter_sum_even_composite':
      return {
        plainTitle: 'في سورة الفاتحة مجموع المحلي والعام زوجي دائماً (0%)',
        plainSummary: 'في سورة الفاتحة يتساوى الموضع المحلي والعام، ومع التصفية الأولية يكون مجموعهما زوجياً ≥ 4 (غير أولي أبداً).',
        whyText: 'في السورة الأولى (الفاتحة) يبدأ الترقيم المحلي والعام من 1 معاً، فالمجموع يساوي ضعف الموضع (2 × الموضع). وبما أن التصفية الأولية تستبعد الرقم 1، فكل موضع أولي ≥ 2 يعطي مجموعاً زوجياً ≥ 4، ولا يوجد عدد أولي زوجي بعد 2!',
        exampleText: 'للموضع الأولي 2 في الفاتحة: 2 + 2 = 4 (غير أولي). وللموضع 3: 3 + 3 = 6 (غير أولي). وللموضع 5: 5 + 5 = 10 (غير أولي). النتيجة 0% دائماً!',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» (حيث يختلف الموضع المحلي عن العام بدءاً من البقرة)، أو قارن خاصية أخرى.',
        technicalNote: issue.message,
        quickFix: makeFix('توسيع النطاق إلى القرآن كاملاً', 'يشمل السور بعد الفاتحة حيث يختلف الموضع المحلي عن العام', {
          scope: 'quran',
        }),
      };

    case 'unary_operator_ignores_property_a':
      return {
        plainTitle: 'هذا الاختيار يتجاهل الخاصية الأولى تماماً',
        plainSummary: `العلاقة «الخاصية ٢ عدد أولي» تفحص «${shortB}» وحدها ولا تستخدم «${shortA}» في أي عملية حسابية.`,
        whyText: 'كاشف العلاقات مصمم للربط بين خاصيتين (مثل التساوي، أو الجمع، أو أن يكون كلاهما أولياً). أما هذا الخيار فينظر إلى الخاصية الثانية فقط دون أدنى ربط بالأولى.',
        exampleText: `سواء وضعت في الخاصية الأولى «${shortA}» أو أي خاصية أخرى، فلن تتغير نتيجة الفحص ولو برقم واحد لأنها لا تدخل في المعادلة أصلاً.`,
        howToFixText: 'لربط الخاصيتين معاً اختر «كلاهما عدد أولي معاً»، أو انتقل إلى «مختبر الفرضيات» لاختبار خاصية منفردة.',
        technicalNote: issue.message,
        quickFix: makeFix('تبديل العلاقة إلى «كلاهما عدد أولي معاً»', 'يدخل الخاصية الأولى فعلياً في الفحص', {
          operator: 'both_prime',
        }),
      };

    case 'surah_constant_pair_in_single_surah':
      return {
        plainTitle: 'خصائص السورة ثابتة لا تتغير داخل سورة واحدة',
        plainSummary: `أنت تفحص ${pluralUnit} سورة واحدة فقط، لكن كلتا الخاصيتين تخص السورة كلها (رقمها أو إجمالي آياتها/كلماتها/حروفها)، فهما ثابتتان لكل ${pluralUnit}!`,
        whyText: 'داخل السورة الواحدة، جميع الآيات والكلمات والحروف تنتمي لنفس السورة، فتحمل نفس رقم السورة ونفس إجمالي عدد آياتها. لذا تتكرر نفس الإجابة (نعم للكل أو لا للكل) دون تمييز بين عنصر وآخر.',
        exampleText: 'في سورة البقرة: كل كلمة لها رقم سورة = 2 وعدد آيات = 286. فإذا سألت هل 2 = 286؟ ستخرج النتيجة 0% لجميع كلمات البقرة الـ 6,116 كأنها 6,116 تجربة مع أنها معلومة واحدة!',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» (لتقارن بين 114 سورة)، أو غيّر نوع العنصر إلى «السور».',
        technicalNote: issue.message,
        quickFix: makeFix('توسيع النطاق إلى القرآن كاملاً', 'يقارن بين السور الـ 114 المختلفة', {
          scope: 'quran',
        }),
      };

    case 'deterministic_first_surah_local_global':
      return {
        plainTitle: 'في سورة الفاتحة الموضع المحلي والعام متطابقان دائماً',
        plainSummary: `سورة الفاتحة هي أول سورة في المصحف، لذلك يبدأ العدّ المحلي والعام معاً من الرقم 1 ويتطابقان تماماً في كل عنصر.`,
        whyText: 'الفرق بين الموضع المحلي (داخل السورة) والموضع العام (من أول المصحف) لا يظهر إلا بعد انتهاء السورة الأولى. في الفاتحة كلتا القيمتين متساويتان دائماً، فالمساواة بينهما 100% والأكبر/الأصغر 0% حتمياً.',
        exampleText: 'في سورة الفاتحة: الآية 3 ترتيبها المحلي 3 وترتيبها العام 3 أيضاً. لذا 3 = 3 دائماً (100%)، ويستحيل أن يكون 3 > 3 أو 3 < 3 (0%).',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» أو اختر خاصية ذاتية مثل عدد الكلمات أو الحروف.',
        technicalNote: issue.message,
        quickFix: makeFix('توسيع النطاق إلى القرآن كاملاً', 'يتجاوز الفاتحة ليشمل بقية المصحف', {
          scope: 'quran',
        }),
      };

    case 'impossible_surah_offset_local_global':
      return {
        plainTitle: 'الموضع المحلي والعام لا يتساويان أبداً بعد الفاتحة',
        plainSummary: 'في كل السور بعد الفاتحة، الموضع العام أكبر من الموضع المحلي بسبب إضافة السور السابقة، فالمساواة (=) مستحيلة (0%).',
        whyText: 'الموضع المحلي يعود إلى 1 في بداية كل سورة، بينما الموضع العام يواصل العدّ التراكمي فوق كل ما سبق من الفاتحة وما بعدها. لذلك هناك فجوة موجبة ثابتة تمنع تساويهما.',
        exampleText: 'في سورة البقرة (بعد 7 آيات من الفاتحة): الآية المحلية 1 موضعها العام 8، والمحلية 2 موضعها العام 9... دائماً العام = المحلي + 7، فلا يتساويان أبداً!',
        howToFixText: 'استبدل إحدى الخاصيتين بخاصية ذاتية للعنصر (مثل عدد الحروف أو الكلمات).',
        technicalNote: issue.message,
        quickFix: (() => {
          const altB = pickIndependentPropertyForKind(config.elementKind, [
            config.propertyA,
            config.propertyB,
          ]);
          return makeFix(
            `مقارنة «${shortA}» بـ «${getShortPropName(altB)}»`,
            'يستبدل الخاصية الثانية بخاصية مستقلة غير مقيدة بالإزاحة',
            { propertyB: altB }
          );
        })(),
      };

    case 'deterministic_hierarchical_relation':
      return {
        plainTitle: 'الموضع العام أكبر من الموضع المحلي دائماً بعد الفاتحة (100%)',
        plainSummary: 'بسبب تراكم السور السابقة بعد الفاتحة، يكون الموضع العام أكبر من المحلي في 100% من الحالات تلقائياً.',
        whyText: 'العدّ العام يضيف عدد العناصر السابقة من أول المصحف إلى الموضع المحلي داخل السورة، لذلك يظل أكبر من المحلي دائماً بحكم طريقة العدّ نفسها.',
        exampleText: 'في سورة آل عمران، الكلمة المحلية #1 ترتيبها العام يتجاوز #6,145 (بعد الفاتحة والبقرة). من البديهي أن 6,145 > 1 دون حاجة لاختبار!',
        howToFixText: 'قارن الموضع بخاصية لا ترتبط به بالترتيب التراكمي (مثل عدد حروف الكلمة أو عدد كلمات الآية).',
        technicalNote: issue.message,
        quickFix: (() => {
          const altB = pickIndependentPropertyForKind(config.elementKind, [
            config.propertyA,
            config.propertyB,
          ]);
          return makeFix(
            `مقارنة «${shortA}» بـ «${getShortPropName(altB)}»`,
            'يختار خاصية مستقلة للمقارنة',
            { propertyB: altB }
          );
        })(),
      };

    case 'impossible_hierarchical_relation': {
      const flippedOp =
        config.operator === 'gt' ? 'lt' : config.operator === 'lt' ? 'gt' : undefined;
      return {
        plainTitle: 'مقارنة مستحيلة: الجزء لا يكون أكبر من الكل (0%)',
        plainSummary: `بحكم البنية الهرمية، لا يمكن أن تتجاوز قيمة «${shortA}» قيمة «${shortB}» (أو العكس في اتجاه المقارنة المختار)، فالنتيجة 0% دائماً.`,
        whyText: 'بعض الخصائص محصورة داخل وحدات أكبر: مثلاً ترتيب الحرف داخل الكلمة لا يزيد عن عدد حروف الكلمة، والموضع المحلي لا يزيد عن العام، وعدد كلمات الآية لا يزيد عن عدد كلمات السورة.',
        exampleText: `في كلمة من 5 حروف، ترتيب الحرف داخلها يكون بين 1 و5 فقط. لذا السؤال «هل ترتيب الحرف > عدد حروف الكلمة (5)؟» مستحيل دائماً (0%)!`,
        howToFixText: flippedOp
          ? 'اعكس إشارة المقارنة (أكبر / أصغر) أو قارن خاصيتين غير محتواتين في بعضهما.'
          : 'قارن خاصية أخرى لا تخضع لعلاقة احتواء هرمية (مثل مقارنة الموضع بطول الكلمة).',
        technicalNote: issue.message,
        quickFix: flippedOp
          ? makeFix(
              flippedOp === 'lt' ? 'عكس المقارنة إلى «أصغر من (<)»' : 'عكس المقارنة إلى «أكبر من (>)»',
              'يصحح اتجاه المقارنة الممكن رياضياً',
              { operator: flippedOp }
            )
          : (() => {
              const altB = pickIndependentPropertyForKind(config.elementKind, [
                config.propertyA,
                config.propertyB,
              ]);
              return makeFix(
                `استبدال الثانية بـ «${getShortPropName(altB)}»`,
                'يختار خاصية مستقلة للمقارنة',
                { propertyB: altB }
              );
            })(),
      };
    }
  }

  // Fallback for any unexpected future code
  return {
    plainTitle: integrity.label,
    plainSummary: issue.message,
    whyText: `أظهرت المراجعة المنطقية تعارضاً بين «${labelA}» و«${labelB}».`,
    exampleText: 'راجع إعدادات التصفية أو الخصائص المختارة ثم أعد المحاولة.',
    howToFixText: 'جرّب تغيير إحدى الخاصيتين أو إيقاف التصفية الأولية.',
  };
}

export function buildHypothesisIssueExplanation(params: {
  hypothesis: HypothesisDefinition;
  issue: HypothesisIntegrityIssue;
  onUpdateHypothesis?: (updater: (prev: HypothesisDefinition) => HypothesisDefinition) => void;
}): PlainWarningExplanation {
  const { hypothesis, issue, onUpdateHypothesis } = params;
  const targetCond = issue.conditionId
    ? hypothesis.conditions.find((c) => c.id === issue.conditionId)
    : undefined;
  const propShort = targetCond ? getShortPropName(targetCond.property) : 'الخاصية';
  const filteredLabel = getFilteredPositionLabel(
    hypothesis.elementKind,
    hypothesis.coordinateMode
  );

  const makeHypFix = (
    label: string,
    hint: string,
    updater: (prev: HypothesisDefinition) => HypothesisDefinition
  ): PlainWarningQuickFix | undefined => {
    if (!onUpdateHypothesis) return undefined;
    return {
      label,
      hint,
      onApply: () => onUpdateHypothesis(updater),
    };
  };

  const patchTargetCondition = (
    patch: Partial<HypothesisCondition> | ((c: HypothesisCondition) => HypothesisCondition)
  ) => {
    if (!targetCond) return (prev: HypothesisDefinition) => prev;
    return (prev: HypothesisDefinition) => ({
      ...prev,
      conditions: prev.conditions.map((c) => {
        if (c.id !== targetCond.id) return c;
        return typeof patch === 'function' ? patch(c) : { ...c, ...patch };
      }),
    });
  };

  switch (issue.code) {
    case 'no_conditions':
      return {
        plainTitle: 'لم تُضف أي شروط للاختبار بعد',
        plainSummary: 'القائمة فارغة من الشروط، لذلك لا يوجد معيار يفحصه المختبر على العناصر.',
        whyText: 'الفرضية تحتاج على الأقل شرطاً رياضياً واحداً (مثل: عدد الحروف أولي أو أكبر من 4) حتى يتمكن المختبر من تصنيف الحالات إلى محققة ومخالفة.',
        exampleText: 'بدون شروط، ستنجح كل الكلمات أو الآيات الـ 100% تلقائياً لأننا لم نطلب أي شرط.',
        howToFixText: 'أضف شرطاً جديداً من زر «إضافة شرط».',
        technicalNote: issue.message,
        quickFix: makeHypFix('إضافة شرط افتراضي مناسب', 'يضيف شرطاً مستقلاً جاهزاً للتعديل', (prev) => {
          const prop = pickIndependentPropertyForKind(prev.elementKind, []);
          return {
            ...prev,
            conditions: [
              {
                id: `cond_fix_${Date.now()}`,
                property: prop,
                operator: 'is_prime',
              },
            ],
          };
        }),
      };

    case 'invalid_scope_surah':
      return {
        plainTitle: 'رقم السورة غير صحيح',
        plainSummary: 'السور مرقمة من 1 إلى 114 فقط، والرقم الحالي غير موجود في المصحف.',
        whyText: 'لا يمكن حصر الاختبار في سورة رقمها أقل من 1 أو أكبر من 114.',
        exampleText: 'السورة 1 هي الفاتحة، والسورة 114 هي الناس.',
        howToFixText: 'اختر سورة صالحة من القائمة أو بدّل النطاق إلى القرآن كاملاً.',
        technicalNote: issue.message,
        quickFix: makeHypFix('العودة إلى سورة الفاتحة (1)', 'يضبط النطاق على سورة صالحة', (prev) => ({
          ...prev,
          scope: 'surah',
          surahNumber: 1,
        })),
      };

    case 'unsupported_property_for_kind':
      return {
        plainTitle: 'الخاصية غير متاحة لمستوى العنصر الحالي',
        plainSummary: `أنت تفحص مستوى «${ELEMENT_LEVEL_SINGULAR[hypothesis.elementKind]}»، والخاصية المختارة تنتمي لوحدة أدق لا توجد على هذا المستوى.`,
        whyText: 'مثلاً: لا يمكنك سؤال «السورة» عن «ترتيب الكلمة في الآية» لأن السورة تحوي آيات وكلمات متعددة.',
        exampleText: 'على مستوى «الآية»، اختر خصائص الآية أو السورة (مثل عدد كلمات الآية) وليس خصائص الكلمة أو الحرف.',
        howToFixText: 'غيّر الخاصية إلى خاصية تناسب مستوى العنصر الحالي.',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          'تبديل الخاصية إلى خاصية متوافقة',
          'يحدّث الشرط ليستخدم خاصية مدعومة في هذا المستوى',
          patchTargetCondition((c) => {
            const safeProp = pickIndependentPropertyForKind(hypothesis.elementKind, []);
            const safeTarget = pickIndependentPropertyForKind(hypothesis.elementKind, [safeProp]);
            return {
              ...c,
              property: safeProp,
              ...(c.operator === 'eq_property' ? { targetProperty: safeTarget } : {}),
            };
          })
        ),
      };

    case 'invalid_divisor':
      return {
        plainTitle: 'حقل «القاسم» غير مكتمل أو يساوي صفراً',
        plainSummary: 'لإجراء اختبار القسمة أو الباقي، يلزم إدخال عدد صحيح موجب (1 أو 2 أو 3...)، ولا تجوز القسمة على صفر أو فراغ.',
        whyText: 'رياضياً القسمة على صفر غير معرّفة، كما أن ترك الخانة فارغة أو كتابة عدد سالب أو كسر يمنع المختبر من حساب باقي القسمة.',
        exampleText: 'مثلاً لاختبار الأعداد الزوجية أو مضاعفات الثلاثة، اكتب في حقل القاسم الرقم 2 أو 3.',
        howToFixText: 'أدخل عدداً صحيحاً موجباً (مثل 2 أو 3) في حقل القاسم.',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          'ضبط القاسم إلى 2',
          'يضع قاسماً صحيحاً موجباً صالحاً للتشغيل',
          patchTargetCondition((c) => ({
            ...c,
            divisor: 2,
            ...(c.operator === 'mod_eq' &&
            (c.targetValue === undefined ||
              !Number.isInteger(c.targetValue) ||
              c.targetValue < 0 ||
              c.targetValue >= 2)
              ? { targetValue: 0 }
              : {}),
          }))
        ),
      };

    case 'invalid_target_value':
      return {
        plainTitle: 'قيمة المقارنة المطلوبة فارغة أو غير صالحة',
        plainSummary: 'هذا الشرط يحتاج رقماً واضحاً للمقارنة معه في حقل «القيمة»، والحقل حالياً فارغ.',
        whyText: 'عند اختيار «يساوي» أو «أكبر من» أو «أصغر من» أو «باقي القسمة»، لا يمكن للمختبر إجراء المقارنة دون وجود رقم في الحقل.',
        exampleText: 'مثلاً إذا اخترت «أكبر من (>)»، اكتب الرقم المطلوب مثل 5 ليختبر الشرط هل القيمة > 5.',
        howToFixText: 'اكتب عدداً صحيحاً في حقل القيمة.',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          targetCond?.operator === 'mod_eq' ? 'ضبط الباقي إلى 0' : 'ضبط القيمة إلى 3',
          'يملأ حقل القيمة برقم صالح للاختبار',
          patchTargetCondition((c) => ({
            ...c,
            targetValue: c.operator === 'mod_eq' ? 0 : 3,
          }))
        ),
      };

    case 'prefilter_same_property_prime':
      return {
        plainTitle: 'تختبر أولية نفس الموضع الذي صفيته بالأولية!',
        plainSummary: `خيار «ذات موضع أولي فقط» استبعد غير الأولي مسبقاً، ثم اشترطت أن يكون «${propShort}» عدداً أولياً — فتنجح 100% تلقائياً!`,
        whyText: `لأنك قيّدت النطاق بـ «${filteredLabel} الأولية فقط»، فكل العناصر التي وصلت للاختبار أرقام مواضعها أولية بالفعل (2، 3، 5، 7...). اختبار أوليتها مجدداً تحصيل حاصل.`,
        exampleText: 'كأنك تفرز من سلة الفواكه التفاح فقط، ثم تسأل: كم نسبة التفاح في هذه السلة؟ الجواب 100% دائماً لأنك أخرجت الباقي بيدك!',
        howToFixText: 'أوقف خيار «ذات موضع أولي فقط» لتعرف كم نسبة المواضع الأولية من الإجمالي، أو افحص خاصية أخرى غير الموضع.',
        technicalNote: issue.message,
        quickFix: makeHypFix('إيقاف «ذات موضع أولي فقط»', 'يفحص كامل العناصر لمعرفة نسبة الأولية الحقيقية', (prev) => ({
          ...prev,
          onlyPrimePositioned: false,
        })),
      };

    case 'prefilter_same_property_not_prime':
      return {
        plainTitle: 'تطلب غير أولي داخل قائمة كلها أولية! (0% دائماً)',
        plainSummary: `بسبب «ذات موضع أولي فقط»، كل القيم هنا أولية أصلاً؛ فطلب أن يكون «${propShort}» غير أولي مستحيل (0%).`,
        whyText: 'أنت صفّيت العناصر لتبقي فقط ما موضعه عدد أولي، ثم أضفت شرطاً معاكساً يطلب ألا يكون هذا الموضع نفسه أولياً. هذان الشرطان متناقضان ولا يجتمعان أبداً.',
        exampleText: 'المواضع الداخلة للاختبار هي {2، 3، 5، 7...} وكلها أولية، لذا ولا واحد منها «غير أولي»!',
        howToFixText: 'أوقف خيار «ذات موضع أولي فقط» إذا كنت تريد فحص المواضع غير الأولية.',
        technicalNote: issue.message,
        quickFix: makeHypFix('إيقاف «ذات موضع أولي فقط»', 'يسمح بدخول المواضع غير الأولية للفحص', (prev) => ({
          ...prev,
          onlyPrimePositioned: false,
        })),
      };

    case 'prefilter_deterministic_bound': {
      const isGt = targetCond?.operator === 'gt';
      return {
        plainTitle: isGt
          ? 'كل الأعداد الأولية أكبر من 1 دائماً (100%)'
          : 'لا يوجد أي عدد أولي أصغر من 2 أبداً (0%)',
        plainSummary: isGt
          ? `أصغر عدد أولي هو 2، ولذلك شرط «${propShort} > ${targetCond?.targetValue}» ينطبق على كل المواضع الأولية بنسبة 100% تلقائياً.`
          : `أصغر عدد أولي هو 2، ولذلك يستحيل وجود موضع أولي أصغر من ${targetCond?.targetValue} (0% دائماً).`,
        whyText: 'في الرياضيات، العدد 1 ليس عدداً أولياً، وأول عدد أولي هو 2. لذا كل القيم الأولية تبدأ من 2 فأعلى (2، 3، 5، 7...).',
        exampleText: 'للمواضع الأولية {2، 3، 5، 7}: كلها أكبر من 1 (100%)، ولا يوجد بينها أي رقم أقل من 2 (0%).',
        howToFixText: 'غيّر رقم المقارنة إلى حد أعلى داخل الأعداد الأولية (مثلاً > 5 أو < 10) أو أوقف التصفية الأولية.',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          isGt ? 'تعديل الحد إلى > 5' : 'تعديل الحد إلى < 10',
          'يضع حداً يفصل فعلياً بين المواضع الأولية',
          patchTargetCondition({ targetValue: isGt ? 5 : 10 })
        ),
      };
    }

    case 'prefilter_impossible_non_prime_equality':
      return {
        plainTitle: 'تساوي الموضع الأولي بعدد غير أولي مستحيل (0%)',
        plainSummary: `الرقم (${targetCond?.targetValue}) ليس عدداً أولياً، وبما أن العناصر مفلترة بالمواضع الأولية فقط، فلن يطابقه أي عنصر أبداً.`,
        whyText: 'جميع الأرقام الممكنة للموضع في هذه العينة أعداد أولية (2، 3، 5، 7، 11...)، والرقم الذي تبحث عنه يقع خارج قائمة الأعداد الأولية.',
        exampleText: `الرقم ${targetCond?.targetValue} إما 1 أو عدد مركب، بينما القائمة تحوي فقط {2، 3، 5، 7، 11...}.`,
        howToFixText: 'اختر عدداً أولياً (مثل 3 أو 5 أو 7) أو أوقف خيار «ذات موضع أولي فقط».',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          'ضبط القيمة إلى 5 (عدد أولي)',
          'يستبدل القيمة غير الأولية بعدد أولي',
          patchTargetCondition({ targetValue: 5 })
        ),
      };

    case 'prefilter_impossible_composite_divisor':
      return {
        plainTitle: 'العدد الأولي لا يقبل القسمة على عدد مركب! (0%)',
        plainSummary: `القاسم (${targetCond?.divisor}) عدد مركب (مثل 4 أو 6 أو 9)، والعدد الأولي لا ينقسم أبداً على الأعداد المركبة.`,
        whyText: 'أي عدد يقبل القسمة على 4 مثلاً يجب أن يقبل القسمة على 2 أيضاً ويكون أكبر من 2، وهذا يمنعه من أن يكون أولياً!',
        exampleText: 'المواضع الأولية هي 2، 3، 5، 7، 11... هل يقبل أيٌّ منها القسمة على 4 أو 6 دون باقٍ؟ لا أبداً!',
        howToFixText: 'أوقف التصفية بالمواضع الأولية إذا أردت اختبار القسمة على أعداد مركبة، أو استخدم قاسماً أولياً مع باقٍ غير صفري.',
        technicalNote: issue.message,
        quickFix: makeHypFix('إيقاف «ذات موضع أولي فقط»', 'يفحص القسمة على جميع المواضع دون حصرها بالأولية', (prev) => ({
          ...prev,
          onlyPrimePositioned: false,
        })),
      };

    case 'prefilter_impossible_mod_residue':
      return {
        plainTitle: 'هذا الباقي يجعل العدد غير أولي دائماً (0%)',
        plainSummary: `إذا كان باقي قسمة الموضع على ${targetCond?.divisor} يساوي ${targetCond?.targetValue}، فسيكون الرقم مركباً دائماً ولن يكون أولياً أبداً!`,
        whyText: 'وجود قاسم مشترك بين «القاسم» و«الباقي» (غير 1) يجبر كل عدد يحقق هذا الباقي على أن يقبل القسمة على ذلك القاسم المشترك ويكون أكبر منه، وبالتالي يستحيل أن يكون أولياً.',
        exampleText: 'مثلاً: أي رقم باقي قسمته على 6 يساوي 4 (مثل 10، 16، 22...) يكون عدداً زوجياً أكبر من 2 دائماً، فلا يمكن أن يكون أولياً!',
        howToFixText: 'اختر باقي قسمة لا يشترك مع القاسم في عوامل (مثلاً الباقي 1)، أو أوقف التصفية الأولية.',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          'ضبط الباقي المطلوب إلى 1',
          'يجعل الباقي منسجماً مع الأعداد الأولية',
          patchTargetCondition({ targetValue: 1 })
        ),
      };

    case 'prefilter_global_later_surah_parity': {
      const isMod1 = targetCond?.operator === 'mod_eq' && targetCond.targetValue === 1;
      return {
        plainTitle: isMod1
          ? 'كل المواضع العامة الأولية بعد الفاتحة فردية دائماً (100%)'
          : 'كل المواضع العامة الأولية بعد الفاتحة لا تقبل القسمة على 2 (0%)',
        plainSummary: isMod1
          ? 'بعد سورة الفاتحة، كل موضع عام أكبر من 2، وكل عدد أولي > 2 فردي يحقق باقي القسمة على 2 = 1 بنسبة 100%.'
          : 'العدد 2 هو العدد الأولي الزوجي الوحيد (ويقع في الفاتحة فقط)، لذا أي موضع عام أولي بعد الفاتحة فردي ولا يقبل القسمة على 2 أبداً.',
        whyText: 'الأعداد الأولية كلها فردية باستثناء الرقم 2. وفي نظام الترقيم العام، الرقم 2 موجود في سورة الفاتحة فقط، ففي كل السور التالية يكون الموضع العام الأولي فردياً حتماً.',
        exampleText: 'في سورة البقرة، أول موضع عام أولي أكبر من 7 (مثلاً 11، 13، 17...) وكلها أعداد فردية: باقي قسمتها على 2 هو 1 دائماً وليس 0 أبداً!',
        howToFixText: 'استخدم «الموضع المحلي» (حيث يوجد الموضع 2 في كل سورة) أو غيّر القاسم إلى 3 مثلاً، أو أوقف التصفية الأولية.',
        technicalNote: issue.message,
        quickFix: makeHypFix('تغيير القاسم إلى 3', 'يختبر قابلية/باقي القسمة على 3 بدل 2', patchTargetCondition((c) => ({
          ...c,
          divisor: 3,
          ...(c.operator === 'mod_eq' ? { targetValue: 1 } : {}),
        }))),
      };
    }

    case 'surah_constant_in_single_surah_scope':
      return {
        plainTitle: 'هذه الخاصية ثابتة داخل السورة الواحدة',
        plainSummary: `أنت تفحص ${ELEMENT_LEVEL_PLURAL[hypothesis.elementKind]} سورة واحدة، لكن «${propShort}» رقم ثابت للسورة كلها ولا يتغير من عنصر لآخر!`,
        whyText: 'كل الكلمات والآيات داخل سورة واحدة تشترك في نفس رقم السورة ونفس إجمالي آياتها وكلماتها. لذلك إما أن تنجح كلها معاً (100%) أو تفشل كلها معاً (0%) بناءً على سورة واحدة فقط.',
        exampleText: 'في سورة الإخلاص: جميع الآيات الـ 4 لها نفس «عدد آيات السورة = 4». فشرط «عدد آيات السورة أولي» سيعطي 0% للكل لأن 4 ثابت للجميع.',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» لتُختبر الخاصية عبر 114 سورة مختلفة، أو اجعل العنصر «سورة».',
        technicalNote: issue.message,
        quickFix: makeHypFix('توسيع النطاق إلى القرآن كاملاً', 'يختبر خاصية السورة عبر جميع السور الـ 114', (prev) => ({
          ...prev,
          scope: 'quran',
        })),
      };

    case 'self_property_comparison': {
      const altTarget = pickIndependentPropertyForKind(
        hypothesis.elementKind,
        targetCond ? [targetCond.property] : []
      );
      return {
        plainTitle: 'لا يمكنك مقارنة الخاصية بنفسها!',
        plainSummary: `الشرط يسأل هل «${propShort}» يساوي «${propShort}» — وكل شيء يساوي نفسه دائماً (100%)!`,
        whyText: 'المقارنة المفيدة تتطلب خاصيتين مختلفتين للعنصر نفسه (مثل مقارنة رقم الآية بعدد كلماتها). مقارنة الخاصية بنفسها لا تعطي أي اختبار حقيقي.',
        exampleText: 'كأنك تسأل: هل عدد حروف الكلمة يساوي عدد حروف الكلمة؟ لكلمة من 4 حروف: 4 = 4 دائماً!',
        howToFixText: `اختر خاصية أخرى في حقل «الخاصية المقابلة» مثل «${getShortPropName(altTarget)}».`,
        technicalNote: issue.message,
        quickFix: makeHypFix(
          `مقارنة مع «${getShortPropName(altTarget)}»`,
          'يحدد خاصية مقابلة مختلفة تلقائياً',
          patchTargetCondition({ targetProperty: altTarget })
        ),
      };
    }

    case 'trivial_divisor_one':
      return {
        plainTitle: 'القسمة على 1 لا تختبر شيئاً (100% دائماً)',
        plainSummary: 'أي عدد صحيح يقبل القسمة على 1 بدون باقٍ دائماً، لذا القاسم 1 يعطي نتيجة محسومة سلفاً.',
        whyText: 'كل رقم (1، 2، 3، 4، 5...) عند قسمته على 1 يعطي نفس الرقم والباقي يكون دائماً 0. لا توجد أي حالة استثنائية يمكن أن تفشل.',
        exampleText: '5 ÷ 1 = 5 (الباقي 0)، و8 ÷ 1 = 8 (الباقي 0). كل الأرقام تنجح بنسبة 100%!',
        howToFixText: 'غيّر القاسم إلى 2 أو 3 أو أي عدد أكبر من 1.',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          'تغيير القاسم إلى 2',
          'يستبدل 1 بقاسم فعلي يفرز الأعداد',
          patchTargetCondition({ divisor: 2 })
        ),
      };

    case 'impossible_mod_target': {
      const d = targetCond?.divisor ?? 2;
      return {
        plainTitle: `الباقي المطلوب مستحيل عند القسمة على ${d}`,
        plainSummary: `عند القسمة على ${d}، الباقي الممكن دائماً بين 0 و ${d - 1} فقط؛ لذلك القيمة (${targetCond?.targetValue}) مستحيلة (0%).`,
        whyText: 'باقي القسمة الصحيحة لا يكون سالباً أبداً، ولا يكون مساوياً للقاسم أو أكبر منه لأن القاسم يستوعبه.',
        exampleText: `عند القسمة على ${d}: أي رقم يعطي باقياً من {0${d > 1 ? `..${d - 1}` : ''}} فقط. يستحيل أن يكون الباقي ${targetCond?.targetValue}!`,
        howToFixText: `أدخل باقياً صحيحاً بين 0 و ${d - 1}.`,
        technicalNote: issue.message,
        quickFix: makeHypFix(
          `ضبط الباقي إلى ${d > 1 ? 1 : 0}`,
          'يضع باقياً صحيحاً ضمن النطاق الممكن',
          patchTargetCondition({ targetValue: d > 1 ? 1 : 0 })
        ),
      };
    }

    case 'deterministic_positive_domain_bound': {
      const op = targetCond?.operator;
      const fixVal = op === 'gt' ? 3 : 5;
      return {
        plainTitle: 'القيمة خارج نطاق الأعداد الموجبة (≥ 1)',
        plainSummary:
          op === 'gt'
            ? 'جميع الأرقام في فهرس القرآن تبدأ من 1 فأعلى، لذلك شرط «أكبر من 0 أو أقل» يتحقق لكل العناصر (100%)!'
            : 'جميع المواضع والأطوال أعداد صحيحة تبدأ من 1، فلا يوجد 0 أو سالب أو كسور عشريّة هنا (0% دائماً).',
        whyText: 'أرقام السور والآيات والكلمات وعدد الحروف تبدأ دائماً من 1 كحد أدنى (1، 2، 3...). لذلك أي مقارنة مع الصفر أو السالب أو الكسور تعطي نتيجة حتمية مسبقاً.',
        exampleText: 'أقصر كلمة طولها 1 حرف على الأقل، وأول آية رقمها 1. فالسؤال «هل طول الكلمة > 0؟» نعم للكل (100%)، و«هل يساوي 0 أو 2.5؟» لا للكل (0%)!',
        howToFixText: 'استخدم عدداً صحيحاً ≥ 1 مناسب للمقارنة (مثل 3 أو 5).',
        technicalNote: issue.message,
        quickFix: makeHypFix(
          `ضبط القيمة إلى ${fixVal}`,
          'يضع عدداً صحيحاً موجباً مناسباً',
          patchTargetCondition({ targetValue: fixVal })
        ),
      };
    }

    case 'duplicate_condition':
      return {
        plainTitle: 'هذا الشرط مكرر حرفياً',
        plainSummary: `أنت تفحص نفس الشرط على «${propShort}» مرتين في نفس القائمة، والتكرار لا يغير النتيجة.`,
        whyText: 'وجود نفس الشرط مرتين (سواء بربط «و» أو «أو») يعطي نفس النتيجة تماماً كما لو كان موجوداً مرة واحدة.',
        exampleText: 'مثل أن تطلب: «عدد حروف الكلمة أولي» و«عدد حروف الكلمة أولي»؛ أي كلمة تحقق الأول ستحقق الثاني تلقائياً.',
        howToFixText: 'احذف الشرط المكرر أو غيّر خاصيته إلى خاصية أخرى.',
        technicalNote: issue.message,
        quickFix: makeHypFix('حذف الشرط المكرر', 'يزيل النسخة المكررة ويبقي الشرط الأصلي', (prev) => ({
          ...prev,
          conditions:
            prev.conditions.length > 1
              ? prev.conditions.filter((c) => c.id !== targetCond?.id)
              : prev.conditions,
        })),
      };

    case 'contradictory_or_complementary_conditions': {
      const isOr = hypothesis.logicalOperator === 'OR';
      return {
        plainTitle: isOr
          ? 'الجمع بـ «أو» بين الأولي وغير الأولي يشمل كل الأعداد (100%)'
          : 'تعارض: لا يمكن للعدد أن يكون أولياً وغير أولي معاً! (0%)',
        plainSummary: isOr
          ? `طلبت أن يكون «${propShort}» أولياً «أو» غير أولي — وهما يغطيان جميع الأعداد في الكون (100% دائماً).`
          : `اشترطت أن يكون «${propShort}» أولياً «و» غير أولي في نفس اللحظة — وهذا مستحيل منطقياً (0%).`,
        whyText: 'كل عدد في الرياضيات إما أن يكون أولياً وإما ألا يكون أولياً، ولا ثالث لهما ولا يجتمعان معاً.',
        exampleText: 'الرقم 5 أولي (يفشل في «غير أولي»)، والرقم 6 غير أولي (يفشل في «أولي»). بربط «و» لا ينجح أي رقم (0%)، وبربط «أو» ينجح كل رقم (100%)!',
        howToFixText: 'احذف أحد الشرطين المتعارضين.',
        technicalNote: issue.message,
        quickFix: makeHypFix('حذف الشرط المتعارض', 'يبقي شرطاً واحداً فقط على هذه الخاصية', (prev) => ({
          ...prev,
          conditions:
            prev.conditions.length > 1
              ? prev.conditions.filter((c) => c.id !== targetCond?.id)
              : prev.conditions,
        })),
      };
    }

    case 'contradictory_range_or_modulo_conditions':
      return {
        plainTitle: 'تعارض بين شروط «و (AND)» على نفس الخاصية (0% دائماً)',
        plainSummary: `جمعتَ شرطين على «${propShort}» بربط «و» لا يمكن أن يتحققا معاً لأي رقم واحد!`,
        whyText: 'بما أن الربط هو «و (AND)»، يجب أن يحقق الرقم كل الشروط معاً في وقت واحد. وعندما تطلب مثلاً (> 10 و < 5) أو (= 4 و أولي)، لا يوجد أي رقم يحقق الشرطين معاً.',
        exampleText: 'لا يوجد رقم يكون أكبر من 10 وأصغر من 5 في آنٍ واحد! كما لا يوجد رقم يساوي 4 ويكون أولياً في نفس الوقت.',
        howToFixText: 'بدّل الربط إلى «أو (OR)» إذا كنت تريد أحد الشرطين، أو احذف الشرط المتعارض.',
        technicalNote: issue.message,
        quickFix: makeHypFix('تبديل الربط إلى «أو (OR)»', 'يسمح بتحقق أي من الشرطين بدل الجمع المستحيل', (prev) => ({
          ...prev,
          logicalOperator: 'OR',
        })),
      };

    case 'tautological_range_or_conditions':
      return {
        plainTitle: 'شروط «أو (OR)» هذه تغطي جميع الأعداد (100% دائماً)',
        plainSummary: `الربط بـ «أو» بين هذه الحدود على «${propShort}» يجعل كل رقم في العالم يحقق أحد الشرطين على الأقل!`,
        whyText: 'عندما يكون الحد الأدنى للشرط الأول أصغر من أو متداخلاً مع الحد الأعلى للشرط الثاني (مثل > 3 أو < 10)، لا يتبقى أي رقم خارج النطاقين.',
        exampleText: 'لشرط «> 3 أو < 10»: الرقم 2 أصغر من 10 (ينجح!)، والرقم 5 يحققهما معاً (ينجح!)، والرقم 20 أكبر من 3 (ينجح!). إذن 100% من الأعداد تنجح!',
        howToFixText: 'استخدم رابط «و (AND)» لحصر الأرقام بين الحدين (مثلاً بين 4 و9)، أو عدّل الأرقام لتترك فجوة بينهما.',
        technicalNote: issue.message,
        quickFix: makeHypFix('تبديل الربط إلى «و (AND)»', 'يحصر الاختبار في النطاق المشترك بين الشرطين', (prev) => ({
          ...prev,
          logicalOperator: 'AND',
        })),
      };

    case 'deterministic_first_surah_local_global':
      return {
        plainTitle: 'في سورة الفاتحة المحلي والعام متطابقان (100%)',
        plainSummary: 'لأن الفاتحة هي أول سورة في المصحف، يتساوى فيها الموضع المحلي والموضع العام دائماً في كل عنصر.',
        whyText: 'العدّ العام يبدأ من 1 في أول الفاتحة، والعدّ المحلي يبدأ أيضاً من 1 في أول الفاتحة؛ فلا يوجد أي فرق بينهما في هذه السورة.',
        exampleText: 'الآية 5 في الفاتحة موضعها المحلي 5 وموضعها العام 5، لذا 5 = 5 دائماً!',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» لتظهر السور التي يختلف فيها الموضع العام عن المحلي.',
        technicalNote: issue.message,
        quickFix: makeHypFix('توسيع النطاق إلى القرآن كاملاً', 'يشمل السور بعد الفاتحة', (prev) => ({
          ...prev,
          scope: 'quran',
        })),
      };

    case 'impossible_surah_offset_local_global':
      return {
        plainTitle: 'الموضع المحلي لا يساوي العام أبداً بعد الفاتحة (0%)',
        plainSummary: 'في أي سورة بعد الفاتحة، الموضع العام أكبر من الموضع المحلي بسبب السور السابقة، فالمساواة مستحيلة.',
        whyText: 'لأن الموضع العام يضيف عدد الآيات أو الكلمات السابقة فوق الموضع المحلي، يستحيل أن يتساويا في أي سورة من البقرة حتى الناس.',
        exampleText: 'في سورة البقرة: أول كلمة موضعها المحلي 1 وموضعها العام 30 (بعد 29 كلمة من الفاتحة). 1 ≠ 30 دائماً!',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» (لتظهر حالات الفاتحة) أو اختر خاصية مقارنة أخرى.',
        technicalNote: issue.message,
        quickFix: makeHypFix('توسيع النطاق إلى القرآن كاملاً', 'يسمح باختبار المساواة عبر المصحف كاملاً', (prev) => ({
          ...prev,
          scope: 'quran',
        })),
      };
  }
}

export function buildSmallSampleExplanation(params: {
  sampleSize: number;
  threshold: number;
  shiftPoints: number;
  groupLabel: string;
  scope?: 'quran' | 'surah';
  onExpandToQuran?: () => void;
}): PlainWarningExplanation {
  const { sampleSize, threshold, shiftPoints, groupLabel, scope, onExpandToQuran } = params;
  return {
    plainTitle: `تنبيه عينة صغيرة (${groupLabel}): ${sampleSize.toLocaleString()} عنصر فقط`,
    plainSummary: `عدد العناصر المفحوصة قليل (≤ ${threshold.toLocaleString()})، لذا انتقال حالة واحدة فقط يقفز بالمعدل المئوي بمقدار ${shiftPoints.toFixed(2)} نقطة مئوية دفعة واحدة.`,
    whyText: 'عندما يكون المقام (عدد العناصر) صغيراً جداً، تصبح النسبة المئوية حساسة للغاية لأي عنصر واحد؛ فقد تبدو النسبة مرتفعة أو منخفضة جداً بالصدفة البحتة.',
    exampleText: `هنا المقام = ${sampleSize.toLocaleString()}، أي أن كل عنصر واحد يساوي ${shiftPoints.toFixed(2)}% من النتيجة! لو انتقل عنصر واحد فقط من «مخالف» إلى «محقق»، تقفز النسبة بـ ${shiftPoints.toFixed(2)} نقطة مئوية.`,
    howToFixText: 'تُعرض جميع النتائج كاملة دون حجب، ولكن لا تبنِ استنتاجاً عاماً على عدد قليل؛ يمكنك توسيع النطاق إلى القرآن كاملاً لزيادة حجم العينة.',
    quickFix:
      scope === 'surah' && onExpandToQuran
        ? {
            label: 'توسيع النطاق إلى القرآن كاملاً',
            hint: 'يزيد عدد العناصر المفحوصة لتكون النسبة أكثر استقراراً',
            onApply: onExpandToQuran,
          }
        : undefined,
  };
}

export function buildHierarchyExplanation(params: {
  assessment: HierarchicalRepetitionAssessment;
  onChangeElementKind?: (kind: PrimeElementKind) => void;
}): PlainWarningExplanation | null {
  const { assessment, onChangeElementKind } = params;
  if (!assessment.hasInheritedProperties || assessment.inheritedProperties.length === 0) {
    return null;
  }

  const evalLabel = assessment.evaluationLevelLabel;
  const highestSource = assessment.inheritedProperties.reduce((best, cur) => {
    const order: Record<PrimeElementKind, number> = { surah: 0, verse: 1, word: 2, letter: 3 };
    return order[cur.sourceLevel] < order[best.sourceLevel] ? cur : best;
  }, assessment.inheritedProperties[0]);

  const propNames = assessment.inheritedProperties.map((p) => `«${p.shortLabel}»`).join(' و');

  return {
    plainTitle: `تنبيه التكرار الهرمي على مستوى «${evalLabel}»`,
    plainSummary: `الخاصية ${propNames} تخص مستوى «${highestSource.sourceLevelLabel}» الأعلى، فتتكرر قيمتها نفسها في كل عناصر «${evalLabel}» التابعة لها.`,
    whyText: `كل وحدة كبيرة تحتوي وحدات أصغر بداخلها: فالسورة تحوي آيات، والآية تحوي كلمات، والكلمة تحوي حروفاً. عند حساب خاصية السورة أو الآية على مستوى «${evalLabel}»، تتضاعف القيمة الواحدة وتُحسب كأنها عشرات أو مئات الملاحظات المستقلة.`,
    exampleText:
      highestSource.sourceLevel === 'surah'
        ? 'مثلاً: سورة البقرة فيها 286 آية وأكثر من 6,000 كلمة. إذا اختبرت «عدد آيات السورة» على مستوى الكلمات، فستتكرر نفس المعلومة عن سورة البقرة أكثر من 6,000 مرة!'
        : 'مثلاً: آية من 10 كلمات؛ إذا اختبرت «عدد كلمات الآية» على مستوى الحروف أو الكلمات، فستُحسب هذه القيمة الواحدة 10 مرات متتالية وكأنها 10 حالات مستقلة!',
    howToFixText: `فسّر النسبة على أنها موزونة بعدد الوحدات التابعة، أو ارفع مستوى العنصر إلى «${highestSource.sourceLevelLabel}» إذا أردت قياس كل وحدة مرة واحدة فقط.`,
    technicalNote: assessment.warningMessage ?? undefined,
    quickFix: onChangeElementKind
      ? {
          label: `نقل مستوى الفحص إلى «${highestSource.sourceLevelLabel}»`,
          hint: 'يقيس الخاصية على مستواها الأصلي دون تكرار هرمي',
          onApply: () => onChangeElementKind(highestSource.sourceLevel),
        }
      : undefined,
  };
}

export function buildBaselineUnavailableExplanation(params: {
  status: 'invalid_definition' | 'circular_definition' | 'tautological_definition' | 'insufficient_prime_elements' | 'insufficient_non_prime_elements' | 'insufficient_both_elements';
  unavailableReason?: string;
  onDisablePrimeFilter?: () => void;
}): PlainWarningExplanation {
  const { status, unavailableReason, onDisablePrimeFilter } = params;
  switch (status) {
    case 'circular_definition':
      return {
        plainTitle: 'لا يمكن مقارنة الأولي بغير الأولي هنا',
        plainSummary: 'لا يمكن مقارنة المواضع الأولية بغير الأولية عندما يكون الشرط نفسه مبنياً على أولية الموضع!',
        whyText: 'المقارنة المرجعية تقيس: هل تتكرر الظاهرة في المواضع الأولية أكثر من المواضع غير الأولية؟ لكن عندما يختبر الشرط أولية الموضع نفسه، فالمجموعة الأولية ستنجح بـ 100% وغير الأولية بـ 0% تلقائياً، فتصبح المقارنة بلا معنى.',
        exampleText: 'كأنك تقارن فريقاً يرتدي قمصاناً خضراء بفريق قمصانه زرقاء، ثم تسأل: أي الفريقين يرتدي الأخضر أكثر؟ النتيجة محسومة 100% مقابل 0%!',
        howToFixText: 'اختر خاصية مستقلة عن الموضع (مثل عدد الحروف أو الكلمات) وستعمل المقارنة المرجعية فوراً.',
        technicalNote: unavailableReason,
        quickFix: onDisablePrimeFilter
          ? {
              label: 'إلغاء التصفية الأولية',
              hint: 'يفحص جميع العناصر مباشرة دون تقسيم دائري',
              onApply: onDisablePrimeFilter,
            }
          : undefined,
      };

    case 'tautological_definition':
      return {
        plainTitle: 'النتيجة محسومة بالتعريف ولا فرق يُقارن',
        plainSummary: 'العلاقة أو الفرضية الحالية حتمية أو مستحيلة بالتعريف (100% أو 0% للجميع)، لذا لا يوجد فرق حقيقي يُقارن.',
        whyText: 'سواء في المواضع الأولية أو غير الأولية، النتيجة محسومة رياضياً مسبقاً للجميع بالدرجة نفسها، فتُغلق المقارنة المرجعية حتى لا توحي بوجود اكتشاف إحصائي.',
        exampleText: 'مثلاً مقارنة خاصية بنفسها (=) تعطي 100% في المواضع الأولية و100% في غير الأولية في كل الأحوال.',
        howToFixText: 'عدّل الشرط أو المقارنة لتصبح بين خاصيتين مستقلتين غير حتميتين.',
        technicalNote: unavailableReason,
      };

    case 'invalid_definition':
      return {
        plainTitle: 'المدخلات غير مكتملة لحساب المقارنة',
        plainSummary: 'يجب إصلاح المدخلات غير المكتملة أو غير الصالحة أولاً قبل حساب المقارنة المرجعية.',
        whyText: 'لا يمكن للنظام حساب نسب المجموعة الأولية وغير الأولية بينما هناك قيمة ناقصة أو قاسم غير صالح.',
        exampleText: 'مثلاً ترك خانة «القاسم» فارغة يمنع حساب باقي القسمة لأي مجموعة.',
        howToFixText: 'أكمل الحقول المظللة بالأحمر ثم أعد تشغيل الفحص.',
        technicalNote: unavailableReason,
      };

    default:
      return {
        plainTitle: 'لا توجد عناصر كافية لإجراء المقارنة المرجعية',
        plainSummary: unavailableReason || 'إحدى المجموعتين (الأولية أو غير الأولية) فارغة في هذا النطاق (عدد عناصرها = 0).',
        whyText: 'لمقارنة المواضع الأولية بالمواضع غير الأولية، يجب أن تحتوي كلتا المجموعتين على عنصر واحد على الأقل داخل النطاق المختار.',
        exampleText: 'مثلاً سورة من آية واحدة فقط (رقم 1): لا توجد فيها آيات ذات موضع أولي لأن 1 ليس أولياً، فيكون مقام المواضع الأولية = 0!',
        howToFixText: 'وسّع النطاق إلى «القرآن كاملاً» أو اختر سورة أطول تضم مواضع أولية وغير أولية معاً.',
        technicalNote: unavailableReason,
      };
  }
}
