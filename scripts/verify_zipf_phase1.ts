import { toCanonicalLexicalLemma, cleanQuranicWord } from '../src/utils/arabic';
import { analyzeSurahLexiconAdvanced, clearLexicalMetricsCache } from '../src/utils/lexicalMetrics';
import { QuranSurahCorpus } from '../src/types';

interface TestCaseResult {
  name: string;
  passed: boolean;
  details: string;
}

const results: TestCaseResult[] = [];

function assert(condition: boolean, name: string, details: string) {
  results.push({
    name,
    passed: condition,
    details
  });
  const symbol = condition ? '✓' : '✗';
  console.log(`${symbol} [${name}]: ${details}`);
}

console.log('====================================================');
console.log('🧪 بدء تشغيل اختبارات القبول للمرحلة الأولى: أداة منحنى زيف');
console.log('====================================================\n');

// 1. فحص الكلمات السليمة التي لا يجوز أن تفقد حروفها الأصلية
console.log('--- 1. اختبار صيانة الكلمات الأصيلة ومنع التشويه المعجمي ---');
const intrinsicTestWords = [
  { raw: 'فاكهة', expected: 'فاكهة' },
  { raw: 'فاحشة', expected: 'فاحشة' },
  { raw: 'فطرة', expected: 'فطرة' },
  { raw: 'لطيف', expected: 'لطيف' },
  { raw: 'باطل', expected: 'باطل' },
  { raw: 'وسوس', expected: 'وسوس' },
  { raw: 'وجفت', expected: 'وجفت' },
  { raw: 'وبال', expected: 'وبال' },
  { raw: 'فَٰكِهَةٌ', expected: 'فاكهة' },
  { raw: 'فَٰحِشَةً', expected: 'فاحشة' },
  { raw: 'فِطْرَتَ', expected: 'فطرة' }
];

intrinsicTestWords.forEach(tc => {
  const lemma = toCanonicalLexicalLemma(tc.raw);
  const clean = cleanQuranicWord(tc.raw);
  assert(
    lemma === tc.expected,
    `صيانة كلمة (${tc.raw})`,
    `الناتج: "${lemma}" | المتوقع: "${tc.expected}"`
  );
  assert(
    clean === tc.expected,
    `تنظيف محافظ لكلمة (${tc.raw})`,
    `الناتج: "${clean}" | المتوقع: "${tc.expected}"`
  );
});

// 2. فحص كلمات تبدأ بحروف قد تعامل خطأً على أنها سوابق عطف أو جر (واو، فاء، باء، لام)
console.log('\n--- 2. اختبار الكلمات المبدوءة بحروف عطف أو جر متصلة ---');
const prefixedWords = [
  { raw: 'والشمس', expected: 'والشمس' },
  { raw: 'فويل', expected: 'فويل' },
  { raw: 'بالحق', expected: 'بالحق' },
  { raw: 'للناس', expected: 'للناس' }
];

prefixedWords.forEach(tc => {
  const lemma = toCanonicalLexicalLemma(tc.raw);
  assert(
    lemma === tc.expected,
    `صيانة سوابق (${tc.raw}) في الصيغة المعجمية الحذرة`,
    `الناتج: "${lemma}" | المتوقع: "${tc.expected}" (لم يتم بتر أي حرف)`
  );
});

// 3. فحص مدخل فارغ أو لا يحتوي على كلمات صالحة
console.log('\n--- 3. اختبار المدخلات الفارغة وغير الصالحة ---');
clearLexicalMetricsCache();
const emptySurah: QuranSurahCorpus = {
  number: 999,
  name: 'اختبار فارغ',
  ayahs: [
    { numberInSurah: 1, textUthmani: '   ' },
    { numberInSurah: 2, textUthmani: '... ،، ؟؟ ۞ ۩' }
  ]
};
const emptyRes = analyzeSurahLexiconAdvanced(emptySurah, false, true);
assert(
  emptyRes.totalTokens === 0,
  'المدخل الفارغ: totalTokens = 0',
  `العدد الفعلي: ${emptyRes.totalTokens}`
);
assert(
  emptyRes.uniqueTypes === 0,
  'المدخل الفارغ: uniqueTypes = 0',
  `الأنواع الفعلية: ${emptyRes.uniqueTypes}`
);
assert(
  emptyRes.zipfSlope === null,
  'المدخل الفارغ: zipfSlope = null',
  `القيمة: ${emptyRes.zipfSlope}`
);
assert(
  emptyRes.zipfR2 === null,
  'المدخل الفارغ: zipfR2 = null (وليس 0.95)',
  `القيمة: ${emptyRes.zipfR2}`
);

// 4. فحص كلمة واحدة فقط أو عدد قليل جداً من الأنواع (< 3)
console.log('\n--- 4. اختبار عدد محدود جداً من الكلمات (< 3 مفردات) ---');
clearLexicalMetricsCache();
const singleWordSurah: QuranSurahCorpus = {
  number: 998,
  name: 'سورة كلمة واحدة',
  ayahs: [
    { numberInSurah: 1, textUthmani: 'الرحمن' }
  ]
};
const singleRes = analyzeSurahLexiconAdvanced(singleWordSurah, false, true);
assert(
  singleRes.totalTokens === 1 && singleRes.uniqueTypes === 1,
  'كلمة واحدة: totalTokens = 1, uniqueTypes = 1',
  `Tokens: ${singleRes.totalTokens}, Types: ${singleRes.uniqueTypes}`
);
assert(
  singleRes.zipfSlope === null,
  'كلمة واحدة: zipfSlope = null',
  `القيمة: ${singleRes.zipfSlope}`
);
assert(
  singleRes.zipfR2 === null,
  'كلمة واحدة: zipfR2 = null (لا يمكن إجراء انحدار خطي على نقطة واحدة)',
  `القيمة: ${singleRes.zipfR2}`
);

const twoWordsSurah: QuranSurahCorpus = {
  number: 997,
  name: 'سورة كلمتان',
  ayahs: [
    { numberInSurah: 1, textUthmani: 'الحمد لله' }
  ]
};
clearLexicalMetricsCache();
const twoRes = analyzeSurahLexiconAdvanced(twoWordsSurah, false, true);
assert(
  twoRes.zipfSlope === null && twoRes.zipfR2 === null,
  'كلمتان فقط (< 3 نقاط): zipfSlope = null و zipfR2 = null',
  `Slope: ${twoRes.zipfSlope}, R2: ${twoRes.zipfR2}`
);

// 5. فحص حالة تماثل التكرارات (Zero Variance in Frequency, count = 1 لكل الكلمات)
console.log('\n--- 5. اختبار تماثل التكرارات لجميع الكلمات (انعدام التباين في التكرار) ---');
clearLexicalMetricsCache();
const flatSurah: QuranSurahCorpus = {
  number: 996,
  name: 'سورة تكرارات متساوية',
  ayahs: [
    { numberInSurah: 1, textUthmani: 'إنا أعطيناك الكوثر فصل لربك وانحر إن شانئك هو الأبتر' }
  ]
};
const flatRes = analyzeSurahLexiconAdvanced(flatSurah, false, true);
// في سورة الكوثر كل كلمة تظهر مرة واحدة (أو تكرارات مسطحة)
console.log(`أنواع الكلمات في الكوثر: ${flatRes.uniqueTypes}, التكرارات:`, flatRes.zipfCurve.map(p => `${p.word}:${p.count}`));
assert(
  flatRes.zipfR2 === null,
  'حالة تماثل التكرارات: zipfR2 يجب أن يكون null قطعياً وليس 0.95',
  `قيمة R2 الفعلية: ${flatRes.zipfR2} | حالة التقدير: ${flatRes.zipfStatusMessage}`
);
assert(
  flatRes.zipfSlope === null,
  'حالة تماثل التكرارات: zipfSlope يجب أن يكون null',
  `قيمة Slope الفعلية: ${flatRes.zipfSlope}`
);

// 6. فحص وجود تباين طبيعي يسمح بحساب الانحدار (مثل سورة الفاتحة أو سورة الإخلاص)
console.log('\n--- 6. اختبار سورة ذات تباين تكراري يسمح بالانحدار (الفاتحة) ---');
clearLexicalMetricsCache();
const fatihahSurah: QuranSurahCorpus = {
  number: 1,
  name: 'الفاتحة',
  ayahs: [
    { numberInSurah: 1, textUthmani: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
    { numberInSurah: 2, textUthmani: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ' },
    { numberInSurah: 3, textUthmani: 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' },
    { numberInSurah: 4, textUthmani: 'مَٰلِكِ يَوْمِ ٱلدِّينِ' },
    { numberInSurah: 5, textUthmani: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ' },
    { numberInSurah: 6, textUthmani: 'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ' },
    { numberInSurah: 7, textUthmani: 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ' }
  ]
};
const fatihahRes = analyzeSurahLexiconAdvanced(fatihahSurah, false, true);
assert(
  fatihahRes.zipfSlope !== null && typeof fatihahRes.zipfSlope === 'number',
  'سورة الفاتحة: حساب Slope بنجاح من البيانات',
  `Slope = ${fatihahRes.zipfSlope}`
);
assert(
  fatihahRes.zipfR2 !== null && typeof fatihahRes.zipfR2 === 'number',
  'سورة الفاتحة: حساب R² بنجاح وبقيمة محصورة بين 0 و 1',
  `R² = ${fatihahRes.zipfR2}`
);
assert(
  fatihahRes.zipfR2 !== null && fatihahRes.zipfR2 >= 0 && fatihahRes.zipfR2 <= 1,
  'سورة الفاتحة: R² قيمة رياضية صالحة [0, 1]',
  `R² = ${fatihahRes.zipfR2}`
);

// 7. التأكد الصارم من عدم تحول أي قيمة غير قابلة للتقدير إلى 0.95 أو أي رقم ثابت
console.log('\n--- 7. التدقيق النهائي لمنع أي Fallback وهمي (0.95 Bug Check) ---');
const dummyTests = [
  { name: 'صفرية', text: '' },
  { name: 'حرف واحد', text: 'ص' },
  { name: 'تكرار أحادي متطابق', text: 'أ ب ت ث ج ح خ د ذ ر' }
];

dummyTests.forEach(dt => {
  clearLexicalMetricsCache();
  const testSurah: QuranSurahCorpus = {
    number: 990,
    name: dt.name,
    ayahs: [{ numberInSurah: 1, textUthmani: dt.text }]
  };
  const res = analyzeSurahLexiconAdvanced(testSurah, false, true);
  assert(
    res.zipfR2 === null,
    `منع الـ Fallback في حالة (${dt.name})`,
    `قيمة R² المحسوبة: ${res.zipfR2} (ليست 0.95)`
  );
});

console.log('\n====================================================');
const failedCount = results.filter(r => !r.passed).length;
const passedCount = results.filter(r => r.passed).length;
console.log(`📊 النتيجة النهائية: ${passedCount} اختبار ناجح | ${failedCount} اختبار فاشل`);
console.log('====================================================');

if (failedCount > 0) {
  process.exit(1);
}
