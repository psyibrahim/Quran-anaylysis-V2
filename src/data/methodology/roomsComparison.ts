import { ToolMethodologySpec } from './types';

export const COMPARISON_ROOMS_SPECS: readonly ToolMethodologySpec[] = [
  {
    id: 'room-mushaf-comparison',
    chapterCode: 'د',
    group: 'comparison',
    groupLabel: 'المقارنة والروايات والكلمات والترددات',
    title: 'مختبر مقارنة المصحفين الشريفين ومحرك الفوارق V2 (MushafComparisonLab)',
    roomName: 'مقارنة آيات المصحفين',
    tabId: 'mushaf-direct',
    summary:
      'محاذاة ومقارنة تفصيلية بين المصحف الكوفي (حفص) والمصحف المدني (ورش) آيةً بآية وكلمةً بكلمة عبر أربعة مستويات تطبيع متسلسلة وتصنيف فوارق ذي 9 فئات.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'room-mushaf-diff-table',
      'general-methodology',
      'unified-search-methodology',
    ],
    objectiveAndResearchQuestion:
      'رصد وتصنيف كل فرق بين مصحف حفص الكوفي (6,236 آية) ومصحف ورش المدني (6,214 آية): هل هو اختلاف قرائي في الرواية (لفظاً أو قراءةً)، أم اختلاف في فواصل الآيات (انقسام/اندماج/إزاحة)، أم فرق إملائي في الرسم العثماني، أم فرق ضبط وتشكيل، أم مجرد علامة وقف وترميز؟',
    inputDataAndSources:
      'يقرأ مباشرة المتنين الخامين الكاملين `kufiDataset.corpus` (`quranCorpus.json`) و`madaniDataset.corpus` (`quranCorpus_madani.json`) وحقل `numberInHafs` المصاحب لآيات المدني.',
    supportedReadings:
      'مقارنة ثنائية مباشرة بين حفص عن عاصم (الكوفي) وورش عن نافع (المدني).',
    unitOfAnalysisAndCounting:
      'على مستوى الآيات: «كتلة المقارنة المحاذاة» (1 إلى 1، أو 1 إلى 2 عند الانقسام، أو 2 إلى 1 عند الاندماج). وعلى مستوى الداخل: «وحدة الفرق» (`DifferenceUnit`) على مستوى الكلمة أو الرمز داخل المحاذاة الديناميكية.',
    stepByStepMethodology: [
      '1. المحاذاة الآياتية (`alignment.ts`): تقترن آيات الكوفي بآيات المدني داخل كل سورة بالاستناد إلى مصفوفة `numberInHafs` وتشابه النصوص لاكتشاف الآيات المتطابقة والمنقسمة والمدمجة والمزاحة.',
      '2. توليد التمثيلات الأربعة لكل كلمة في الكتلة (`normalization.ts`): (L0: النص العثماني الكامل بالضبط والوقف، L1: الساكنة مع إزالة علامات الوقف والسكت، L2: الرسم القياسي، L3: الإطار الصرفي/الجذري العاري `skeleton`).',
      '3. المحاذاة الكلمية: رصف الكلمات بين المتنين بتقنية البرمجة الديناميكية (`Needleman-Wunsch` / LCS المرجّح بمسافة ليفنشتاين على `skeleton`) لتمييز التطابقات والإدراج والحذف والاستبدال.',
      '4. التصنيف الـ 9 (`classification.ts`): تمرير كل زوج كلمات مختلف إلى مصفوفة القرار لإسناد فئة رئيسية (`primaryCategory`) وعلامات ثانوية (`secondaryTags`) ومستوى تحقق (`verificationStatus`).',
      '5. الإسقاط المرئي (`projection.ts`): توليد `VisualDiffToken` لتلوين المواضع في `MushafAyahCard` وربطها بالبسط اللفظي ومستوى التجاهل الاختياري (علامات الوقف أو الترميز).',
    ],
    normalizationAndProcessingRules: [
      'لا تتأثر المقارنة اللفظية أو التصنيف الـ 9 بالمعيار الإحصائي العام (`activeProfile`) حتى لا يضيع رصد الفوارق القرائية الدقيقة عند توحيد حروف البحث.',
      'علامات الوقف ورموز المصحف (`ۖ ۗ ۘ ۙ ۚ ۛ ۜ ۞ ۩`) لا تُحذف؛ بل تُعزل في الفئة `waqf_and_mushaf_symbols` للتحكم بإخفائها أو إظهارها.',
      'التمييز الصريح بين اختلاف الترميز اليونيكودي فقط (`encoding_convention`: مثل الألف الخنجرية أو وضع الشدة مع الياء) وبين الفرق الرسمي (`rasm_orthography`).',
    ],
    mathematicalFormulas: {
      narrative: 'تُحسب درجة التقارب المرجّحة بين زوج كلمات أثناء المحاذاة الديناميكية، وتُطبق أولوية الفئات التسع:',
      formulas: [
        {
          label: 'معيار تقارب الكلمتين في المحاذاة الديناميكية',
          expression: 'Sim_word(w_k, w_m) = 1 - EditDistance(skeleton(w_k), skeleton(w_m)) / max(|skeleton(w_k)|, |skeleton(w_m)|)',
          variables: [
            { symbol: 'w_k, w_m', meaning: 'الكلمة في مصحف الكوفي والكلمة المقابلة في المدني' },
            { symbol: 'skeleton(w)', meaning: 'الهيكل الحرفي بعد تجريد التشكيل وعلامات الوقف وتوحيد الألفات والهمزات' },
          ],
        },
      ],
      table: {
        caption: 'الفئات التسع في محرك الفوارق V2 مرتبة حسب الأولوية العلمية',
        headers: ['الفئة (`DiffCategory`)', 'الدلالة العلمية', 'أمثلة نموذجية'],
        rows: [
          ['canonical_qiraah', 'فرق قرائي أصولي أو فرشي ثابت بين حفص وورش', 'مَٰلِكِ / مَلِكِ — يُؤْمِنُونَ / يُومِنُونَ'],
          ['lexical_variant', 'تبديل كلمة أو حرف ذو أثر صرفي/لفظي بيّن', 'وَوَصَّىٰ / وَأَوْصَىٰ — نُنشِزُهَا / نُنشِرُهَا'],
          ['insertion_omission', 'زيادة حرف أو لفظ أو حذفه بين القراءتين', 'تَجْرِي تَحْتَهَا / تَجْرِي مِن تَحْتِهَا (التوبة: 100)'],
          ['rasm_orthography', 'اختلاف في الرسم الإملائي للكلمة مع اتفاق القراءة', 'رَسْم الألف أو الياء المقصورة أو الحذف الرسمي'],
          ['diacritic_diff', 'اختلاف في الحركات أو التنوين أو الشدة أو الهمز المنطوق', 'ضبط فتحة/ضمة/تخفيف/تشديد أو نقل الحركة في ورش'],
          ['verse_boundary', 'انقسام أو دمج آية أو ترحيل رقم الآية', 'تقسيم الفاتحة 7 عند «أنعمت عليهم» أو البقرة 1 «الم»'],
          ['encoding_convention', 'تفاوت تمثيل محارف Unicode دون اختلاف في المعنى أو النطق', 'تتابع الحركات على الحرف المشدد أو اختلاف صورة المدة'],
          ['waqf_and_mushaf_symbols', 'فروق علامات الوقف والسكت ورموز الأرباع والسجدات', 'ۖ / ۗ / ۚ / ۜ'],
          ['identical', 'تطابق تام على المستويات الأربعة', 'معظم كلمات الآية المشتركة'],
        ],
      },
    },
    groupingAndClassificationRules: [
      'أولوية الفئة الرئيسية في السجل العالمي: `canonical_qiraah` (100) > `lexical_variant` (90) > `insertion_omission` (85) > `rasm_orthography` (75) > `diacritic_diff` (65) > `verse_boundary` (50) > `encoding_convention` (30) > `waqf_and_mushaf_symbols` (20).',
      'دعم `shift ribbon` (`MushafShiftRibbon`) لتصور خريطة الترحيل والانقسام في عدّ الآيات على امتداد السورة.',
    ],
    exclusionsAndImpact:
      'يمكن في شريط أدوات الفوارق استبعاد فئة رموز الوقف والترميز اليونيكودي من العداد النشط لتركيز الباحث على الفوارق القرائية والرسمية الفعلية دون تضخيم أرقام التباين.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'مصفاة فئات الفوارق (`MushafDifferenceToolbar`)',
          defaultValue: 'إظهار الفوارق الجوهرية (مع خيار تضمين الوقف والترميز)',
          options: 'تبديل كل فئة من الفئات الـ 9 + مزامنة التمرير ثنائية العمود',
          effect: 'تتحكم في الإبراز اللوني والعدادات وجدول الفوارق التفصيلي للسورة.',
        },
      ],
    },
    recalculableExample: {
      title: 'مقارنة مطلع سورة الفاتحة وسورة البقرة بين حفص وورش',
      queryOrInput: 'السورة 1 (الفاتحة) والسورة 2 (البقرة)',
      quranVerseRef: 'الفاتحة: 1–7 والبقرة: 1–2',
      steps: [
        'سورة الفاتحة: في الكوفي آية 1 = البسملة، وفي المدني البسملة غير مرقمة وتُقسم الآية 7 عند «صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ» (آية 6 في المدني) و«غَيْرِ الْمَغْضُوبِ...» (آية 7)؛ تكتشف `alignment.ts` الانقسام والاندماج وتحاذي النصوص آلياً.',
        'سورة البقرة: في الكوفي `الم` آية 1 مستقلة (286 آية)، وفي المدني `الم ذَٰلِكَ الْكِتَابُ...` آية واحدة (285 آية).',
        'في الآية 4 من الفاتحة: `مَٰلِكِ` (حفص) ↔ `مَلِكِ` (ورش) تُصنف فرقاً قرائياً مع الفحص اللفظي.',
      ],
      outputSummary: 'عرض متوازٍ غير مشوّه رغم اختلاف ترقيم الآيات بين المصحفين في 22+ موضعاً على امتداد القرآن.',
    },
    verificationAndTests: {
      summary: 'أربع دفعات اختبارات مستقلة لمحرك V2 + اختبارات التمرير والعرض.',
      automatedTests: [
        'التحقق الآلي من التطبيع التدرجي L0–L3 (الدفعة 1)، والمحاذاة الآياتية والكلمية (الدفعة 2)، والتصنيف التساعي للفوارق (الدفعة 3)، والإسقاط المرئي والتمرير المتزامن (الدفعة 4).',
      ],
      linguisticOrReferenceChecks: [
        'مقارنة مواضع الفوارق الحرفية والفرشية المعلَّمة في `farshCatalog.ts` بأصول علم القراءات والعدّ المدني الأخير.',
      ],
      testFiles: [
        'tests/mushafDiffBatch1Normalization.test.ts',
        'tests/mushafDiffBatch2Alignment.test.ts',
        'tests/mushafDiffBatch3Classification.test.ts',
        'tests/mushafDiffBatch4ProjectionAndUi.test.ts',
        'tests/mushafScrollSyncPhase4.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي على 4 مراحل مع كتالوج فرش قرائي مرجعي.',
    },
    limitationsAndUnresolved: [
      'بعض الفروق المركبة بين القراءتين تجمع بين فرق رسمي وفرق حركي في آن واحد؛ يختار المحرك الفئة الأعلى أولوية (`primaryCategory`) ويحفظ الباقي في `secondaryTags`.',
      'التصنيف الآلي لـ `canonical_qiraah` مقابل `rasm_orthography` خارج الفهارس المصرح بها في `farshCatalog.ts` يعتمد على قواعد حسم نصية وهيستورية موثقة، وليس مدققاً فقهياً شاملاً لكل وجوه الأداء.',
    ],
    implementationDetails: {
      components: [
        'src/components/MushafComparisonLab.tsx',
        'src/components/MushafAyahCard.tsx',
        'src/components/MushafDifferenceToolbar.tsx',
        'src/components/MushafShiftRibbon.tsx',
        'src/components/MushafVerseAnalysisCard.tsx',
      ],
      enginesAndUtils: [
        'src/utils/mushafDiff/engine.ts',
        'src/utils/mushafDiff/alignment.ts',
        'src/utils/mushafDiff/normalization.ts',
        'src/utils/mushafDiff/classification.ts',
        'src/utils/mushafDiff/projection.ts',
        'src/utils/mushafVerseDiff.ts',
      ],
      dataFiles: [
        'src/data/quranCorpus.json',
        'src/data/madani/quranCorpus_madani.json',
        'src/data/farshCatalog.ts',
      ],
    },
  },

  {
    id: 'room-mushaf-diff-table',
    chapterCode: 'د',
    group: 'comparison',
    groupLabel: 'المقارنة والروايات والكلمات والترددات',
    title: 'جدول الفوارق الشامل بين المصحفين (MushafDiffTable / GlobalDiffModal)',
    roomName: 'جدول فوارق المصاحف',
    tabId: 'mushaf-diff-table',
    summary:
      'مسح شامل لجميع السور الـ 114 لاستخراج جدول قابل للبحث والتصفية والتصدير (CSV والطباعة) يجمع كل آية تختلف فيها روايتا حفص وورش مع نوع الفرق وموضعيه في المصحفين.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-mushaf-comparison', 'unified-search-methodology'],
    objectiveAndResearchQuestion:
      'توفير فهرس جدولي واحد على مستوى المصحف كله لجميع المواضع التي تختلف فيها روايتا حفص الكوفي وورش المدني: كم موضعاً من كل فئة، وفي أي سور تتركز الفروق الفرشية أو انقسامات الآيات؟',
    inputDataAndSources:
      'ينفذ `computeAllGlobalDiffs` على السور الـ 114 من `kufiCorpus` و`madaniCorpus` مستنداً إلى `analyzeSurahDivergence`.',
    supportedReadings: 'مقارنة شاملة بين حفص (الكوفي) وورش (المدني).',
    unitOfAnalysisAndCounting: 'صف فرق مفهرَس (`GlobalDiffItem`) يمثل آية أو زوجاً محاذىً منقسم/مدمج (`split` / `merged` / `lexical` / `reading` / `shifted`).',
    stepByStepMethodology: [
      '1. المرور على السور 1–114 وتشغيل `analyzeSurahDivergence` على كل سورة.',
      '2. استخراج الآيات المنقسمة والمدمجة من `kufiShiftMap` مع نص الآيات المقابلة.',
      '3. استخراج وحدات الفروق الكلمية (`DifferenceUnit`) وتحديد أعلى أولوية (`PRIMARY_PRIORITY`) كفئة رئيسية.',
      '4. تمكين التصفية بالفئة، والبحث النصي عبر `UnifiedQuranSearchEngine`، والتصدير المنظّم إلى ملف CSV مع الحفاظ على UTF-8 BOM.',
    ],
    normalizationAndProcessingRules: [
      'يعالج البحث داخل الجدول باستعمال `UnifiedQuranSearchEngine` (الوضع الإملائي)، بينما تبقى بيانات الصفوف مقتبسة من النصوص العثمانية الخام للمصحفين.',
    ],
    mathematicalFormulas: {
      narrative: 'إحصاءات الجدول التجميعية تعتمد على الجمع الشرطي لصفوف الفئات:',
      formulas: [
        {
          label: 'توزيع الفروق حسب الفئة',
          expression: 'Count(cat) = | { item ∈ GlobalDiffs : item.primaryCategory = cat } |',
          variables: [
            { symbol: 'cat', meaning: 'إحدى الفئات التسع لـ DiffCategory' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'تصنيف الصفوف وفق: `lexical` (فروق لفظية)، `reading` (فروق قرائية)، `shifted` (ترحيل)، `split` (انقسام)، `merged` (اندماج)، مع ربطها المباشر بفئة V2 الرئيسية.',
    ],
    exclusionsAndImpact:
      'يمكن تصفية صفوف الوقف أو الترميز اليونيكودي، كما تُستثنى الآيات المتطابقة تماماً (`identical`) من الجدول لمنع امتلائه بالصفوف المحايدة.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'مرشح نوع الفرق والسورة',
          defaultValue: 'جميع الفروق الموثقة (عبر السور 1–114)',
          options: 'حسب الفئة | حسب السورة | بحث نصي',
          effect: 'يُصفّي الصفوف ويُحدّث إحصاءات الفئات والتصدير.',
        },
      ],
    },
    recalculableExample: {
      title: 'أول سطور الفوارق المستخرجة لسورة البقرة',
      queryOrInput: 'تصفية السورة: البقرة (2)',
      quranVerseRef: 'البقرة: 1–2',
      steps: [
        'آية 1 في الكوفي (`الم`) تقترن مع آية 1 في المدني (`الم ذَٰلِكَ ٱلْكِتَٰبُ...`) بصفتها `merged` / `verse_boundary`.',
        'تُدرج فوارق الضبط والرسم والقراءة اللاحقة في السورة بترتيب الآيات مع زر القفز المباشر للمقارن الثنائي (`MushafComparisonLab`).',
      ],
      outputSummary: 'فهرس موحد قابل للتصدير يوثق الفرق في الترقيم واللفظ في جدول واحد.',
    },
    verificationAndTests: {
      summary: 'اختبار بناء جدول الفوارق العالمي واتساق الترتيب والتصدير.',
      automatedTests: ['اختبار استخراج الفوارق الكلية في المرحلة الأولى (`mushafGlobalDiffPhase1.test.ts`).'],
      linguisticOrReferenceChecks: ['مراجعة إجمالي مواضع الاختلاف في الفاتحة والبقرة وآل عمران مقابل قوائم العدّ المدني.'],
      testFiles: ['tests/mushafGlobalDiffPhase1.test.ts', 'tests/mushafComparisonMapAndDefault.test.ts'],
      verificationTypeNote: 'تحقق آلي من دالة البناء العالمية والتصدير.',
    },
    limitationsAndUnresolved: [
      'قد يختلف عدّ إجمالي صفوف الجدول باختلاف ما إذا كانت اختلافات الترميز اليونيكودي وعلامات الوقف مشمولة أم مستبعدة بالمرشح.',
    ],
    implementationDetails: {
      components: ['src/components/MushafDiffTable.tsx', 'src/components/MushafGlobalDiffModal.tsx'],
      enginesAndUtils: ['src/utils/mushafVerseDiff.ts', 'src/utils/exportData.ts'],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },

  {
    id: 'room-meccan-medinan',
    chapterCode: 'د',
    group: 'comparison',
    groupLabel: 'المقارنة والروايات والكلمات والترددات',
    title: 'مقارنة القسمين المكي والمدني (MeccanMedinanLab)',
    roomName: 'مقارنة المكي والمدني',
    tabId: 'meccan-medinan',
    summary:
      'مقارنة إحصائية شاملة بين السور المكية (86 سورة) والسور المدنية (28 سورة) في الكثافة اللفظية، ومتوسط طول الآية، والبصمة الحرفية التفصيلية، وأشهر الفواصل الإيقاعية.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-dashboard', 'statistical-standards-methodology', 'room-verse-endings'],
    objectiveAndResearchQuestion:
      'ما الفروق الكمية والصوتية والفاصلية بين الوحي المكي والوحي المدني في القرآن الكريم: هل يختلف متوسط طول الآية بالكلمات، وهل تميل بعض الحروف أو الفواصل للرجحان في أحدهما؟',
    inputDataAndSources:
      'يقرأ من `macroStats.meccan` و`macroStats.medinan` الممرّرة عبر `getEffectiveSurahsAndStats` ومن `letterStats`.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'قسما الوحي (86 سورة مكية مقابل 28 سورة مدنية)، ومؤشرات الآيات والكلمات/الوحدات التحليلية والفواصل.',
    stepByStepMethodology: [
      '1. استقبال إحصاءات `meccan` و`medinan` التي تُجمع على مستوى مجموع كل قسم.',
      '2. حساب فارق النسب المئوية لكل فئة حرفية (`letterDifference = P_meccan(L) - P_medinan(L)`) وترتيب الحروف الأكثر ترجيحاً لكل قسم.',
      '3. مقارنة أبرز 8 أنماط فواصل آيات في المكي مقابل المدني (`topRhymes`).',
      '4. تحديث الحسابات فورياً عند تبديل `activeProfile` (ما عدا `topRhymes` التي تبقى مرتبطة بنظام الفواصل الصوتي للمصحف).',
    ],
    normalizationAndProcessingRules: [
      'تصنيف المكي/المدني ثابت لكل سورة وفق المتبع في طبعة مجمع الملك فهد ولا يُجزّئ الآيات المدنية في السور المكية أو العكس (الاستثناءات المأثورة).',
    ],
    mathematicalFormulas: {
      narrative: 'يعرض المختبر الفارق بالنقاط المئوية والنسب التجميعية:',
      formulas: [
        {
          label: 'فارق التردد الحرفي بين المكي والمدني',
          expression: 'Δp(L) = P_meccan(L) - P_medinan(L)',
          variables: [
            { symbol: 'P_meccan(L)', meaning: 'النسبة المئوية للفئة L من مجموع حروف السور المكية الـ 86' },
            { symbol: 'P_medinan(L)', meaning: 'النسبة المئوية للفئة L من مجموع حروف السور المدنية الـ 28' },
          ],
        },
        {
          label: 'نسبة الكثافة الطولية للآية (المدني / المكي)',
          expression: 'Ratio_len = avgAyahLengthWords(medinan) / avgAyahLengthWords(meccan)',
          variables: [
            { symbol: 'avgAyahLengthWords', meaning: 'متوسط الكلمات أو الوحدات التحليلية في الآية الواحدة' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'حساب `avgAyahLengthWords` داخل `macroStats` هو متوسط المتوسطات السورية في بعض المجاميع؛ لذا يجب الانتباه إلى الفرق بين المتوسط المرجح (مجموع الكلمات ÷ مجموع الآيات) ومتوسط السور الثابت في `macroStats.json`.',
    ],
    exclusionsAndImpact: 'لا استبعادات؛ تُشمل جميع السور الـ 114 (86 + 28).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'تبديل المصحف والمعيار الإحصائي',
          defaultValue: 'حفص الكوفي / المعيار الكانوني 28 حرفاً',
          options: 'جميع المعايير الثمانية + المخصصة + ورش المدني',
          effect: 'يعيد احتساب نسب الحروف وأعداد الكلمات/الوحدات في المكي والمدني.',
        },
      ],
    },
    recalculableExample: {
      title: 'مقارنة متوسط الآية والآيات في الكوفي (macroStats.json)',
      queryOrInput: 'قراءة `macroStats.json` للمكي والمدني',
      steps: [
        'المكي: 86 سورة، 4,613 آية، 47,440 كلمة، 197,188 حرفاً، `avgAyahLengthWords = 8.10`.',
        'المدني: 28 سورة، 1,623 آية، 29,990 كلمة، 128,566 حرفاً، `avgAyahLengthWords = 16.93`.',
        'حرف «ل» في المكي = 11.32% وفي المدني = 12.20% ← الفارق Δp(ل) = -0.88 نقطة مئوية نحو المدني.',
      ],
      outputSummary: 'الآية المدنية تقارب ضعفي الآية المكية طولا في المتوسط السوري مع تقارب عام في البصمة الأبجدية.',
    },
    verificationAndTests: {
      summary: 'التحقق من القيم الكلية في ملفات الماكرو وتكاملها مع المعايير.',
      automatedTests: [
        'التحقق الآلي من أن مجموع آيات وكلمات وحروف المكي والمدني يساوي الإجمالي الكلي في الكوفي والمدني (`c01BaselineReconciliation.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['الاعتماد على التصنيف المصدري لمصحف المدينة في نسبة السورة كلها إلى مكي أو مدني.'],
      testFiles: ['tests/c01BaselineReconciliation.test.ts', 'tests/c01StandardApplicationParity.test.ts'],
      verificationTypeNote: 'تحقق برمجي آلي من الأوزان الكلية.',
    },
    limitationsAndUnresolved: [
      'يتعامل المختبر مع السورة كوحدة نزول واحدة (86 مكية / 28 مدنية) ولا يفصل الآيات المدنية المستثناة داخل السور المكية أو العكس.',
      'مؤشر الفواصل (`topRhymes`) يعرض أنماط المستوى الثاني الثابتة ولا يتغير بتبديل `activeProfile`.',
    ],
    implementationDetails: {
      components: ['src/components/MeccanMedinanLab.tsx'],
      enginesAndUtils: ['src/utils/statisticalStandardsIntegration.ts'],
      dataFiles: ['src/data/macroStats.json', 'src/data/madani/macroStats_madani.json'],
    },
  },

  {
    id: 'room-surah-comparator',
    chapterCode: 'د',
    group: 'comparison',
    groupLabel: 'المقارنة والروايات والكلمات والترددات',
    title: 'مقارن السور متعدد الأبعاد — حتى 6 سور (SurahComparator)',
    roomName: 'مقارنة السور',
    tabId: 'comparator',
    summary:
      'أداة مقارنة مباشرة لما يصل إلى 6 سور في آنٍ واحد: تقارن البنية الكمية، والتشابه الكوزيني للحروف، وتباين نسب الفئات الحرفية (`LetterComparisonBarChart`)، وقوائم الألفاظ الأكثر تردداً مع مرشحات معجمية متقدمة.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-surah-detail-modal', 'statistical-standards-methodology', 'room-similarity'],
    objectiveAndResearchQuestion:
      'كيف تختلف سورتان إلى 6 سور مختارة في توزيع الحروف، وأطوال الآيات، ومعدل المفردات، والتشابه الهجائي البيني؟',
    inputDataAndSources:
      'يقرأ `effectiveSurahs` و`letterStats` الفعّالين، ويستخرج الألفاظ المباشرة لكل سورة من `corpus` عبر `analyzeSurahLexicon` من `lexicalFilters.ts`.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'السورة الكاملة، الفئة الحرفية المعيارية، واللفظ المفلتر حسب خيارات `LexicalFilterOptions`.',
    stepByStepMethodology: [
      '1. اختيار سورتين إلى 6 سور في لوحة المقارنة.',
      '2. رسم مقارنة طول السور والحروف والآيات والمفردات الفريدة مع احترام `activeProfile` في أعداد الحروف والوحدات التحليلية.',
      '3. حساب التشابه الكوزيني (`cos θ`) بين كل زوج من السور المختارة ومتوسط التوافق عند مقارنة 3 سور.',
      '4. تشغيل `analyzeSurahLexicon` لكل سورة لتطبيق مرشحات استبعاد حروف الجر والعطف، أو تجريد السوابق، أو توحيد الألف/التاء المربوطة، وعرض أعلى الكلمات في كل سورة.',
    ],
    normalizationAndProcessingRules: [
      'الأرقام الحرفية وعدد الوحدات في البطاقات تخضع لـ `activeProfile`، بينما يعتمد جدول الكلمات العلوية على `lexicalFilters.ts` وخياراته المحلية.',
    ],
    mathematicalFormulas: {
      narrative: 'المعادلات الرئيسية في المقارن هي التشابه الكوزيني ومعامل تباين الحرف ومتوسط التوافق الثلاثي:',
      formulas: [
        {
          label: 'التشابه الكوزيني لتوزيع نسب الفئات الحرفية',
          expression: 'S_cos(A, B) = [ (V_A · V_B) / (‖V_A‖ × ‖V_B‖) ] × 100%',
          variables: [
            { symbol: 'V_A, V_B', meaning: 'متجه النسب المئوية لفئات المعيار النشط في السورة A والسورة B' },
          ],
        },
        {
          label: 'معامل تباين الحرف الأقصى بين السور المختارة',
          expression: 'Δ(c) = max_{s ∈ Selected} P_s(c) - min_{s ∈ Selected} P_s(c)',
          variables: [
            { symbol: 'P_s(c)', meaning: 'النسبة المئوية للفئة الحرفية c في السورة s' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'عرض مقارن يصل إلى 6 أعمدة/سلاسل بيانات بالترتيب الذي يضيفه الباحث.',
    ],
    exclusionsAndImpact:
      'يمكن تفعيل مرشحات `LexicalFilterOptions` لاستبعاد أدوات الربط والضمائر والجر من قائمة أعلى الكلمات وإعادة حساب نسب المفردات المصفّاة (`filtered TTR`).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'السور المقارنة (2 إلى 6 سور)',
          defaultValue: 'الفاتحة (1) والبقرة (2)',
          options: 'اختيار حر لأي من السور 1–114',
          effect: 'يحدّث كافة الرسوم ومصفوفة التشابه الصغرى.',
        },
        {
          name: 'مرشحات المعجم (`LexicalFilterControlPanel`)',
          defaultValue: 'بدون استبعاد',
          options: 'استبعاد حروف الجر، العطف، الضمائر، تجريد ألـ/الواو، توحيد الألف والتاء',
          effect: 'يؤثر على قائمة الألفاظ الأعلى تردداً داخل المقارن.',
        },
      ],
    },
    recalculableExample: {
      title: 'مقارنة الفاتحة والناس في النسب الحرفية',
      queryOrInput: 'مقارنة السورة 1 والسورة 114',
      steps: [
        'تُستخرج متجهات النسب الـ 28 (أو عدد فئات المعيار النشط) لكل من الفاتحة والناس.',
        'يُحسب الضرب القياسي والقسمة على جداء المعيارين الإقليديين ← يُعرض التشابه الكوزيني بالنسبة المئوية.',
        'يُستخرج الحرف الأكثر تبايناً `Δ(c)` بطرح النسبة الدنيا من العليا.',
      ],
      outputSummary: 'كشف الفارق الإحصائي بين سورتين قصيرتين مع بيان الحروف المسببة للتباين.',
    },
    verificationAndTests: {
      summary: 'التحقق من تكامل التشابه وتحديث الأرقام التفاعلي.',
      automatedTests: ['فحص التوافق التجاوبي في القارئ والمقارن (`quranReaderAndComparatorResponsiveFixes.test.ts`).'],
      linguisticOrReferenceChecks: ['الاعتماد على التعريف الرياضي القياسي لجيب تمام الزاوية في المتجهات الحرفية.'],
      testFiles: [
        'tests/quranReaderAndComparatorResponsiveFixes.test.ts',
        'tests/wordAndUnitConsistency.test.ts',
      ],
      verificationTypeNote: 'اختبار برمجي لواجهة المقارنة واتساق المعايير.',
    },
    limitationsAndUnresolved: [
      'يسمح بمقارنة حد أقصى 6 سور في الواجهة للحفاظ على وضوح الرسوم البيانية.',
      'مصفوفة التشابه المعجمي للألفاظ العلوية هنا ليست دالة جاكارد الشاملة التي في مختبر التشابه، بل قوائم أعلى كلمات لكل سورة.',
    ],
    implementationDetails: {
      components: [
        'src/components/SurahComparator.tsx',
        'src/components/LetterComparisonBarChart.tsx',
        'src/components/LexicalFilterControlPanel.tsx',
      ],
      enginesAndUtils: [
        'src/utils/lexicalFilters.ts',
        'src/utils/similarityMetrics.ts',
        'src/utils/statisticalStandardsIntegration.ts',
      ],
      dataFiles: ['src/data/surahs.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-word-comparator',
    chapterCode: 'د',
    group: 'comparison',
    groupLabel: 'المقارنة والروايات والكلمات والترددات',
    title: 'مختبر مقارنة الكلمات والعبارات والمحاكيان (WordComparatorLab)',
    roomName: 'مقارنة الكلمات',
    tabId: 'word-comparator',
    summary:
      'بيئة مقارنة محايدة ومفتوحة لعدة كلمات أو عبارات قرآنية: تحلل التردد، والتوزيع بين المكي والمدني، والاقتران في الآية الواحدة، والسوابق واللواصق، ومحاكي الـ 114 سورة (`LexicalSurahSimulator`) ومحاكي الـ 60 حزباً (`LexicalHizbSimulator`).',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'unified-search-methodology',
      'statistical-standards-methodology',
      'room-word-frequencies',
    ],
    objectiveAndResearchQuestion:
      'مقارنة حضور وتوزع لفظين أو أكثر (أو عبارات، أو عائلات ألفاظ مفصولة بـ `/`) عبر القرآن الكريم: كم مرة ورد كل منهما في المكي والمدني؟ في كم آية اجتمعا معاً؟ وما شكل منحنيات ترددهما عبر الـ 114 سورة والأحزاب الستين؟',
    inputDataAndSources:
      'يعتمد على `corpus` الكامل لـ 114 سورة في المصحف النشط وعلى حدود الأحزاب الستين في `quranHizbBoundaries.ts` (مع استخدام `numberInHafs` في ورش)، ويدير التقرير دالة `computeUnifiedWordComparison`.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني)، مع ضبط مستقل لكل قراءة.',
    unitOfAnalysisAndCounting:
      'عنصر الاستعلام (`word` / `phrase` / عنصر داخل مجموعة مفصولة بـ `/`)، والشاهد المطبّع مقابل الشاهد الفيزيائي، والآية المشتركة أو المنفردة، والسورة أو الحزب (1–60).',
    stepByStepMethodology: [
      '1. يستقبل المختبر قائمة حقول إدخال (افتراضياً: «دنيا»، «آخرة»؛ قابل للإضافة والحذف والاستيراد من `POPULAR_WORD_COMPARISON_PRESETS`).',
      '2. يفكك كل حقل بـ `parseSearchQuery`: فإذا احتوى الحقل `/` صار مجموعة موحدة متكافئة تُحسب معاً دون عدّ مزدوج لنفس الموضع الفيزيائي، وإذا احتوى مسافة عومل عبارة متسلسلة.',
      '3. تشغيل `computeUnifiedWordComparison` عبر المحرك الموحد (`orthographic` أو `mushaf_rasm`) وإرجاع الشواهد وتفصيل الأشكال الصرفية/السوابق وملخص المكي والمدني.',
      '4. تشغيل `LexicalSurahSimulator`: حساب ملف التردد على الـ 114 سورة (عرض متتابع 1–114 أو نصفين 1–57 مقابل 58–114) مع مقارنة زوجية للآيات.',
      '5. تشغيل `LexicalHizbSimulator`: تجميع التكرار عبر الـ 60 حزباً بمقياس رأسي موحد (`unifiedYMax`) وكشف عدد الأحزاب التي يتفوق فيها كل لفظ.',
    ],
    normalizationAndProcessingRules: [
      'يدعم كافة قواعد `OrthographicRulesConfig` و`MushafRasmRulesConfig` بما في ذلك نطاق الكلمة (`partial` vs `whole_word`) والتشكيل الجزئي والألف الخنجرية.',
      'يرصد المختبر ما إذا كان المعيار الإحصائي العام في وضع تقطيع تحليلي (`waw_conjunction` أو `morphological_clitics`) ويعرض شارة إيضاحية لتحديد وحدات العدّ.',
    ],
    mathematicalFormulas: {
      narrative: 'إضافة إلى العدّ التكراري الفيزيائي غير المكرر، يحسب المختبر نسبة المكي إلى المدني، وتفوق السور/الأحزاب، وكثافة التواجد المشترك:',
      formulas: [
        {
          label: 'الفارق والتفوق الحزبي بين لفظين A وB',
          expression: 'Diff(A, B) = |Count(A) - Count(B)| ، مع إحصاء الأحزاب where count_hizb(A) > count_hizb(B)',
          variables: [
            { symbol: 'Count(A)', meaning: 'العدد الفيزيائي الفريد لشواهد العنصر A بعد استبعاد المواضع/الصيغ المحذوفة' },
            { symbol: 'count_hizb(A)', meaning: 'تردد اللفظ A داخل حدود الحزب h ∈ {1..60}' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'خمسة تبويبات فرعية: نظرة عامة (`overview`)، تبعثر وتوزيع التواتر (`dispersion`)، تحليل السوابق والأشكال (`affixes`)، شواهد الآيات (`verses`)، ومحاكي السور والأحزاب (`hizb-simulator`).',
    ],
    exclusionsAndImpact:
      'يوفر استبعاداً انتقائياً بالصيغة (`excludedVariants`) وبالموضع الفردي (`excludedInstances`) مع بقاء زر الاستعادة متاحاً، ويُعيد احتساب تقارير المحاكاة ومصفوفات الترددات لحظياً.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'نمط البحث (إملائي / رسم المصحف) ونطاقه',
          defaultValue: 'إملائي · البحث بحسب الإعدادات الافتراضية للمحرك',
          options: 'كافة قواعد المحرك الموحد + أنماط جاهزة',
          effect: 'يحدّد هل تُدرج الصيغ الملتصقة باللواصق أم الكلمات المجردة فقط.',
        },
        {
          name: 'عرض المحاكاة',
          defaultValue: '114 سورة / 60 حزباً بمقياس موحد',
          options: 'متتابع 1–114 | مقارنة نصفين | الأحزاب الـ 60',
          effect: 'يغيّر المحور الجغرافي لمقارنة الكلمات.',
        },
      ],
    },
    recalculableExample: {
      title: 'مقارنة «دنيا» و«آخرة» مع ملاحظة السوابق (بالوضع الإملائي)',
      queryOrInput: 'حقل 1: دنيا | حقل 2: آخرة',
      steps: [
        'في الوضع الجزئي (`partial`): يلتقط «الدنيا»، «دنيا»، «والدنيا»، بينما في «الآخرة» يلتقط «الآخرة»، «وبالآخرة»، «آخرة».',
        'إذا انتقل الباحث إلى الكلمة الكاملة (`whole_word`) واستبعد أو أدرج اللواصق، تختلف الأعداد؛ ولذا يوفر تبويب `affixes` كشفاً كاملاً لكل صيغة سطحية وعدّها ليتمكن الباحث من إقصاء أي صيغة غير مرادَة (مثل ضم أو استبعاد مشتقات مختلفة).',
        'عند إضافة `/` مثل `آخرة / الآخرة` في حقل واحد مع `whole_word`، تُجمع الصيغتان دون عدّ مزدوج.',
      ],
      outputSummary: 'شفافية كاملة تمنع المبالغات الإحصائية وتجعل كل رقم قابلاً للفحص والتنقيح يدوياً.',
    },
    verificationAndTests: {
      summary: 'حزمة اختبارات متخصصة للمتعدد والمحاكاة والاستبعاد.',
      automatedTests: [
        'اختبار تعدد الاستعلامات والعبارات و`/` والعدّ غير المكرر (`wordComparatorMultiQueryAndPhrases.test.ts`).',
        'اختبار الاستبعاد الموضعي وإدارة الجلسات في المقارن (`comparatorDirectModalAndSessionExclusions.test.ts`).',
        'اختبارات محاكي السور الـ 114 ومحاكى الأحزاب الـ 60 في الكوفي وورش.',
      ],
      linguisticOrReferenceChecks: ['مراجعة مطابقة حدود الأحزاب الستين في حفص وورش عبر `quranHizbBoundaries.ts`.'],
      testFiles: [
        'tests/wordComparatorMultiQueryAndPhrases.test.ts',
        'tests/comparatorDirectModalAndSessionExclusions.test.ts',
        'tests/lexicalSurahSimulator.test.ts',
        'tests/lexicalHizbSimulator114Surahs.test.ts',
        'tests/warshHizbDistribution.test.ts',
      ],
      verificationTypeNote: 'تغطية آلية شاملة لمحرك المقارنة والمحاكيين.',
    },
    limitationsAndUnresolved: [
      'المختبر لا يقوم بتحليل جذري أو صرفي آلي يميز بين المعاني المختلفة للجذر الواحد (مثل «آخرة» صفةً مقابل الدار الآخرة)؛ بل يُعرض ذلك عبر تفكيك الصيغ ليتولى الباحث التصفية والإقصاء يدوياً.',
    ],
    implementationDetails: {
      components: [
        'src/components/WordComparatorLab.tsx',
        'src/components/LexicalSurahSimulator.tsx',
        'src/components/LexicalHizbSimulator.tsx',
      ],
      enginesAndUtils: [
        'src/search/wordComparisonUnified.ts',
        'src/search/searchEngine.ts',
        'src/utils/surahFrequencyCalculator.ts',
        'src/utils/hizbFrequencyCalculator.ts',
      ],
      dataFiles: ['src/data/quranHizbBoundaries.ts', 'src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },

  {
    id: 'room-word-frequencies',
    chapterCode: 'د',
    group: 'comparison',
    groupLabel: 'المقارنة والروايات والكلمات والترددات',
    title: 'مختبر الترددات القرآنية والعلاقات الترددية (WordFrequenciesLab)',
    roomName: 'مختبر الترددات القرآنية',
    tabId: 'word-frequencies',
    summary:
      'مختبر مستقل كلياً عن المعيار الإحصائي العام: يقيس التردد التام للكلمات على مستويين صارمين: المستوى الرسومي المقفل (`graphic:v1`) والمستوى الإملائي المحافظ القابل للضبط (`ortho:v1`) مع كشف التصادمات، وعلاقات التساوي/التناسب الدقيقة، وتجميع العائلات.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['statistical-standards-methodology', 'room-word-comparator', 'cross-tool-matrices'],
    objectiveAndResearchQuestion:
      'رصد خريطة الترددات الكمية لجميع ألفاظ القرآن بدقة حتمية، والإجابة عن: ما الكلمات التي تتطابق في ترددها تماماً (`equal`) أو تشكّل مضاعفاً أو نسبة بسيطة (`multiple`/`ratio`) مع كلمة محددة، وما أثر تطبيع الألفات/التاء/الهمزات في نشوء مجموعات التصادم (`CollisionGroup`)؟',
    inputDataAndSources:
      'يبني مستودعات مستقلة via `corpusLoader.ts` من متون `quranCorpus.json` و`quranCorpus_madani.json` دون تمريرها على `StatisticalStandardsContext`.',
    supportedReadings: 'حفص عن عاصم وورش عن نافع، ولكل رواية سجل سياسة مستقل عن الأخرى (`policyByRiwayah`) ومستودعان منفصلان.',
    unitOfAnalysisAndCounting:
      '«الكلمة القرآنية المنقاة» في تقطيع المسافات البيضاء بعد إزالة رموز الآيات والوقف والتشكيل بحسب المستوى: إما المفتاح الرسومي المغلق (`graphic:v1`) أو المفتاح الإملائي المولَّد بسياسة التطبيع المحافظة (`ortho:v1`).',
    stepByStepMethodology: [
      '1. تمرير المتن عبر `repositoryBuilder.ts` لإنتاج مستودعين منفصلين: `graphic` (بقفل محافظ لا يقبل التغيير في الحروف الأساسية) و`orthographic` (خاضع لسياسة `OrthographicPolicyConfig`).',
      '2. تسجيل كل موضع ظهور (`WordOccurrence`: سورة، آية، ترتيب كلمة، صيغة خام) وتجميعه تحت المفتاح الترددي `WordFrequencyRecord`.',
      '3. رصد «مجموعات التصادم» (`collisionGroups`): أي مفتاح إملائي اندمجت تحته عدة صور رسومية مختلفة (مع رصد `hasGraphicDivergence`) لإبراز ما طُمس من الفروق الرسمية نتيجة التطبيع.',
      '4. تشغيل محرك العلاقات الترددية (`relationMatcher.ts`): البحث في المستودع النشط عن الكلمات ذات العلاقة الرقمية الدقيقة بالكلمة المختارة (`equal`: التساوي التام `k_a = k_b`، `sum_equals`: علاقة الجمع، `multiple`/`ratio`: مضاعفات أو نسب كسرية مبسطة بـ GCD ضمن عتبة محددة).',
      '5. إتاحة عارض التحليلات والتجميع التقريبي لعائلات الألفاظ (`wordFamilyGrouping.ts` / `labAnalytics.ts`) بصورة مستقلة مع تصدير وتوثيق السياسة النشطة.',
    ],
    normalizationAndProcessingRules: [
      'سياسة المستوى الرسومي (`graphic:v1` في `unicodePolicy.ts`): تحافظ على التمييز بين صور الهمزة والألف المقصورة والتاء المربوطة، ولا تسقط سوى حركات الضبط ورموز الوقف والتطويل.',
      'سياسة المستوى الإملائي المحافظ الافتراضية (`DEFAULT_CONSERVATIVE_POLICY`): تضبط الألفات (أ/إ/آ/ٱ ← ا)، الألف المقصورة والياء (ى ← ي اختيارياً)، والتاء المربوطة، مع قفل `DISABLED_LEXICAL_LEMMA_PROVIDER` لضمان بقاء العدّ لفظياً غير متأثر بـ L5.',
      'لا يتأثر هذا المختبر مطلقاً بـ `activeProfile` أو بتقطيع اللواصق (`morphological_clitics`).',
    ],
    mathematicalFormulas: {
      narrative: 'يحسب التوزيع الترددي والمقارنات الكسرية الدقيقة بدون تقريب مضلل:',
      formulas: [
        {
          label: 'نسبة التردد المبسطة بالـ GCD بين لفظين A وB',
          expression: 'Ratio(A, B) = (c_A / g) : (c_B / g)  حيث g = gcd(c_A, c_B)',
          variables: [
            { symbol: 'c_A, c_B', meaning: 'تردد المفتاح A وتردد المفتاح B في المستودع النشط' },
            { symbol: 'gcd', meaning: 'القاسم المشترك الأكبر لتبسيط النسبة العددية الدقيقة' },
          ],
        },
        {
          label: 'تحويل التوزيع الترددي (`computeFrequencyDistribution`)',
          expression: 'Hapax% = (|{r : r.count = 1}| / V_repo) × 100%',
          variables: [
            { symbol: 'V_repo', meaning: 'عدد المفاتيح الترددية الفريدة في المستوى النشط' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'أربعة تبويبات فرعية: نظرة عامة (`overview`)، مستكشف الكلمات (`explorer`)، العلاقات الترددية (`relations`)، وإعدادات التطبيع ومجموعات التصادم (`normalization`).',
    ],
    exclusionsAndImpact:
      'يستبعد التطويل ورموز الوقف والتشكيل المنفرد; ولا يوجد نظام إقصاء عشوائي للمواضع داخل المستودع حتى لا تتأثر مصداقية العلاقات الترددية (`equal` / `ratio`).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'مستوى التردد (`FrequencyLevel`)',
          defaultValue: 'الرسومي المغلق (`graphic`)',
          options: 'الرسومي (`graphic`) | الإملائي (`orthographic`)',
          effect: 'يفصل بين العدّ بناءً على رسم المصحف المجرد وبين العدّ بعد تطبيق سياسة التطبيع الإملائية.',
        },
        {
          name: 'خيارات التطبيع الإملائي المستقلة',
          defaultValue: 'السياسة المحافظة الافتراضية',
          options: 'أزرار مستقلة لتوحيد الألف، الألف المقصورة، التاء المربوطة، كراسي الهمز + استعادة السياسة السابقة بضغطة واحدة',
          effect: 'يُعيد بناء مستودع `orthographicRepo` ويُظهر ما اندمج في `collisionGroups`.',
        },
      ],
    },
    recalculableExample: {
      title: 'كشف تصادم «على» و«عليّ» أو صور الألف عند الانتقال من graphic إلى orthographic',
      queryOrInput: 'الانتقال بين graphic وorthographic على مفتاح مطبّع',
      steps: [
        'في `graphic`: تحتفظ كل صورة حرفية مميزة (مثلاً وجود ألف مقصورة أم ياء، أو همزة وصل أم قطع في موضعها) بمفتاح مستقل.',
        'عند تفعيل توحيد الألف المقصورة بالياء أو الألفات في `orthographic`: تجتمع الصور المختلفة تحت مفتاح واحد وتُسجَّل الصيغ المدمجة داخل `collisionGroups` لكي لا يظن الباحث أنها متطابقة رسماً.',
        'في تبويب «العلاقات الترددية» يمكن اختيار أي كلمة وعرض كل الكلمات التي ترد في المصحف بنفس العدد بالضبط (`equal`).',
      ],
      outputSummary: 'حماية البحث العددي من أوهام «الإحصاء التوافقي» عبر توثيق التصادمات وعزل الروايتين.',
    },
    verificationAndTests: {
      summary: 'اختبارات شاملة لعدم التداخل ولبناء المستودعات والعلاقات والواجهة.',
      automatedTests: [
        'التحقق الآلي من المستودعين، ومجموعات التصادم، وحساب النسب بالـ GCD، وعلاقات التساوي والمقارنة بين الروايات.',
      ],
      linguisticOrReferenceChecks: ['الالتزام بتعطيل التحويل المعجمي (`DISABLED_LEXICAL_LEMMA_PROVIDER`) لإبقاء البحث على مستوى اللفظ المتفق عليه.'],
      testFiles: [
        'tests/wordFrequencies.test.ts',
        'tests/wordFrequenciesUI.test.ts',
        'tests/frequencyComparison.test.ts',
        'tests/relationsComprehensiveIntegration.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي صارم من الحتمية والعلاقات العددية.',
    },
    limitationsAndUnresolved: [
      'بما أنه معزول عمداً عن `activeProfile` وعن تقطيع اللواصق، تبقى الوحدات فيه كلماتِ مسافات فقط؛ ولا يشمل كلماتٍ مقترنة بواو العطف مثل «والدنيا» مع «الدنيا» إلا عبر عارض العائلات التقريبي (`wordFamilyGrouping.ts`).',
    ],
    implementationDetails: {
      components: [
        'src/labs/wordFrequencies/WordFrequenciesLab.tsx',
        'src/labs/wordFrequencies/components/NormalizationOptionsControl.tsx',
      ],
      enginesAndUtils: [
        'src/labs/wordFrequencies/corpusLoader.ts',
        'src/labs/wordFrequencies/unicodePolicy.ts',
        'src/labs/wordFrequencies/orthographicPolicy.ts',
        'src/labs/wordFrequencies/repositoryBuilder.ts',
        'src/labs/wordFrequencies/relationMatcher.ts',
        'src/labs/wordFrequencies/frequencyComparison.ts',
        'src/labs/wordFrequencies/wordFamilyGrouping.ts',
        'src/labs/wordFrequencies/labAnalytics.ts',
        'src/labs/wordFrequencies/labQueries.ts',
      ],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },
];
