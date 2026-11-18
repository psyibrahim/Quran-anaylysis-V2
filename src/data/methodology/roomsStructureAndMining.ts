import { ToolMethodologySpec } from './types';

export const STRUCTURE_AND_MINING_SPECS: readonly ToolMethodologySpec[] = [
  {
    id: 'room-openings-families',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'مختبر الفواتح الـ 29 وعوائل السور والحواميم السبع (OpeningsAndFamiliesLab & HawameemLab)',
    roomName: 'عوائل السور وفواتح الحروف',
    tabId: 'openings-families',
    summary:
      'غرفة ثلاثية الألسنة لدراسة الأنماط البنيوية الكبرى: (1) السور المبدوءة بالحروف المقطعة الـ 29 وخريطتها الآياتية (`MuqattaatVerseHeatmap`)، (2) مختبر الحواميم السبع (السور 40–46 عبر `HawameemLab`) بأربع أدوات فرعية، و(3) العوائل السبع للسور (السبع الطوال، المسبحات، الحواميم، الطواسين، آل حم، آل الر، آل الم، والزهراوان).',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-letters-lab', 'statistical-standards-methodology', 'room-similarity'],
    objectiveAndResearchQuestion:
      'هل يغلب حضور الحروف المقطعة التي تفتتح بها السور (مثل حـم في السور 40–46 أو ق في سورة ق أو الم في البقرة وآل عمران) مقارنةً بمتوسط حضورها في عموم القرآن؟ وكيف تتشابه سور العائلة الواحدة كمياً؟',
    inputDataAndSources:
      'يقرأ `effectiveSurahs` و`effectiveLetterStats` و`corpus`؛ ويعتمد على قوائم `MUQATTAAT_SURAHS` (29 سورة، 14 صورة فاتحة، 14 حرفاً غير مكرر) و`SURAH_FAMILIES` في `surahFamilies.ts` وعلى حسابات `computeHawameemReport` في `hawameemData.ts`.',
    supportedReadings:
      'كلا المصحفين (حفص الكوفي وورش المدني)، مع تغير عدد الآيات المعدودة للفاصل الافتتاحي في بعض الفواتح (مثل عدّ `الم` آية مستقلة في الكوفي ودمجها في المدني).',
    unitOfAnalysisAndCounting:
      'السورة المفتتحة (29 سورة)، الحرف المقطّع المفرد غير المكرر في الفاتحة، والعائلة القرآنية؛ داخل `MuqattaatVerseHeatmap` تُعد الكثافة آيةً بآية.',
    stepByStepMethodology: [
      '1. الفواتح الـ 29 (`muqattaat`): حساب نسبة الحروف المقطعة داخل السورة المختارة مقارنةً بالمتوسط القرآني العام لكل حرف واستخراج «معامل التركز النسبي» (`relativeRatio = percentageInSurah / quranAvg`).',
      '2. رسم `MuqattaatVerseHeatmap`: تلوين آيات السورة المقطّعة حسب تركيز حروف فاتحتها داخل كل آية.',
      '3. مختبر الحواميم السبع (`HawameemLab`): يعزل السور السبع (غافر 40 حتى الأحقاف 46) ويعرض 4 مناظر: الخريطة الحرارية لـ 28 حرفاً + حم (`HawameemHeatmap`)، الرسوم البيانية المقارنة (`HawameemCharts`)، مصفوفة التشابه الكوزيني 7×7 (`HawameemMatrix`)، وتحليل فواتح التنزيل («حم تنزيل الكتاب...» في `HawameemOpenings`), مع تصدير CSV شامل.',
      '4. عوائل السور (`families`): تجميع إحصاءات السور المشتركة في التسمية أو الفاتحة (`tawil`, `musabbihat`, `hawameem`, `tawasin`, `alif_laam_meem`, `alif_laam_raa`, `zahrawan`).',
    ],
    normalizationAndProcessingRules: [
      'قراءة الحروف تحترم `activeProfile` في نسب السورة والمتوسط العام، كما يحترم عدّ كلمات العوائل والحواميم علامة `isAnalyticalSplitActive(activeProfile)` في استبدال `totalWords` بـ `totalAnalyticalUnits`.',
    ],
    mathematicalFormulas: {
      narrative: 'المقياس المحوري لفحص فرضية تركز حروف الفواتح في سورها:',
      formulas: [
        {
          label: 'نسبة التركز النسبي لحرف الفاتحة في السورة',
          expression: 'R_conc(L, s) = P_s(L) / P_quran(L)',
          variables: [
            { symbol: 'P_s(L)', meaning: 'النسبة المئوية للحرف L في السورة المفتتحة s (%)' },
            { symbol: 'P_quran(L)', meaning: 'النسبة المئوية للحرف L من إجمالي حروف المصحف النشط (%)' },
          ],
          notes: 'إذا كان R_conc ≥ 1.0 فإن حضور الحرف في السورة يفوق أو يساوي معدله القرآني العام.',
        },
        {
          label: 'مجموع حاء وميم في الحواميم السبع',
          expression: 'P_ha_meem(s) = ((count_s(ح) + count_s(م)) / totalChars(s)) × 100%',
          variables: [
            { symbol: 'count_s(ح), count_s(م)', meaning: 'تكرارا الحاء والميم في السورة s ∈ {40..46}' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      '29 سورة ذات فواتح مقطعة (بـ 14 تركيبة مثل الم، حم، الر، كهيعص، حم عسق) و7 عوائل تقليدية/وضوعية مجمعة في `surahFamilies.ts`.',
    ],
    exclusionsAndImpact: 'تحسب الإحصاءات جميع آيات السورة متضمنة الآية الافتتاحية المقطعة كما هي مرسومة في النص (ولا تخصم الفاتحة نفسها من المتن).',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'الألسنة الرئيسية والفرعية',
          defaultValue: 'فواتح الحروف الـ 29 (سورة البقرة افتراضياً)',
          options: 'الفواتح الـ 29 | الحواميم السبع (4 نوافذ فرعية) | عوائل السور السبع',
          effect: 'ينتقل بين النطاقات ومناظر الحواميم.',
        },
      ],
    },
    recalculableExample: {
      title: 'نسبة التركز النسبي لحرفي «ح» و«م» في سورة ق وسورة غافر',
      queryOrInput: 'مراقبة حرفي ح + م في سورة غافر (40) وق (50)',
      steps: [
        'من `surahs` تُستخرج النسبة المئوية لحرف القاف في سورة ق (50) وتُقسم على نسبة القاف العامة في القرآن (~2.01% في الكانوني الكوفي) فتظهر الزيادة النسبية فوق المعدل.',
        'في `HawameemLab`: يُجمع `(count(ح) + count(م))` لكل من السور 40–46 ويُقارن بمؤشرها على مصفوفة التشابه 7×7.',
      ],
      outputSummary: 'اختبار كمي مباشر لفرضية التركز الحرفي في السور المفتتحة بالحروف المقطعة.',
    },
    verificationAndTests: {
      summary: 'اختبار صحة التصفية، وفحص فواتح الحروف، والتنقل في المختبر.',
      automatedTests: [
        'اختبار عدّ وبنية الفواتح الـ 29 وفواتح الآيات (`tests/verseOpenings.test.ts`).',
        'اختبار التنقل العام للمختبرات (`tests/labsNavigationVerification.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['مطابقة أسماء وحروف السور المقطعة الـ 29 والعوائل مع الفهارس القرآنية المعتمدة.'],
      testFiles: ['tests/verseOpenings.test.ts', 'tests/labsNavigationVerification.test.ts'],
      verificationTypeNote: 'اختبارات تحقق آلية من الحصر والروابط.',
    },
    limitationsAndUnresolved: [
      'ارتفاع `R_conc` لا يعني بالضرورة دلالة إحصائية معزولة عن طول السورة؛ فالسور القصيرة تتقلب نسب حروفها بتباين طبيعي أكبر (مما يوجب قراءتها مع حجم العينة).',
    ],
    implementationDetails: {
      components: [
        'src/components/OpeningsAndFamiliesLab.tsx',
        'src/components/MuqattaatVerseHeatmap.tsx',
        'src/components/HawameemLab.tsx',
        'src/components/HawameemHeatmap.tsx',
        'src/components/HawameemCharts.tsx',
        'src/components/HawameemMatrix.tsx',
        'src/components/HawameemOpenings.tsx',
      ],
      enginesAndUtils: ['src/utils/surahFamilies.ts', 'src/utils/hawameemData.ts'],
      dataFiles: ['src/data/surahs.json', 'src/data/letterStats.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-lexical-richness',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'مختبر زيف والتنوع المعجمي وإنتروبيا شانون (LexicalRichnessLab)',
    roomName: 'مختبر زيف، والتنوع المعجمي',
    tabId: 'lexical-richness',
    summary:
      'تحليل معجمي كمي على مستوى السورة والمصحف عبر Web Worker: يحسب انحدار زيف اللوغاريتمي (`OLS`), ومؤشر غيرو (`Guiraud`), و`TTR`, وإنتروبيا شانون (`Shannon Entropy`)، ونسبة الفرائد (`Hapax Legomena`), مع تحكم بمستوى التوحيد (L5/L3)، واستبعاد الكلمات الوظيفية، واستراتيجيات التقطيع.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'statistical-standards-methodology',
      'room-sahaba-clusters',
      'cross-tool-matrices',
    ],
    objectiveAndResearchQuestion:
      'كيف تتوزع المفردات في كل سورة من الأعلى تكراراً إلى الأندر (قانون زيف)، وما مدى غنى القاموس المعجمي للسورة بعد تحييد أثر الطول بمؤشر غيرو والإنتروبيا، وكيف تتأثر هذه المؤشرات بتوحيد L5 أو باستبعاد الأدوات؟',
    inputDataAndSources:
      'يمرّر نصوص الآيات الكاملة من `corpus` في الخلفية إلى `lexicalWorker.ts` الذي ينفذ دوال `lexicalMetrics.ts`، متلقياً نسخةً قابلة للتسلسل من `activeProfile.wordRules`.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting:
      '«التوكن المعجمي» الناتج عن تقطيع الكلمات (`wordRules.tokenizationStrategy` مع إسقاط الوحدات المعلّمة `isDetachedPrefix: true` عند `morphological_clitics`) ثم التطبيع الصريح (L5 `toCanonicalLexicalLemma` افتراضياً أو L3 السطحي).',
    stepByStepMethodology: [
      '1. تقطيع كل آية في السورة وفق `wordRules.tokenizationStrategy` وتنظيفها (`cleanQuranicWord`) أو تطبيق الحركات/الهمزة بحسب مفاتيح `wordRules`.',
      '2. إذا كانت `unifyLemmas = true` (و`lemmatizationEnabled !== false`): تحويل الأشكال المعلّمة إلى الصيغة المعجمية المحدودة L5 (`toCanonicalLexicalLemma`؛ مثل دمج تالله/بالله/لله ← الله).',
      '3. إذا كانت `excludeStopwords = true`: إسقاط الأدوات وحروف الجر والعطف والضمائر المدرجة في `ALL_STOPWORDS_SET` وحساب عددها.',
      '4. تجميع التكرارات، وترتيب الكلمات تنازلياً، وبناء «رتب التكرار المتساوي» (`tied average rank = (startPos + endPos) / 2`) لتفادي انحياز الرتب العشوائية في التعادلات عند رسم زيف.',
      '5. حساب الانحدار الخطي العادي (`OLS`) بين `x = log10(rank)` و`y = log10(count)` لاستخراج الميل `β` (ومعامل القوة `s = -β`) ومعامل التحديد `R²` مع فحص الأهلية (`nPoints ≥ 3` و`denomX > 1e-9 && denomY > 1e-9`).',
      '6. حساب TTR، مؤشر غيرو (`V / √N`)، الإنتروبيا `H` والإنتروبيا المطبّعة `H / log₂(V)`، ونسبة الفرائد `Hapax%`.',
    ],
    normalizationAndProcessingRules: [
      'L5 مقابل L3 موثق في `lexicalNormalizationMeta.ts`: ينتقل إجمالي الكلمات الفريدة في المصحف الكوفي من 14,878 (L3) إلى 14,845 (L5)، وفي المدني من 15,135 (L3) إلى 15,101 (L5).',
      'عند اختيار `morphological_clitics`: لا تُحسب السوابق المفصولة (`isDetachedPrefix`) كأنواع أو توكنات معجمية مستقلة تلافياً لتضخم الجسيمات النحوية في TTR.',
    ],
    mathematicalFormulas: {
      narrative: 'المعادلات الدقيقة المنفذة في `lexicalMetrics.ts`:',
      formulas: [
        {
          label: 'انحدار قانون زيف بالـ OLS (مع متوسط رتب التعادل)',
          expression: 'log₁₀(f_r) = α + β · log₁₀(r̄)  |  s = -β  |  R² = S_xy² / (S_xx · S_yy)',
          variables: [
            { symbol: 'r̄', meaning: 'متوسط الرتب المتعادلة (rankPositionStart + rankPositionEnd) / 2' },
            { symbol: 'f_r', meaning: 'التكرار الفعلي في تلك الرتبة' },
            { symbol: 'R²', meaning: 'جودة التوفيق: قوي ≥ 0.85، متوسط ≥ 0.65، ضعيف < 0.65 (أو غير مقدر إذا < 3 مستويات تردد)' },
          ],
        },
        {
          label: 'مؤشر غيرو والإنتروبيا المطبّعة ونسبة الفرائد',
          expression: 'Guiraud = V / √N  |  H = -∑ (c_i/N)·log₂(c_i/N)  |  H_norm = H / log₂(V)',
          variables: [
            { symbol: 'V', meaning: 'عدد المفردات الفريدة (Types)' },
            { symbol: 'N', meaning: 'إجمالي التوكنات المحتسبة (Tokens)' },
            { symbol: 'Hapax%', meaning: 'في lexicalMetrics: (عدد الكلمات التي وردت مرة واحدة V₁ ÷ V) × 100% أو حسب العرض الصريح' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'تصنيف جودة تطابق زيف إلى: `strong`, `moderate`, `weak`, و`inestimable` (في القصار جداً مثل الكوثر أو الإخلاص حيث تقل مستويات التردد عن 3).',
      'تجميع الترددات المتساوية في `zipfTiers` لعرض بياني سريع عبر المكتبة.',
    ],
    exclusionsAndImpact:
      'خيار `excludeStopwords` يزيل الأدوات من حسبة `N` و`V` و`R²` مع عرض `stopwordsExcludedCount` لمراقبة نسبة المفردات الوظيفية في السورة.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'التوحيد المعجمي (`unifyLemmas`)',
          defaultValue: 'مفعّل (`L5` — unless `lemmatizationEnabled = false`)',
          options: 'توحيد L5 | سطح الكلمات L3',
          effect: 'يدمج صيغ لفظ الجلالة وبعض الأدوات ذات السوابق.',
        },
        {
          name: 'استبعاد الأدوات الوظيفية (`excludeStopwords`)',
          defaultValue: 'معطّل (`false` — شامل للجميع)',
          options: 'شامل الكل | استبعاد حروف الجر والعطف والضمائر',
          effect: 'يعيد بناء منحنى زيف وغنى المفردات على الأسماء والأفعال المحتوائية غالباً.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب مؤشر غيرو لـ L3 في البقرة وملاحظة شرط الأهلية في الكوثر',
      queryOrInput: 'تحليل البقرة (2) مقابل الكوثر (108)',
      steps: [
        'سورة الكوثر: عدد الكلمات 10 فقط، ومستويات التكرار فيها (نفس التكرار 1 لجميع الكلمات) لا تتعدى 1–2 مستوى (< 3 مستويات) ← يحكم المحرك مباشرة أن `zipfR2 = null` و`zipfFitQuality = "inestimable"` بدلاً من إصدار رقم زائف.',
        'سورة البقرة: بعد تطبيق `L5` وتقليص صيغ الجلالة، يمتلك المتن عشرات المستويات الترددية، فينتج انحدار OLS صالح ومؤشر Guiraud دقيق.',
      ],
      outputSummary: 'حماية إحصائية تمنع حساب انحدار زيف على السور التي تقل نقاط ترددها عن 3 مستويات.',
    },
    verificationAndTests: {
      summary: 'اختبارات رياضية شاملة لـ زيف (المرحلة 1 و2)، غيرو، وتصادمات L5.',
      automatedTests: [
        'اختبارات معادلات التنوع المعجمي، وتدقيق التعديلات الدالة، وحساب غيرو في الكوفي والمدني (`verify_vocabulary_mathematics.ts` و`audit_vocab_counts_and_guiraud.ts`).',
        'اختبار قانون زيف والتدرج المتعادل (`verify_zipf_phase1.ts` و`verify_zipf_phase2.ts`).',
        'اختبار عدم حدوث تصادمات خاطئة في L5 وعكسها المتماثل (`l5CanonicalLemmaCollisionsAndIdempotency.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['مراجعة استبعاد الضمائر والأدوات وإبقاء الأسماء الصريحة غير ملغاة.'],
      testFiles: [
        'tests/l5CanonicalLemmaCollisionsAndIdempotency.test.ts',
        'tests/wordAndUnitConsistency.test.ts',
      ],
      verificationTypeNote: 'تحقق برمجي آلي ومجموعات فحص رياضية (`scripts/verify_zipf_*.ts`).',
    },
    limitationsAndUnresolved: [
      'انحدار زيف يأخذ مستويات التكرار الفريدة/المتعادلة (`zipfTiers`) أو النقاط بحسب التنفيذ؛ يجب مقارنة قيمتي L3 وL5 لأن دمج صيغة «الله» يغير قمة المنحنى.',
      'قائمة `ALL_STOPWORDS_SET` مغلقة ومحددة يدوياً؛ كما أن `HD-D` و`MTLD` غير مدمجين هنا بل في مختبر عناقيد الصحابة (`SahabaClusterWordsAnalysis.tsx`).',
    ],
    implementationDetails: {
      components: ['src/components/LexicalRichnessLab.tsx', 'src/components/LexicalNormalizationExplainer.tsx'],
      enginesAndUtils: [
        'src/utils/lexicalMetrics.ts',
        'src/utils/lexicalNormalizationMeta.ts',
        'src/workers/lexicalWorker.ts',
      ],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },

  {
    id: 'room-golden-ratio',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'محلل القطع الذهبي والمبعثر الارتباطي للسور الـ 114 (GoldenRatio & ScatterPlot)',
    roomName: 'القطع الذهبي والمبعثر البياني',
    subToolOf: 'فهرس السور وتفاصيل السورة',
    summary:
      'استكشاف هندسي-إحصائي يجمع بين موضع النسبة الذهبية (φ⁻¹ ≈ 0.6180339887) في كل سورة ومخطط الانتشار التفاعلي لـ 17 متغيراً سورياً عبر الـ 114 سورة مع معاملَي بيرسون وسبيرمان وخط الانحدار وترتيب النزول.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['room-surah-detail-modal', 'room-surah-explorer'],
    objectiveAndResearchQuestion:
      'هل تقترب أي ظواهر كمية في أطوال الآيات أو نسب الفواصل أو الترتيب المصحفي من النسبة الذهبية، وما الارتباطات الخطية (`Pearson r`) والرتبية (`Spearman ρ`) عبر السور الـ 114 بين أي زوج من المؤشرات الـ 17 (كالترتيب النزولي مقابل طول الآية أو التنوع المعجمي)؟',
    inputDataAndSources:
      'يستعمل `effectiveSurahs` ونصوص الآيات في `corpus` عبر `goldenRatio.ts` و`goldenRatioStats.ts` و`scatterMetrics.ts`.',
    supportedReadings:
      'كلا المصحفين (حفص الكوفي وورش المدني)، مع تغير موضع الآية الذهبية ومواضع النسب إذا اختلف عدد آيات السورة بين الروايتين.',
    unitOfAnalysisAndCounting:
      'في القطع الذهبي للسورة: الآيات الـ N داخل السورة، أو إجمالي الكلمات/الحروف التراكمي. وفي المبعثر: السور الـ 114 بوصفها نقاطاً في فضاء ثنائي الأبعاد.',
    stepByStepMethodology: [
      '1. داخل السورة (`goldenRatio.ts`): حساب موضع آية القطع الذهبي `round(A_surah × 0.618033988749895)` وكذلك موضع كلمة القطع الذهبي وموضع الحرف الذهبي، ومقارنتها بموضع أقصى/أدنى آية ونقطة توازن التراكم.',
      '2. في مخطط الانتشار التفاعلي (`scatterMetrics.ts`): توفير 17 مقياساً (أعداد الآيات، الكلمات، الحروف، المفردات الفريدة، التنوع المعجمي، المتوسطات، الانحراف المعياري، رقم الترتيب المصحفي، ورقم ترتيب النزول المعتمد عن مصحف المدينة `CANONICAL_REVELATION_ORDER`).',
      '3. حساب الارتباط بين محورين (X وY): حساب معامل بيرسون الخطي `r`، معامل سبيرمان للرتب `ρ` (باستعمال متوسط الرتب عند التعادلات)، ومعادلة الانحدار الخطي البسيط `y = m·x + b` ومعامل التحديد `R²`.',
    ],
    normalizationAndProcessingRules: [
      'يستجيب للقطع في مستوى الكلمات والحروف عند تغير `activeProfile` (`goldenRatioStandardsIntegration`).',
      'حساب سبيرمان في `scatterMetrics.ts` يستخدم صيغة الارتباط مع تصحيح التعادل عبر متوسط الرتب المتماثلة (Average Tied Ranks).',
    ],
    mathematicalFormulas: {
      narrative: 'المعادلات الهندسية والارتباطية المستخدمة:',
      formulas: [
        {
          label: 'موضع القطع الذهبي والارتباط الخطي لبيرسون',
          expression: 'φ⁻¹ = (√5 - 1)/2 ≈ 0.618034  |  r = ∑(xᵢ-x̄)(yᵢ-ȳ) / √[∑(xᵢ-x̄)² · ∑(yᵢ-ȳ)²]',
          variables: [
            { symbol: 'φ⁻¹', meaning: 'مقلوب النسبة الذهبية لتقسيم السورة إلى قطاع أكبر (61.8%) وقطاع أصغر (38.2%)' },
            { symbol: 'r', meaning: 'معامل ارتباط بيرسون في المدى [-1, +1]' },
          ],
        },
        {
          label: 'خط الانحدار OLS ومعامل التحديد في المبعثر',
          expression: 'y = m·x + b  |  m = Cov(x,y) / Var(x)  |  R² = r²',
          variables: [
            { symbol: 'm, b', meaning: 'ميل خط الانحدار وتقاطعه مع المحور الرأسي' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: ['تلوين النقاط في المبعثر بحسب المكي والمدني أو تصنيف الطول، مع خطوط مرجعية للوسط الكوفي (54.7 آية و12.42 كلمة/آية).'],
    exclusionsAndImpact: 'يمكن تصفية المبعثر إلى السور المكية (86) أو المدنية (28) فقط، مع إعادة حساب `r` و`ρ` وخط الانحدار على الفئة المختارة.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'مقياسا المحور السيني والصادي',
          defaultValue: 'اختيار من 17 مقياساً في 4 فئات',
          options: 'مقاييس الحجم، الكثافة، التنوع، والترتيب النزولي/المصحفي',
          effect: 'يرسم المبعثر ويحدّث معادلة الانحدار ومعاملات الارتباط.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب آية القطع الذهبي في سورة البقرة (حفص مقابل ورش)',
      queryOrInput: 'البقرة (286 آية في حفص، 285 في ورش)',
      steps: [
        'حفص الكوفي: `286 × 0.618034 = 176.757` ← تقرَّب إلى الآية رقم **177** (`لَّيْسَ الْبِرَّ أَن تُوَلُّوا وُجُوهَكُمْ...`).',
        'ورش المدني: `285 × 0.618034 = 176.139` ← تقرَّب إلى الآية رقم **176**.',
      ],
      outputSummary: 'توضيح رقمي لكيفية تبعية نتائج «القطع الذهبي» الصارمة لنظام عدّ الآيات في كل رواية.',
    },
    verificationAndTests: {
      summary: 'اختبارات دقة المبعثر، والتوافق مع المعايير الإحصائية، وصيانة ذاكرة القطع الذهبي.',
      automatedTests: [
        'التحقق الآلي من الارتباطات ومعادلات `scatterMetrics.ts`.',
        'اختبارات الذاكرة المؤقتة `goldenRatioCacheH01` والتكامل مع المعايير `goldenRatioStandardsIntegration`.',
      ],
      linguisticOrReferenceChecks: ['الاعتماد على جدول ترتيب النزول المعتمد عند مجمع الملك فهد (مع التنبيه أنه ترتيب اصطلاحي تراثي وليس مسلّمة رياضية).'],
      testFiles: [
        'tests/scatterMetrics.test.ts',
        'tests/goldenRatioCacheH01.test.ts',
        'tests/goldenRatioStandardsIntegration.test.ts',
      ],
      verificationTypeNote: 'تحقق آلي صارم من المعادلات الرياضية وحفظ الذاكرة المؤقتة.',
    },
    limitationsAndUnresolved: [
      'القيمة المرجعية المطبوعة للخط المتوسط في المبعثر (54.7 آية و12.42 كلمة/آية) مبنية على العدّ الكوفي القياسي.',
      'وجود ارتباط إحصائي في المبعثر أو وقوع آية بارزة عند موضع 61.8% هو رصد وصفي قابل للتأمل ولا يعدّ برهاناً استدلالياً مستقلاً إلا ضمن اختبار عشوائي محكم (`goldenRatioStats.ts`).',
    ],
    implementationDetails: {
      components: [
        'src/components/SurahGoldenRatioSection.tsx',
        'src/components/SurahGoldenRatioScatterPlot.tsx',
      ],
      enginesAndUtils: [
        'src/utils/goldenRatio.ts',
        'src/utils/goldenRatioStats.ts',
        'src/utils/scatterMetrics.ts',
      ],
      dataFiles: ['src/data/surahs.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-similarity',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'مصفوفة التشابه الـ 114×114 ومستكشف أقرب السور (SimilarityClusters & D3SimilarityHeatmap)',
    roomName: 'مصفوفة التشابه وأقرب السور',
    tabId: 'similarity-matrix',
    summary:
      'رسم حراري عالي الأداء بـ Canvas+D3 لجميع التقاطعات الـ 12,996 (114×114) ومكتشف أقرب السور وفق 6 أبعاد رياضية مستقلة ومؤشر سابع تكاملي موزون، مدمجة عبر Web Worker وذاكرة تخزين متعددة المستويات.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'room-sahaba-clusters',
      'statistical-standards-methodology',
      'cross-tool-matrices',
    ],
    objectiveAndResearchQuestion:
      'ما السور الأكثر تشابهاً مع بعضها بعضاً عبر القرآن الكريم في توزيع الحروف، أو الصفات الصوتية، أو فواصل الآيات، أو حركات التشكيل، أو الإيقاع الهندسي، أو القاموس اللفظي، أو المؤشر التكاملي الجامع؟',
    inputDataAndSources:
      'يقرأ `effectiveSurahs` ومصفوفة الحروف الأساس (`effectiveSimilarityMatrix`) ويشغّل `similarityMatrixEngine.ts` داخل `similarityWorker.ts` للأبعاد غير الحرفية.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'الزوج المرتب من السور `(Surah_i, Surah_j)` ضمن شبكة `114 × 114 = 12,996` خلية (أو `6,441` زوجاً فريداً خارج القطر).',
    stepByStepMethodology: [
      '1. بُعد الحروف (`letters`): يستخدم المصفوفة الجاهزة في `similarityMatrix.json` عند تفعيل الكانوني، أو يحسب جيب تمام الزاوية (Cosine) بين متجهات نسب فئات `activeProfile` عبر `getEffectiveSimilarityMatrix`.',
      '2. البعد الصوتي (`phonetics`): متجه 13 بُعداً لنسب الصفات التجويدية ← تشابه كوزيني.',
      '3. بعد الفواصل (`verse_endings`): تشابه كوزيني لنسب أنماط المستوى الثاني (`verseEndings`) عبر اتحاد أنماط السورتين.',
      '4. بعد التشكيل (`diacritics`): تشابه كوزيني لمتجه الحركات التسع المطبّعة.',
      '5. بعد الإيقاع الهندسي (`cadence`): تطبيع Min-Max عبر المصحف لأربع سمات (`avgAyahLengthWords`, `avgAyahLengthChars`, `verseLengthStdDev`, `avgWordLength`) ثم قياس القرب الإقليدي المطبّع `max(0, 1 - √(∑Δ²)/2) × 100`.',
      '6. بعد المفردات (`vocabulary`): مؤشر جاكارد الموزون بالتكرار النسبي `∑min(p_A, p_B) / ∑max(p_A, p_B) × 100` (يرجع `-1` / `isValid: false` إذا فُقدت البيانات المعجمية).',
      '7. المؤشر التكاملي (`composite`): مجموع خطي موزون للأبعاد الستة.',
      '8. ملاحظة عقد التخزين (`normalizeSimilarityValue`): يُخزّن بُعد الحروف في النطاق `[0.0, 1.0]` بينما تُخزن المعايير الستة الأخرى في النطاق `[0.0, 100.0]`; وتتولى الدالة توحيد القياس صراحةً بناءً على المعرّف لا تخميناً بالمقدار.',
    ],
    normalizationAndProcessingRules: [
      'إحداثيات PCA المتوفرة في بيانات السورة محسوبة عبر طريقة ياكوبي (`Jacobi Eigenvalue Algorithm`) على مصفوفة التغاير (`covariance matrix`) الممركزة للنسب المئوية للـ 28 حرفاً في الكانوني فقط (`scripts/quran_normalization.cjs`).',
      'تنبيه التزامن عبر Worker: `similarityWorker.ts` يستدعي `computeSimilarityMatrix(criterion, surahs, baseLettersMatrix)` بدون تمرير `activeProfile`؛ وبالتالي تبقى أبعاد الفواصل والتشكيل والصوتيات والإيقاع والمفردات في الخريطة الحرارية معتمدة على الأوزان الأساس للسورة، بينما يستجيب بُعد الحروف استجابةً كاملة.',
    ],
    mathematicalFormulas: {
      narrative: 'ملخص الأوزان الخطية في المؤشر التكاملي ودالة جاكارد الموزونة:',
      formulas: [
        {
          label: 'المؤشر التكاملي السداسي (`composite`)',
          expression: 'S_comp = 0.25·S_let + 0.15·S_phon + 0.20·S_end + 0.15·S_diac + 0.15·S_cad + 0.10·S_vocab',
          variables: [
            { symbol: 'S_let, S_phon, S_end, S_diac, S_cad, S_vocab', meaning: 'درجات الأبعاد الستة على المقياس [0, 100]' },
          ],
          notes: 'الأوزان الهندسية اختيار تصميمي مرجعي داخل `similarityMetrics.ts` وليست حتمية طبيعية وحيدة.',
        },
        {
          label: 'التشابه اللفظي بجاكارد الموزون نسبياً',
          expression: 'S_vocab(A, B) = [ ∑_{w ∈ V_A ∪ V_B} min(p_A(w), p_B(w)) / ∑_{w ∈ V_A ∪ V_B} max(p_A(w), p_B(w)) ] × 100%',
          variables: [
            { symbol: 'p_A(w)', meaning: 'التكرار النسبي للمفردة النظيفة w داخل السورة A' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'خمسة أوصاف نوعية في فاحص التقاطع (تطابق ذاتي، توافق مرتفع جداً ≥ 98%، مرتفع ≥ 90%، متوسط ≥ 75%، منخفض نسبياً < 75%)، وتكبير تفاعلي حتى `10x` في D3 + فلتر مكي/مدني + عتبة حد أدنى.',
    ],
    exclusionsAndImpact: 'مرشح المكي (86) أو المدني (28) يصفّي الصفوف والأعمدة المعروضة معاً؛ ومرشح العتبة يبهّت الخلايا دون النسبة المختارة.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'معيار المصفوفة وأقرب السور',
          defaultValue: 'تشابه توزيع الحروف (`letters`)',
          options: 'letters | phonetics | verse_endings | diacritics | cadence | vocabulary | composite',
          effect: 'يُبدل كامل قيم المصفوفة الـ 114×114 وملخص أعلى/أدنى زوج فوراً أو عبر العامل الخلفي.',
        },
      ],
    },
    recalculableExample: {
      title: 'استخدام المؤشر التكاملي وتوحيد القياس في التقاطع (1, 1)',
      queryOrInput: 'القطر الرئيسي أو زوج البقرة (2) وآل عمران (3)',
      steps: [
        'الخلية القطرية `(i = j)` تأخذ دوماً `1.0` / `100%` (لون ذهبي مميز).',
        'عند اختيار زوج البقرة (2) وآل عمران (3): يتقارب طول الآية والإيقاع والفواصل والقاموس المشترك، فترتفع نقاط تقاطعهما مقارنة بأزواج المفصل القصار.',
      ],
      outputSummary: 'الانتقال الفوري بين 7 مناظير تشابه لكل تقاطع من تقاطعات المصحف.',
    },
    verificationAndTests: {
      summary: 'اختبارات شاملة للذاكرة الوسيطة، وتوحيد القياس، وتوافق المعايير، وحقبة تحديث المصفوفة.',
      automatedTests: [
        'اختبار المعايير السبعة وحساب جاكارد الموزون والـ JSD (`similarityMetricsC02.test.ts`).',
        'اختبار ذاكرة التخزين ثلاثية المستويات لـ 7 معايير (`similarityMatrixCacheC03.test.ts`).',
        'اختبار إعادة التصميم والألوان وتوافق الفواصل (`similarityMatrixOverhaul.test.ts`, `similarityMatrixColorAndTooltip.test.ts`, `similarityMatrixVerseEndingsAlignment.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['التحقق من استبعاد القطر الذاتي في حساب المتوسط الكلي وأعلى زوج غير متطابق ذاتياً.'],
      testFiles: [
        'tests/similarityMetricsC02.test.ts',
        'tests/similarityMatrixCacheC03.test.ts',
        'tests/similarityMatrixOverhaul.test.ts',
        'tests/similarityMatrixColorAndTooltip.test.ts',
        'tests/similarityMatrixVerseEndingsAlignment.test.ts',
        'tests/similarityClustersDynamicPresets.test.ts',
      ],
      verificationTypeNote: 'تغطية اختبارية آلية واسعة لأداء ودقة المصفوفة الـ 114×114.',
    },
    limitationsAndUnresolved: [
      'تشابه الحروف الكوزيني في النص العربي يميل طبيعياً للارتفاع (متوسط عام ~90%+) بسبب ثوابت تواتر اللغة العربية في الألف واللام والنون؛ لذلك يوصى بقراءة الفوارق النسبية أو الانتقال إلى مسافة JSD/CLR في غرفة العناقيد.',
      'أوزان المؤشر التكاملي (`0.25, 0.15, ...`) أوزان ترجيحية استكشافية وليست مشتقة من انحدار موضوعي واحد.',
    ],
    implementationDetails: {
      components: [
        'src/components/SimilarityClusters.tsx',
        'src/components/D3SimilarityHeatmap.tsx',
        'src/components/SurahSimilarityExplorer.tsx',
      ],
      enginesAndUtils: [
        'src/utils/similarityMetrics.ts',
        'src/utils/similarityMatrixEngine.ts',
        'src/workers/similarityWorker.ts',
        'src/utils/statisticalStandardsIntegration.ts',
        'scripts/quran_normalization.cjs',
      ],
      dataFiles: ['src/data/similarityMatrix.json', 'src/data/madani/similarityMatrix_madani.json'],
    },
  },

  {
    id: 'room-sahaba-clusters',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'تحزيب الصحابة السباعي وعناقيد التجانس والـ CLR والتنوع المعجمي (SahabaClustersView)',
    roomName: 'عناقيد وتصنيف السور',
    tabId: 'similarity-clusters',
    summary:
      'تحليل إحصائي متعدد الأبعاد لتقسيم الصحابة المأثور «فَمِي بِشَوْقٍ» (الفاتحة مستقلة + 7 أحزاب = 114 سورة): يقيس التجانس الداخلي بـ 5 أبعاد مستقلة (`1 - √JSD`، `Cadence 3D`، الفواصل، التشكيل، والمفردات)، ومركز العنقود بـ `CLR` بتنعيم جيفريز `α=0.5`، ومرجعية اختبارات التبديل المضبوطة بالطول `K=5, m=35`، والتنوع المعجمي بـ `HD-D(42)` و`MTLD` و`Shannon Entropy`.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'room-similarity',
      'room-lexical-richness',
      'cross-tool-matrices',
    ],
    objectiveAndResearchQuestion:
      'هل يُظهر تقسيم الصحابة الأسبوعي («ثلاث، وخمس، وسبع، وتسع، وإحدى عشرة، وثلاث عشرة + ق، وحزب المفصل») اتساقاً أو تمايزاً حقيقياً في طول الآيات والبنية الحرفية والقاموس عند ضبط أثر طول السورة؟ وأي السور أبعد عن مركز عنقودها دون خضوع لتحيز التركيبة؟',
    inputDataAndSources:
      'ثوابت العناقيد ومراجع التبديل من `sahabaClusters.ts`، والحسابات التفاعلية من `similarityMetrics.ts` و`lexicalFilters.ts` و`corpus` الفعّال و`effectiveSurahs`.',
    supportedReadings:
      'كلا المصحفين (حفص الكوفي وورش المدني)، مع مرجعي اختبار تبديل مستقلين لـ `kufi` و`madani` ومسح ديناميكي لـ `activeProfile`.',
    unitOfAnalysisAndCounting:
      'الأقسام الثمانية الكاملة: سورة الفاتحة (1 مستقلة) + الأحزاب السبعة (`3 + 5 + 7 + 9 + 11 + 14 [بضم سورة ق] + 64 [الذاريات–الناس] = 114 سورة`).',
    stepByStepMethodology: [
      '1. تثبيت حدود تحزيب الصحابة مع ضم سورة ق (50) في العنقود السادس (ليصبح 14 سورة) واستقلال المفصل من الذاريات (51–114 = 64 سورة) وعرض الفاتحة مستقلةً في الأعلى.',
      '2. حساب 5 أبعاد تجانس مستقلّة دون دمجها في رقم واحد: `letters_jsd` (`(1 - √JSD_norm)×100`), `cadence_3d` (باستبعاد `avgAyahLengthChars` لتجنب التكرار الخطي)، `verse_endings`, `diacritics`, و`vocabulary` (يمرر `activeProfile`!). مع تلخيص `Mean, Median, Q1, Q3, IQR`.',
      '3. تحليل فضاء لوغاريتم النسبة الممركز (`CLR`) بتنعيم جيفريز `α = 0.5`: حساب مسافة أيتشيسون عن مركز العنقود والـ `MAD` و`Modified Z-Score`. ويُحجب اختبار الشذوذ الاستدلالي (`isOutlierTestEligible = false`) عن العناقيد الصغيرة حيث `n < 10` (C1–C4).',
      '4. عرض نتائج اختبارات التبديل المرجعية لضبط الطول (`SAHABA_PERMUTATION_REFERENCES`, `K = 5` فئات طول، `m = 35` خلية مع تصحيح `FDR q35` واختبار حساسية `K = 10`).',
      '5. في اللسان الخامس (`SahabaClusterWordsAnalysis`): حساب `HD-D (m = 42)`, `MTLD (θ = 0.72 ثنائي الاتجاه)`, إنتروبيا شانون `H`, ونسبة الفرائد `Hapax_V%` و`Hapax_N%` عبر اللوائح L3 أو L5 ومصفاة السوابق والأدوات وبحث التواجد اللفظي.',
    ],
    normalizationAndProcessingRules: [
      'في C1–C7 يحترم حساب `letters_jsd` و`computeClusterCLRProfile` الفئات الطرفية لـ `activeProfile` وتُحترم مفاتيح `wordRules` الخمسة في `SahabaClusterWordsAnalysis`.',
      'تصرح الواجهة صراحةً عندما يتبدل المعيار أن نتائج اختبار التبديل المرجعية المطبوعة (`K=5, m=35`) مقيدة بالمعيار الكانوني ذي الـ 28 حرفاً فقط.',
    ],
    mathematicalFormulas: {
      narrative: 'المعادلات الجوهرية الخمس المعتمدة في العناقيد:',
      formulas: [
        {
          label: 'تجانس الحروف بتباعد جينسن–شانون المطبّع (JSD)',
          expression: 'S_JSD(p, q) = (1 - √(JSD(p, q) / ln 2)) × 100  |  M = 0.5(p + q)',
          variables: [
            { symbol: 'p, q', meaning: 'التوزيع الاحتمالي للفئات الحرفية الطرفية في السورتين' },
            { symbol: 'JSD', meaning: '0.5 · KL(p || M) + 0.5 · KL(q || M)' },
          ],
        },
        {
          label: 'فضاء CLR بتنعيم جيفريز ومسافة أيتشيسون والشذوذ (`n ≥ 10`)',
          expression: 'CLR_d = ln((x_d + 0.5)/(N + 0.5D)) - mean_k(ln((x_k + 0.5)/(N + 0.5D)))  |  M_i = 0.6745 |d_i - med| / MAD',
          variables: [
            { symbol: 'D', meaning: 'عدد أبعاد الفئات الطرفية في المعيار النشط' },
            { symbol: 'M_i > 3.5', meaning: 'عتبة الشذوذ المحتملة، مشروطة بـ n ≥ 10 و MAD > 0' },
          ],
        },
        {
          label: 'مؤشر التنوع فوق الهندسي HD-D وMTLD ثنائي الاتجاه',
          expression: 'HD-D(42) = (1/42) ∑_{w} [ 1 - C(N - f_w, 42) / C(N, 42) ] × 100',
          variables: [
            { symbol: 'N, f_w', meaning: 'عدد التوكنات وتكرار اللفظ w في العنقود (تُطلب N ≥ 42)' },
            { symbol: 'MTLD(θ=0.72)', meaning: 'متوسط طول العوامل المكتملة والمحسوبة بقاياها أمامياً وخلفياً؛ يشترط عامل ≥ 1 في الاتجاهين' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      '7 أحزاب تاريخية + الفاتحة: C1 (البقرة–النساء)، C2 (المائدة–التوبة)، C3 (يونس–النحل)، C4 (الإسراء–الفرقان)، C5 (الشعراء–يس)، C6 (الصافات–ق = 14 سورة)، C7 (الذاريات–الناس = 64 سورة).',
    ],
    exclusionsAndImpact:
      'تستبعد سورة الفاتحة من حساب التجانس السباعي وتُعرض بصفتها كياناً مستقلاً؛ وفي `SahabaClusterWordsAnalysis` تطبّق مرشحات استبعاد الأدوات وسوابق الكلمات، كما تسقط السور التي لا تستوفي شرط `MTLD` (مثل بقاء 16 من 64 سورة في المفصل بالكوفي) من المرجح الطولي بدلاً من تلفيق قيمة افتراضية.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'مناظير العناقيد الخمسة',
          defaultValue: 'لوحة العناقيد الرئيسية',
          options: 'نظرة عامة، الإيقاع والتدرج، التجانس الـ 5D وCLR، مقارنة الروايتين، والتنوع المعجمي HD-D/MTLD',
          effect: 'يستعرض البراهين الهندسية والمعجمية دون دمج تعسفي.',
        },
      ],
    },
    recalculableExample: {
      title: 'حساب حدود العناقيد ومطابقة أهلية الاختبار الشذوذي والـ HD-D',
      queryOrInput: 'الأعداد 1 + 3 + 5 + 7 + 9 + 11 + 14 + 64',
      steps: [
        'مجموع السور = 1 (الفاتحة) + 3 + 5 + 7 + 9 + 11 + 14 (تضم سورة ق #50) + 64 = 114 سورة بالتمام.',
        'في اختبار الشذوذ داخل CLR: تبلغ أحجام العناقيد C1..C4 على التوالي (3, 5, 7, 9 < 10) ← يتعطل مقياس `M_i` (`isOutlierTestEligible = false`) وتُعرض المسافة الوصفية فقط. في C5..C7 (11, 14, 64 ≥ 10) يُحسب `M_i` وتكون النتيجة في الكانوني الـ 28 عدم تجاوز أي سورة لعتبة 3.5.',
      ],
      outputSummary: 'منهجية صارمة تتجنب المغالطات التركيبية واختبارات التشتت على العينات الصغيرة.',
    },
    verificationAndTests: {
      summary: 'اختبارات متخصصة للتجانس، والـ CLR، والـ HD-D/MTLD، وتوافق المعايير.',
      automatedTests: [
        'اختبار معادلات 1-√JSD، وCadence 3D، وCLR بـ α=0.5، وHD-D(42)، وMTLD ثنائي الاتجاه (`sahabaHomogeneityAndLexicalDiversity.test.ts`).',
        'اختبار توافق تحزيب الصحابة مع تبديل المعايير (`sahabaStandardsAlignment.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['الربط الحديثي بحديث أوس بن حذيفة مع توثيق التعديل التطبيقي المعلن بنقل سورة ق إلى العنقود السادس.'],
      testFiles: [
        'tests/sahabaHomogeneityAndLexicalDiversity.test.ts',
        'tests/sahabaStandardsAlignment.test.ts',
        'tests/wordAndUnitConsistency.test.ts',
      ],
      verificationTypeNote: 'اختبارات رياضية ومنهجية آلية دقيقة + تأصيل حديثي موثق.',
    },
    limitationsAndUnresolved: [
      'مرجع اختبار التبديل (`K=5, m=35`) محصّل خارجياً ومخزّن كبيانات مرجعية للمعيار الكانوني الـ 28 فقط؛ لا يعاد تشغيله في المتصفح للمعايير الأخرى أو لرواية ثالثة.',
      'يُشترط لفحص `MTLD` اكتمال عامل واحد على الأقل أماماً وخلفاً؛ مما يُبقي معظم قصار المفصل خارج أهلية `MTLD` الفردي (تُجمع معاً عند قياس `mtldConcat` المتصل).',
    ],
    implementationDetails: {
      components: [
        'src/components/SahabaClustersView.tsx',
        'src/components/SahabaClustersCharts.tsx',
        'src/components/SahabaLetterHeatmap.tsx',
        'src/components/SahabaClusterWordsAnalysis.tsx',
        'src/components/ClusteringMethodologyExplainer.tsx',
      ],
      enginesAndUtils: [
        'src/data/sahabaClusters.ts',
        'src/utils/similarityMetrics.ts',
        'src/utils/lexicalFilters.ts',
      ],
      dataFiles: ['src/data/surahs.json', 'src/data/madani/surahs_madani.json'],
    },
  },

  {
    id: 'room-mutashabihat',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'مختبر المتشابهات القرآنية واستوديو الفروق والتلوين اليدوي (MutashabihatLab)',
    roomName: 'مختبر المتشابهات القرآنية',
    tabId: 'mutashabihat-lab',
    summary:
      'منصة مقارنة وتحليل آيات المتشابه اللفظي: تميّز بوضوح بين المجموعات الموثقة التأسيسية (30+ مجموعة متشابه مأثورة) وبين التجميع والاستكشاف اليدوي للباحث، مع استوديو مقارنة بالمحاذاة الكلمية (`LCS` و`Diff`) وتلوين يدوي على مستوى الكلمات الفردية وملاحظات وتصدير JSON.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: ['unified-search-methodology', 'room-mushaf-comparison'],
    objectiveAndResearchQuestion:
      'كيف تتنوع الصياغات في الآيات المتشابهات لفظياً (التقديم والتأخير، الزيادة والنقص، إبدال حرف عطف أو لفظة متقاربة، اختلاف الخاتمة)، وكيف يوثّق الباحث وجوه الفارق يدوياً ويستعرض مواضعها على خريطة المصحف؟',
    inputDataAndSources:
      'المجموعات المرجعية في `mutashabihatEngine.ts`، والنصوص من `corpus` النشط (حفص أو ورش)، ومجموعات الباحث وألوانه وملاحظاته المحفوظة في `localStorage` via `mutashabihatStorage.ts`.',
    supportedReadings:
      'يعمل مع حفص الكوفي وورش المدني؛ مع ربط مواضع `curatedGroups` برقم السورة والآية في المتن النشط.',
    unitOfAnalysisAndCounting: 'مجموعة المتشابه (`MutashabihatGroup`) المكوّنة من شواهد الآيات، والكلمة العثمانية في تقطيع `getUthmaniWords` للفروق والتلوين.',
    stepByStepMethodology: [
      '1. دمج المجموعات المحفوظة للباحث فوق المجموعات التأسيسية (حيث يختم تعديل أي مجموعة مرجعية بنسخة مخصصة `source: "user"` لحفظ الأصل).',
      '2. جامع الآيات (`VerseCollectorPanel`): يبحث في كامل المصحف بالمحرك الموحد (`orthographic` / `mushaf_rasm`) لجمع وإضافة شواهد جديدة للمجموعة النشطة.',
      '3. استوديو المقارنة (`ComparisonStudioCanvas`): يدعم المقارنة المتتابعة أو المتوازية الثنائية والمتعددة (`buildPairVisualDiff` و`buildAnchoredParallelVisualDiff`) باستعمال أطول تسلسل مشترك (`LCS`) للكلمات القرآنية المطبّعة لتحديد التطابق التام، التبديل الموضعي، الزيادة/الحذف، والفارق الصرفي الدقيق.',
      '4. طاولة التلوين اليدوي (`QuranVerseColorWorkbench` + `manualWordSelection.ts`): يحدد الباحث الكلمات مفردة أو بالضغط الممتد (`Shift` / `Ctrl`) ويسند إليها ألواناً من لوحته الخاصة مع حفظ التراجع وإبقاء الإحداثيات مرتبطة بموضع الكلمة.',
      '5. ربط الخريطة الموضعية (`MushafPositionsSlot`) والملاحظات الشخصية لكل آية، والتصدير/الاستيراد الاحتياطي بصيغة JSON.',
    ],
    normalizationAndProcessingRules: [
      'المحاذاة الكلمية في `mutashabihatDiffVisual.ts` تطبّع الكلمات لتفادي أن يُفسر اختلاف تشكيل أو حركة بحتة ككلمة متباينة، بينما تحفظ العلامات الصرفية الحقيقية للتميز اللوني.',
      'المجموعات الموثقة التراثية لا تتبدل قواعد بحثها بالمعيار الإحصائي العام.',
    ],
    mathematicalFormulas: {
      narrative: 'يعتمد كشف الفروق الموضعية بين آيتين متشابهتين على محاذاة أطول تسلسل مشترك (`LCS`) على متتابعات الكلمات:',
      formulas: [
        {
          label: 'دالة المحاذاة الكلمية للمتشابهات (Word-level LCS)',
          expression: 'LCS(W_A, W_B) = max_alignment ∑ matches(norm(w_i), norm(w_j))',
          variables: [
            { symbol: 'W_A, W_B', meaning: 'متتابعتا الكلمات في الآية المرجعية والآية المقارنة' },
            { symbol: 'roles', meaning: 'تصنف كل كلمة غير مطابقة إلى إضافة، حذف، أو استبدال موضعي' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: [
      'تصنيف المجموعات التراثية والمخصصة في `SimilarityCategory` (تطابق صيغة مع اختلاف التذييل، زيادة ونقص، تقديم وتأخير، إبدال لفظي، غير مصنف).',
    ],
    exclusionsAndImpact:
      'يمكن إعادة ترتيب الشواهد أو حذف شاهد من المجموعة أو إنشاء نسخة مكررة بأي وقت دون التأثير على النص القرآني.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'وضع الفروق والتلوين اليدوي',
          defaultValue: 'المجموعة الموثقة #1 مع لوحة الفروق',
          options: 'وضع المقارنة المتوازي | إظهار الفروق الدلالية | طاولة التلوين اليدوي | خريطة المواضع',
          effect: 'يكشف المواضع المتباينة آلياً أو يترك للباحث ترميزها يدوياً.',
        },
      ],
    },
    recalculableExample: {
      title: 'مقارنة «وَمَا أُهِلَّ بِهِ لِغَيْرِ اللَّهِ» مقابل «وَمَا أُهِلَّ لِغَيْرِ اللَّهِ بِهِ»',
      queryOrInput: 'مقارنة آية البقرة (173) وآية المائدة (3) والنحل (115)',
      steps: [
        'يمرّر `buildPairVisualDiff` تسلسل الكلمات في البقرة إلى LCS أمام النحل/المائدة.',
        'تُكتشف الكلمات المشتركة («وما»، «أهل»، «لغير»، «الله») ويُبرز اختلاف التقديم والتأخير («به لغير الله» مقابل «لغير الله به») باللون المقارن.',
      ],
      outputSummary: 'تبيان مرئي وفوري لمواضع التقديم والتأخير والزيادة في آيات المتشابه.',
    },
    verificationAndTests: {
      summary: 'اختبارات متكاملة لمحرك المتشابهات والفروق المرئية والتلوين والتحديد اليدوي والتخزين.',
      automatedTests: [
        'اختبارات التحديد اليدوي (`Shift/Ctrl`) والتراجع وإدارة المجموعات (`manualWordSelection.test.ts` و`mutashabihatStorage.test.ts`).',
        'اختبارات المحاذاة البصرية والصرفية والأداء الوظيفي (`mutashabihatDiffVisual.test.ts`, `mutashabihatMorphologyRegression.test.ts`, `mutashabihatFunctionalAcceptance.test.ts`, `mutashabihatManualColoring.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['توثيق مصدر المجموعات المبدئية كنماذج تأسيسية قابلة للإثراء وليست حصراً لاستقصاء كتب المتشابه التراثية كالكرماني والإسكافي.'],
      testFiles: [
        'tests/mutashabihatLab.test.ts',
        'tests/mutashabihatDiffVisual.test.ts',
        'tests/mutashabihatFunctionalAcceptance.test.ts',
        'tests/mutashabihatManualColoring.test.ts',
        'tests/mutashabihatMorphologyRegression.test.ts',
        'tests/mutashabihatStorage.test.ts',
        'tests/manualWordSelection.test.ts',
      ],
      verificationTypeNote: 'من أعلى الغرف تغطيةً بالاختبارات البرمجية الآلية.',
    },
    limitationsAndUnresolved: [
      'التجميع التأسيسي يحوي مجموعة منتقاة (~30 مجموعة) ولا يمثّل استخراجاً آلياً شاملاً لكل متشابهات القرآن في هذه النسخة؛ والاستكشاف الشامل يعتمد على جامع الآيات بالمحرك الموحد.',
      'تُحفظ مجموعات الباحث وتلويناته وملاحظاته في ذاكرة المتصفح المحلية (`localStorage`) مما يتطلب استخدام ميزة النسخ الاحتياطي JSON عند تغيير الجهاز.',
    ],
    implementationDetails: {
      components: [
        'src/components/mutashabihat/MutashabihatLab.tsx',
        'src/components/mutashabihat/ComparisonStudioCanvas.tsx',
        'src/components/mutashabihat/VerseCollectorPanel.tsx',
        'src/components/mutashabihat/QuranVerseColorWorkbench.tsx',
        'src/components/mutashabihat/DiffHighlightedQuranText.tsx',
        'src/components/mutashabihat/ColorPaletteManager.tsx',
        'src/components/mutashabihat/MushafPositionsSlot.tsx',
      ],
      enginesAndUtils: [
        'src/utils/mutashabihatEngine.ts',
        'src/utils/mutashabihatDiffVisual.ts',
        'src/utils/mutashabihatColorEngine.ts',
        'src/utils/mutashabihatStorage.ts',
        'src/utils/manualWordSelection.ts',
      ],
      dataFiles: ['src/data/quranCorpus.json', 'src/data/madani/quranCorpus_madani.json'],
    },
  },

  {
    id: 'room-statistical-standards',
    chapterCode: 'د',
    group: 'structure_mining',
    groupLabel: 'البنية والأنماط والعناقيد والتشابه',
    title: 'مختبر ومعايرة المعايير الإحصائية (StatisticalStandardsLab)',
    roomName: 'مختبر المعايير الإحصائية',
    tabId: 'statistical-standards',
    summary:
      'مركز الضبط المنهجي للباحث: استعراض المعايير الثمانية المدمجة، وتعديل جدول قواعد الهمزات والألفات والفئات السياقية واستراتيجيات تقطيع الكلمات عبر `ResearcherSettingsView`، وبناء فئات مخصصة، ومقارنة الأثر الفوري عبر المصحف كاملاً، وتصدير/استيراد ملف المعيار JSON.',
    version: '2.1.0',
    lastUpdated: '2026-11-18',
    status: 'verified',
    relatedIds: [
      'statistical-standards-methodology',
      'cross-tool-matrices',
      'general-methodology',
    ],
    objectiveAndResearchQuestion:
      'كيف تتغير مجمل الإحصاءات القرآنية (مجموع الحروف، أوزان كل حرف، عدد الوحدات اللفظية) إذا غيّرنا تعريف الحرف الواحد — كإفراد الهمزة الصريحة، أو احتساب الألف الخنجرية، أو دمج اللام ألف، أو فصل واو العطف؟',
    inputDataAndSources:
      'سياق `StatisticalStandardsContext` المدار في المتصفح (بذاكرة `localStorage` للملفات المخصصة)، مع تشغيل مباشر لمحرك `statisticalStandardsEngine` على `corpus` لحساب جدول المقارنة الحية في السور.',
    supportedReadings: 'كلا المصحفين (حفص الكوفي وورش المدني).',
    unitOfAnalysisAndCounting: 'قاعدة المحرف المفرد في الجدول المعياري، والفئة الطرفية، وقاعدة التقطيع.',
    stepByStepMethodology: [
      '1. اختيار أحد المعايير المدمجة الـ 8 أو استنساخ معيار لإنشاء معيار مخصص للباحث (`cloneProfileAsCustom`).',
      '2. تحرير قواعد الهمزات والواو والياء والتاء المربوطة والألف المقصورة والخنجرية في جدول الإسناد مع تشغيل مدقق الدورات `validateMappingChain` عند كل تعديل لمنع الإسناد الدائري.',
      '3. تفعيل/تعطيل القواعد السياقية الـ 4 (`rule_laam_alif`, `rule_shaddah_gemination`, `rule_maddah_expansion`, `rule_small_waw_ya_sila`).',
      '4. ضبط استراتيجية الكلمات الـ 3 والمفاتيح المعجمية الـ 5.',
      '5. معاينة الأثر الكمي المباشر وحفظ أو تصدير الملف بصيغة JSON (`exportProfileAsJson`) للتحقق وإعادة الاستخدام البحثي.',
    ],
    normalizationAndProcessingRules: [
      'كل تعديل يعيد حساب `hash` الخاص بالمعيار مما يبطل الذاكرة المؤقتة القديمة ويضمن عدم وجود أي أرقام متقادمة في التطبيق.',
    ],
    mathematicalFormulas: {
      narrative: 'معادلة فارق الأثر المعياري مقارنةً بخط الأساس الكانوني:',
      formulas: [
        {
          label: 'صافي التحول الإحصائي للفئة أو المتن',
          expression: 'ΔCount = Count(activeProfile) - Count(preset_baseline_28)',
          variables: [
            { symbol: 'activeProfile', meaning: 'مجموع الوحدات الناتج عن تمرير النص على قواعد المعيار المختار' },
            { symbol: 'preset_baseline_28', meaning: 'خط الأساس المرجعي الكانوني (325,754 حرفاً في حفص)' },
          ],
        },
      ],
    },
    groupingAndClassificationRules: ['تنظيم المعايير في المكتبة السريعة (3 مجموعات تضم 6 معايير) والمختبر الكامل (8 معايير + فئات مخصصة).'],
    exclusionsAndImpact: 'كل محرف إضافي مسند كـ `exclude` لا يدخل في عدّ الوحدات ولا في مقام النسب المئوية، فتزداد أوزان الفئات المتبقية نسبياً.',
    defaultAndOptionalSettings: {
      settings: [
        {
          name: 'المعيار المرجعي عند البدء',
          defaultValue: 'preset_baseline_28',
          options: '8 مدمجة + أي عدد من ملفات الباحث المخصصة',
          effect: 'يتحكم بمركزية الحسابات في كافة الغرف الممتثلة له.',
        },
      ],
    },
    recalculableExample: {
      title: 'أثر التحول إلى معيار «استقلال الفئات الخاصة — 31 فئة»',
      queryOrInput: 'التبديل من `preset_baseline_28` إلى `preset_independent_special_categories`',
      steps: [
        'في الكانوني الـ 28: التاء المربوطة `ة` تسند إلى `ت`، والألف المقصورة `ى` تسند إلى `ي`، والهمزة على السطر `ء` مستبعدة.',
        'عند التحويل إلى الـ 31 فئة: تستقل `ة` و`ى` و`ء`؛ فينخفض عدّ `ت` و`ي` بمقدار ما استقل عنه، ويزداد إجمالي الوحدات الحرفية الكلية بمقدار ورود الهمزات المنفردة `ء`.',
      ],
      outputSummary: 'يتيح مقارنة فرضيات رسم المصحف وإحصاء الحروف دون أي التباس في مصدر الزيادة أو النقص.',
    },
    verificationAndTests: {
      summary: 'أكبر مجموعة اختبارات معمارية في المشروع لضمان الحتمية وعدم كسر التكامل.',
      automatedTests: [
        'اختبار محرك العدّ، والـ اللام ألف، والحل المتعدي ومنع الدورات، وتقطيع اللواصق، والـ 8 معايير والمصاحف (`statisticalCountingEngine.test.ts`, `statisticalStandardsVerification.test.ts`, `transitiveCategoryMapping.test.ts`, `canonicalAndDotlessStandardsAudit.test.ts`).',
      ],
      linguisticOrReferenceChecks: ['مراجعة مطابقة معيار الأساس للعدّ الكانوني الـ 28 الموثق في `CANONICAL_BASELINE.md`.'],
      testFiles: [
        'tests/statisticalCountingEngine.test.ts',
        'tests/statisticalStandardsVerification.test.ts',
        'tests/transitiveCategoryMapping.test.ts',
        'tests/canonicalAndDotlessStandardsAudit.test.ts',
        'tests/morphologicalCliticsTokenization.test.ts',
        'tests/presetSelectionArchitecture.test.ts',
        'tests/standardsLibraryReorganization.test.ts',
      ],
      verificationTypeNote: 'اختبارات آلية شاملة تغطي كامل محرك المعايير وواجهته.',
    },
    limitationsAndUnresolved: [
      'كما فُصّل في المصفوفة المقارِنة، فإن تبديل المعيار هنا لا يغيّر أرقام رادار الصوتيات الثابت، ولا حركات التشكيل، ولا فواصل الآيات، ولا مختبر الترددات، ولا مقارنة المصحفين.',
    ],
    implementationDetails: {
      components: [
        'src/components/StatisticalStandardsLab.tsx',
        'src/components/standards/ResearcherSettingsView.tsx',
        'src/components/GlobalStandardsSwitcher.tsx',
      ],
      enginesAndUtils: [
        'src/context/StatisticalStandardsContext.tsx',
        'src/utils/statisticalStandardsEngine.ts',
        'src/utils/statisticalStandardsIntegration.ts',
      ],
      dataFiles: ['src/types/statisticalStandards.ts'],
    },
  },
];
