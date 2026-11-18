import { ConceptMethodologyDoc } from './types';

export const UNIFIED_SEARCH_METHODOLOGY_DOC: ConceptMethodologyDoc = {
  id: 'unified-search-methodology',
  chapterCode: 'ج',
  title: 'محرك البحث القرآني الموحد (`UnifiedQuranSearchEngine`)',
  subtitle: 'تحليل الاستعلام (`parseSearchQuery`)، والعبارة مقابل العناصر المستقلة بـ `/`، والبحث الإملائي وبحث رسم المصحف، ومنع العدّ المزدوج للتداخل',
  version: '2.1.0',
  lastUpdated: '2026-11-18',
  status: 'verified',
  summary:
    'التوثيق التفصيلي لنواة البحث الموحدة المستخدمة عبر قارئ المصحف، ومقارن الكلمات، ومستكشف المواضع، وعارض مفردات السورة، ومختبر المتشابهات: قواعد التطبيع، وإحداثيات UTF-16، وعزل الحركات، ومعالجة التطابقات المتداخلة.',
  relatedIds: [
    'general-methodology',
    'room-quran-reader',
    'room-word-comparator',
    'room-position-explorer',
    'room-surah-detail-modal',
  ],
  blocks: [
    {
      id: 'search-architecture',
      heading: '1. بنية `UnifiedQuranSearchEngine` وتوزيعه عبر التطبيق',
      paragraphs: [
        'بدلاً من امتلاك كل أداة محرك بحث مستقل، تفوّض أدوات الاستعلام الرئيسية (`QuranReader`, `WordComparatorLab`, `QuranicPositionExplorer`, `MutashabihatLab` و`VerseCollectorPanel`, و`verseWordBreakdownEngine`) إلى محرك مشترك واحد (`getSharedSearchEngine()` في `src/search/searchEngine.ts`)؛ مع بقاء مختبر الترددات القرآنية (`WordFrequenciesLab`) مستقلاً بقاموسه وبنيته الثابتة غير النصية الحرة.',
        'يدعم المحرك نمطين صارمين فقط (`SearchMode`): النمط الإملائي (`orthographic`) ونمط رسم المصحف الحقيقي (`mushaf_rasm`)، ويعمل على أي متن من المصحفين (حفص `hafs` أو ورش `warsh`) مع الاحتفاظ بخريطة الإرجاع (`MatchProvenance`) إلى النص العثماني الخام.',
      ],
      codeRefs: [
        'src/search/searchEngine.ts',
        'src/search/types.ts',
        'src/search/index.ts',
      ],
    },
    {
      id: 'search-parser-and-syntax',
      heading: '2. قواعد تحليل الاستعلام (`parseSearchQuery`): المسافة مقابل `/`',
      paragraphs: [
        'يتبع `parseSearchQuery` عقداً دلالياً صارماً موحداً عبر جميع الأدوات:',
        '• علامة الشرطة المائلة `/` تفصل بين عناصر بحث مستقلة (`multi_word`): كل عنصر قبل `/` أو بعده يشكّل استعلاماً قائماً بذاته يُبحث عنه على حدة (مثال: `دنيا / آخرة` أو `بِسْمِ اللَّهِ / الْحَمْدُ لِلَّهِ`).',
        '• المسافة البيضاء داخل العنصر الواحد لا تُجزّئ البحث إلى «أو»! بل تعني عبارة متتابعة (`phrase`) يشترط المحرك تطابق كلماتها متجاورةً بالترتيب في الآية (مثال: `بِسْمِ اللَّهِ` يبحث عن «بسم» تليها مباشرةً «الله»، ولا يلتقط ورودهما متفرقتين).',
        '• صيانة الشرائح الفارغة: وجود `/` فارغة مثل `/ دنيا` أو `دنيا /` أو `//` ينتج حالة `kind: "invalid"` مع رسالة خطأ صريحة (`hasEmptySegments: true`) تمنع التنفيذ المضلل.',
        '• التمرير عبر الأدوات (`wordComparator` و`quranReader`): تُصان هوية كل عنصر مدخل (`termIndex` وموقع الحقل `slot:${i}` في مقارن الكلمات) حتى لو تداخل مع عنصر آخر أو شاركه نفس الصيغة السطحية.',
      ],
      examples: [
        {
          title: 'التمييز بين المسافة والشرطة المائلة `/`',
          queryOrInput: 'عذاب أليم / غفور رحيم',
          steps: [
            '1. يقطع `parseSearchQuery` السلسلة عند `/` إلى عنصرين: العنصر 0 = «عذاب أليم» (`phrase`)، والعنصر 1 = «غفور رحيم» (`phrase`).',
            '2. كل عبارة تحافظ على مسافتها الداخلية؛ فلا يُعد لفظ «عذاب» وحده أو «رحيم» وحده مطابقاً إلا إذا تلاهما الشريك مباشرةً داخل الآية نفسها.',
            '3. عند العرض في `WordComparatorLab` و`QuranReader` يحمل كل عنصر لونه المستقل ومعرّف الشريحة `termIndex`.',
          ],
          outputSummary: 'منع الخلط الشائع في محركات البحث البسيطة بين البحث عن متلازمات لفظية والبحث عن مفردات متفرقة.',
        },
      ],
      codeRefs: ['src/search/queryParser.ts', 'tests/unifiedQuerySemanticsContract.test.ts'],
    },
    {
      id: 'search-orthographic-vs-rasm',
      heading: '3. البحث الإملائي (`orthographic`) مقابل البحث في رسم المصحف (`mushaf_rasm`)',
      paragraphs: [
        'يعالج كل وضع النص القرآني بمنطق متباين يتناسب مع نوع الدراسة:',
        'أولاً — الوضع الإملائي (`orthographic` في `orthographicNormalizer.ts`): يعمل عبر 6 قواعد قابلة للضبط في `OrthographicRulesConfig`:',
        '1. `unifyAlef`: توحيد صور الألف (أ، إ، آ، ٱ ← ا)؛ لكن في حالة الشدة مع الهمزة أو الصيغ الاعتيادية تبقى الهمزات مستقلة إذا أُوقف الخيار.',
        '2. `unifyHamzaSeats`: توحيد كراسي الهمزة (ؤ ← و، ئ ← ي) ومعالجة همزات المقاعد، ولا يتدخل في الألف إلا عبر قاعدة الألف.',
        '3. `unifyTaaMarbutaAndHaa`: توحيد التاء المربوطة والهاء (ة ↔ ه).',
        '4. `unifyAlifMaqsuraAndYaa`: توحيد الألف المقصورة والياء (ى ↔ ي) وهو حاسم في المصحف العثماني الذي يرسم الياء المتطرفة كثيراً بدون نقاط (`ى` مثل `يحيى` أو `فى`).',
        '5. `ignoreDiacriticsAndMarks`: عندما يكون `true` تُسقط جميع حركات التشكيل؛ وعندما يكون `false` تُبنى مصفوفة `slotDiacritics` بقناع بتات (`bitmask`) يختبر الفتحة/الضمة/الكسرة/السكون/الشدة/التنوين بدقة؛ فإن كتب الباحث حركةً على حرف اشترط التطابق وجودها، وإن ترك حرفاً بلا حركة طابَق أي حركة عليه!',
        '6. `matchScope`: الاختيار بين المطابقة الجزئية (`partial`: داخل الكلمات ولو بوجود سوابق ولواحق) والمطابقة بالكلمة الكاملة (`whole_word`: يشترط حدود كلمة بيضاء أو علامة مستقلة كاملة بعد التنظيف).',
        'ثانياً — وضع رسم المصحف الحقيقي (`mushaf_rasm` في `mushafRasmMatcher.ts`): لا يختزل الكلمة إلى إملاء حديث، بل يفكك النص والآية إلى عناقيد رسمية (`decomposeRasmClusters`: قاعدة الحرف الرسمى `rasmBase` + علامة وجود الألف الخنجرية `hasDaggerAlif`)، مع 4 قواعد تخصصية في `MushafRasmRulesConfig`:',
        '• `unifyAlef`: توحيد (ا، ٱ، أ، إ، آ) دون إلحاق الألف الخنجرية قسراً (إذ تظل الخنجرية اختيارية الدمج).',
        '• `unifyHamzaSeats`: توحيد كراسي الهمزات (ء، أ، إ، ؤ، ئ، ٲ/ٳ/ـٔ/ـٕ) كعائلة همزة واحدة دون خلطها بالواو والياء العاريتين.',
        '• `unifyAlifMaqsuraWithAlef`: توحيد الألف المقصورة (`ى`) مع الألف (`ا`) استقلالاً عن الياء.',
        '• `unifyTaaMaftuhaAndMarbuta`: توحيد التاء المفتوحة والتاء المربوطة (`ت ↔ ة`)، وهو ما يلتقط رسم مثل «رحمت / رحمة» في المصحف العثماني.',
      ],
      examples: [
        {
          title: 'مقارنة البحث عن «رحمة» و«عالمين» بين الوضعين',
          queryOrInput: 'رحمت / عالمين',
          quranVerseRef: 'الأعراف: 56 والفاتحة: 2',
          uthmaniSample: 'إِنَّ رَحْمَتَ ٱللَّهِ قَرِيبٌ مِّنَ ٱلْمُحْسِنِينَ | ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ',
          steps: [
            'في «رَحْمَتَ ٱللَّهِ»: بالوضع الإملائي الافتراضي لا يطابق استعلام «رحمة» كلمةَ «رحمت» لتباين التاء المفتوحة والمربوطة؛ أما في `mushaf_rasm` مع تفعيل `unifyTaaMaftuhaAndMarbuta` فتطابق «رحمة» رسمَ «رحمت» فوراً.',
            'في «ٱلْعَٰلَمِينَ»: يحتوي المصحف على ألف خنجرية فوق العين (`U+0670`) ولا يحتوي ألفاً ظاهرة في السطر؛ في الوضع الإملائي تُعوض/تُحذف الخنجرية وفق المعالجة فتتطابق «عالمين» و«علمين» وفق الإعداد؛ أما في `mushaf_rasm` فيميز المحرك بين البحث بألف خنجرية صريحة (`عَٰلَمِينَ`) وبين البحث بالألف المرسومة.',
          ],
          outputSummary: 'يتيح الفصل بين الإملائي والرسم العثماني للباحث دراسة ظواهر الرسم القرآني الخالصة دون تشويش الإملاء القياسي.',
        },
        {
          title: 'أثر الحركات الجزئية في التشكيل (`ignoreDiacriticsAndMarks = false`)',
          queryOrInput: 'عَلِمَ مقابل عُلِمَ',
          steps: [
            'إذا أوقف الباحث `ignoreDiacriticsAndMarks` وكتب «عَلِم» بفتحة على العين وكسرة تحت اللام وترك الميم عارية، يحوّل المحرك الاستعلام إلى قناع بتات على المواضع الثلاثة.',
            'يطابق المحرك أي كلمة تبدأ بعين مفتوحة تليها لام مكسورة ثم ميم بأي حركة (مثل عَلِمَ أو عَلِمُوا)، ويستبعد «عُلِمَ» (عين مضمومة) أو «عَلَّمَ» (شدة على اللام إذا اختلفت الضوابط).',
          ],
          outputSummary: 'تحكّم دقيق بحركات البنية الصرفية دون إلزام الباحث بكتابة التشكيل الكامل على كل حرف في الكلمة.',
        },
      ],
      codeRefs: [
        'src/search/orthographicNormalizer.ts',
        'src/search/mushafRasmMatcher.ts',
        'tests/mushafRasmRules.test.ts',
        'tests/searchDiacriticsAndScopeAcceptance.test.ts',
      ],
    },
    {
      id: 'search-offset-and-overlap',
      heading: '4. خريطة الإحداثيات (`offsetMapping.ts`) ومعالجة التطابقات المتداخلة ومنع العدّ المزدوج',
      paragraphs: [
        'تتم عملية إرجاع النتيجة إلى النص الأصلي عبر مرحلتين حتميتين:',
        '1. ربط إزاحات UTF-16 (`offsetMap` و`rawSpanEnds`): أثناء التطبيع، يسجّل كل محرف في النص المطبّع مؤشرَ بدايته في النص العثماني الخام `rawStart` ومؤشر نهايته `rawEnd` شاملًا ما لحق الحرف من حركات تشكيل ملاصقة. وعند تطابق مقطع `[normStart, normEnd)` في النص المطبّع، يُترجم مباشرة إلى `[offsetMap[normStart], rawSpanEnds[normEnd - 1]]` داخل النص العثماني الأصلي، دون فقدان نقطة واحدة أو حركة.',
        '2. معالجة التداخل ومنع العدّ المزدوج (`deduplicatePhysicalSpans` و`countUniquePhysicalSpans` و`buildHighlightSegments`): عند بحث استعلام متعدد العناصر عبر `/` (مثل `الله / بسم الله` أو تطابقين يلتقيان على نفس الكلمة في آية واحدة)، يحسب المحرك النتائج المفردة لكل عنصر (`TermSearchResult`) بصورة مستقلة، ولكنه في الإحصاء التجميعي للاستعلام (`totalMatches`) يدمج المجالات المتداخلة `[rawStart, rawEnd)` داخل الآية الواحدة (مع خيار `alignToTokenBounds` لمحاذاة حدود الكلمة) حتى لا تُحتسب الكلمة الفيزيائية الواحدة مرتين! وتبقى الكلمات المتجاورة المفصولة بمسافة منفصلة العدّ.',
        'أما في طبقة التلوين البصري (`highlightSpans.ts`): فتُبنى نقاط تقسيم متداخلة تدعم تلوين التطابق المركب مع حفظ قائمة العناصر المشتركة على كل قطعة (`terms` و`termIndex`) وتمرّر لاستعمال CSS Highlight Registry أو `<mark>`.',
      ],
      formulas: [
        {
          label: 'دالة حساب المواضع الفيزيائية الفريدة (Non-overlapping Interval Union)',
          expression: 'UniqueSpans = ∑_{v ∈ Verses} | { MergeIntervals([s_i, e_i) for spans in v) } |',
          variables: [
            { symbol: 's_i, e_i', meaning: 'حدّا البداية والنهاية في ترميز UTF-16 للنص الخام (أو حدود الكلمة عند alignToTokenBounds)' },
            { symbol: 'MergeIntervals', meaning: 'تُدمج فترتان إذا كان s_next < currentEnd، وتُحسبان منفصلتين إذا s_next ≥ currentEnd' },
          ],
        },
      ],
      codeRefs: [
        'src/search/offsetMapping.ts',
        'src/search/queryMatchAggregation.ts',
        'src/search/highlightSpans.ts',
        'tests/comprehensiveQuranSearch.test.ts',
      ],
    },
    {
      id: 'search-exclusions-and-riwayah',
      heading: '5. الاستبعادات والاستعادة، واختلاف النتائج بين حفص وورش',
      paragraphs: [
        'يُنفّذ البحث على متن القراءة النشطة (`reading: "hafs" | "warsh"`). وبسبب الفروق الحقيقية في الرسم واللفظ والعدّ الآياتي بين الروايتين، قد تختلف نتائج الاستعلام ذاته عدداً أو موضعاً بين المصحفين:',
        '• مثال قرائي: البحث عن `يؤمنون` في الوضع الإملائي دون تليين الهمز يعطي عدداً، بينما في ورش تُرسم كثير من الهمزات الساكنة حرف مد من جنس حركة ما قبلها (`يُومِنُونَ` بواو لا بهمز على واو) أو تُرسم كلمات مثل `يأجوج ومأجوج` `ياجوج وماجوج` و`نبي / نبئ`. وبالمثل كلمة `مَٰلِكِ` في حفص مقابل `مَلِكِ` في ورش، أو `وَصَّىٰ` مقابل `أَوْصَىٰ`.',
        '• نظام الاستبعادات: توفّر أدوات البحث طبقتي استبعاد تحفظهما الواجهة في الحالة النشطة: استبعاد على مستوى الصيغة السطحية/المطبّعة (`excludedVariants` / `excludedForms`)، واستبعاد على مستوى الشاهد الموضعي (`excludedInstances` / `excludedOccurrenceIds`)؛ ومع كل نقرة استبعاد أو استعادة تُعاد تصفية الشواهد وحساب `countUniquePhysicalSpans` فوراً دون إعادة فحص المصحف بأكمله.',
      ],
      codeRefs: [
        'tests/warshAyahExtremesParity.test.ts',
        'tests/comparatorDirectModalAndSessionExclusions.test.ts',
      ],
    },
  ],
};
