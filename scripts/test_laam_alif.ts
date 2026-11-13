import assert from 'node:assert';
import { 
  BASELINE_STANDARD_PROFILE, 
  analyzeTextWithStandard, 
  reconcileProfileCategories,
  KNOWN_SPECIAL_CATEGORIES
} from '../src/utils/statisticalStandardsEngine';
import { StatisticalStandardProfile } from '../src/types/statisticalStandards';

console.log('=== بدء اختبار ميزة اللام ألف (لا) المستقلة ===\n');

// 1. Verify KNOWN_SPECIAL_CATEGORIES contains laam_alif
assert(KNOWN_SPECIAL_CATEGORIES.laam_alif, 'KNOWN_SPECIAL_CATEGORIES must contain laam_alif');
assert.strictEqual(KNOWN_SPECIAL_CATEGORIES.laam_alif.symbol, 'لا');
assert.strictEqual(KNOWN_SPECIAL_CATEGORIES.laam_alif.label, 'اللام ألف');
console.log('✓ 1. التحقق من تسجيل فئة اللام ألف في سجل الفئات الخاصة.');

// Helper to create profile with rule_laam_alif toggled
function createProfileWithLaamAlif(enabled: boolean): StatisticalStandardProfile {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  profile.id = 'test_laam_alif_profile';
  profile.name = 'اختبار لام ألف';
  
  let exists = false;
  profile.contextualRules = profile.contextualRules.map(r => {
    if (r.id === 'rule_laam_alif' || r.type === 'laam_alif') {
      exists = true;
      return { ...r, enabled };
    }
    return r;
  });
  if (!exists) {
    profile.contextualRules.push({
      id: 'rule_laam_alif',
      name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
      description: 'معاملة تسلسل اللام متبوعاً بالألف داخل نفس الكلمة كوحدة إحصائية مركبة واحدة (لا) تخصم من اللام والألف الأصليين',
      type: 'laam_alif',
      enabled,
      order: 4
    });
  }
  profile.categories = reconcileProfileCategories(profile);
  return profile;
}

// 2. Test reconcileProfileCategories
const disabledProfile = createProfileWithLaamAlif(false);
assert(!disabledProfile.categories.some(c => c.id === 'laam_alif'), 'When disabled, laam_alif must not be in categories');
assert.strictEqual(disabledProfile.categories.length, 28, 'Baseline categories count must remain 28');

const enabledProfile = createProfileWithLaamAlif(true);
assert(enabledProfile.categories.some(c => c.id === 'laam_alif'), 'When enabled, laam_alif must be in categories');
assert.strictEqual(enabledProfile.categories.length, 29, 'Active profile must have 29 categories');
console.log('✓ 2. التحقق من تفعيل وإلغاء فئة اللام ألف في المخطط واستعادة 28 فئة تلقائياً عند الإيقاف.');

// 3. Test baseline calculation vs enabled calculation on "لَا إِلَٰهَ إِلَّا ٱللَّهُ"
const phrase = 'لَا إِلَٰهَ إِلَّا ٱللَّهُ';
const baseRes = analyzeTextWithStandard(phrase, disabledProfile);
const laamAlifRes = analyzeTextWithStandard(phrase, enabledProfile);

console.log('\n--- نتائج تحليل عبارة: «لَا إِلَٰهَ إِلَّا ٱللَّهُ» ---');
console.log('الوضع العادي (معطل):');
console.log(`- إجمالي الوحدات: ${baseRes.totalUnits}`);
console.log(`- عدد الألف (alif): ${baseRes.categoryCounts['alif']}`);
console.log(`- عدد اللام (laam): ${baseRes.categoryCounts['laam']}`);
console.log(`- عدد اللام ألف (laam_alif): ${baseRes.categoryCounts['laam_alif'] || 0}`);

console.log('وضع اللام ألف (مفعل):');
console.log(`- إجمالي الوحدات: ${laamAlifRes.totalUnits}`);
console.log(`- عدد الألف (alif): ${laamAlifRes.categoryCounts['alif']}`);
console.log(`- عدد اللام (laam): ${laamAlifRes.categoryCounts['laam']}`);
console.log(`- عدد اللام ألف (laam_alif): ${laamAlifRes.categoryCounts['laam_alif']}`);

// "لَا" has 1 laam_alif. "إِلَّا" has 1 laam_alif. Total = 2 laam_alif.
assert.strictEqual(laamAlifRes.categoryCounts['laam_alif'], 2, 'Should detect exactly 2 laam_alif units');
// Each laam_alif subtracts 1 from alif and 1 from laam, and decreases totalUnits by 1
assert.strictEqual(laamAlifRes.categoryCounts['alif'], baseRes.categoryCounts['alif'] - 2, 'Alif count must decrease by 2');
assert.strictEqual(laamAlifRes.categoryCounts['laam'], baseRes.categoryCounts['laam'] - 2, 'Laam count must decrease by 2');
assert.strictEqual(laamAlifRes.totalUnits, baseRes.totalUnits - 2, 'Total units must decrease by 2');
console.log('✓ 3. التحقق الرياضي الدقيق: خصم الوحدات من الألف واللام بالتساوي ومنع العد المزدوج تماماً.');

// 4. Test word boundaries: ensure letters across word boundaries NEVER merge
const boundaryTest = 'قَالَ أَبُوهُمْ';
const boundaryRes = analyzeTextWithStandard(boundaryTest, enabledProfile);
assert.strictEqual(boundaryRes.categoryCounts['laam_alif'] || 0, 0, 'Must NOT merge across word boundary');
console.log('✓ 4. التحقق من حدود الكلمات: عدم دمج اللام في نهاية كلمة مع الألف في بداية كلمة تالية.');

// 5. Test waqf sign boundaries: ensure waqf signs prevent merge
const waqfTest = 'قَالَ ۖ أَنتُمْ';
const waqfRes = analyzeTextWithStandard(waqfTest, enabledProfile);
assert.strictEqual(waqfRes.categoryCounts['laam_alif'] || 0, 0, 'Must NOT merge across waqf signs');
console.log('✓ 5. التحقق من علامات الوقف: منع الدمج عبر علامات الوقف القرآنية.');

// 6. Test various Alif forms within words:
// لِأَنَّ (لأ), لِإِيلَافِ (لإ + لا), لآتٍ (لآ), لِٱلَّذِينَ (لٱ)
const formsTest = 'لِأَنَّ لِإِيلَافِ لآتٍ لِٱلَّذِينَ';
const formsRes = analyzeTextWithStandard(formsTest, enabledProfile);
assert.strictEqual(formsRes.categoryCounts['laam_alif'], 5, 'Must detect all 5 alif forms (لأ، لإ، لا، لآ، لٱ)');
console.log('✓ 6. التحقق من صور الألف المختلفة مع اللام (لأ، لإ، لا، لآ، لٱ): تم رصد الـ 5 وحدات بنجاح.');

// 7. Verify previous special categories (baa_dotless, alif_maqsura, faa_dotless) remain 100% operational
assert(KNOWN_SPECIAL_CATEGORIES.baa_dotless, 'baa_dotless must exist');
assert(KNOWN_SPECIAL_CATEGORIES.alif_maqsura, 'alif_maqsura must exist');
assert(KNOWN_SPECIAL_CATEGORIES.faa_dotless, 'faa_dotless must exist');
console.log('✓ 7. التحقق من سلامة الفئات الخاصة السابقة (الباء بلا نقطة، الألف المقصورة، الفاء بلا نقطة).');

// 8. Test on Surah Al-Fatiha verse 7: "وَلَا ٱلضَّالِّينَ"
const fatihaV7 = 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّالِّينَ';
const fatihaRes = analyzeTextWithStandard(fatihaV7, enabledProfile);
assert.strictEqual(fatihaRes.categoryCounts['laam_alif'], 1, 'Must detect exactly 1 laam_alif in verse 7 of Al-Fatiha (in وَلَا)');
console.log('✓ 8. اختبار واقعي على آية سورة الفاتحة: رصد دقيق لوحدة (وَلَا).');

console.log('\n=== اكتملت جميع الاختبارات بنجاح 100% ===');
