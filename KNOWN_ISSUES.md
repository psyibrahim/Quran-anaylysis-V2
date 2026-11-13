# الإخفاقات المعروفة — Known Issues

**آخر تحديث:** 2026-11-13  
**النسخة المعتمدة:** جذر المشروع بعد حذف `surah-clean`  
**الغرض:** توثيق الإخفاقات الحالية بدقة، وفصلها عن محرك البحث المركزي الجديد.

## 1. حالة الاختبارات

| البند | النتيجة |
|---|---:|
| ملفات الاختبار | 63 |
| إجمالي الاختبارات | 530 |
| ناجح | 504 |
| فاشل | 26 |
| اختبارات محرك البحث `tests/unifiedSearchCore.test.ts` | **12/12 ناجح** |
| `npm run lint` (`tsc --noEmit`) | **ناجح** |
| `npm run build` | **ناجح** مع تحذير حجم الحزمة |

الإخفاقات الـ26 الحالية كلها في توقعات واجهات أو أوضاع عرض قديمة، ولا يوجد أي فشل في محرك البحث المركزي أو قواعد التطبيع أو بيانات المصحف.

## 2. الإخفاقات الحالية

| الملف | العدد | السبب المختصر | الحالة |
|---|---:|---|---|
| `tests/independentVerseEndings.test.ts` | 4 | يتوقع `analysis.exactEndings` غير المتوفر في المحرك الحالي | مفتوح |
| `tests/letterClassificationAndLaamAlif.test.ts` | 1 | يستورد `BAA_DOTLESS_CATEGORY` غير الموجود في `statisticalStandardsEngine` | مفتوح |
| `tests/lexicalHizbSimulator114Surahs.test.ts` | 1 | واجهة محاكي قديمة؛ `undefined.length` | مفتوح |
| `tests/lexicalSurahSimulatorPopupCompact.test.ts` | 1 | واجهة منبثقة قديمة؛ `undefined.find` | مفتوح |
| `tests/overlayPhase4Group3.test.ts` | 1 | يتوقع تخطيطًا قديمًا (`p-3 sm:p-4 space-y-2.5`) | مفتوح |
| `tests/overlaySystemE2E.test.ts` | 2 | يتوقع تسجيل `MathTooltip` عبر `useOverlayRegistration` | مفتوح |
| `tests/quranReaderAndComparatorResponsiveFixes.test.ts` | 1 | يتوقع تخطيط مبدّل النمط القديم بدل `SearchModeControl` الجديد | مفتوح |
| `tests/similarityClustersDynamicPresets.test.ts` | 1 | توقع عدد بروفايلات قديم (18 مقابل 17) | مفتوح |
| `tests/similarityMatrixColorAndTooltip.test.ts` | 1 | توقعات عرض/تلميح قديمة | مفتوح |
| `tests/similarityMatrixVerseEndingsAlignment.test.ts` | 4 | توقعات محاذاة نهايات آيات قديمة | مفتوح |
| `tests/standardsLibraryReorganization.test.ts` | 1 | يتوقع 17 فئة طرفية بدل 18 | مفتوح |
| `tests/verseEndingsLabRedesign.test.ts` | 3 | يتوقع أوضاع عرض Atlas/Ribbon قديمة | مفتوح |
| `tests/verseOpenings.test.ts` | 1 | يتوقع معيار `verse_openings` في `SIMILARITY_CRITERIA` | مفتوح |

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
