# تقرير ما قبل الحذف — تدقيق نسخ المشروع

**التاريخ:** 2026-11-13  
**النطاق:** مشروع `Surah Fingerprint Lab` داخل `C:\Users\hicham\Desktop\opencode-version (1)`  
**الهدف:** تحديد النسخة الأحدث والأكمل، وحفظ نسخة احتياطية، ثم حذف النسخ المكررة القديمة فقط.

---

## 1. النسخ المكتشفة

| # | المسار | النوع | الحالة |
|---|---|---|---|
| 1 | `C:\Users\hicham\Desktop\opencode-version (1)\` | تطبيق كامل في الجذر | **النسخة المرشحة للاعتماد** |
| 2 | `C:\Users\hicham\Desktop\opencode-version (1)\surah-clean\` | نسخة كاملة سابقة من التطبيق | مرشحة للحذف بعد الحفظ والتحقق |

لا توجد نسخ أخرى كاملة داخل المشروع:

- لا يوجد سوى ملفي `package.json` خارج `node_modules`: في الجذر و`surah-clean`.
- لا يوجد سوى مجلدي `src` رئيسيين: `src` و`surah-clean\src`.
- لا توجد مجلدات `dist` أو `build` أو `node_modules` حالية.
- لا توجد مستودعات Git داخل الجذر أو داخل `surah-clean`.
- لا توجد مجلدات نسخ احتياطي داخلية أخرى.

---

## 2. مقارنة المعايير الثمانية المطلوبة

| المعيار | الجذر | `surah-clean` | الحكم |
|---|---|---|---|
| 1. المحرك المركزي بنمطي `orthographic` و`mushaf_rasm` | موجود في `src/search/` مع `SearchMode = 'orthographic' \| 'mushaf_rasm'` | غير موجود؛ يستخدم `conservative_orthographic` و`exact_plain` و`broad_normalized` وغيرها | **الجذر** |
| 2. قواعد التطبيع الإملائي الست المستقلة | `OrthographicRulesConfig` يضم: `unifyAlef`, `unifyHamzaSeats`, `unifyTaaMarbutaAndHaa`, `unifyAlifMaqsuraAndYaa`, `ignoreDiacriticsAndMarks`, `matchScope` | لا يوجد هذا العقد ولا لوحة القواعد الست | **الجذر** |
| 3. تتبع الإزاحات ومصدر المطابقة | `offsetMapping.ts` + `MatchProvenance` بإحداثيات UTF-16 خام | يوجد `offsetMapping.ts` قديم داخل `experimental/search-core` لكنه تابع للمحرك القديم | **الجذر** |
| 4. إدارة الإعدادات المسبقة وحفظها | `presetsStorage.ts` + `useUnifiedSearchState.ts` + 3 إعدادات مدمجة وحفظ مخصص في `localStorage` | لا يوجد نظام Presets للنمطين الجديدين | **الجذر** |
| 5. واجهات البحث المشتركة الجديدة | `SearchModeControl.tsx` + `OrthographicSettingsPanel.tsx` + hook موحد | `UnifiedSearchPanel.tsx` قديم مرتبط بـ`experimental/search-core` | **الجذر** |
| 6. ترحيل أدوات التطبيق إلى المحرك الموحد | جميع مكونات البحث المستخدمة تستورد `getSharedSearchEngine` من `src/search` | المكونات تستورد `getSharedSearchAdapter` أو `createUnifiedTextMatcher` من `experimental/search-core` | **الجذر** |
| 7. إزالة الاعتماد على المحركات القديمة | لا توجد مسارات `src/experimental` ولا `arabicRoots` ولا `wordComparisonMetrics` داخل `src` | تعتمد بالكامل على `experimental/search-core` و`arabicRoots` و`wordComparisonMetrics` | **الجذر** |
| 8. اختبارات المحرك الجديد واختبارات الحراسة | `tests/unifiedSearchCore.test.ts` — 12 اختبارًا تشمل النمطين والقواعد الست والإزاحات والسقف والحراسة المعمارية | لا يوجد اختبار للنمطين الجديدين؛ توجد اختبارات المحرك القديم فقط | **الجذر** |

**النتيجة:** الجذر يستوفي 8/8، و`surah-clean` يستوفي 0/8 من منظومة البحث الجديدة.

---

## 3. أدلة إضافية على أن الجذر هو الأحدث

1. **اختبار الحراسة المعمارية في الجذر** (`tests/unifiedSearchCore.test.ts:560`) يمنع صراحةً وجود:
   - `src/experimental`
   - `src/components/CandidateReviewModal.tsx`
   - `src/utils/arabicRoots.ts`
   - `src/utils/arabicSearch.ts`
   - `src/utils/wordComparisonMetrics.ts`
   - ورموز `lemma_affixes`, `root_derivatives`, `extended_exploratory`, `ShadowMode`, `SearchFeatureFlags` وغيرها.

   و`surah-clean` يحتوي على كل هذه المسارات والرموز تقريبًا، أي أنه نسخة **ما قبل** تطبيق اختبار الحراسة.

2. **خطة إعادة البناء الأخيرة** في `.aistudio/artifacts/brain/f5531b3f.../implementation_plan.md` بتاريخ 2026-11-13 تنص على:
   - بناء `SearchMode = 'orthographic' | 'mushaf_rasm'`.
   - بناء `OrthographicNormalizer` و`MushafRasmMatcher` و`SpanOffsetBuilder`.
   - إلغاء سقف `10,000`.
   - حذف `experimental/search-core` و`arabicRoots` و`wordComparisonMetrics` و`CandidateReviewModal`.
   - ترحيل `QuranReader` و`QuranicPositionExplorer` و`WordComparatorLab` وغيرها.

   والجذر يطابق هذه الخطة، بينما `surah-clean` هو الحالة السابقة التي تصفها الخطة بأنها مصدر المشكلات.

3. **مقارنة الملفات:**
   - 44 ملفًا موجود فقط في `surah-clean`، وكلها تقريبًا إما محرك قديم أو اختبارات ترحيل قديمة أو واجهات قديمة.
   - 15 ملفًا موجود فقط في الجذر، وكلها إما ملفات المحرك الجديد (`src/search/*`)، أو واجهات الإعدادات الجديدة، أو اختبار المحرك الجديد، أو خطة إعادة البناء.
   - 65 ملفًا مشتركًا مختلفًا، والنسخة الجذرية فيها هي التي تستورد المحرك الجديد، بينما نسخة `surah-clean` تستورد المحرك القديم.

4. **عقود الأنواع في الجذر:**
   - `src/search/types.ts` يقيّد النمط بنمطين فقط.
   - `src/types.ts` يعرّف `matchMode: 'orthographic' | 'mushaf_rasm'`.
   - `src/utils/quranicPositionIndex.ts` يقيّد `WordSearchMatchType` بالنمطين الجديدين.

---

## 4. الملفات الفريدة في `surah-clean` — قرار الترحيل

| الملف | الوظيفة | القرار |
|---|---|---|
| `src/experimental/search-core/**` | محرك البحث القديم متعدد الأنماط | **لا يُرحّل** — مستبدل بالكامل، وممنوع باختبار الحراسة |
| `src/components/UnifiedSearchPanel.tsx` | لوحة نتائج مرتبطة بالمحرك القديم | **لا تُرحّل** — تعتمد واجهات قديمة؛ الجذر يملك `SearchModeControl` و`OrthographicSettingsPanel` |
| `src/components/CandidateReviewModal.tsx` | مراجعة مرشحات البحث الاستكشافي القديم | **لا يُرحّل** — ممنوع صراحةً في اختبار الحراسة |
| `src/utils/arabicRoots.ts` | جدول جذور للبحث القديم | **لا يُرحّل** — غير مستخدم في الجذر، وممنوع |
| `src/utils/arabicSearch.ts` | تطبيع/بحث نصي قديم | **لا يُرحّل** — مستبدل بـ`src/search` |
| `src/utils/wordComparisonMetrics.ts` | مقاييس ومطابقة قديمة | **لا يُرحّل** — مستبدل بـ`wordComparisonUnified.ts` |
| `src/utils/arabicOrthography.ts` | مساعدات رسم قديمة | **لا يُرحّل** — غير مستخدم في الجذر |
| `tests/experimentalSearchCore.test.ts` | اختبار المحرك القديم | **لا يُرحّل** — يختبر واجهات محذوفة |
| `tests/experimentalShadowValidation.test.ts` | اختبار ظل قديم | **لا يُرحّل** |
| `tests/extendedExploratorySearch.test.ts` | بحث استكشافي قديم | **لا يُرحّل** |
| `tests/mutashabihatMigration.test.ts` | اختبار ترحيل قديم | **لا يُرحّل** |
| `tests/quranReaderMigration.test.ts` | اختبار ترحيل قديم | **لا يُرحّل** |
| `tests/rhymeVersesPilotMigration.test.ts` | اختبار ترحيل قديم | **لا يُرحّل** |
| `tests/searchNormalizationParity.test.ts` | تكافؤ المحرك القديم | **لا يُرحّل** — الجذر يملك اختبار النمطين الجديد |
| `tests/searchRegressionComprehensive.test.ts` | انحدار المحرك القديم | **لا يُرحّل** |
| `tests/unifiedSearchRecall.test.ts` | استدعاء المحرك القديم | **لا يُرحّل** |
| `tests/unifiedSearchDisplayAndTools.test.ts` | عرض المحرك القديم | **لا يُرحّل** |
| `tests/wordComparator.test.ts` | يعتمد `wordComparisonMetrics` القديم | **لا يُرحّل** |
| `tests/quranicPositionSearch*.test.ts` | تعتمد `lemma_affixes` وواجهات قديمة | **لا تُرحّل** |
| `tests/quranicPositionPagination.test.ts` | تعتمد `index.searchWords(..., 'lemma_affixes')` المحذوف | **لا تُرحّل** — واجهة قديمة غير متوافقة |
| `AUDIT_REPORT_AR.md` | تقرير تدقيق تاريخي للمحرك القديم | **لا يُنقل إلى المشروع النشط** — يبقى في النسخة الاحتياطية |

**ملاحظة:** لا توجد في `surah-clean` تعديلات حديثة فريدة على المحرك الجديد؛ لأن المحرك الجديد غير موجود فيه أصلًا.

---

## 5. النسخة المعتمدة

**المسار المعتمد:**

```
C:\Users\hicham\Desktop\opencode-version (1)
```

**سبب الاعتماد:** هي النسخة الوحيدة التي تحتوي على منظومة البحث الجديدة كاملة ومترابطة، وتطابق خطة إعادة البناء الأخيرة، وتحتوي على اختبار حراسة يمنع عودة المحركات القديمة.

---

## 6. الملفات التي ستُحذف

```
C:\Users\hicham\Desktop\opencode-version (1)\surah-clean\
```

كامل المجلد، بعد:

1. إنشاء نسخة احتياطية خارج المشروع.
2. التحقق من أن الجذر يبني ويعمل.
3. تشغيل اختبار المحرك الجديد.
4. التأكد من عدم وجود أي استيراد من `surah-clean` في الجذر.

---

## 7. خطة التحقق قبل الحذف

1. أخذ نسخة احتياطية كاملة إلى مسار خارج المشروع.
2. تثبيت الاعتماديات في الجذر.
3. تشغيل `tests/unifiedSearchCore.test.ts` منفردًا.
4. تشغيل `npm run lint` (أي `tsc --noEmit`).
5. تشغيل `npm run build`.
6. تشغيل الحزمة الكاملة وتسجيل أي إخفاقات معروفة.
7. بعد نجاح البناء والاختبار المحوري، يُحذف `surah-clean`.
8. إعادة فحص الاستيرادات والنسخ المتداخلة بعد الحذف.

---

## 8. ما لن يُحذف

- بيانات المصحف: `src/data/quranCorpus.json` و`src/data/madani/quranCorpus_madani.json` وجميع ملفات البيانات القرآنية.
- محرك البحث الجديد `src/search/**`.
- واجهات البحث الجديدة واختبارها.
- جميع الاختبارات الأخرى، حتى التي فيها إخفاقات معروفة موثقة.
- الخوارزميات التحليلية المستخدمة فعليًا مثل `quranicPositionIndex.ts`, `lexicalFilters.ts`, `lexicalMetrics.ts`, `statisticalStandardsEngine.ts`.
- ملفات التشغيل والبناء والتوزيع.

---

## 9. نتيجة التنفيذ بعد الحذف

### النسخة الاحتياطية

- **المسار:** `C:\Users\hicham\Desktop\opencode-version-backup-20261113-023340`
- **عدد الملفات:** 854
- **الحجم:** 49.19 MB
- **التحقق:** 0 ملف مفقود، 0 بصمة مختلفة (SHA-256 لكل الملفات).
- **مسار مرجعي مختصر:** `C:\Users\hicham\Desktop\opencode-version-backup-LATEST.txt`

### ما حُذف

```
C:\Users\hicham\Desktop\opencode-version (1)\surah-clean\
```

حُذف كامل المجلد بعد التحقق من النسخة الاحتياطية ومن نجاح الجذر في `lint` والبناء واختبار المحرك.

### ما نُقل من النسخة القديمة

**لا شيء.** لم توجد أي تعديلات حديثة فريدة في `surah-clean`؛ كل ملفاته الفريدة كانت إما محرك البحث القديم، أو واجهات مرتبطة به، أو اختبارات ترحيل قديمة، أو جداول جذور/تطبيع مستبدلة. النسخة الاحتياطية تحتفظ بها جميعًا للرجوع التاريخي.

### الملفات التي احتُفظ بها

- `src/search/**` بالكامل (المحرك الجديد).
- `src/components/search/SearchModeControl.tsx` و`OrthographicSettingsPanel.tsx`.
- `src/hooks/useUnifiedSearchState.ts`.
- `tests/unifiedSearchCore.test.ts`.
- جميع بيانات المصحف حفص وورش.
- جميع الاختبارات الأخرى والخوارزميات التحليلية.
- ملفات البناء والتشغيل وElectron.

### نتائج التحقق النهائي

| الفحص | النتيجة |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **ناجح** |
| `npm run build` | **ناجح** — 3,169 module، الحزمة الرئيسية 12,006.85 kB (2,414.69 kB gzip)، مع تحذير حجم فقط |
| `tests/unifiedSearchCore.test.ts` | **12/12 ناجح** |
| الحزمة الكاملة | **530 اختبارًا: 504 ناجح / 26 فاشلًا معروفًا** |
| خادم التطوير | **HTTP 200** على `http://127.0.0.1:3000`، وصفحة `index.html` تحتوي `id="root"` |
| فحص التكرار | `package.json` واحد، مجلد `src` واحد، لا ملفات محرك قديم في `src` |
| فحص الاستيرادات | لا استيرادات إلى `surah-clean` أو `experimental/search-core` في كود التطبيق |

### ملاحظات

- الإخفاقات الـ26 ليست في محرك البحث، وهي موثقة في `KNOWN_ISSUES.md`.
- `dist/` و`node_modules/` مولّدان حديثًا، ولم يُحذفا لأنهما ناتج التثبيت والبناء الحاليين وليسا نسخًا قديمة.
- `CANONICAL_MANIFEST.json` ملف تاريخي سابق لإعادة البناء، ولم يُعد إنشاؤه في هذه المهمة.
- تم تحديث `README.md` و`METHODOLOGY.md` و`KNOWN_ISSUES.md` و`CANONICAL_BASELINE.md` لتشير إلى المحرك ثنائي النمط والواقع الحالي.

### المسار النهائي للعمل

```
C:\Users\hicham\Desktop\opencode-version (1)
```

### أوامر التشغيل

```bash
npm run dev
npm run lint
npm test
npm run build
```
