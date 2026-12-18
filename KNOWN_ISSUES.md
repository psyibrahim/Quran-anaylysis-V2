# الإخفاقات المعروفة — Known Issues

**آخر تحديث:** 2026-12-18  
**النسخة المعتمدة:** جذر المشروع بعد حذف `surah-clean`  
**الغرض:** توثيق الإخفاقات الحالية بدقة، وفصلها عن محرك البحث المركزي الموحّد.

## 1. حالة الاختبارات

| البند | النتيجة |
|---|---:|
| ملفات الاختبار في `tests/` | **176** |
| الملفات المجتازة بالكامل | **158 / 176** |
| الملفات التي تحوي إخفاقات قائمة | **18 / 176** |
| إجمالي الاختبارات المقاسة (بعد الإضافات الأخيرة) | **1,304** (1,276 ناجح / 28 فاشل / 0 متخطى / 0 ملغى) |
| حزمة التحقق المركزية المستهدفة (12 ملفاً) | **88 / 88 ناجح (0 فاشل)** |
| `npx tsc --noEmit` | **ناجح (0 أخطاء)** |
| `npx vite build` | **ناجح** مع تحذير حجم الحزمة |

الإخفاقات الـ28 الحالية محصورة في 18 ملف اختبار لتوقعات واجهات/تخطيط قديمة أو اختبارات DOM/React (`getClientRects` / `window` async) أو عقود معايير تاريخية، ولا يوجد أي فشل في محرك البحث المركزي أو قواعد التطبيع أو بيانات المصحف.

## 2. الإخفاقات الحالية (18 ملفاً من أصل 176)

| الملف | السبب المختصر الموثق من التشغيل الكامل | الحالة |
|---|---|---|
| `tests/goldenRatioStandardsIntegration.test.ts` | إخفاق فرعي واحد في تكامل معايير النسبة الذهبية | مفتوح |
| `tests/labsNavigationVerification.test.ts` | إخفاقان في توقعات شريط التنقل والمختبرات بعد التنظيم الحديث | مفتوح |
| `tests/lexicalSurahSimulatorPopupCompact.test.ts` | توقع تخطيط منبثق قديم في محاكي السورة | مفتوح |
| `tests/navbarConsolidationAndOpeningsMove.test.ts` | يتوقع تعريف `LAB_GROUPS` بالموضع القديم بدل `labCatalog.ts` | مفتوح |
| `tests/overlayPhase4Group3.test.ts` | يتوقع تخطيطًا قديمًا (`p-3 sm:p-4 space-y-2.5`) | مفتوح |
| `tests/overlaySystemE2E.test.ts` | إخفاق واحد في توقعات نظام النوافذ المنبثقة | مفتوح |
| `tests/phase2a2AuditFixes.test.ts` | `TypeError: element.getClientRects is not a function` في بيئة DOM بدون متصفح | مفتوح |
| `tests/quranReaderAndComparatorResponsiveFixes.test.ts` | يتوقع تخطيطاً قديماً للقارئ والمقارن | مفتوح |
| `tests/responsiveLayoutArchitecture.test.ts` | 3 إخفاقات في توقعات تخطيط العرض المتجاوب | مفتوح |
| `tests/similarityClustersDynamicPresets.test.ts` | توقع عدد بروفايلات قديم (18 مقابل 17) | مفتوح |
| `tests/standardsLibraryReorganization.test.ts` | يتوقع 17 فئة طرفية بدل 18 | مفتوح |
| `tests/surahDetailModalHooksOrder.test.ts` | `ReferenceError: window is not defined` غير متزامن بعد انتهاء الاختبار | مفتوح |
| `tests/unifiedTwoCategoryTypography.test.ts` | إخفاقان في توقعات عقد الخطوط الموحّد | مفتوح |
| `tests/verseOpenings.test.ts` | حُسم بقرار معماري: يبقى `verseOpeningsEngine.ts` محركاً مستقلاً لمطالع الآيات غير مفعّل في الواجهة وخارج `SIMILARITY_CRITERIA` و`composite` | مغلق |
| `tests/wave1Batch3Lifecycle.test.ts` | إخفاقان في اختبارات دورة الحياة للدفعة القديمة | مفتوح |
| `tests/wave2Batch2CountingUnification.test.ts` | إخفاق واحد (`SahabaClustersCharts` في محاذاة التسميات/العد) | مفتوح |
| `tests/wordAndUnitConsistency.test.ts` | اختلاف توقع `deepStrictEqual` بعد الحقل `splitKind` (انظر القسم 6) | مفتوح |
| `tests/wordFrequenciesUI.test.ts` | يتوقع تسجيل `word-frequencies` في مجموعة التشابه بشريط التنقل | مفتوح |

*(ملاحظة تحديث: اختبارات `independentVerseEndings.test.ts` و`letterClassificationAndLaamAlif.test.ts` و`lexicalHizbSimulator114Surahs.test.ts` و`similarityMatrixColorAndTooltip.test.ts` و`similarityMatrixVerseEndingsAlignment.test.ts` و`verseEndingsLabRedesign.test.ts` التي كانت مسجلة في لقطة `2026-11-13` أصبحت **ناجحة بالكامل** في التشغيل الشامل الحالي.)*

## 3. ملاحظات على اختبارات لم تعد موجودة

الاختبارات التالية كانت تخص المحرك القديم أو مراحل الترحيل، وقد حُذفت مع النسخة المكررة `surah-clean`، ولم تعد جزءًا من المشروع:

- `tests/searchNormalizationParity.test.ts`
- `tests/experimentalSearchCore.test.ts`
- `tests/experimentalShadowValidation.test.ts`
- `tests/extendedExploratorySearch.test.ts`
- `tests/mutashabihatMigration.test.ts`
- `tests/quranReaderMigration.test.ts`
- `tests/rhymeVersesPilotMigration.test.ts`
- `tests/searchRegressionComprehensive.test.ts`
- `tests/unifiedSearchRecall.test.ts`
- `tests/unifiedSearchDisplayAndTools.test.ts`

بديلها الحالي هو `tests/unifiedSearchCore.test.ts`، إضافة إلى اختبار الحراسة المعمارية داخله.

## 4. ما ليس مشمولًا في الإخفاقات

- أخطاء TypeScript أو البناء: `npm run lint` و`npm run build` ناجحان حاليًا.
- اختلافات تقريب المصفوفة: موثقة في `METHODOLOGY.md` (فرق أقصى 0.000235–0.000248 حسب مسار الحساب).
- قيود الإحصاء الاستدلالي: موثقة في `METHODOLOGY.md` القسم 9.
- تحذير حجم الحزمة الرئيسية (حوالي 12 MB، 2.4 MB gzip): تحذير أداء وليس فشل بناء، ويحتاج تقسيمًا لاحقًا.
- تقييم جودة الاستدعاء (Precision/Recall) على مجموعة ذهبية: لم يُنجز بعد، وهو خارج نطاق تنظيف النسخ.

## 5. قاعدة التعامل مع الإخفاقات

لا تُعدّل نتائج محرك البحث أو قواعد التطبيع أو بيانات المصحف لتمرير اختبار واجهة قديم. تُحدَّث الاختبارات القديمة أو تُحذف فقط بعد التحقق من أن السلوك الجديد هو السلوك المعتمد.

---

## 6. المشكلات المعروفة والمؤجلة عند إغلاق المرحلة 2C — الموجة الثانية (2026-11-29)

اعتُمد إغلاق **المرحلة 2C — الموجة الثانية** رسمياً بتاريخ **2026-11-29** مع تسجيل الإخفاقات الثلاثة التالية كحالات معروفة/مؤجلة مستقلة (لم تُصلح في هذه المرحلة ولا تؤثر على مخرجات الموجة الثانية):

| الملف والموضع | التوصيف المستقل | النطاق والسبب | الحالة |
|---|---|---|---|
| `tests/searchExactHighlight.test.ts` — الاختبار #7 (سطر `248`) | تم التحقق من اجتياز الاختبار (`10/10`) وإصدار عنصر `WordOccurItem` واحد يحوي موضعَي `matchSpans` منفصلين لحرف «م» في «مُحَمَّد» (`48:29`) | يُدمج التطابق المتعدد داخل الكلمة عبر `mergeSpanIntoOccurItem` و`matchedItemByKey` في `src/search/wordComparisonUnified.ts` دون تعديل الكود في جولة الإغلاق | مغلقة (2026-12-18) |
| `tests/wordAndUnitConsistency.test.ts` — الاختبار #3 (سطر `125`) | اختلاف توقع `deepStrictEqual` في مخرجات `tokenizeStatisticalUnitsDetailed` (`7/8` ناجح) | عدم تحديث توقع الاختبار القديم بعد إضافة الحقل الاختياري `splitKind` (`'morphological_clitic' \| undefined`)؛ سلوك `morphological_clitics` نفسه مجتاز في `morphologicalCliticsTokenization.test.ts` (`6/6`) | مفتوح (مؤجل) |
| `tests/letterClassificationAndLaamAlif.test.ts` — (سطر `11`) | كان يفشل تاريخياً لاستيراده `BAA_DOTLESS_CATEGORY`؛ **تم التحقق من اجتيازه في التشغيل الشامل الحالي** إلى جانب `statisticalCategoriesNew.test.ts` | مغلقة (مُتحقَّق منها 2026-12-18) |

---

## 7. الحالة والقيود المنهجية المعروفة عند إغلاق المرحلة 2B — محرك الوحدات الصوتية (2026-12-03)

اعتُمد الإغلاق الرسمي للمرحلة **2B** في محرك الوحدات الصوتية (`src/utils/phoneticUnits.ts`) بتاريخ **2026-12-03** بعد إتمام الدفعات `2B-1` و`2B-2` و`2B-3` و`2B-4` (انظر `METHODOLOGY.md`، القسم 15).

### 7.1 الحالة الرسمية للمراحل بعد الإغلاق
- **المرحلة الأولى:** مغلقة.
- **المرحلة 2A:** مراجعتها التشخيصية مكتملة.
- **المرحلة 2B:** مغلقة بالكامل بعد أربع دفعات (`2B-1`، `2B-2`، `2B-3`، `2B-4`).
- **نطاق 2B الحالي:** لا توجد حالياً دفعة إصلاح مفتوحة ضمن نطاق `2B`.
- **المرحلة التالية:** لم تبدأ، وليست قيد التنفيذ.

### 7.2 خلاصة التحقق الموثقة عند الإغلاق
- `tests/phoneticUnits.test.ts`: **36/36** ناجح.
- `tests/phonetics*.test.ts`: **88/88** ناجح.
- `npx tsc --noEmit`: **ناجح**.
- `npx vite build`: **ناجح**.
- إعادة فحص الحالات الـ **176**: بقيت الصوامت غير محسومة، واستُعيدت **127 وحدة صوتية تابعة** كانت تسقط سابقاً.
- تحليل السور الـ **114** كاملاً: لم تتغير مخرجاته وعداداته نتيجة إصلاح `2B-4`.
- هذه النتائج تتحقق من سلوك المحرك على وحدات صوتية مستنتجة من النص القرآني المشكول، ولا تُقدَّم بوصفها إثباتاً لصحة جميع أحكام التجويد أو النطق الفعلي.

### 7.3 القيود والملاحظات المنهجية المعروفة (تبقى سارية بعد الإغلاق)
- عدم حسم التصنيف عند غياب السياق أو الدليل الكافي.
- عدم تحويل `unresolved` إلى صامت محقق بالتخمين.
- الفصل بين السكون الأصلي والسكون العارض.
- عدم إثبات الغنة أو التداخل الخيشومي دون دليل.
- عدم الخلط بين التمثيل النصي الصوتي وقياس الأداء الصوتي الفعلي.
- عدم اعتبار إغلاق المرحلة `2B` اكتمالاً نهائياً لكل مسائل التحليل الصوتي.

---

## 8. سجل إغلاق إصلاحات محرك البحث الموحّد وفلاتر النص القرآني (2026-12-18)

اعتُمد إغلاق موجة إصلاحات **محرك البحث الموحّد وفلاتر النص القرآني** (8 بنود) بتاريخ **2026-12-18**، مع التأكيد أن مرحلة **«إعادة التصميم» لم تبدأ** بعد.

### 8.1 ملخص البنود الثمانية المغلقة

| # | المحور | ملخص الإغلاق الموثق | الحالة |
|---:|---|---|---|
| 1 | محلل الاستعلام (`queryParser`) ومستهلكوه | توحيد مسار الفاصل `/` ورفض الأجزاء الفارغة وحفظ `termBoundaryModes` لكل مقطع، وتحديث `MethodologyReferencePage` (ومرشحات النصوص الأكاديمية) لمعالجة الفواصل والشرطات مثل `جينسن / الشرطة المائلة` وتمرير `termBoundaryModes` من `QuranReader` | مغلق |
| 2 | مصدر حالة البحث الموحّد (`unifiedSearchStore`) | مخزن خارجي مشترك عبر `useSyncExternalStore` وحفظ `searchMode` بمفتاح `surah_lab_active_search_mode_v1` | مغلق |
| 3 | دقة أسباب التصنيف (`classifyMatchWithEngine` و`groupAndClassifyMatches`) | إبطال فعلي لقاعدة `ignoreDiacriticsAndMarks`، وتمرير `boundaryMode` و`termBoundaryModes` لكل مقطع، وتبسيط شرط `rasm_harakat_ignored` وتشديد اختبارات `matchClassificationReasons` | مغلق |
| 4 | عقد `maxReturnedMatches` مع `termResults[].matches` | قصّ المجموعات الجزئية بدقة مع الحفاظ على دقة الإحصاءات وتطبيع القيم غير المنتهية والسالبة والصفرية | مغلق |
| 5 | فلاتر النص القرآني النشطة | توحيد فلاتر النص القرآني النشطة في المكونات الخمسة (`PrimeVersesSection`، `PrimeWordsSection`، `PrimeLettersSection`، `ConnectedSurahPrimeReader`، `MutashabihatLab`) | مغلق |
| 6 | منطق المطابقة في `verseWordBreakdownEngine` | توحيد قرار المطابقة الإملائي وخنجرية رسم المصحف مع المحرك المركزي عبر `buildBreakdownSearchOptions`، والتحقق من تكافؤ حفص وورش ومتعدد الفواصل `/` | مغلق |
| 7 | حوكمة الاستثناءات العثمانية وكاش `orthoCache` | توثيق وتجميع الاستثناءات العثمانية في `orthographicNormalizer.ts`، وإضافة `serializeNormalizationRulesSignature` في `presetsStorage.ts`، وحراسة مشاركة الكاش وحدّ LRU في `searchEngine.ts` | مغلق |
| 8 | إغلاق `tests/searchExactHighlight.test.ts` #7 | التحقق الفعلي يثبت اجتياز الاختبار (`10/10`) ودمج `matchSpans` في `WordOccurItem` عبر `mergeSpanIntoOccurItem` و`matchedItemByKey` في `src/search/wordComparisonUnified.ts` | مغلق |

### 8.2 ملاحظات متابعة غير معطِّلة مؤجلة للمرحلة التالية
- تكرار مفاتيح التخزين في `STORAGE_KEYS_TO_SYNC` (`src/hooks/unifiedSearchStore.ts`).
- تهيئة المخزن داخل جسم الخطاف (`useUnifiedSearchState.ts`).
- الفروع الخاصة في `affixes` بمنطق تفصيل الكلمات (`src/utils/verseWordBreakdownEngine.ts`).
- كون `ReadonlySet` حماية وقت تصريف TypeScript فقط.

### 8.3 خلاصة التحقق عند الإغلاق (بمخرجات التشغيل الفعلي الكامل)
- **التحقق الشامل لجميع ملفات `tests/` (176 ملفاً):** اجتاز **158/176** ملفاً بالكامل (**1,276** ناجح / **28** فاشل مسبقاً في 18 ملفاً مبينة في القسم 2 / **0** متخطى / **0** ملغى، مع **0 تراجعات**).
- **حزمة الاختبارات المركزية للبنود الثمانية (12 ملفاً):** `searchExactHighlight`، `matchClassificationReasons`، `orthographicExceptionsAndCacheGovernance`، `activeModeQuranTextFilters`، `unifiedSearchStateStore`، `localTextFiltersNormalization`، `multiTermTrailingSpaceBoundary`، `trailingSpaceUniversalAcceptance`، `unifiedQuerySemanticsContract`، `unifiedSearchCore`، `verseWordBreakdownInteractive`، و`verseWordBreakdownParity` — **88/88 ناجح (0 فاشل)**.
- **التصريف والبناء:** اجتاز `npx tsc --noEmit` (**0 أخطاء**) و`npx vite build` بنجاح.
- **الحالة التالية:** مرحلة **«إعادة التصميم» لم تبدأ**.
