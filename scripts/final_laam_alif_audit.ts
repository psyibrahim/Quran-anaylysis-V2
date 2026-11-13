import assert from 'node:assert';
import corpus from '../src/data/quranCorpus.json';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  reconcileProfileCategories,
  KNOWN_SPECIAL_CATEGORIES,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine';
import { StatisticalStandardProfile } from '../src/types/statisticalStandards';

console.log('================================================================');
console.log('   تقرير الاختبار الحسابي الشامل والنهائي لميزة «اللام ألف» (لا)   ');
console.log('================================================================\n');

// Helper to configure profile with rule_laam_alif
function getProfile(laamAlifEnabled: boolean): StatisticalStandardProfile {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  profile.id = laamAlifEnabled ? 'custom_laam_alif_enabled' : 'custom_laam_alif_disabled';
  profile.name = laamAlifEnabled ? 'معيار مفعل به اللام ألف' : 'معيار معطل به اللام ألف';
  
  let exists = false;
  profile.contextualRules = profile.contextualRules.map(r => {
    if (r.id === 'rule_laam_alif' || r.type === 'laam_alif') {
      exists = true;
      return { ...r, enabled: laamAlifEnabled };
    }
    return r;
  });
  if (!exists) {
    profile.contextualRules.push({
      id: 'rule_laam_alif',
      name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
      description: 'معاملة تسلسل اللام متبوعاً بالألف داخل نفس الكلمة كوحدة إحصائية مركبة واحدة (لا) تخصم من اللام والألف الأصليين',
      type: 'laam_alif',
      enabled: laamAlifEnabled,
      order: 4
    });
  }
  profile.categories = reconcileProfileCategories(profile);
  profile.hash = computeStatisticalProfileHash(profile);
  return profile;
}

const disabledProfile = getProfile(false);
const enabledProfile = getProfile(true);

// -------------------------------------------------------------
// 1. الاختبار الأساسي: آية الكرسي (سورة البقرة: الآية 255)
// -------------------------------------------------------------
const surah2 = (corpus as any[]).find(s => s.number === 2);
const ayah255 = surah2.ayahs.find((a: any) => a.numberInSurah === 255);
const ayahText = ayah255.textUthmani;

console.log('نص آية الكرسي الشريفة:');
console.log(`«${ayahText}»\n`);

const resBefore = analyzeTextWithStandard(ayahText, disabledProfile);
const resAfter = analyzeTextWithStandard(ayahText, enabledProfile);

const laamBefore = resBefore.categoryCounts['laam'] || 0;
const alifBefore = resBefore.categoryCounts['alif'] || 0;
const laamAlifBefore = resBefore.categoryCounts['laam_alif'] || 0;
const totalBefore = resBefore.totalUnits;

const laamAfter = resAfter.categoryCounts['laam'] || 0;
const alifAfter = resAfter.categoryCounts['alif'] || 0;
const laamAlifAfter = resAfter.categoryCounts['laam_alif'] || 0;
const totalAfter = resAfter.totalUnits;

const mergedCount = laamAlifAfter;
const deltaLaam = laamAfter - laamBefore;
const deltaAlif = alifAfter - alifBefore;
const deltaTotal = totalAfter - totalBefore;

console.log('-------------------------------------------------------------');
console.log('1. جدول المقارنة الإحصائية على آية الكرسي (البقرة: 255):');
console.log('-------------------------------------------------------------');
console.table([
  {
    'المؤشر الإحصائي': 'عدد حروف اللام (laam)',
    'قبل التفعيل (المرجعي)': laamBefore,
    'بعد التفعيل (لا مستقلة)': laamAfter,
    'الفارق الحسابي': deltaLaam,
    'حالة التحقق': deltaLaam === -mergedCount ? `✅ خصم دقيق (-${mergedCount})` : '❌ خطأ'
  },
  {
    'المؤشر الإحصائي': 'عدد حروف الألف بجميع صورها (alif)',
    'قبل التفعيل (المرجعي)': alifBefore,
    'بعد التفعيل (لا مستقلة)': alifAfter,
    'الفارق الحسابي': deltaAlif,
    'حالة التحقق': deltaAlif === -mergedCount ? `✅ خصم دقيق (-${mergedCount})` : '❌ خطأ'
  },
  {
    'المؤشر الإحصائي': 'عدد وحدات اللام ألف (laam_alif)',
    'قبل التفعيل (المرجعي)': laamAlifBefore,
    'بعد التفعيل (لا مستقلة)': laamAlifAfter,
    'الفارق الحسابي': `+${mergedCount}`,
    'حالة التحقق': mergedCount === 10 ? '✅ رصد دقيق (10 وحدات)' : '❌ خطأ'
  },
  {
    'المؤشر الإحصائي': 'إجمالي الوحدات الإحصائية (Total Units)',
    'قبل التفعيل (المرجعي)': totalBefore,
    'بعد التفعيل (لا مستقلة)': totalAfter,
    'الفارق الحسابي': deltaTotal,
    'حالة التحقق': deltaTotal === -mergedCount ? `✅ نقص بمقدار M (-${mergedCount} وليس -${mergedCount * 2})` : '❌ خطأ'
  }
]);

// التحقق الصارم بالمعادلات الرياضية
assert.strictEqual(mergedCount, 10, 'Ayat al-Kursi contains exactly 10 Laam-Alif compounds');
assert.strictEqual(deltaLaam, -10, 'Laam count must decrease by exactly 10');
assert.strictEqual(deltaAlif, -10, 'Alif count must decrease by exactly 10');
assert.strictEqual(deltaTotal, -10, 'Total units must decrease by exactly 10 (not 20)');
assert.strictEqual(totalAfter, totalBefore - mergedCount, 'totalAfter === totalBefore - mergedCount');

console.log('المواضع الـ 10 التي تم رصدها في آية الكرسي:');
const laamAlifUnits = resAfter.units.filter(u => u.categoryId === 'laam_alif');
laamAlifUnits.forEach((u, i) => {
  console.log(`  ${i + 1}. موضع الحرف في النص: [${u.sourceGrapheme}] - فهرس المحرف: ${u.sourceCharIndex} (${u.provenanceNote})`);
});

// -------------------------------------------------------------
// 2. التحقق من صور الألف المختلفة مع اللام
// -------------------------------------------------------------
console.log('\n-------------------------------------------------------------');
console.log('2. اختبار صور الألف الخمس (ا، أ، إ، آ، ٱ) مع اللام داخل الكلمات:');
console.log('-------------------------------------------------------------');

const formsTests = [
  { text: 'لَا', label: 'لام + ألف مجردة (ا)', expected: 1 },
  { text: 'لِأَنَّ', label: 'لام + ألف بهمزة فوقية (أ)', expected: 1 },
  { text: 'لِإِيلَافِ', label: 'لام + ألف بهمزة تحتية (إ) + لام ألف أخرى (لا)', expected: 2 },
  { text: 'لآتٍ', label: 'لام + ألف ممدودة (آ)', expected: 1 },
  { text: 'لِٱلَّذِينَ', label: 'لام + ألف وصل (ٱ)', expected: 1 },
];

formsTests.forEach(t => {
  const r = analyzeTextWithStandard(t.text, enabledProfile);
  const cnt = r.categoryCounts['laam_alif'] || 0;
  assert.strictEqual(cnt, t.expected, `Failed for ${t.label}`);
  console.log(`  ✅ ${t.label}: كلمة «${t.text}» أنتجت ${cnt} وحدة (لا) متطابقة مع المتوقع.`);
});

// -------------------------------------------------------------
// 3. التحقق من عدم الدمج عبر حدود الكلمات وعلامات الوقف
// -------------------------------------------------------------
console.log('\n-------------------------------------------------------------');
console.log('3. اختبار حدود الكلمات وعلامات الوقف (عدم الدمج نهائياً):');
console.log('-------------------------------------------------------------');

const boundaryCases = [
  { text: 'قَالَ أَبُوهُمْ', desc: 'لام في نهاية كلمة تليها ألف في بداية كلمة تالية تفصل بينهما مسافة' },
  { text: 'قُلْ أَعُوذُ', desc: 'لام ساكنة في كلمة تليها همزة قطع في كلمة تالية' },
  { text: 'قَالَ ۖ أَنتُمْ', desc: 'لام تفصل بينها وبين الألف علامة وقف صلي (ۖ) وفراغ' },
  { text: 'عَلَىٰ ٱللَّهِ', desc: 'ألف مقصورة خنجرية تليها ألف وصل' },
  { text: 'قَالَ ۚ إِنِّي', desc: 'لام تفصل بينها وبين الهمزة علامة وقف جيم (ۚ)' },
];

boundaryCases.forEach(b => {
  const r = analyzeTextWithStandard(b.text, enabledProfile);
  const cnt = r.categoryCounts['laam_alif'] || 0;
  assert.strictEqual(cnt, 0, `Boundary failed for: ${b.text}`);
  console.log(`  ✅ «${b.text}»: (${b.desc}) -> لم تُنتج أي وحدة لام ألف (العدد = 0).`);
});

// -------------------------------------------------------------
// 4. التحقق من الاستعادة الكاملة للأعداد الأصلية عند التعطيل
// -------------------------------------------------------------
console.log('\n-------------------------------------------------------------');
console.log('4. التحقق من إيقاف الميزة واستعادة الأعداد والـ 28 فئة:');
console.log('-------------------------------------------------------------');

const reDisabledRes = analyzeTextWithStandard(ayahText, disabledProfile);
assert.strictEqual(reDisabledRes.categoryCounts['laam_alif'] || 0, 0, 'laam_alif must be 0 when disabled');
assert.strictEqual(reDisabledRes.categoryCounts['laam'], laamBefore, 'Laam must match original exactly');
assert.strictEqual(reDisabledRes.categoryCounts['alif'], alifBefore, 'Alif must match original exactly');
assert.strictEqual(reDisabledRes.totalUnits, totalBefore, 'Total units must match original exactly');
assert.strictEqual(disabledProfile.categories.length, 28, 'Categories count must be 28 when disabled');
console.log('  ✅ تطابق كلي بنسبة 100% بين النتائج قبل التفعيل والنتائج بعد التعطيل.');

// -------------------------------------------------------------
// 5. التحقق من سلامة الفئات الجديدة (ٮ، ى، ڡ)
// -------------------------------------------------------------
console.log('\n-------------------------------------------------------------');
console.log('5. التحقق من عدم تأثر الفئات الجديدة (ٮ، ى، ڡ):');
console.log('-------------------------------------------------------------');

assert(KNOWN_SPECIAL_CATEGORIES.baa_dotless, 'baa_dotless exists');
assert(KNOWN_SPECIAL_CATEGORIES.alif_maqsura, 'alif_maqsura exists');
assert(KNOWN_SPECIAL_CATEGORIES.faa_dotless, 'faa_dotless exists');
assert.strictEqual(KNOWN_SPECIAL_CATEGORIES.baa_dotless.symbol, 'ٮ');
assert.strictEqual(KNOWN_SPECIAL_CATEGORIES.alif_maqsura.symbol, 'ى');
assert.strictEqual(KNOWN_SPECIAL_CATEGORIES.faa_dotless.symbol, 'ڡ');

// Test assigning yaa to alif_maqsura and faa/qaaf to faa_dotless in same profile with laam_alif enabled
const multiFeatureProfile = JSON.parse(JSON.stringify(enabledProfile));
multiFeatureProfile.mappingRules['ي'] = {
  sourceGrapheme: 'ي',
  sourceName: 'ياء',
  action: 'map_single',
  targetCategoryId: 'alif_maqsura',
  description: 'إسناد الياء إلى الألف المقصورة'
};
multiFeatureProfile.mappingRules['ف'] = {
  sourceGrapheme: 'ف',
  sourceName: 'فاء',
  action: 'map_single',
  targetCategoryId: 'faa_dotless',
  description: 'إسناد الفاء إلى الفاء بلا نقطة'
};
multiFeatureProfile.mappingRules['ق'] = {
  sourceGrapheme: 'ق',
  sourceName: 'قاف',
  action: 'map_single',
  targetCategoryId: 'faa_dotless',
  description: 'إسناد القاف إلى الفاء بلا نقطة'
};
multiFeatureProfile.categories = reconcileProfileCategories(multiFeatureProfile);

const multiTestText = 'فِي قُلُوبِهِم مَّرَضٌ وَلَا يَزِيدُهُمْ';
const multiRes = analyzeTextWithStandard(multiTestText, multiFeatureProfile);

assert(multiRes.categoryCounts['faa_dotless'] > 0, 'faa_dotless must collect faa and qaaf');
assert(multiRes.categoryCounts['alif_maqsura'] > 0, 'alif_maqsura must collect yaa');
assert.strictEqual(multiRes.categoryCounts['laam_alif'], 1, 'laam_alif must detect وَلَا');
console.log('  ✅ الفئات الجديدة (ٮ، ى، ڡ) تعمل بتناغم تام إلى جانب ميزة اللام ألف دون أي تداخل.');

// -------------------------------------------------------------
// 6. التحقق من ثبات التصدير والاستيراد وحفظ المعيار
// -------------------------------------------------------------
console.log('\n-------------------------------------------------------------');
console.log('6. التحقق من ثبات حفظ واسترجاع المعيار (JSON Export/Import Hash):');
console.log('-------------------------------------------------------------');

const exportedJson = JSON.stringify(enabledProfile);
const importedProfile = JSON.parse(exportedJson);
const recomputedHash = computeStatisticalProfileHash(importedProfile);
assert.strictEqual(recomputedHash, enabledProfile.hash, 'Profile hash must remain identical across serialization');

const importedRes = analyzeTextWithStandard(ayahText, importedProfile);
assert.strictEqual(importedRes.categoryCounts['laam_alif'], 10, 'Imported profile must yield identical 10 units');
assert.strictEqual(importedRes.totalUnits, resAfter.totalUnits, 'Imported profile total units match exactly');
console.log('  ✅ بصمة المعيار (Hash) متطابقة قطعياً، والنتائج بعد الاستيراد متطابقة 100%.');

console.log('\n=============================================================');
console.log('           نجاح جميع الاختبارات الحسابية بنسبة 100%          ');
console.log('=============================================================');
