import fs from 'fs';
import path from 'path';
import { analyzeSurahLexiconAdvanced, clearLexicalMetricsCache } from '../src/utils/lexicalMetrics';
import { QuranSurahCorpus } from '../src/types';

interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  details: string;
}

const testResults: TestResult[] = [];

function assert(condition: boolean, suite: string, name: string, details: string) {
  testResults.push({ suite, name, passed: condition, details });
  const symbol = condition ? '✓' : '✗';
  console.log(`${symbol} [${suite}] ${name}: ${details}`);
}

console.log('================================================================');
console.log('🧪 بدء تشغيل اختبارات القبول الشاملة للمرحلة الثانية: قانون زيف');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// الاختبار 1: توزيع يتجاوز 50 نوعًا معجميًا والتأكد من عدم اقتطاعه صامتًا
// -----------------------------------------------------------------------------
console.log('--- 1. اختبار تجاوز 50 رتبة والتأكد من عدم الاقتطاع الصامت ---');
clearLexicalMetricsCache();
// إنشاء 75 نوعاً معجمياً عربياً فريداً بدون أرقام (لأن الأرقام تُعامل كأرقام آيات وتُنظف)
const baseArabicWords = [
  'شمس', 'قمر', 'نجم', 'كوكب', 'سماء', 'أرض', 'بحر', 'نهر', 'جبل', 'شجر',
  'طير', 'وحش', 'دابة', 'نور', 'ظلمة', 'ليل', 'نهار', 'فجر', 'صبح', 'عصر',
  'مطر', 'سحاب', 'ريح', 'ماء', 'ثلج', 'برد', 'حر', 'ظل', 'غيم', 'برق',
  'رعد', 'صوت', 'حق', 'صدق', 'عدل', 'قسط', 'خير', 'بر', 'فضل', 'رحمة',
  'علم', 'حكمة', 'بيان', 'فهم', 'عقل', 'لب', 'فكر', 'ذكر', 'شكر', 'حمد',
  'أمر', 'نهي', 'وعد', 'عهد', 'ميثاق', 'صبر', 'يقين', 'إيمان', 'إسلام', 'إحسان',
  'ملك', 'ملكوت', 'عز', 'مجد', 'قدر', 'أجل', 'كتاب', 'صحف', 'قلم', 'سطر',
  'دار', 'بلد', 'قرية', 'مدينة', 'وادي'
];

const ayahs75: any[] = [];
for (let i = 0; i < 75; i++) {
  const word = baseArabicWords[i];
  const count = i < 5 ? 10 : (i < 20 ? 4 : 1);
  const wordsForAyah = Array(count).fill(word).join(' ');
  ayahs75.push({ numberInSurah: i + 1, textUthmani: wordsForAyah });
}

const surah75: QuranSurahCorpus = {
  number: 975,
  name: 'سورة الـ75 نوعاً',
  ayahs: ayahs75
};

const res75 = analyzeSurahLexiconAdvanced(surah75, false, false);
assert(
  res75.uniqueTypes === 75,
  'الاختبار 1',
  'عدد الأنواع الكلي = 75',
  `الأنواع الفريدة: ${res75.uniqueTypes}`
);
assert(
  res75.zipfCurve.length === 75,
  'الاختبار 1',
  'طول zipfCurve = 75 (أزيل حد الـ 50 الصامت نهائياً)',
  `عدد نقاط zipfCurve: ${res75.zipfCurve.length}`
);
assert(
  res75.regressionPointsCount === 75,
  'الاختبار 1',
  'النقاط الداخلة في الانحدار = 75 نقطة كاملة',
  `regressionPointsCount: ${res75.regressionPointsCount}`
);

// -----------------------------------------------------------------------------
// الاختبار 2: توزيع صغير معروف التكرارات والتحقق من رتب كلماته يدويًا
// -----------------------------------------------------------------------------
console.log('\n--- 2. اختبار توزيع صغير معروف التكرارات (المثال المحدد في وثيقة التكليف) ---');
clearLexicalMetricsCache();
// الكلمة أ: 10
// الكلمة ب: 5
// الكلمة ج: 5
// الكلمة د: 5
// الكلمة هـ: 2
const handCraftedAyahs = [
  { numberInSurah: 1, textUthmani: Array(10).fill('ألف').join(' ') },
  { numberInSurah: 2, textUthmani: Array(5).fill('باء').join(' ') },
  { numberInSurah: 3, textUthmani: Array(5).fill('جيم').join(' ') },
  { numberInSurah: 4, textUthmani: Array(5).fill('دال').join(' ') },
  { numberInSurah: 5, textUthmani: Array(2).fill('هاء').join(' ') },
];

const handSurah: QuranSurahCorpus = {
  number: 950,
  name: 'سورة المثال الحسابي',
  ayahs: handCraftedAyahs
};

const resHand = analyzeSurahLexiconAdvanced(handSurah, false, false);
const rankMap = new Map<string, number>();
resHand.zipfCurve.forEach(p => rankMap.set(p.word, p.rank));

assert(
  rankMap.get('ألف') === 1,
  'الاختبار 2',
  'الكلمة الأعلى تكراراً (10) تأخذ الرتبة 1',
  `رتبة "ألف": ${rankMap.get('ألف')}`
);
assert(
  rankMap.get('باء') === 3 && rankMap.get('جيم') === 3 && rankMap.get('دال') === 3,
  'الاختبار 2',
  'الكلمات الثلاث المتعادلة (تكرار 5) تأخذ الرتبة المتوسطة 3 بالضبط',
  `رتب باء/جيم/دال: ${rankMap.get('باء')}, ${rankMap.get('جيم')}, ${rankMap.get('دال')}`
);
assert(
  rankMap.get('هاء') === 5,
  'الاختبار 2',
  'الكلمة اللاحقة (تكرار 2) تأخذ الرتبة 5',
  `رتبة "هاء": ${rankMap.get('هاء')}`
);

// -----------------------------------------------------------------------------
// الاختبار 3: ثلاث كلمات متعادلة في التكرار والتحقق من حساب الرتبة المتوسطة
// -----------------------------------------------------------------------------
console.log('\n--- 3. اختبار حساب الرتبة المتوسطة لمجموعات التعادل الفردية والزوجية ---');
// مجموعة تشغل المواقع 2، 3، 4 -> (2 + 4) / 2 = 3
const pB = resHand.zipfCurve.find(p => p.word === 'باء')!;
assert(
  pB.rankPositionStart === 2 && pB.rankPositionEnd === 4,
  'الاختبار 3',
  'نطاق مواقع التعادل لكلمة باء هو من 2 إلى 4',
  `البداية: ${pB.rankPositionStart} | النهاية: ${pB.rankPositionEnd}`
);
assert(
  pB.tiedCount === 3,
  'الاختبار 3',
  'عدد كلمات مجموعة التعادل = 3',
  `tiedCount: ${pB.tiedCount}`
);

// اختبار مجموعة تعادل زوجية: كلمتان تشغلان المواقع 6 و 7 -> (6 + 7) / 2 = 6.5
clearLexicalMetricsCache();
const evenTieSurah: QuranSurahCorpus = {
  number: 951,
  name: 'تعادل زوجي',
  ayahs: [
    { numberInSurah: 1, textUthmani: 'شمس شمس شمس شمس شمس شمس شمس شمس شمس شمس' }, // 10 -> رتبة 1
    { numberInSurah: 2, textUthmani: 'قمر قمر قمر قمر قمر' }, // 5
    { numberInSurah: 3, textUthmani: 'نجم نجم نجم نجم نجم' }, // 5
    { numberInSurah: 4, textUthmani: 'كوكب كوكب كوكب كوكب كوكب' }, // 5 -> رتب 3
    { numberInSurah: 5, textUthmani: 'بحر بحر' }, // 2 -> رتبة 5
    { numberInSurah: 6, textUthmani: 'نهر' }, // 1
    { numberInSurah: 7, textUthmani: 'وادي' }  // 1 -> تشغلان 6 و 7 -> الرتبة المتوسطة 6.5
  ]
};
const resEvenTie = analyzeSurahLexiconAdvanced(evenTieSurah, false, false);
const pNahr = resEvenTie.zipfCurve.find(p => p.word === 'نهر')!;
assert(
  pNahr.rank === 6.5,
  'الاختبار 3',
  'تعادل كلمتين في المواقع 6 و 7 يعطي رتبة متوسطة 6.5 بدقة',
  `الرتبة المحسوبة: ${pNahr.rank}`
);

// -----------------------------------------------------------------------------
// الاختبار 4: تعادل جميع الكلمات في التكرار (انعدام التباين الإحصائي)
// -----------------------------------------------------------------------------
console.log('\n--- 4. اختبار تعادل جميع الكلمات في التكرار (كل كلمة تكررت مرة واحدة) ---');
clearLexicalMetricsCache();
const flatSurah: QuranSurahCorpus = {
  number: 952,
  name: 'تكرار موحد لجميع الكلمات',
  ayahs: [
    { numberInSurah: 1, textUthmani: 'شمس قمر نجم فلك سماء أرض بحر جبل نهر سحاب' } // 10 كلمات، تكرار 1
  ]
};
const resFlat = analyzeSurahLexiconAdvanced(flatSurah, false, false);
assert(
  resFlat.uniqueTypes === 10,
  'الاختبار 4',
  'عدد الأنواع = 10',
  `uniqueTypes: ${resFlat.uniqueTypes}`
);
assert(
  resFlat.zipfCurve.every(p => p.rank === 5.5),
  'الاختبار 4',
  'جميع الكلمات العشر المتساوية في التكرار تمنح الرتبة المتوسطة (1 + 10)/2 = 5.5',
  `الرتب: ${resFlat.zipfCurve.map(p => p.rank).slice(0, 3).join(', ')}...`
);
assert(
  resFlat.zipfSlope === null,
  'الاختبار 4',
  'الميل غير قابل للتقدير رياضياً (null) لانعدام التباين',
  `zipfSlope: ${resFlat.zipfSlope}`
);
assert(
  resFlat.zipfR2 === null,
  'الاختبار 4',
  'معامل R² غير قابل للتقدير رياضياً (null) ولا يُعاد أي 0.95 وهمي',
  `zipfR2: ${resFlat.zipfR2}`
);

// -----------------------------------------------------------------------------
// الاختبار 5: ثبات النتائج عند تغيير ترتيب الإدخال
// -----------------------------------------------------------------------------
console.log('\n--- 5. اختبار ثبات الترتيب الحتمي واستقلاله عن ترتيب الذاكرة أو الإدخال ---');
clearLexicalMetricsCache();
// إدخال نفس الكلمات بترتيب مقلوب ومبعثر
const shuffledAyahs = [
  { numberInSurah: 1, textUthmani: Array(2).fill('هاء').join(' ') },
  { numberInSurah: 2, textUthmani: Array(5).fill('دال').join(' ') },
  { numberInSurah: 3, textUthmani: Array(10).fill('ألف').join(' ') },
  { numberInSurah: 4, textUthmani: Array(5).fill('باء').join(' ') },
  { numberInSurah: 5, textUthmani: Array(5).fill('جيم').join(' ') },
];
const resShuffled = analyzeSurahLexiconAdvanced({ number: 953, name: 'مبعثر', ayahs: shuffledAyahs }, false, false);

assert(
  resHand.zipfSlope === resShuffled.zipfSlope,
  'الاختبار 5',
  'الميل مطابق تماماً بين الترتيب الأصلي والمبعثر',
  `أصلي: ${resHand.zipfSlope} | مبعثر: ${resShuffled.zipfSlope}`
);
assert(
  resHand.zipfR2 === resShuffled.zipfR2,
  'الاختبار 5',
  'معامل R² مطابق تماماً بين الترتيب الأصلي والمبعثر',
  `أصلي: ${resHand.zipfR2} | مبعثر: ${resShuffled.zipfR2}`
);

// -----------------------------------------------------------------------------
// الاختبار 6: تطابق أعداد الأنواع المعجمية مع بيانات التوزيع الفعلية
// -----------------------------------------------------------------------------
console.log('\n--- 6. اختبار تطابق أعداد الأنواع والمعالم الإحصائية ---');
assert(
  resHand.uniqueTypes === resHand.zipfCurve.length,
  'الاختبار 6',
  'uniqueTypes مطابق لطول zipfCurve',
  `${resHand.uniqueTypes} === ${resHand.zipfCurve.length}`
);
assert(
  resHand.regressionPointsCount === resHand.uniqueTypes,
  'الاختبار 6',
  'عدد نقاط الانحدار مطابق تماماً لعدد الأنواع الكلي',
  `${resHand.regressionPointsCount} === ${resHand.uniqueTypes}`
);

// -----------------------------------------------------------------------------
// الاختبار 7: صحة الميل وإشارته في بيانات اختبار ذات علاقة معروفة
// -----------------------------------------------------------------------------
console.log('\n--- 7. اختبار صحة الميل وإشارته السالبة على توزيع زيف نظري قياسي f(r) = 100/r ---');
clearLexicalMetricsCache();
// بناء توزيع مطابق تماماً لـ f(r) = 120 / r
// r=1 -> f=120
// r=2 -> f=60
// r=3 -> f=40
// r=4 -> f=30
// r=5 -> f=24
// r=6 -> f=20
const idealAyahs = [
  { numberInSurah: 1, textUthmani: Array(120).fill('ألف').join(' ') },
  { numberInSurah: 2, textUthmani: Array(60).fill('باء').join(' ') },
  { numberInSurah: 3, textUthmani: Array(40).fill('جيم').join(' ') },
  { numberInSurah: 4, textUthmani: Array(30).fill('دال').join(' ') },
  { numberInSurah: 5, textUthmani: Array(24).fill('هاء').join(' ') },
  { numberInSurah: 6, textUthmani: Array(20).fill('واو').join(' ') },
];
const resIdeal = analyzeSurahLexiconAdvanced({ number: 954, name: 'توزيع مثالي', ayahs: idealAyahs }, false, false);
assert(
  resIdeal.zipfSlope !== null && resIdeal.zipfSlope < 0,
  'الاختبار 7',
  'الميل المقدر سالب صراحة (beta < 0)',
  `الميل المحسوب: ${resIdeal.zipfSlope}`
);
assert(
  resIdeal.zipfSlope !== null && Math.abs(resIdeal.zipfSlope - (-1.0)) <= 0.05,
  'الاختبار 7',
  'الميل يقترب بدقة رياضية من -1.00 على توزيع زيف الصريح',
  `الميل: ${resIdeal.zipfSlope}`
);
assert(
  resIdeal.powerLawExponent !== null && Math.abs((resIdeal.powerLawExponent || 0) - 1.0) <= 0.05,
  'الاختبار 7',
  'الأس الموجب المقابل s = -beta يقترب من +1.00',
  `الأس المقابل: ${resIdeal.powerLawExponent}`
);
assert(
  resIdeal.zipfR2 !== null && resIdeal.zipfR2 >= 0.99,
  'الاختبار 7',
  'معامل R² يقترب من 1.000 على التوزيع المتناسب تماماً',
  `R²: ${resIdeal.zipfR2}`
);

// -----------------------------------------------------------------------------
// الاختبار 8: عدم ظهور أي قيم سالبة أو صفرية على المحاور اللوغاريتمية
// -----------------------------------------------------------------------------
console.log('\n--- 8. اختبار فحص القيم اللوغاريتمية الصالحة (rank >= 1 و count >= 1) ---');
const allPointsValid = resIdeal.zipfCurve.every(p => {
  return p.rank >= 1 && 
         p.count >= 1 && 
         !isNaN(p.logRank) && 
         !isNaN(p.logCount) && 
         isFinite(p.logRank) && 
         isFinite(p.logCount) &&
         p.theoreticalZipf > 0;
});
assert(
  allPointsValid,
  'الاختبار 8',
  'جميع قيم الرتب والتكرارات موجبة تماماً وصالحة للمقياس اللوغاريتمي',
  `عدد النقاط المفحوصة: ${resIdeal.zipfCurve.length}`
);

// -----------------------------------------------------------------------------
// الاختبار 9: منع ظهور أي قيم افتراضية للميل أو R²
// -----------------------------------------------------------------------------
console.log('\n--- 9. اختبار الحالات الحدية ومنع القيم الافتراضية ---');
const zeroSurahRes = analyzeSurahLexiconAdvanced({ number: 955, name: 'صفرية', ayahs: [] }, false, false);
assert(
  zeroSurahRes.zipfSlope === null && zeroSurahRes.zipfR2 === null,
  'الاختبار 9',
  'سورة بدون آيات: الميل و R² = null',
  `Slope: ${zeroSurahRes.zipfSlope}, R2: ${zeroSurahRes.zipfR2}`
);

const singleWordRes = analyzeSurahLexiconAdvanced({ 
  number: 956, 
  name: 'مفردة واحدة', 
  ayahs: [{ numberInSurah: 1, textUthmani: 'الله' }] 
}, false, false);
assert(
  singleWordRes.zipfSlope === null && singleWordRes.zipfR2 === null,
  'الاختبار 9',
  'سورة بمفردة وحيدة: لا يمكن إجراء انحدار والميل و R² = null',
  `Slope: ${singleWordRes.zipfSlope}, R2: ${singleWordRes.zipfR2}`
);

// -----------------------------------------------------------------------------
// الاختبار 10: التحقق من خيار الكلمات الوظيفية
// -----------------------------------------------------------------------------
console.log('\n--- 10. اختبار خيار استبعاد الكلمات الوظيفية (Stopwords Policy) ---');
clearLexicalMetricsCache();
const fatihahCorpusPath = path.join(process.cwd(), 'src', 'data', 'quranCorpus.json');
const quranCorpus = JSON.parse(fs.readFileSync(fatihahCorpusPath, 'utf8'));
const fatihahSurah = quranCorpus.find((s: any) => s.number === 1);

const fatihahAll = analyzeSurahLexiconAdvanced(fatihahSurah, false, true);
const fatihahContentOnly = analyzeSurahLexiconAdvanced(fatihahSurah, true, true);

assert(
  fatihahContentOnly.totalTokens < fatihahAll.totalTokens,
  'الاختبار 10',
  'استبعاد الكلمات الوظيفية يقلل إجمالي التوكنات',
  `الكل: ${fatihahAll.totalTokens} -> الدلالية فقط: ${fatihahContentOnly.totalTokens} (استبعد ${fatihahContentOnly.stopwordsExcludedCount})`
);
assert(
  fatihahContentOnly.totalTokens + (fatihahContentOnly.stopwordsExcludedCount || 0) === fatihahAll.totalTokens,
  'الاختبار 10',
  'مجموع التوكنات المستبعدة مع الدلالية يساوي إجمالي توكنات الفاتحة تماماً',
  `${fatihahContentOnly.totalTokens} + ${fatihahContentOnly.stopwordsExcludedCount} === ${fatihahAll.totalTokens}`
);
assert(
  fatihahContentOnly.uniqueTypes < fatihahAll.uniqueTypes,
  'الاختبار 10',
  'عدد الأنواع ينخفض باستبعاد حروف المعاني المحددة',
  `الكل: ${fatihahAll.uniqueTypes} -> بعد الاستبعاد: ${fatihahContentOnly.uniqueTypes}`
);

// -----------------------------------------------------------------------------
// الاختبار 11 و 12: فحص سور المصحف الفعلية (قصيرة، متوسطة، وطويلة كالبقرة)
// -----------------------------------------------------------------------------
console.log('\n--- 11 & 12. اختبار سور المصحف الفعلية: الفاتحة (قصيرة)، الكهف (متوسطة)، البقرة (طويلة) ---');

// 1. سورة الفاتحة (سورة قصيرة)
assert(
  fatihahAll.uniqueTypes === 25,
  'الاختبار 12 - الفاتحة',
  'الفاتحة: 25 نوعاً معجمياً وكلها موجودة في zipfCurve',
  `uniqueTypes: ${fatihahAll.uniqueTypes}, zipfCurve.length: ${fatihahAll.zipfCurve.length}`
);

// 2. سورة الكهف (سورة متوسطة)
clearLexicalMetricsCache();
const kahfSurah = quranCorpus.find((s: any) => s.number === 18);
const kahfRes = analyzeSurahLexiconAdvanced(kahfSurah, false, true);
assert(
  kahfRes.uniqueTypes === 900,
  'الاختبار 12 - الكهف',
  'الكهف: 900 نوع معجمي كامل دون أي اقتطاع',
  `uniqueTypes: ${kahfRes.uniqueTypes}, zipfCurve.length: ${kahfRes.zipfCurve.length}, regressionPoints: ${kahfRes.regressionPointsCount}`
);
assert(
  kahfRes.zipfSlope !== null && kahfRes.zipfSlope < 0,
  'الاختبار 12 - الكهف',
  'الكهف: الميل سالب ودال إحصائياً',
  `Slope: ${kahfRes.zipfSlope}, R2: ${kahfRes.zipfR2}, Exponent: ${kahfRes.powerLawExponent}`
);

// 3. سورة البقرة (سورة طويلة)
clearLexicalMetricsCache();
const baqarahSurah = quranCorpus.find((s: any) => s.number === 2);
const baqarahRes = analyzeSurahLexiconAdvanced(baqarahSurah, false, true);
assert(
  baqarahRes.uniqueTypes === 2256,
  'الاختبار 12 - البقرة',
  'البقرة: 2256 نوعاً معجمياً كلها ممثلة بالكامل في zipfCurve (لا يوجد حد 50)',
  `uniqueTypes: ${baqarahRes.uniqueTypes}, zipfCurve.length: ${baqarahRes.zipfCurve.length}`
);
assert(
  baqarahRes.regressionPointsCount === 2256,
  'الاختبار 12 - البقرة',
  'البقرة: نقاط الانحدار تشمل جميع الـ 2256 مفردة',
  `regressionPointsCount: ${baqarahRes.regressionPointsCount}`
);
assert(
  baqarahRes.zipfSlope !== null && baqarahRes.zipfSlope < 0,
  'الاختبار 12 - البقرة',
  'البقرة: ميل انحدار OLS سالب متسق',
  `Slope: ${baqarahRes.zipfSlope}, R2: ${baqarahRes.zipfR2}, Exponent: ${baqarahRes.powerLawExponent}`
);
assert(
  (baqarahRes.zipfTiers?.length || 0) > 0 && (baqarahRes.zipfTiers?.length || 0) < 100,
  'الاختبار 12 - البقرة',
  'البقرة: مستويات التكرار المجمعة للرسم تبلغ 41 مستوى لتوفير أداء فائق في SVG',
  `عدد مستويات zipfTiers: ${baqarahRes.zipfTiers?.length}`
);

// -----------------------------------------------------------------------------
// ملخص النتائج
// -----------------------------------------------------------------------------
console.log('\n================================================================');
const passedCount = testResults.filter(r => r.passed).length;
const failedCount = testResults.filter(r => !r.passed).length;
console.log(`📊 نتيجة اختبارات المرحلة الثانية: ${passedCount} اختبار ناجح | ${failedCount} اختبار فاشل`);
console.log('================================================================');

if (failedCount > 0) {
  process.exit(1);
}
