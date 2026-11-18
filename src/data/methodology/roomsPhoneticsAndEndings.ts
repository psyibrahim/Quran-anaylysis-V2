import { ToolMethodologySpec } from './types';

export const PHONETICS_AND_ENDINGS_SPECS: readonly ToolMethodologySpec[] = [
  {
    id: 'room-letters-lab',
    chapterCode: 'د',
    group: 'phonetics_endings',
    groupLabel: 'الحروف والأصوات والتشكيل والفواصل',
    title: 'مختبر الحروف الهجائية والفئات — الخرائط والمقارنة والأحزاب الـ 60 (LettersLab)',
    roomName: 'أدوات الحروف والتشكيل',
    tabId: 'letters-heatmap',
    summary:
      'مجمع أدوات تحليل الحروف عبر 6 نوافذ: الخريطة الحرارية (`heatmap`)، ومقارنة التكرار (`comparator`)، والقيم القصوى وتوزيع الـ 60 حزباً (`alphabet`/`letters-extremes`)، والمخارج الصوتية (`phonetics`)، وحركات التشكيل (`diacritics`)، والتوزيع التراكمي (`cumulative`).',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'statistical-standards-methodology',
      'room-phonetic-radar',
      'room-diacritics-lab',
      'room-cumulative-distribution',
    ],
    objectiveAndResearchQuestion:
      'دراسة حضور الحروف أو الفئات المعيارية عبر السور الـ 114 والأحزاب الـ 60: أي السور تخلو من حرف معين (الحروف الغائبة)؟ وأيها يسجل أعلى وأدنى نسبة مئوية أو تكراراً؟ وكيف ينتظم حضور الحرف عبر المسار الزمني/المكاني للأحزاب الستين؟',
    inputDataAndSources:
      'يقرأ من `effectiveSurahs` و`effectiveLetterStats` (متجاوب تماماً مع `activeProfile` عبر `getTerminalCategories`), ويستخدم `corpus` و`quranHizbBoundaries.ts` في أداة توزيع الأحزاب الستين (`hizbLetterStatsEngine.ts`).',
    supportedReadings:
      'حفص الكوفي وورش المدني؛ في الأحزاب الستين للورش يستند التعيين إلى `numberInHafs` للمحافظة على انطباق حدود الأجزاء والأحزاب التوقيفية.',
    unitOfAnalysisAndCounting:
      'الفئة الحرفية الطرفية وفق `activeProfile` (28 حرفاً في الكانوني أو ديناميكياً 19–31+ فئة)، منسوبةً إلى السورة أو الحزب (1–60).',
    stepByStepMethodology: [
      '1. الخريطة الحرارية (`heatmap`): رسم شبكة 114 سورة × فئات المعيار النشط بتدرج لوني لنسب الحضور أو التكرار المطلق أو علامات الغياب الصفرية.',
      '2. مقارنة التكرار (`comparator`): عرض أشرطة ترددات الفئات مع دعم 7 أنظمة ترتيب أبجدي: الهجائي المشرقي (`hijai`)، الأبجدي المشرقي (`abjadi`)، الأبجدي المغربي (`abjadi_maghrebi`)، الترتيب النوراني الترددي (`noorani_frequency`)، الترتيب التنازلي والتصاعدي، والترتيب الصوتي حسب المخرج (`phonetic`).',
      '3. القيم القصوى (`alphabet` / `letters-extremes`): استخراج السورة الأعلى نسبة والأدنى نسبة والسور الغائبة (`surahsWithZero`) لكل فئة.',
      '4. محلل الأحزاب الستين (`hizbLetterStatsEngine.ts`): تفكيك نص كل آية بـ `analyzeTextWithStandard(rawText, activeProfile)` وتجميع تكرار الفئة ونسبتها في كل حزب `1..60`، وحساب المتوسط `μ` والانحراف المعياري للمجتمع (`÷ 60`) ومعامل الاختلاف `CV` والحزب الذروة والأحزاب الصفرية.',
    ],
    normalizationAndProcessingRules: [
      'يخضع العدّ في `heatmap`, `comparator`, `extremes`, و`hizbLetterStatsEngine` امتثالاً كاملاً لجميع قواعد `activeProfile` بما فيها الدمج غير المنقوط و`rule_laam_alif` ومضاعفة الشدة إن فُعّلت.',
    ],
    mathematicalFormulas: {
      narrative: 'المقاييس الحسابية المستخدمة في طيف الأحزاب الستين والقيم القصوى:',
      formulas: [
        {
          label: 'نسبة الفئة داخل الحزب (h = 1..60) والانحراف المعياري للمجتمع',
          expression: 'P_h(c) = (count_h(c) / totalUnits_h) × 100  |  σ = √[ (1/60) ∑_{h=1}^{60} (x_h - μ)² ]',
          variables: [
            { symbol: 'count_h(c)', meaning: 'عدد وحدات الفئة c داخل الحزب h' },
            { symbol: 'totalUnits_h', meaning: 'إجمالي الوحدات الحرفية بالحزب h وفق المعيار النشط' },
            { symbol: 'μ', meaning: 'المتوسط الحسابي لمتغير الحزب (نسبة أو عدداً) عبر الـ 60 حزباً' },
          ],
        },
        {
          label: 'معامل الاختلاف لتشتت حضور الحرف عبر الأحزاب (CV)',
          expression: 'CV = (σ / μ) × 100%',
          variables: [
            { symbol: 'CV', meaning: 'مقياس نسبي يقارن تذبذب الحروف النادرة (مثل ظ، ث، ذ) بالحروف الغالبة (مثل ا، ل)' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'ترتيب الفئات بـ 7 أنظمة معرفية وتاريخية (هجائي، أبجدي مشرقي، أبجدي مغربي «صعفض... شتثخذ...»، نوراني حسب التردد القرآني العام، تردد تنازلي/تصاعدي، وصوتي من الحلق إلى الشفتين).',
    ],
    exclusionsAndImpact:
      'علامات التشكيل والوقف والبسملات الافتتاحية غير المرقمة مستبعدة وفق قواعد `activeProfile` (تُلغى استبعادات الصلة أو الخنجرية فقط إن غيّر الباحث المعيار).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'نظام ترتيب الحروف (`alphabetSortMode`)',
          defaultValue: 'الهجائي المألوف (`hijai`)',
          options: '7 أنظمة ترتيب',
          effect: 'يعيد ترتيب أعمدة الخريطة والرسوم ومقارنة الحروف.',
        },
        {
          name: 'المقياس المعروض (نسبة مئوية / تكرار خام)',
          defaultValue: 'النسبة المئوية (%)',
          options: 'percentage | count',
          effect: 'يتيح التمييز بين كثافة الحرف النسبية وبين طول السورة/الحزب.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب الغياب الصفرى لحرف «ظ» أو تتبّعه في المعيار الكانوني',
      queryOrInput: 'عرض القيم القصوى للحرف (ظ)',
      steps: [
        'ينخفض حضور حرف الظاء في عدد من السور القصيرة (فتسجل قيمته `0` في `surahsWithZero`).',
        'عند التبديل إلى معيار «رسم المصحف العتيق» (19 فئة)، يندمج الطاء والظاء في فئة «ط» فتنخفض السور ذات القيمة الصفرية انخفاضاً حاداً.',
      ],
      outputSummary: 'بيان عملي لأثر قواعد تصنيف الحروف على نتائج الخلوّ والندرة.',
    },
    verificationAndTests: {
      summary: 'اختبارات خاصة بالترتيب النوراني، والقيم القصوى، وترتيب الأحرف، وأحزاب المصحف.',
      automatedTests: [
        'التحقق الآلي من امتثال القيم القصوى (`letterExtremesStandardsAudit`) وترتيب الحروف (`letterRankingStandardsAudit`) وطيف الأحزاب (`hizbSpectrumStandardsAudit`) للمعايير الإحصائية.',
        'التحقق الآلي من الترتيب النوراني وقاعدة اللام ألف (`test_noorani_letter_order.ts`).',
      ],
      linguisticOrReferenceChecks: ['مراجعة الترتيب الأبجدي المغربي والمشرقي ومواقع الحروف الصوتية.'],
      testFiles: [
        'tests/letterExtremesStandardsAudit.test.ts',
        'tests/letterRankingStandardsAudit.test.ts',
        'tests/hizbSpectrumStandardsAudit.test.ts',
        'tests/warshHizbDistribution.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي لتناسق المعايير والتوزيع.',
    },
    limitationsAndUnresolved: [
      'الترتيب النوراني داخل هذا المختبر هو ترتيب ترددي مقتبس، وتبقى تسميات الحروف في المعايير الديناميكية (كالدائرية في غير المنقوط) تابعةً لأسماء `activeProfile.categories`.',
    ],
    implementationDetails: {
      components: ['src/components/LettersLab.tsx', 'src/components/LetterRankingModal.tsx'],
      enginesAndUtils: [
        'src/utils/hizbLetterStatsEngine.ts',
        'src/utils/statisticalStandardsEngine.ts',
        'src/utils/arabic.ts',
      ],
      dataFiles: ['src/data/letterStats.json', 'src/data/madani/letterStats_madani.json', 'src/data/quranHizbBoundaries.ts'],
    },
  },

  {
    id: 'room-phonetic-radar',
    chapterCode: 'د',
    group: 'phonetics_endings',
    groupLabel: 'الحروف والأصوات والتشكيل والفواصل',
    title: 'رادار المخارج والصفات الصوتية الـ 13 ومحلل التجويد السياقي (PhoneticRadarAnalysis)',
    roomName: 'مخارج وأصوات الحروف',
    tabId: 'letters-phonetics',
    summary:
      'تحليل صوتي مزدوج: (1) استخلاص البصمة الصوتية الثابتة لـ 13 صفة تجويدية و5 مخارج عامة عبر السورة والمصحف، و(2) محلل تجويد سياقي مباشر للآيات وفق رواية حفص عن عاصم من طريق الشاطبية مع خيار الوقف والوصل.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'partial',
    relatedIds: ['room-letters-lab', 'room-diacritics-lab', 'cross-tool-matrices'],
    objectiveAndResearchQuestion:
      'ما التركيب الصوتي والتنفيذي (الهمس مقابل الجهر، الشدة/الرخاوة/التوسط، الاستعلاء مقابل الاستفال، الإطباق، القلقلة، الغنة، التفخيم/الترقيق) في سورة محددة أو كامل القرآن؟ وما أحكام التجويد السياقية (النون والميم الساكنتين، المدود، الراء، القلقلة، لام الجلالة) داخل آياتها؟',
    inputDataAndSources:
      'يعتمد جزء البصمة الثابتة الـ 13 على `plainCounts` الكانوني في `surahs` (`28` حرفاً أساسياً بدون الألف الخنجرية)، ويعتمد محلل التجويد السياقي (`analyzeSurahTajweed`) على النص العثماني الخام من `corpus`.',
    supportedReadings:
      'تحذير علمي صريح: قواعد محلل التجويد السياقي (`phonetics.ts`) مُبرمجة على **رواية حفص عن عاصم من طريق الشاطبية** حصراً (بما فيها ميم الجمع بالسكون، والمنفصل 4/5 حركات، وقلقلة/مدود حفص)، وتنبه الواجهة إلى ذلك عند فتح المصحف المدني (ورش).',
    unitOfAnalysisAndCounting:
      'في الرادار الصوتي: الحرف الهجائي الكانوني المسند إلى صفتين/مخرجين في خريطة `PHONETIC_PROFILES`. وفي المحلل السياقي: الحرف المتبوع بسياق صوتي وتشكيل عثماني في الآية (`TajweedRuleMatch`).',
    stepByStepMethodology: [
      '1. حساب الصفات الصوتية الـ 13 (`calculateSurahPhonetics`): أخذ تكرارات الحروف الـ 28 من `plainCounts` وضرب/تجميع الأوزان في كل صفة: الهمس (فحثه شخص سكت)، الجهر (18 حرفاً)، الشدة (أجد قط بكت)، التوسط (لن عمر)، الرخاوة (15 حرفاً)، الاستعلاء (خص ضغط قظ)، الاستفال (21 حرفاً)، الإطباق (ص ض ط ظ)، الانفتاح (24 حرفاً)، الذلاقة (فر من لب)، الإصمات (22 حرفاً)، القلقلة (قطب جد)، الصفير (ص ز س).',
      '2. تقسيم المخارج الخمسة الرئيسية: الجوف، الحلق، اللسان، الشفتان، الخيشوم (غنة النون والميم).',
      '3. تشغيل محلل التجويد السياقي الآيةَ بآية (`analyzeAyahTajweed`): يفحص الحرف مع ما قبله وما بعده عبر قواعد متتابعة لاكتشاف: أحكام النون الساكنة والتنوين (الإظهار الحلقي، الإدغام بغنة/بغير غنة، الإقلاب مع `ۢ`/`ۭ`، الإخفاء الحقيقي)، الميم الساكنة، النون والميم المشددتين، المدود (المتصل، المنفصل، اللازم الكلمي/الحرفي المثقل والمخفف، العارض للسكون، اللين، البدل، الصلة الكبرى والصغرى)، الراء الساكنة والمتحركة (تفخيماً وترقيقاً)، لام لفظ الجلالة، القلقلة الصغرى والكبرى، وإدغام المتماثلين والمتجانسين والمتقاربين.',
      '4. ضبط حالة الوقف على رأس الآية (`stopAtAyahEnd`): يحول المد المنفصل عند الوقف ويبرز العارض للسكون والقلقلة الكبرى.',
    ],
    normalizationAndProcessingRules: [
      'رادار الـ 13 صفة لا يستجيب لـ `activeProfile`: يقرأ مباشرة مصفوفة `ARABIC_LETTERS` الـ 28 الكانونية.',
      'تنبيه قيد معروف وحرج في الكود (`phonetics.ts`): بما أن المعيار الكانوني الـ 28 يطوي الهمزات (أ، إ، آ، ٱ ← ا) ويسقط (ء)، فإن حرف الهمزة (الذي ينتمي صوتياً في الجهر والشدة) يُطوى ضمن وزن الألف الجوفية في حساب الرادار؛ أي أن الألف في رادار الـ 13 صفة تحسب مع «الجوف والرخاوة» بدلاً من فصل همزة القطع المجهورة الشديدة! أما المحلل السياقي للآيات فيفحص النص العثماني الأصلي ولا يقع في هذا الطي.',
    ],
    mathematicalFormulas: {
      narrative: 'النسبة المئوية لكل صفة صوتية منسوبةً إلى إجمالي الحروف الـ 28 (مع ملاحظة التداخل المحسوب لأن كل حرف يحمل عدة صفات متضادة أو مكملة):',
      formulas: [
        {
          label: 'وزن الصفة الصوتية t في السورة s',
          expression: 'TraitPct(t, s) = ( ∑_{L ∈ Group(t)} count_s(L) / total_28(s) ) × 100%',
          variables: [
            { symbol: 'Group(t)', meaning: 'الحروف المتصفة بالصفة t (مثال: الهمس = {ف، ح، ث، ه، ش، خ، ص، س، ك، ت})' },
            { symbol: 'total_28(s)', meaning: 'إجمالي الحروف الهجائية الـ 28 المحصاة في السورة s' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'تقسيم 13 صفة (تغطي الصفات المتضادة والصفير والقلقلة) و5 مخارج عامة + فحص تجويدي حي للآيات.',
    ],
    exclusionsAndImpact:
      'المد الطبيعي المحذوف خطاً والمشار إليه بألف خنجرية (مثل `ٱلرَّحْمَٰنِ`) لا يدخل في حروف الألف في `plainCounts` (لأن الخنجرية مستبعدة من الـ 28)، لكنه يُرصد سياقياً في محلل التجويد.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'حالة الوقف على رؤوس الآيات (`stopAtAyahEnd`)',
          defaultValue: 'مفعّل (الوقف عند آخر الآية)',
          options: 'وقف اختياري عند الفواصل | وصل الآيات',
          effect: 'يُفعّل المد العارض للسكون والقلقلة الكبرى وتفخيم/ترقيق الراء المتطرفة عند الوقف.',
        },
      ],
    },
    recalculableExample: {
      title: 'استخراج صفة الهمس في سورة الكوثر',
      queryOrInput: 'حروف الهمس (فحثه شخص سكت) في الكوثر (حفص)',
      steps: [
        'تُجمع تكرارات الـ 10 أحرف من `plainCounts` لسورة الكوثر وتُقسم على إجمالي حروفها (42 حرفاً كانونياً).',
        'في سياق التجويد الحي على الآية 1: `إِنَّآ أَعْطَيْنَٰكَ ٱلْكَوْثَرَ` تُرصد: غنة النون المشددة، والمد المنفصل (`إِنَّآ أَعْطَيْنَٰكَ` لوقوع الهمزة بعد حرف المد في الكلمة التالية)، والمد اللين/تفخيم الراء.',
      ],
      outputSummary: 'التفرقة الواضحة بين الإحصاء التقريبي الثابت لـ 28 حرفاً وبين الإعراب التجويدي الحي للنص العثماني.',
    },
    verificationAndTests: {
      summary: 'لا توجد وحدة اختبارات مخصصة لرادار المخارج الـ 13 أو لقواعد التجويد السياقية في مجلد `tests/`.',
      automatedTests: ['غير مغطى باختبارات وحدة آلية مباشرة في `tests/` حالياً (الحالة موثقة بصدق كـ «موثق جزئياً»).'],
      linguisticOrReferenceChecks: [
        'مراجعة قوائم الحروف مقابل منظومة الجزرية وطريق الشاطبية لحفص؛ وتوثيق عيب طي الهمزة داخل الألف في الحساب التراكمي للصفات الـ 13.',
      ],
      testFiles: [],
      verificationTypeNote: 'توثيق يدوي من الكود والمراجعة التجويدية (دون اختبار وحدة آلي شامل لقواعد التجويد السياقية).',
    },
    limitationsAndUnresolved: [
      'خلل طي الهمزة في الألف: احتساب الألف والهمزة معاً في `plainCounts` يدخل همزات القطع (المجهورة الشديدة الحلقية) ضمن فئة الألف الجوفية الرخوة في رادار الصفات الـ 13.',
      'محلل التجويد السياقي مقتصر على رواية حفص عن عاصم بالشاطبية ولا يطبق أصول ورش (كالبدل المُشبَع وتغليظ اللام وترقيق الراءات والنقل).',
      'التشابه الصوتي في مصفوفة التشابه (`similarityMetrics.ts`) يرث قيد طي الهمزة في الألف ذاته.',
    ],
    implementationDetails: {
      components: ['src/components/PhoneticRadarAnalysis.tsx'],
      enginesAndUtils: ['src/utils/phonetics.ts'],
      dataFiles: ['src/data/surahs.json', 'src/data/quranCorpus.json'],
    },
  },

  {
    id: 'room-diacritics-lab',
    chapterCode: 'د',
    group: 'phonetics_endings',
    groupLabel: 'الحروف والأصوات والتشكيل والفواصل',
    title: 'مختبر حركات التشكيل والضبط الصوتي (DiacriticsLab)',
    roomName: 'حركات التشكيل',
    tabId: 'letters-diacritics',
    summary:
      'مختبر متخصص في إحصاء الحركات الصوتية التسع (الفتحة، الضمة، الكسرة، السكون، الشدة، التنوينات الثلاثة، والمدة) عبر السور الـ 114، وحساب كثافتها لكل حرف ولكل كلمة، مع مستكشف بحث للآيات.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-letters-lab', 'room-phonetic-radar', 'unified-search-methodology'],
    objectiveAndResearchQuestion:
      'كيف تتوزع علامات التشكيل التسع في السور القرآنية؟ وما كثافة الحركات لكل كلمة أو حرف، وهل تختلف بين السور المكية والمدنية أو بين المصحفين الكوفي والمدني؟',
    inputDataAndSources:
      'يقرأ حقل `diacritics` المسبق الاستخراج من النص العثماني الخام في `surahs` (`surahs.json` / `surahs_madani.json`) عبر `scripts/quran_normalization.cjs`، ويستعمل `UnifiedQuranSearchEngine` في مستكشف الآيات الداخلي.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'علامة التشكيل المفردة المنتمية إلى واحدة من العلامات التسع المحددة داخل `DiacriticsStats`.',
    stepByStepMethodology: [
      '1. حصر العلامات التسع عند التجهيز: الفتحة `\\u064E`، الضمة `\\u064F`، الكسرة `\\u0650`، السكون `\\u0652` (ويشمل السكون القرآني المستدير والمستطيل بحسب خط التطبيع)، تنوين الفتح `\\u064B`، تنوين الضم `\\u064C`، تنوين الكسر `\\u064D`، الشدة `\\u0651`، والمدة `\\u0653`.',
      '2. حساب المجاميع النسبية (تكرار كل حركة ÷ `diacritics.total` × 100).',
      '3. حساب كثافة التشكيل لكل حرف (`diacritics.total / totalLetters`) ولكل كلمة.',
      '4. تشغيل مستكشف السور والآيات لعرض أمثلة على كثافات الحركات مع بحث موحد.',
    ],
    normalizationAndProcessingRules: [
      'ثابت غير متأثر بـ `activeProfile`: لا تتغير أعداد التشكيل عند تبديل المعيار الإحصائي العام.',
      'تُعد كل حركة بصفتها محرف ضبط في Unicode؛ فالحرف المشدد المفتوح يضاف له +1 للشدة و+1 للفتحة.',
    ],
    mathematicalFormulas: {
      narrative: 'مؤشرا النسبة والكثافة الصوتية للتشكيل:',
      formulas: [
        {
          label: 'نسبة الحركة d وكثافة التشكيل بالنسبة للحروف',
          expression: 'Pct(d) = (count(d) / total_diacritics) × 100  |  Density = total_diacritics / totalChars_baseline',
          variables: [
            { symbol: 'd', meaning: 'إحدى العلامات التسع في DiacriticsStats' },
            { symbol: 'total_diacritics', meaning: 'مجموع تكرارات العلامات التسع في السورة أو المصحف' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: ['9 فئات ثابتة + تقسيم فرعي للحركات القصيرة، والتنوين، وعلامات التشديد والمد والسكون.'],
    exclusionsAndImpact: 'تُستثنى علامات الوقف والسكت والبسملات الافتتاحية غير المرقمة والألف الخنجرية (التي لا تُعد من التشكيل التساعي هنا).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'الحركة المستهدفة والترتيب',
          defaultValue: 'جميع العلامات التسع مرتبةً تنازلياً أو تصاعدياً',
          options: 'انتقاء حركة واحدة للمقارنة أو تصفية مكي/مدني',
          effect: 'يحدّث الرسوم البيانية وتصنيفات السور.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب الحركات التسع في «بِسْمِ ٱللَّهِ»',
      queryOrInput: 'بِسْمِ ٱللَّهِ',
      steps: [
        '«بِسْمِ»: كسرة تحت الباء + سكون على السين + كسرة تحت الميم = 3 علامات.',
        '«ٱللَّهِ»: شدة وفتحة على اللام الثانية + كسرة تحت الهاء = 3 علامات (لاحظ أن همزة الوصل لا تحمل فتحة/كسرة هنا، والألف الخنجرية لا تعد في التسع).',
      ],
      outputSummary: 'عدّ حتمي يعتمد مباشرة على نقاط الترميز المعيارية لخط المصحف العثماني.',
    },
    verificationAndTests: {
      summary: 'اختبارات تحقق من صحة عدّ التشكيل والملء البصري.',
      automatedTests: ['اختبارات وحدة عدّ الحركات (`tests/diacritics.test.ts` و`tests/diacriticsVisualRepresentation.test.ts`).'],
      linguisticOrReferenceChecks: ['مراجعة التمييز بين السكون العثماني (`ۡ` `U+06E1` رأس الخاء) والسكون الإملائي (`ْ` `U+0652`) في سكريبت المعالجة.'],
      testFiles: ['tests/diacritics.test.ts', 'tests/diacriticsVisualRepresentation.test.ts'],
      verificationTypeNote: 'تحقق برمجي آلي لآلية العدّ والتمثيل.',
    },
    limitationsAndUnresolved: [
      'الألف الخنجرية (`U+0670`) لا تندرج ضمن جدول الحركات التسع المعلن في `DiacriticsStats`، فتُغفل من عداد التشكيل.',
      'تختلف اصطلاحات كتابة السكون ورأس الخاء أو التنوين المركب/المتتابع في Unicode بين طبعتي حفص وورش؛ مما يجعل بعض فوارق الكثافة عاكسةً لاصطلاح الرسم والترميز معاً.',
    ],
    implementationDetails: {
      components: ['src/components/DiacriticsLab.tsx'],
      enginesAndUtils: ['scripts/quran_normalization.cjs', 'src/search/searchEngine.ts'],
      dataFiles: ['src/data/surahs.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-cumulative-distribution',
    chapterCode: 'د',
    group: 'phonetics_endings',
    groupLabel: 'الحروف والأصوات والتشكيل والفواصل',
    title: 'التوزيع التراكمي للأبجدية وتراكم المصحف (CumulativeLetterDistribution)',
    roomName: 'التوزيع التراكمي',
    tabId: 'letters-cumulative',
    summary:
      'تحليل مزدوج التراكم: (1) منحنى باريتو لتراكم هيمنة الحروف الأكثر شيوعاً عبر الأبجدية كاملة، و(2) التراكم التصاعدي لحضور حرف معين من الفاتحة (1) حتى الناس (114) ومقارنة ثبات النسبة التراكمية.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-letters-lab', 'statistical-standards-methodology'],
    objectiveAndResearchQuestion:
      'كم من النسبة الكلية للنص القرآني يغطيه أعلى 5 أو 10 حروف (قانون باريتو اللساني)؟ وهل تستقر النسبة التراكمية لحرف معين مبكراً عند التقدم من سورة إلى أخرى أم تتقلب في القصار؟',
    inputDataAndSources: 'يقرأ `effectiveSurahs` والفئات الطرفية في `activeProfile` (`getTerminalCategories`).',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'الفئة الحرفية المعيارية، والسورة المرتبة بالمصحف أو بعدد الكلمات/الحروف.',
    stepByStepMethodology: [
      '1. نمط باريتو (التراكم الهجائي): جمع تكرارات كل فئة طرفية عبر السور المختارة، وفرزها تنازلياً، ثم حساب المجموع التراكمي المتزايد حتى 100%.',
      '2. نمط السور 1–114: اختيار فئة حرفية واحدة وتتبع العدّ التراكمي `CumCount(k)` والنسبة التراكمية `CumPct(k)` عند عبور السورة `k` مع إتاحة المقارنة بنسب السورة المستقلة (`localPct`).',
    ],
    normalizationAndProcessingRules: [
      'يمتثل امتثالاً كاملاً لجميع قواعد وإسنادات `activeProfile` المفعّلة.',
    ],
    mathematicalFormulas: {
      narrative: 'معادلتا التراكم في نمط باريتو ونمط التتابع السوري:',
      formulas: [
        {
          label: 'التراكم التتابعي عبر السور 1..k',
          expression: 'CumPct_L(k) = ( ∑_{i=1}^{k} count_i(L) / ∑_{i=1}^{k} totalChars_i ) × 100%',
          variables: [
            { symbol: 'count_i(L)', meaning: 'عدد وحدات الفئة L في السورة رقم i' },
            { symbol: 'totalChars_i', meaning: 'إجمالي الوحدات الحرفية في السورة i وفق المعيار النشط' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: ['فرز تنازلي في وضع باريتو، وترتيب مصحفي أو حسب الحجم في وضع مسار السور.'],
    exclusionsAndImpact: 'يمكن للباحث حصر عينة التراكم في مجموعة سور محددة (أو الكل) واستكشاف استقرار السلسلة.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'نمط المنحنى (`chartMode`)',
          defaultValue: 'باريتو التراكمي للحروف',
          options: 'باريتو الحروف | تتبّع حرف عبر السور 1–114',
          effect: 'يبدّل المحور الأفقي بين الفئات الأبجدية والسور القرآنية.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب القمة التراكمية لأعلى 3 حروف في حفص الكانوني',
      queryOrInput: 'المقارنة على كامل المصحف بالمعيار الكانوني 28 حرفاً',
      steps: [
        'تتصدر الألف واللام والنون/الميم/الياء القائمة (مثلاً الألف ≈ 17.3% واللام ≈ 11.7%).',
        'ثلاثة حروف فقط تغطي قرابة 37% من إجمالي المتن الحرفي القرآني، وأعلى 10 حروف تغطي نحو 75%+. ',
      ],
      outputSummary: 'تجسيد رقمي لتوزيع القوة الحرفية والالتواء اللغوي في العربية القرآنية.',
    },
    verificationAndTests: {
      summary: 'اختبار استجابة الأزرار والتخطيط وبناء التراكمات.',
      automatedTests: ['اختبار استجابة الأزرار والتخطيط (`tests/cumulativeResponsiveButtons.test.ts`).'],
      linguisticOrReferenceChecks: ['الجمع النهائي في باريتو يبلغ 100.00% بالضرورة الرياضية عند الفئة الطرفية الأخيرة.'],
      testFiles: [
        'tests/cumulativeResponsiveButtons.test.ts',
        'tests/c01StandardApplicationParity.test.ts',
        'tests/statisticalStandardsVerification.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي لتجاوب الواجهة وتكامل الأرقام.',
    },
    limitationsAndUnresolved: ['الأحجام المتفاوتة للسور تجعل المنحنى التراكمي من الفاتحة يحكمه ثقل السور الطوال الأولى (البقرة–الأنعام)؛ لذا تستقر النسبة الكلية مبكراً بعد السور الطوال العشر الأول.'],
    implementationDetails: {
      components: ['src/components/CumulativeLetterDistribution.tsx'],
      enginesAndUtils: ['src/utils/statisticalStandardsEngine.ts'],
      dataFiles: ['src/data/surahs.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-verse-endings',
    chapterCode: 'د',
    group: 'phonetics_endings',
    groupLabel: 'الحروف والأصوات والتشكيل والفواصل',
    title: 'مختبر فواصل الآيات والإيقاع الصوتي — المستويان الثاني والأول (VerseEndingsLab & Level1Studio)',
    roomName: 'فواصل الآيات والإيقاع',
    tabId: 'verse-endings',
    summary:
      'منظومة تحليل الفواصل الصوتية بمسارين مستقلين: المستوى الثاني الثابت (`verseEndings.ts` — التصنيف الصوتي التوقيفي للوقف، والروي، والتجانس `uniformityScore`، ونقاط التحول) والمستوى الأول المرن (`VerseEndingsLevel1Studio` — استوديو قابل للتخصيص عبر 6 قوالب).',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['statistical-standards-methodology', 'room-similarity', 'cross-tool-matrices'],
    objectiveAndResearchQuestion:
      'كيف تنتظم فواصل (خواتيم) آيات كل سورة عند الوقف عليها: ما حرف الروي والوزن الصوتي السائد؟ ما درجة اطّراد السورة في فاصلة واحدة مقابل تنوعها؟ وأين تقع نقاط التحول الإيقاعي من فاصلة إلى أخرى؟ وكيف تتغير النتيجة إذا بدلنا المعيار إلى حرفٍ رسمي مجرد؟',
    inputDataAndSources:
      'يقرأ النصوص العثمانية لجميع الآيات مباشرة من `corpus` (`quranCorpus.json` أو `quranCorpus_madani.json`)؛ ولا يستخدم `activeProfile` العام مطلقاً.',
    supportedReadings:
      'كلا المصحفين (حفص الكوفي 6,236 آية وورش المدني 6,214 آية)، ويراعي اختلاف الفواصل الناتج عن اختلاف عدّ الآيات بينهما (كما في فواصل البقرة وآل عمران).',
    unitOfAnalysisAndCounting:
      'الكلمة الأخيرة من كل آية عند الوقف عليها في المستوى الثاني (`analyzeVerseEndingPhonetics`)، أو الحرف/المقطع النهائي المحدد في إعدادات المستوى الأول (`analyzeVerseEndingLevel1`).',
    stepByStepMethodology: [
      'أ. المستوى الثاني الصوتي الثابت (`verseEndings.ts`):',
      '  1. استخراج آخر كلمة صالحة وتجريد علامات الوقف وألف الجمع الفارقة (`ـُوا۟` ← تقف على واو المد).',
      '  2. تطبيق قواعد الوقف القرآنية الحتمية: التاء المربوطة `ـَة` تقف هاءً ساكنة (روي `ه`)؛ تنوين النصب `ـً / ـًا` يقف بألف العوض `ـَا` (روي `ا` مع استثناء المقصور)؛ التمييز بين الياء والألف المقصورة `ى`/`ي` حسب حركة الحرف السابق (فتحة ← مقصورة مدية، كسرة ← ياء)؛ التعامل مع الفواتح المقطعة الـ 14 عبر جدول `MUQATTAAT_PHONETIC` (مثل `الم` ← يوقف على الميم؛ `كهيعص` ← الصاد؛ `يس` ← النون)؛ ولفظ الجلالة `الله` ← `ـَاه`.',
      '  3. تصنيف السورة وحساب نقاط التحول (`detectRhythmShiftPoints`) لسلاسل الفواصل التي تستمر `≥ 3` آيات متوالية.',
      'ب. المستوى الأول التأسيسي المرن (`verseEndingsLevel1Engine.ts` + `VerseEndingsLevel1Studio`):',
      '  1. يوفر 6 ملفات قياسية مستقلة للمستوى الأول (صوتي كامل، روي مجرد، حرف أخير مجرد، حرفان أخيرات، ثلاثة أحرف، كلمة أخيرة كاملة) + ملفات باحث مخصصة محفوظة في `localStorage`.',
      '  2. يدعم ضبط حساسية الضمائر المتصلة والحركات وحساب مصفوفة تشابه فواصل خاصة بالمستوى الأول.',
    ],
    normalizationAndProcessingRules: [
      'عزل صارم عن المعيار الإحصائي العام: تغيير `activeProfile` إلى رسم المصحف العتيق أو الهمزة المستقلة لا يغيّر أي رقم في `VerseEndingsLab` لضمان اتساق القياس الصوتي الوقفي.',
      'قاعدة الحفظ 100% (`unclassifiedAyahs`): كل آية في السورة والمصحف لا تسقط من المجموع؛ ما تعذر تصنيفه يُدرج صراحة تحت غير المصنف للحفاظ على مطابقة المجموع الكلي.',
    ],
    mathematicalFormulas: {
      narrative: 'يقيس المختبر درجة اطّراد القافية/الفاصلة بمؤشر هيرفيندال الصوتي (نسبة الاطّراد المئوية):',
      formulas: [
        {
          label: 'درجة الاطراد الإيقاعي للسورة (Uniformity Score)',
          expression: 'Uniformity = round( ∑_{r ∈ Rhymes} (count(r) / A_surah)² × 100 )',
          variables: [
            { symbol: 'count(r)', meaning: 'عدد الآيات المنتهية بنمط الفاصلة (أو الروي) r داخل السورة' },
            { symbol: 'A_surah', meaning: 'إجمالي آيات السورة في المصحف النشط' },
          ],
          notes: 'المعيار: monorhyme إذا كانت النسبة الكبرى ≥ 85%، وbirhyme إذا غطى أكبر نمطين ≥ 80% (مع وجود ثانٍ ≥ 15%)، وإلا فمختلطة.',
        },
        {
          label: 'معدل التنوّع الفاصلي (Rhyme Diversity Ratio)',
          expression: 'Diversity = distinctPatterns / A_surah',
          variables: [
            { symbol: 'distinctPatterns', meaning: 'عدد الأنماط الصوتية المتفردة للآيات في السورة' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      '4 تبويبات رئيسية في `VerseEndingsLab`: أطلس الفواصل الكلي (`atlas`)، تشريح السورة والمقاطع (`inspector`)، الفواصل عبر المصحف الكامل، ومختبر المستوى الأول القابل للتخصيص (`Level1Studio`).',
    ],
    exclusionsAndImpact:
      'لا تُستبعد أي آية؛ لكن في `verseEndings.ts` تُخصم الألف الفارقة الصامتة في آخر أفعال الجمع (`قَالُوا۟`) عند تحديد الروي الفعلي (`و`)، وهو تعامل لغوي لا إقصائي.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'المستوى التحليلي (المستوى الثاني الثابت / المستوى الأول المرن)',
          defaultValue: 'المستوى الثاني الثابت (صوتي وقفي)',
          options: 'استخدام اللوحة الأساسية (Level 2) أو استوديو المستوى 1 (6 قوالب + تخصيص كامل)',
          effect: 'يتحكم في تعريف «الفاصلة»: من وحدة صوتية وقفاً إلى مقاطع رسومية صرفة.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب درجة الاطراد في سورة الكوثر وسورة الفاتحة (حفص)',
      queryOrInput: 'تحليل فواصل الكوثر (3 آيات) والفاتحة (7 آيات)',
      steps: [
        'الكوثر: تنتهي الآيات الثلاث بـ «الكوثر»، «وانحر»، «الأبتر» ← جميعها وزن `ـَر` (الروي `ر`) بنسب (3/3 = 100%) ← `Uniformity = (1.0)² × 100 = 100%` (أحادية الفاصلة).',
        'الفاتحة: تنتهي 4 آيات بـ «ـِين» (العالمين، الدين، نستعين، الضالين) و3 آيات بـ «ـِيم» (الرحيم، الرحيم، المستقيم) ← النسب 4/7 (57.1%) و3/7 (42.9%) ← `Uniformity = round((0.571² + 0.429²) × 100) = round((0.326 + 0.184) × 100) = 51` وتُصنف «ثنائية الفاصلة» (`birhyme` لأن مجموع النمطين 100% ≥ 80%).',
      ],
      outputSummary: 'تمثيل رياضي دقيق للاطراد الصوتي والازدواج الإيقاعي في القرآن.',
    },
    verificationAndTests: {
      summary: 'اختبارات مكثفة للتصنيف الصوتي، والضمائر، والمستوى الأول القابل للتخصيص.',
      automatedTests: [
        'التحقق الآلي من قواعد الوقف، والألف الفارقة، والفواتح المقطعة، و100% حفظ للآيات (`independentVerseEndings.test.ts`).',
        'التحقق الآلي من التعديلات الصوتية والصرفية وأنماط المستوى الأول (`verseEndingsLevel1Audit.test.ts` و`verseEndingsLevel1Configurable.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['مراجعة قواعد الوقف على هاء التأنيث والمد العوض والمقطعات استناداً إلى أصول التجويد والوقف والابتداء.'],
      testFiles: [
        'tests/independentVerseEndings.test.ts',
        'tests/verseEndingsLevel1Audit.test.ts',
        'tests/verseEndingsLevel1Configurable.test.ts',
        'tests/verseEndingsMorphologyAuditFix.test.ts',
        'tests/verseEndingsLabRedesign.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي غزير ومراجعة تجويدية لقواعد الوقف.',
    },
    limitationsAndUnresolved: [
      'قواعد المستوى الثاني الثابتة لا تُسند إلى `activeProfile`؛ مما يعني بقاء نتائج الفواصل في `SimilarityMatrix` ثابتةً مهما بدّل الباحث معياره الحرفي العام.',
      'نطق السور المبدوءة بفواتح متشابهة عند عدها آية في الكوفي دون المدني (مثل `الم` البقرة وآل عمران مقابل `يس` و`طه`) يُظهر فروقاً آلية بين الروايتين تستدعي انتباه الباحث.',
    ],
    implementationDetails: {
      components: [
        'src/components/VerseEndingsLab.tsx',
        'src/components/VerseEndingsLevel1Studio.tsx',
        'src/components/VerseEndingsSpectrumTrack.tsx',
        'src/components/RhymeVersesModal.tsx',
      ],
      enginesAndUtils: [
        'src/utils/verseEndings.ts',
        'src/utils/verseEndingsLevel1Engine.ts',
      ],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },
];
