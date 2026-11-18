import { ToolMethodologySpec } from './types';

export const OVERVIEW_ROOMS_SPECS: readonly ToolMethodologySpec[] = [
  {
    id: 'room-dashboard',
    chapterCode: 'د',
    group: 'overview',
    groupLabel: 'المصحف والسور والمؤشرات العامة',
    title: 'لوحة المؤشرات العامة (Dashboard)',
    roomName: 'لوحة الإحصاءات',
    tabId: 'dashboard',
    summary:
      'غرفة الاستعراض الكلي للمصحف النشط: تعرض المؤشرات التجميعية للقرآن، وميزان المكي والمدني، وأطول السور وأقصرها، ومنحنى توزيع الحروف الأبجدي العام.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'general-methodology',
      'statistical-standards-methodology',
      'room-surah-explorer',
      'room-meccan-medinan',
    ],
    objectiveAndResearchQuestion:
      'الإجابة السريعة عن البنية الكمية الكلية للمصحف النشط: كم سورة وآية وكلمة ووحدة حرفية يتضمنها المتن الحالي، وما ملامح التباين المبدئي بين قسمي المكي والمدني، وما السور الأعلى والأدنى طولاً وتنوعاً معجمياً؟',
    inputDataAndSources:
      'تستمد بياناتها من المخرجات الفعّالة التي يمررها التطبيق (`surahs`, `letterStats`, `macroStats`) والناتجة عن دالة `getEffectiveSurahsAndStats` اعتماداً على المصحف النشط (`kufi` أو `madani`) وخيار بسملة الفاتحة والمعيار الإحصائي العام النشط.',
    supportedReadings:
      'تدعم روايتي حفص الكوفي (6,236 آية افتراضياً أو 6,235 دون عدّ البسملة) وورش المدني (6,214 آية)، وتعيد التحديث فورياً عند تبديل المصحف من الشريط العلوي.',
    unitOfAnalysisAndCounting:
      'السورة القرآنية وحدة للمقارنات المتطرفة (أطول/أقصر/أعلى تنوع)، بينما تستخدم الألواح الكلية وحدات: الآية، والكلمة المرسومة (أو الوحدة التحليلية عند تفعيل التقطيع الصرفي/فصل الواو)، والفئة الحرفية المعيارية.',
    stepByStepMethodology: [
      '1. استقبال `surahs` و`letterStats` و`macroStats` المعدّلة وفق `activeProfile`.',
      '2. فحص هل التقطيع التحليلي مفعّل (`isAnalyticalSplitActive`): إن كان كذلك يُستعاض عن `totalWords` و`avgAyahLengthWords` و`vocabularyDiversity` بمكافئاتها التحليلية (`totalAnalyticalUnits`، إلخ).',
      '3. ترتيب السور الـ 114 لإبراز السور القيمية (مثل أطول سورة: البقرة، وأقصرها آيات: الكوثر، وأعلاها كثافة في التنوع السطحي).',
      '4. رسم توزيع نسب الفئات الحرفية الـ 28 (أو عدد فئات المعيار النشط) على كامل المتن.',
    ],
    normalizationAndProcessingRules: [
      'تخضع جميع أعداد الحروف وتصنيفاتها لقواعد الإسناد والفئات في `activeProfile` (28 حرفاً في الكانوني أو ديناميكياً 19–31+ فئة).',
      'يعتمد عدّ الكلمات في خط الأساس على التقطيع بالمسافات بعد تنقية علامات الوقف (`cleanPlainArabic`).',
    ],
    mathematicalFormulas: {
      narrative:
        'تعتمد اللوحة على النسب المئوية التجميعية ومؤشر التنوع المعجمي السطحي لكل سورة:',
      formulas: [
        {
          label: 'النسبة المئوية العامة للفئة الحرفية',
          expression: 'P(c) = (count_global(c) / ∑_{c ∈ C} count_global(c)) × 100%',
          variables: [
            { symbol: 'count_global(c)', meaning: 'مجموع تكرارات الفئة الحرفية c في كامل القرآن' },
            { symbol: 'C', meaning: 'مجموعة الفئات الطرفية في المعيار الإحصائي النشط' },
          ],
        },
        {
          label: 'متوسط طول الآية الإجمالي في المتن أو القسم',
          expression: 'L_avg = W_total / A_total',
          variables: [
            { symbol: 'W_total', meaning: 'إجمالي الكلمات (أو الوحدات التحليلية)' },
            { symbol: 'A_total', meaning: 'إجمالي عدد الآيات المعدودة في المتن أو القسم (المكي/المدني)' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'التقسيم التراثي للمكي (86 سورة) والمدني (28 سورة) بناءً على حقل `isMeccan` الثابت في بيانات السور.',
      'ترتيب الفئات الحرفية تنازلياً أو هجائياً لعرض الأوزان النسبية.',
    ],
    exclusionsAndImpact:
      'تُستبعد علامات الوقف والبسملات الافتتاحية غير المرقمة في السور (2–8 و10–114) في الوضع القياسي، ما يطابق إجمالي 6,236 آية (حفص بالبسملة) أو 6,235 (حفص بلا بسملة) أو 6,214 (ورش).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'المصحف النشط (الشريط العلوي)',
          defaultValue: 'حفص الكوفي',
          options: 'حفص الكوفي | ورش المدني',
          effect: 'يبدّل كامل الإحصاءات إلى متن الرواية المختارة وأعداد آياتها.',
        },
        {
          name: 'المعيار الإحصائي النشط',
          defaultValue: 'المعيار الكانوني المرجعي (28 حرفاً)',
          options: '8 معايير مدمجة + معايير الباحث المخصصة',
          effect: 'يُعيد حساب مجموع الحروف والوحدات التحليلية والنسب الفئوية على الفور.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب إجمالي الآيات في الكوفي بالبسملة مقارنةً بالمدني',
      queryOrInput: 'قائمة السور الـ 114 في `macroStats`',
      steps: [
        'حفص الكوفي: 4,613 آية مكية + 1,623 آية مدنية = 6,236 آية.',
        'إجمالي الحروف الكانوني (الكوفي): 197,188 (مكي) + 128,566 (مدني) = 325,754 حرفاً.',
        'ورش المدني: 4,593 آية مكية + 1,621 آية مدنية = 6,214 آية، بإجمالي 325,242 حرفاً.',
      ],
      outputSummary: 'تتطابق المجاميع المعروضة في البطاقات العليا تماماً مع `macroStats.json` و`macroStats_madani.json`.',
    },
    verificationAndTests: {
      summary: 'التحقق من تساوي المجاميع الكلية عبر اختبارات مطابقة البيانات الكانونية والمصالحة.',
      automatedTests: [
        'فحص اتساق أعداد الكلمات والوحدات عبر المعيارين وتطابق مجاميع السور الـ 114 مع القيم الكانونية.',
      ],
      linguisticOrReferenceChecks: [
        'التحقق البشري من عدّ الفاتحة بالبسملة (7 آيات) وبغير البسملة (6 آيات) ومطابقته للعدين الكوفي والمدني الأخير.',
      ],
      testFiles: [
        'tests/c01BaselineReconciliation.test.ts',
        'tests/quranCorpusAudit.test.ts',
        'tests/wordAndUnitConsistency.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي من تكامل الأعداد ومطابقة ملفات الأساس.',
    },
    limitationsAndUnresolved: [
      'متوسط التنوع المعجمي السطحي في اللوحة هو TTR الخام (نسبة الفريدة إلى الكلية) ويتأثر بطبيعته بطول السورة؛ لذا يُنصح لمقارنة التنوع الدقيقة بالانتقال إلى مختبر زيف والتنوع المعجمي (`LexicalRichnessLab`).',
    ],
    implementationDetails: {
      components: ['src/components/Dashboard.tsx'],
      enginesAndUtils: [
        'src/utils/statisticalStandardsIntegration.ts',
        'src/utils/statisticalStandardsEngine.ts',
      ],
      dataFiles: ['src/data/macroStats.json', 'src/data/madani/macroStats_madani.json'],
    },
  },

  {
    id: 'room-quran-reader',
    chapterCode: 'د',
    group: 'overview',
    groupLabel: 'المصحف والسور والمؤشرات العامة',
    title: 'قارئ المصحف والبحث الموضعي والعرض بلا نقاط (QuranReader)',
    roomName: 'قراءة المصحف',
    tabId: 'quran-reader',
    summary:
      'بيئة التلاوة والبحث الشاملة: تعرض المتن العثماني بالخط التراثي (مع خيار الرسم بلا نقاط)، وتنفذ البحث الموحد في السورة أو المصحف كاملًا مع لوحة تجميع وإقصاء وتلوين الشواهد.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'unified-search-methodology',
      'general-methodology',
      'room-surah-detail-modal',
    ],
    objectiveAndResearchQuestion:
      'توفير قارئ مصحف دقيق يحفظ النص العثماني الأصلي، ويتيح اختبار الفرضيات اللغوية والبحث عن الألفاظ والعبارات المركبة مع استعراض بصمة كل سورة، بالإضافة إلى محاكاة قراءة المصحف القديم غير المنقوط.',
    inputDataAndSources:
      'يقرأ مباشرة من `corpus` (`quranCorpus.json` أو `quranCorpus_madani.json`) لمتن الآيات، ومن `effectiveSurahs` لعرض بطاقة بصمة السورة، ويعتمد على `UnifiedQuranSearchEngine` للاستعلام.',
    supportedReadings:
      'حفص عن عاصم (خط KFGQPC Uthmanic Hafs) وورش عن نافع (خط KFGQPC Warsh)، مع تبديل اختياري لعرض البسملة المستقلة وعدّ بسملة الفاتحة.',
    unitOfAnalysisAndCounting:
      'في التلاوة والبحث: الآية والمقطع المحاط بإحداثيات UTF-16 (`rawStart`, `rawEnd`). أما بطاقة ملخص السورة الجانبية فتعرض عدد الآيات والكلمات/الوحدات التحليلية وفق `activeProfile`.',
    stepByStepMethodology: [
      '1. عند اختيار سورة (1–114)، تُحمَّل آياتها بالرسم العثماني الكامل دون تعديل الأصل.',
      '2. إذا فُعّل «وضع الرسم بلا نقاط» (مرتبط تقليدياً بمعيار المصحف العتيق أو مفعّل يدوياً)، تُمرر النصوص أثناء العرض فقط عبر `transformQuranTextForDisplay` لإزالة نقاط الإعجام باستخدام خط `Amiri`، مع إبقاء المحرك البحثي متصلاً بالنص الأصلي.',
      '3. عند كتابة استعلام بحث وضغط تنفيذ، يفسّر `parseSearchQuery` الاستعلام (كلمات مفردة، عبارات بمسافات، مجموعات مفصولة بـ `/`) ويشغّل `UnifiedQuranSearchEngine` على نطاق السورة أو المصحف كله.',
      '4. تُجمّع النتائج وتُصنّف في `SearchResultsSidebarPanel` حسب الصيغة (`groupAndClassifyMatches`) مع حساب العدد الفيزيائي الفريد لمنع العدّ المزدوج.',
      '5. تُمرَّر نطاقات التطابق لكل آية إلى `HighlightedQuranText` لتلوين التطابقات متعددة العناصر دون إتلاف علامات التشكيل الملاصقة (بواسطة `resolveMarkDisplaySpan`).',
    ],
    normalizationAndProcessingRules: [
      'وضع الرسم بلا نقاط (`dotlessDisplay.ts`): يستبدل الباء والتاء والثاء بـ `ٮ`، والنون بـ `ں` (الأول/الوسط يتحول إلى سنّة بلا نقطة، والأخير المتطرف يُضبط حسب خيار `dotlessNoonMode`: `preserved` أي نون عارية بلا نقطة `ں` أو `archaic_beh_dotless` نبرة)، والقاف والفاء بـ `ڡ`/`ٯ`، مع خيار `stripTashkeel`.',
      'بحث القارئ يستعمل إعدادات `useUnifiedSearchState` الموروثة من المستخدم (إملائي أو رسم المصحف) مع تلوين خاص بكل عنصر.',
    ],
    mathematicalFormulas: {
      narrative: 'لا تُجري أداة القارئ معادلات إحصائية مستقلة؛ بل تعتمد على دالة استخلاص الشواهد وحفظ الحدود الفيزيائية:',
      formulas: [
        {
          label: 'عدّ الشواهد الفيزيائية غير المكررة في القارئ',
          expression: 'N_active = | { span ∈ Union(matchedSpans) : ¬excluded(span) ∧ nonOverlapping(span) } |',
          variables: [
            { symbol: 'matchedSpans', meaning: 'كافة المقاطع المطابقة على مستوى الأحرف في النص الخام' },
            { symbol: 'excluded(span)', meaning: 'قيد الاستبعاد على مستوى الشكل المطبّع أو الموضع الفردي' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'نمطان لعرض القراءة: وضع الآيات المتتابع (صفحة متصلة) أو وضع الآيات المفصلة آيةً آية (`readingMode`).',
      'تصنيف نتائج البحث في الشريط الجانبي حسب الصيغ النحوية والهجائية (`resultsSortBy`: التكرار التنازلي/التصاعدي، أو ترتيب المصحف).',
    ],
    exclusionsAndImpact:
      'يمكن في الشريط الجانبي للبحث إقصاء صيغة كاملة أو شاهد منفرد أو عنصر استعلام معين (`excludedForms`, `excludedOccurrenceIds`, `excludedReaderTermIndices`)، فتتحدث العدادات وألوان الآيات لحظياً مع إمكانية الاستعادة بضغطة واحدة.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'نمط البحث (إملائي / رسم المصحف)',
          defaultValue: 'إملائي (orthographic)',
          options: 'إملائي قياسي + 6 قواعد تفصيلية | رسم المصحف + 4 قواعد + الألف الخنجرية',
          effect: 'يحدّد قواعد المطابقة والتطبيع داخل القارئ والنتائج الجانبية.',
        },
        {
          name: 'نطاق البحث',
          defaultValue: 'السورة الحالية (surah)',
          options: 'السورة الحالية | كامل المصحف (quran)',
          effect: 'يوسّع أو يضيق مجال البحث عن الاستعلام.',
        },
        {
          name: 'وضع الرسم بلا نقاط وتجريد التشكيل',
          defaultValue: 'معطل (منقوط كامل)',
          options: 'تفعيل تلقائي مع معيار المصحف العتيق أو يدوي + ضبط النون المتطرفة والتشكيل',
          effect: 'تحويل بصري لطبقة العرض يحاكي المصاحف المبكرة مع بقاء الأصل محفوظاً.',
        },
      ],
    },
    recalculableExample: {
      title: 'بحث متعدد العناصر وعرض بلا نقاط في سورة الفاتحة',
      queryOrInput: 'الرحمن / الرحيم',
      quranVerseRef: 'الفاتحة: 1 و3',
      uthmaniSample: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
      steps: [
        'يفسّر `parseSearchQuery` الاستعلام إلى عنصرين مستقلين [«الرحمن»، «الرحيم»].',
        'في سورة الفاتحة يطابق «الرحمن» (`ٱلرَّحْمَٰنِ` بالرغم من وجود الألف الخنجرية وتحت التطبيع الإملائي) مرتين في الآية 1 و3، و«الرحيم» مرتين في الآية 1 و3.',
        'يُظهر الشريط الجانبي إجمالي 4 شواهد فيزيائية؛ وإذا استبعد الباحث «الرحيم» من الشواهد ينخفض العدّ النشط فوراً إلى 2.',
      ],
      outputSummary: 'تلوين ثنائي اللون في الآيتين 1 و3 مع بقاء حركات التشكيل غير الممزقة.',
    },
    verificationAndTests: {
      summary: 'تغطي اختبارات التحول البصري للخط العاري، ودقة تظليل التشكيل، وتجميع لوحة نتائج البحث.',
      automatedTests: [
        'التحقق الآلي من تحويل الحروف غير المنقوطة والحفاظ على سلامة التشكيل وإرجاع البصمة الحرفية الصحيحة في وضع الرسم بلا نقاط.',
        'التحقق الآلي من التلوين الدقيق لمقاطع البحث وعدم تجزئة الحركات المركبة.',
      ],
      linguisticOrReferenceChecks: [
        'مراجعة بصرية لدعم خطي Hafs وWarsh وخط Amiri عند إزالة النقاط.',
      ],
      testFiles: [
        'tests/dotlessReaderDisplay.test.ts',
        'tests/searchExactHighlight.test.ts',
        'tests/searchResultsPanelGrouping.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي لاختبارات التمثيل والتظليل + مراجعة بصرية للخطوط.',
    },
    limitationsAndUnresolved: [
      'بعض الخطوط المتصفحة قد تفصل نبرة الحرف عند تلوين جزء قصير من الكلمة في التطابقات الجزئية (`partial`)؛ استعمل المحرك `resolveMarkDisplaySpan` لمعالجة أبرز الحالات في النصوص العربية ذات الحركات.',
      'خيارات البحث المخصّصة داخل `QuranReader` لا تتصل تلقائياً بسياسات مختبر الترددات المستقل.',
    ],
    implementationDetails: {
      components: [
        'src/components/QuranReader.tsx',
        'src/components/search/HighlightedQuranText.tsx',
        'src/components/search/SearchModeControl.tsx',
        'src/components/search/SearchResultsSidebarPanel.tsx',
      ],
      enginesAndUtils: [
        'src/utils/dotlessDisplay.ts',
        'src/search/searchEngine.ts',
        'src/search/searchResultGrouping.ts',
        'src/search/highlightSpans.ts',
      ],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },

  {
    id: 'room-surah-explorer',
    chapterCode: 'د',
    group: 'overview',
    groupLabel: 'المصحف والسور والمؤشرات العامة',
    title: 'فهرس السور وطيف السور (SurahExplorer)',
    roomName: 'فهرس السور',
    tabId: 'explorer',
    summary:
      'واجهة استكشاف السور الـ 114 وترتيبها عبر خيارات فرز وتصفية متعددة، تتضمن تمثيل بطاقة السورة (`SurahCard`) وإبراز النزول المكي والمدني والبحث الموحد بالاسم والرقم.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'room-dashboard',
      'room-surah-detail-modal',
      'unified-search-methodology',
    ],
    objectiveAndResearchQuestion:
      'تمكين الباحث من مسح جميع السور الـ 114 ومقارنتها سريعاً وفق الحجم (الآيات/الكلمات/الحروف)، والتنوع المعجمي، وطول الآية، والحروف الغائبة؛ أو حصر السور وفق النزول ونطاق الأرقام.',
    inputDataAndSources:
      'يقرأ من `effectiveSurahs` (السور الـ 114 المعالجة وفق المصحف والمعيار الإحصائي النشط) ويعتمد على `UnifiedQuranSearchEngine` في بحث أسماء السور.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'السورة الكاملة (114 كياناً) وما تحتويه من آيات وكلمات/وحدات تحليلية وحروف.',
    stepByStepMethodology: [
      '1. فرز السور بحسب المعيار المختار (ترتيب المصحف، عدد الآيات، الكلمات، الحروف، التنوع المعجمي، متوسط طول الآية).',
      '2. تصفية السور حسب النزول (الكل، مكي 86، مدني 28) وعنصر البحث النصي.',
      '3. رسم بطاقة كل سورة (`SurahCard`) متضمنةً إجمالي الكلمات/الوحدات ومؤشر الانتظام الإيقاعي (`isUniform`: منتظم إذا σ ≤ 3.5 كلمة/آية).',
      '4. عند النقر على سورة تفتح نافذة `SurahDetailModal` المتخصصة.',
    ],
    normalizationAndProcessingRules: [
      'يُحترم خيار `isAnalyticalSplitActive(activeProfile)` في استبدال `totalWords` بـ `totalAnalyticalUnits` وبقية المشتقات اللفظية في البطاقات.',
      'البحث باسم السورة يطبّع الهمزات والألف المقصورة والتاء المربوطة عبر `UnifiedQuranSearchEngine`.',
    ],
    mathematicalFormulas: {
      narrative: 'يعرض الفهرس مؤشرين رئيسيين لكل سورة:',
      formulas: [
        {
          label: 'مؤشر التنوع المعجمي السطحي في بطاقة السورة (TTR)',
          expression: 'vocabularyDiversity = (V_surah / N_surah) × 100',
          variables: [
            { symbol: 'V_surah', meaning: 'عدد المفردات الفريدة في السورة (السطحية أو التحليلية)' },
            { symbol: 'N_surah', meaning: 'إجمالي الكلمات أو الوحدات التحليلية بالسورة' },
          ],
        },
        {
          label: 'معيار انتظام الإيقاع (isUniform)',
          expression: 'isUniform ⟺ σ_ayah_words ≤ 3.5',
          variables: [
            { symbol: 'σ_ayah_words', meaning: 'الانحراف المعياري العيني لأطوال آيات السورة بالكلمات (حساب في سكريبت التجهيز)' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'التصنيف المكي/المدني والوسم اللوني المتوافق مع تحزيب الصحابة السبعة عند العرض.',
    ],
    exclusionsAndImpact: 'لا استبعادات يدوية داخل الفهرس؛ جميع السور الـ 114 متاحة ما لم يُرشّحها الباحث.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'معيار الترتيب ونوع النزول',
          defaultValue: 'ترتيب المصحف (1–114) / كل السور',
          options: 'مكي | مدني | فرز تنازلي أو تصاعدي عبر 6+ مؤشرات',
          effect: 'إعادة ترتيب البطاقات وقائمة السور مباشرة.',
        },
      ],
    },
    recalculableExample: {
      title: 'تحقق من سورة الإخلاص في بطاقة الفهرس',
      queryOrInput: 'سورة الإخلاص (رقم 112)',
      steps: [
        'الآيات = 4 (في الكوفي والمدني معاً).',
        'تصنف «منتظم» لأن الانحراف المعياري لطول آياتها صغير جداً (أقل بكثير من عتبة 3.5).',
        'عدد الحروف الغائبة (`absentCount`) كبير مقارنةً بالسور الطوال لِقِصَر المتن (تُعدّ من القيم المفيدة لاكتشاف الحروف النادرة في القصار).',
      ],
      outputSummary: 'تطابق بيانات البطاقة في الفهرس ما يُعرض لاحقاً داخل بطاقة التفاصيل.',
    },
    verificationAndTests: {
      summary: 'اختبارات هيكل البطاقة وتخطيط نسبة التنوع وإغلاق نافذة التعريفات.',
      automatedTests: [
        'التحقق الآلي من عقدة بطاقة السورة وتنسيق نسبة التنوع.',
      ],
      linguisticOrReferenceChecks: ['مراجعة تعريفات المصطلحات الإحصائية داخل نافذة الدليل المرفقة.'],
      testFiles: [
        'tests/surahCardContract.test.ts',
        'tests/surahCardTtrLayout.test.ts',
        'tests/surahExplorerDefinitionsAndModalClose.test.ts',
      ],
      verificationTypeNote: 'اختبارات واجهة وعقود بيانات آلية.',
    },
    limitationsAndUnresolved: [
      'التنوع المعجمي في البطاقة سطحي غير مُعدل لطول النص (على عكس MTLD وHD-D وGuiraud المتاحة في مختبرات التنوع المعجمي).',
    ],
    implementationDetails: {
      components: ['src/components/SurahExplorer.tsx', 'src/components/SurahCard.tsx'],
      enginesAndUtils: ['src/utils/statisticalStandardsEngine.ts', 'src/search/searchEngine.ts'],
      dataFiles: ['src/data/surahs.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-surah-detail-modal',
    chapterCode: 'د',
    group: 'overview',
    groupLabel: 'المصحف والسور والمؤشرات العامة',
    title: 'بطاقة التحليل التفصيلي للسورة وأدواتها الفرعية (SurahDetailModal)',
    roomName: 'تفاصيل السورة والأدوات المضمنة',
    subToolOf: 'فهرس السور ولوحة الإحصاءات',
    summary:
      'غرفة تحليل السورة المفردة بعمق، وتضم 5 وحدات فرعية: بطاقة البصمة الإحصائية + آية القطع الذهبي، الخريطة الحرارية لآيات السورة (`VerseHeatmap`)، مدرج أطوال الآيات (`VerseLengthHistogram`)، مخرّج الحروف ومستكشف مفردات الآيات التفاعلي (`SurahVerseLetterDistribution`)، ومستكشف أقرب السور.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'room-golden-ratio',
      'room-surah-explorer',
      'room-similarity',
      'unified-search-methodology',
    ],
    objectiveAndResearchQuestion:
      'تشريح سورة واحدة من جميع الجوانب الكمية في شاشة موحدة: ما البصمة الحرفية والتشكيلية للسورة؟ كيف تتوزع أطوال آياتها؟ ما التردد التفصيلي لأي لفظ أو عبارة داخل آياتها؟ وأين تقع فيها آية القطع الذهبي φ؟',
    inputDataAndSources:
      'كائن `SurahData` الفعّال + نصوص الآيات الكاملة للسورة من `corpus` + `similarityMatrix` الفعّالة + تحليل فوري من `lexicalFilters.ts` و`verseWordBreakdownEngine.ts` و`goldenRatio.ts`.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting:
      'متعددة المستويات: الآية (في `VerseHeatmap` و`VerseLengthHistogram`)، الحرف الهجائي/الفئة المعيارية (في توزيع الحروف)، واللفظ أو العبارة (في `SurahVerseLetterDistribution` عبر `verseWordBreakdownEngine`).',
    stepByStepMethodology: [
      '1. حساب ملخصات السورة وتمريرها لبطاقة البصمة وربطها بمفاهيم `mathExplanations` وتفعيل أزرار المقارنة السريعة.',
      '2. حساب نقطة القطع الذهبي (`calculateSurahGoldenRatio`) لرقم الآية = `round(totalAyahs × 0.6180339887)` وعرض النص القرآني الكامل للآية المستهدفة.',
      '3. رسم `VerseHeatmap`: خريطة حرارية آيةً آيةً (تُظهر تدرّج طول كل آية بالكلمات أو الحروف مع نافذة تفتيش).',
      '4. رسم `VerseLengthHistogram`: تجميع الآيات في 7 فئات طولية (`1-5`, `6-10`, `11-15`, `16-20`, `21-30`, `31-50`, `51+` كلمة).',
      '5. تشغيل `SurahVerseLetterDistribution`: استعراض سحابة مفردات السورة واستعلام تفاعلي via `indexSurahForWordBreakdown` + `evaluateWordBreakdownQuery` يدعم أوضاع التجميع الثلاثة (`exact` التطابق التام، `affixes` بالسوابق واللواحق المحصورة، `partial` الاحتواء الجزئي) مع أوضاع `orthographic` و`mushaf_rasm` وعزل صيغ/مواضع محددة.',
    ],
    normalizationAndProcessingRules: [
      'أداة مفردات الآيات (`verseWordBreakdownEngine.ts`) تتبع سياسة `isAnalyticalSplitActive(activeProfile)` وتستثني السوابق المفصولة عندما يكون النمط `morphological_clitics`، ثم تنفذ التطبيع الإملائي أو تفكيك عناقيد الرسم `decomposeRasmClusters`.',
      'في وضع `affixes`: تُقبل فقط السوابق الموثقة (`ALL_PROCLITICS` كـ ال، وال، بال، فل، أبال، وتاء القسم في عائلة لفظ الجلالة) واللواصق الضميرية (`ENCLITICS`: ها، هم، كم، نا، ه، ك، ي...) مع التحقق من قاعدة التاء المربوطة ← التاء المفتوحة عند اتصال الضمير.',
    ],
    mathematicalFormulas: {
      narrative: 'أهم المعادلات التشغيلية داخل النافذة التفصيلية:',
      formulas: [
        {
          label: 'مؤشر موضع آية القطع الذهبي',
          expression: 'A_phi = round(A_surah × 0.618033988749895)',
          variables: [
            { symbol: 'A_surah', meaning: 'العدد الكلي لآيات السورة في المصحف النشط' },
          ],
          notes: 'انظر التوثيق المستقل للقطع الذهبي ومعضلات التوزيع العشوائي في قسم القطع الذهبي.',
        },
        {
          label: 'العدّ الموحّد للعبارات المركبة في مفردات السورة',
          expression: 'N_breakdown = countUniquePhysicalSpans(matchedOccs, { alignToTokenBounds: true })',
          variables: [
            { symbol: 'matchedOccs', meaning: 'قائمة الشواهد الفعلية غير المستبعدة داخل السورة' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'تجميع نتائج البحث داخل السورة تحت `WordBreakdownFormGroup` بحسب الصيغة المطبّعة (`normalizedKey`) مع حفظ الأشكال الخام (`rawForms`) لفرزها تنازلياً.',
    ],
    exclusionsAndImpact:
      'يدعم مستكشف مفردات السورة (`SurahVerseLetterDistribution`) 3 طبقات استبعاد متراكبة: استبعاد شكل مطبع كامل (`excludedFormKeys`)، استبعاد شكل خام (`excludedRawForms`)، أو استبعاد موضع آية محددة (`excludedOccurrenceIds`)، وتُحدّث الإحصاءات فوراً.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'وضع التجميع اللفظي داخل السورة',
          defaultValue: 'بالسوابق واللواحق (`affixes`)',
          options: 'مطابق تماماً (`exact`) | بالسوابق واللواحق (`affixes`) | تطابق جزئي (`partial`)',
          effect: 'يحدّد نطاق اشتقاق الكلمة عند النقر على كلمة في سحابة السورة أو كتابتها في البحث.',
        },
        {
          name: 'نمط البحث (إملائي / رسم المصحف)',
          defaultValue: 'إملائي',
          options: 'orthographic | mushaf_rasm',
          effect: 'يبدّل قواعد التطبيع وتفكيك الألف الخنجرية.',
        },
      ],
    },
    recalculableExample: {
      title: 'استعلام لفظ الجلالة في سورة الفاتحة بوضع السوابق واللواحق',
      queryOrInput: 'الله',
      quranVerseRef: 'الفاتحة: 1 و2',
      uthmaniSample: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ۝ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
      steps: [
        'الآية 1 تحتوي على `ٱللَّهِ` (صيغة مطبّعة في الإملائي: «الله»).',
        'الآية 2 تحتوي على `لِلَّهِ` (مسبوقة بلام الجر ومتضمنة في مجموعة عائلة لفظ الجلالة `ALLAH_ORTHO_FORMS`).',
        'في وضع `exact` (ومع استعلام «الله»): يُحسب موضع الآية 1 فقط (1 تكرار). في وضع `affixes`: يُدمج «لله» ضمن عائلة اللفظ فيكون الإجمالي 2.',
      ],
      outputSummary: 'تفرّق الواجهة بوضوح بين «الله» و«لله» وتسمح للباحث بإقصاء أي منهما مع شفافية تامة.',
    },
    verificationAndTests: {
      summary: 'تغطي الاختبارات التفاعل مع مستكشف الكلمات وعناقيد الرسم وتكامل المعايير.',
      automatedTests: [
        'التحقق الآلي من التجميع الثلاثي (التام والسوابق والجزئي) ومعالجة لفظ الجلالة والإقصاء في `verseWordBreakdownEngine`.',
        'اختبار حساب القطع الذهبي وحساسية الذاكرة المؤقتة.',
      ],
      linguisticOrReferenceChecks: [
        'تحقق لغوي من القائمة المغلقة للسوابق `ALL_PROCLITICS` والضمائر `ENCLITICS` واستثناء الأدوات الوظيفية غير الاشتقاقية `FUNCTION_NON_STEMS`.',
      ],
      testFiles: [
        'tests/verseWordBreakdownInteractive.test.ts',
        'tests/goldenRatioCacheH01.test.ts',
        'tests/goldenRatioStandardsIntegration.test.ts',
      ],
      verificationTypeNote: 'اختبارات آلية شاملة لمحرك مفردات السورة ومحرك القطع الذهبي.',
    },
    limitationsAndUnresolved: [
      'قائمتا السوابق (`ALL_PROCLITICS`) واللواحق (`ENCLITICS`) مغلقتان وإرشاديتان؛ أي سابقة صرفية مركبة غير مدرجة تُعامل فقط في وضع `partial`.',
    ],
    implementationDetails: {
      components: [
        'src/components/SurahDetailModal.tsx',
        'src/components/VerseHeatmap.tsx',
        'src/components/VerseLengthHistogram.tsx',
        'src/components/SurahVerseLetterDistribution.tsx',
        'src/components/SurahGoldenRatioSection.tsx',
      ],
      enginesAndUtils: [
        'src/utils/verseWordBreakdownEngine.ts',
        'src/utils/lexicalFilters.ts',
        'src/utils/goldenRatio.ts',
      ],
      dataFiles: ['src/data/mathExplanations.ts'],
    },
  },

  {
    id: 'room-position-explorer',
    chapterCode: 'د',
    group: 'overview',
    groupLabel: 'المصحف والسور والمؤشرات العامة',
    title: 'مستكشف المواضع القرآنية الرقمية واللفظية (QuranicPositionExplorer)',
    roomName: 'فهرس المواضع القرآنية',
    tabId: 'position-explorer',
    summary:
      'نظام عنونة وإحداثيات مزدوج (الترقيم الكلي في المصحف والترقيم المحلي داخل السورة) على مستوى الآية والكلمة والحرف، مع بحث عن رقم موضعي أو لفظ أو استعراض نطاقات.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'statistical-standards-methodology',
      'unified-search-methodology',
      'room-quran-reader',
    ],
    objectiveAndResearchQuestion:
      'ما الذي يقع بالضبط عند الموضع العددي رقم N في المصحف (آية، كلمة، وحدة تحليلية، أو حرف)؟ والعكس: ما الإحداثي الدقيق لكل موضع ترد فيه كلمة معينة، مع كشف أثر تفكيك الحروف المركبة (كالشدة والمدة) على إحداثيات الحروف؟',
    inputDataAndSources:
      'يُبنى الفهرس حياً في المتصفح من `corpus` الكامل لـ 114 سورة عبر `quranicPositionIndex.ts`، متأثراً بـ `activeProfile` ونمط البحث الموحد.',
    supportedReadings:
      'يدعم حفص الكوفي (6,236 آية / 77,430 كلمة / 325,754 حرفاً كانونياً) وورش المدني (6,214 آية / 77,425 كلمة / 325,242 حرفاً كانونياً) بشكل مستقل.',
    unitOfAnalysisAndCounting:
      'ثلاث وحدات فهرسة متوازية بإحداثيات 1-based: (1) الآيات (`globalAyahIndex`), (2) الكلمات/الوحدات التحليلية (`globalWordIndex` + حفظ `orthographicWordIndex` للكلمة المرسومة عند تفعيل التقطيع الصرفي), (3) الوحدات الحرفية (`globalCharIndex` مع تسجيل علاقة التمدد `1 -> N` عبر `sourceCharIndex` و`isDecomposedUnit`).',
    stepByStepMethodology: [
      '1. اجتياز كل سورة وآية في `corpus` بالترتيب المصحفي.',
      '2. تقطيع الآية إلى كلمات مرسومة (`tokenizeOriginalQuranWords`) وإلى وحدات إحصائية إذا كان التقطيع التحليلي مفعلاً (`tokenizeStatisticalUnitsDetailed` مع إسقاط `isDetachedPrefix` عند `morphological_clitics`).',
      '3. تمرير نص كل وحدة عبر `analyzeTextWithStandard(unitText, activeProfile)` لتوليد الوحدات الحرفية الطرفية وتحديد هل نتجت عن تفكيك وحدة واحدة إلى عدة وحدات (مثل `آ` ← وحدتين).',
      '4. تخزين مؤشرات البدء والانتهاء لنطاق كل سورة وآية (O(log N) أو O(1) للوصول المباشر لأي إحداثي رقمي).',
      '5. البحث اللفظي: تفويض الاستعلام إلى `UnifiedQuranSearchEngine` وتحديد الإحداثيات الرقمية للمواضع المطابقة.',
    ],
    normalizationAndProcessingRules: [
      'إحداثيات الكلمات تحترم `activeProfile.wordRules.tokenizationStrategy` (مسافات / فصل واو / فصل لواصق).',
      'إحداثيات الحروف تحترم قواعد الإسناد والقواعد السياقية لـ `activeProfile` وتحتفظ بأصل الحرف في النص العثماني (`rawChar`) وبمعادلة تفكيكه.',
    ],
    mathematicalFormulas: {
      narrative: 'تُحسب الرتبة النسبية للموضع ومؤشر النصفية داخل المصحف:',
      formulas: [
        {
          label: 'الموقع النسبي المئوي للموضع في المصحف',
          expression: 'P_rel(k) = (k / K_total) × 100%',
          variables: [
            { symbol: 'k', meaning: 'الترتيب العددي 1-based للآية أو الكلمة أو الحرف' },
            { symbol: 'K_total', meaning: 'العدد الإجمالي المناظر في المصحف النشط' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'عرض النتائج في 3 أنماط فهرسة: بحث رقمي مباشر (رقم آية/كلمة/حرف أو زوج سورة:آية)، استعراض نطاق عددي، وبحث نصي بالكلمات يرجع الإحداثيات الرقمية للمطابقات.',
    ],
    exclusionsAndImpact:
      'البسملات الافتتاحية غير المرقمة في رؤوس السور لا تدخل في ترقيم مواضع المصحف، وتُستبعد السوابق المجرّدة (`isDetachedPrefix`) من فهرس الكلمات عند تفعيل `morphological_clitics` التزاماً بتوحيد العد مع `lexicalMetrics`.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'نمط الإحداثي (آية / كلمة / حرف)',
          defaultValue: 'بحث بالآية والكلمة والحرف معاً',
          options: 'تبديل بين إحداثي كلي (المصحف) وإحداثي محلي (السورة)',
          effect: 'يغيّر نافذة التموضع والجدول المرافق.',
        },
      ],
    },
    recalculableExample: {
      title: 'استكشاف الكلمة الكلية رقم 1 في المصحف',
      queryOrInput: 'موضع الكلمة رقم 1 (في حفص بالبسملة)',
      quranVerseRef: 'الفاتحة: 1',
      uthmaniSample: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
      steps: [
        'الكلمة 1 محلياً وكلياً هي `بِسْمِ`.',
        'حروفها في المعيار الكانوني: ب، س، م (3 وحدات حرفية: الحرف 1 = ب، الحرف 2 = س، الحرف 3 = م).',
        'إذا انتقل الباحث إلى حرف الكلمة 1 عند تفعيل «الهمزة المستقلة»، تبقى 3 وحدات، أما إذا انتقل إلى معيار يفعل التضعيف أو يحول الخنجرية فتزيد إحداثيات الحروف في المواضع اللاحقة.',
      ],
      outputSummary: 'يعرض المستكشف الإحداثي الثلاثي الكامل (سورة:آية، كلمة كلية/محلية، حروف البداية والنهاية).',
    },
    verificationAndTests: {
      summary: 'اختبار تطابق عدّ الكلمات والوحدات والتجاوب العائم للمفهرس.',
      automatedTests: [
        'التحقق الآلي من تطابق عدّ الكلمات والوحدات التحليلية مع بقية المحركات.',
        'اختبار استجابة واجهة التموضع العائمة.',
      ],
      linguisticOrReferenceChecks: ['مراجعة نقطة منتصف المصحف ومطابقتها للمعالم التقليدية (مثل الكلمة الفاصلة في سورة الكهف حسب المعيار).'],
      testFiles: [
        'tests/wordAndUnitConsistency.test.ts',
        'tests/floatingPositionResponsiveness.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي من اتساق الفهرسة.',
    },
    limitationsAndUnresolved: [
      'بناء الفهرس الحرفي الكامل لما يزيد على 325 ألف وحدة يجري في الذاكرة المحلية؛ قد يستغرق عشرات الملي ثانية عند تغيير المعيار الإحصائي لأول مرة.',
    ],
    implementationDetails: {
      components: ['src/components/QuranicPositionExplorer.tsx'],
      enginesAndUtils: ['src/utils/quranicPositionIndex.ts', 'src/search/searchEngine.ts'],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },
];
