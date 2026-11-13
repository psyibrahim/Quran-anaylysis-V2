import { readFileSync } from 'fs';
import { 
  BASELINE_STANDARD_PROFILE, 
  analyzeTextWithStandard, 
  reconcileProfileCategories,
  getAvailableTargetCategories,
  computeStatisticalProfileHash,
  validateStatisticalProfile,
  ALIF_MAQSURA_CATEGORY,
  FAA_DOTLESS_CATEGORY,
  DOTLESS_BAA_CATEGORY,
  StatisticalStandardProfile
} from '../src/utils/statisticalStandardsEngine';

console.log('================================================================');
console.log('🧪 AUDIT 1 & 2: VERIFICATION OF CATEGORIES LIFECYCLE & MATHEMATICS');
console.log('================================================================\n');

// Load full Quran corpus
const corpusRaw = readFileSync('./src/data/quranCorpus.json', 'utf8');
const corpus = JSON.parse(corpusRaw);

// Extract text across all ayahs
let fullQuranText = '';
if (Array.isArray(corpus)) {
  fullQuranText = corpus.flatMap((s: any) => s.ayahs?.map((a: any) => a.textUthmani || a.text || '') || []).join(' ');
} else if (corpus.surahs) {
  fullQuranText = corpus.surahs.flatMap((s: any) => s.ayahs?.map((a: any) => a.textUthmani || a.text || '') || []).join(' ');
}

console.log(`Loaded Quran text length: ${fullQuranText.length.toLocaleString()} characters.`);

// 1. BASELINE RUN
const baselineResult = analyzeTextWithStandard(fullQuranText, BASELINE_STANDARD_PROFILE);
const baselineTotal = baselineResult.totalUnits;
const baselineYaa = baselineResult.categoryCounts['yaa'] || 0;
const baselineFaa = baselineResult.categoryCounts['faa'] || 0;
const baselineQaaf = baselineResult.categoryCounts['qaaf'] || 0;
const baselineBaa = baselineResult.categoryCounts['baa'] || 0;
const baselineTaa = baselineResult.categoryCounts['taa'] || 0;
const baselineThaa = baselineResult.categoryCounts['thaa'] || 0;

console.log('\n--- 1. BASELINE CANONICAL COUNTS ---');
console.log(`Total canonical units: ${baselineTotal.toLocaleString()}`);
console.log(`Yaa (ي): ${baselineYaa.toLocaleString()}`);
console.log(`Faa (ف): ${baselineFaa.toLocaleString()}`);
console.log(`Qaaf (ق): ${baselineQaaf.toLocaleString()}`);
console.log(`Baa (ب): ${baselineBaa.toLocaleString()}`);
console.log(`Taa (ت): ${baselineTaa.toLocaleString()}`);
console.log(`Thaa (ث): ${baselineThaa.toLocaleString()}`);

// Verify baseline purity: no alif_maqsura or faa_dotless in baseline profile
const baselineCatIds = BASELINE_STANDARD_PROFILE.categories.map(c => c.id);
if (baselineCatIds.includes('alif_maqsura') || baselineCatIds.includes('faa_dotless') || baselineCatIds.includes('baa_dotless')) {
  throw new Error('FAIL: Baseline profile contains unassigned special categories!');
}
console.log('✓ Baseline profile contains only 28 canonical categories.');

// 2. ASSIGN YAA -> ALIF MAQSURA, THEN CANCEL & RESTORE
console.log('\n--- 2. TEST ALIF MAQSURA (ى) ASSIGNMENT & CANCELLATION ---');
const profileMaqsura: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'test_maqsura',
  name: 'اختبار الألف المقصورة',
  isBuiltIn: false,
  mappingRules: {
    ...BASELINE_STANDARD_PROFILE.mappingRules,
    'ي': { sourceGrapheme: 'ي', sourceName: 'ياء', action: 'map_single', targetCategoryId: 'alif_maqsura', description: 'إسناد الياء للألف المقصورة' },
    '\u0649': { sourceGrapheme: '\u0649', sourceName: 'ألف مقصورة', action: 'map_single', targetCategoryId: 'alif_maqsura', description: 'إسناد رسم الألف المقصورة' },
    '\u06E6': { sourceGrapheme: '\u06E6', sourceName: 'ياء صغيرة', action: 'contextual', targetCategoryId: 'alif_maqsura', description: 'إسناد الياء الصغيرة' },
  }
};
profileMaqsura.categories = reconcileProfileCategories(profileMaqsura);

const maqsuraResult = analyzeTextWithStandard(fullQuranText, profileMaqsura);
const countMaqsura = maqsuraResult.categoryCounts['alif_maqsura'] || 0;
const remainingYaa = maqsuraResult.categoryCounts['yaa'] || 0;

console.log(`Assigned: Alif Maqsura count = ${countMaqsura.toLocaleString()}, Remaining Yaa count = ${remainingYaa}`);
if (countMaqsura !== baselineYaa) {
  throw new Error(`FAIL: Alif Maqsura count (${countMaqsura}) does not match baseline Yaa (${baselineYaa})`);
}
if (remainingYaa !== 0) {
  throw new Error(`FAIL: Remaining Yaa must be 0, got ${remainingYaa}`);
}
if (maqsuraResult.totalUnits !== baselineTotal) {
  throw new Error(`FAIL: Total units changed! Expected ${baselineTotal}, got ${maqsuraResult.totalUnits}`);
}
console.log('✓ Alif Maqsura received 100% of Yaa counts, Yaa dropped to 0, Total units unchanged.');

// Now CANCEL assignment back to baseline
const profileMaqsuraCancelled: StatisticalStandardProfile = {
  ...profileMaqsura,
  mappingRules: {
    ...profileMaqsura.mappingRules,
    'ي': { sourceGrapheme: 'ي', sourceName: 'ياء', action: 'map_single', targetCategoryId: 'yaa', description: 'استعادة الياء' },
    '\u0649': { sourceGrapheme: '\u0649', sourceName: 'ألف مقصورة', action: 'map_single', targetCategoryId: 'yaa', description: 'استعادة الألف المقصورة' },
    '\u06E6': { sourceGrapheme: '\u06E6', sourceName: 'ياء صغيرة', action: 'contextual', targetCategoryId: 'yaa', description: 'استعادة الياء الصغيرة' },
  }
};
profileMaqsuraCancelled.categories = reconcileProfileCategories(profileMaqsuraCancelled);
const cancelledMaqsuraResult = analyzeTextWithStandard(fullQuranText, profileMaqsuraCancelled);
const restoredYaa = cancelledMaqsuraResult.categoryCounts['yaa'] || 0;
const restoredMaqsura = cancelledMaqsuraResult.categoryCounts['alif_maqsura'] || 0;

console.log(`Cancelled: Restored Yaa count = ${restoredYaa.toLocaleString()}, Alif Maqsura count = ${restoredMaqsura}`);
if (restoredYaa !== baselineYaa) {
  throw new Error(`FAIL: Restored Yaa (${restoredYaa}) does not match baseline Yaa (${baselineYaa})`);
}
if (restoredMaqsura !== 0) {
  throw new Error(`FAIL: Alif Maqsura should be 0 after cancellation, got ${restoredMaqsura}`);
}
if (cancelledMaqsuraResult.totalUnits !== baselineTotal) {
  throw new Error(`FAIL: Total units changed after cancellation!`);
}
console.log('✓ Cancellation restored Yaa to 100% of baseline and reset Alif Maqsura cleanly.');

// 3. TEST FAA DOTLESS (ڡ): ARITHMETIC SUM OF FAA + QAAF, THEN CANCEL & RESTORE
console.log('\n--- 3. TEST FAA DOTLESS (ڡ) ARITHMETIC SUMMATION & CANCELLATION ---');
const profileFaaDotless: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'test_faa_dotless',
  name: 'اختبار الفاء بلا نقطة',
  isBuiltIn: false,
  mappingRules: {
    ...BASELINE_STANDARD_PROFILE.mappingRules,
    'ف': { sourceGrapheme: 'ف', sourceName: 'فاء', action: 'map_single', targetCategoryId: 'faa_dotless', description: 'إسناد الفاء للفاء بلا نقطة' },
    'ق': { sourceGrapheme: 'ق', sourceName: 'قاف', action: 'map_single', targetCategoryId: 'faa_dotless', description: 'إسناد القاف للفاء بلا نقطة' },
  }
};
profileFaaDotless.categories = reconcileProfileCategories(profileFaaDotless);

const faaDotlessResult = analyzeTextWithStandard(fullQuranText, profileFaaDotless);
const countFaaDotless = faaDotlessResult.categoryCounts['faa_dotless'] || 0;
const remainingFaa = faaDotlessResult.categoryCounts['faa'] || 0;
const remainingQaaf = faaDotlessResult.categoryCounts['qaaf'] || 0;

console.log(`Assigned: Faa Dotless count = ${countFaaDotless.toLocaleString()}`);
console.log(`Baseline Faa = ${baselineFaa.toLocaleString()}, Baseline Qaaf = ${baselineQaaf.toLocaleString()}`);
console.log(`Arithmetic sum (Faa + Qaaf) = ${(baselineFaa + baselineQaaf).toLocaleString()}`);

// Verify actual arithmetic addition and that Faa !== Qaaf
if (baselineFaa === baselineQaaf) {
  throw new Error(`Invalid test condition: Faa and Qaaf counts are identical!`);
}
console.log(`✓ Confirmed Faa (${baselineFaa}) != Qaaf (${baselineQaaf}) — counts are distinct.`);

if (countFaaDotless !== baselineFaa + baselineQaaf) {
  throw new Error(`FAIL: Faa dotless count (${countFaaDotless}) does not equal baseline Faa + Qaaf (${baselineFaa + baselineQaaf})`);
}
if (remainingFaa !== 0 || remainingQaaf !== 0) {
  throw new Error(`FAIL: Original Faa and Qaaf must be 0, got faa=${remainingFaa}, qaaf=${remainingQaaf}`);
}
if (faaDotlessResult.totalUnits !== baselineTotal) {
  throw new Error(`FAIL: Total units changed! Expected ${baselineTotal}, got ${faaDotlessResult.totalUnits}`);
}
console.log('✓ Faa Dotless accurately sums real counts of Faa and Qaaf without double counting.');

// Now CANCEL assignment of Faa and Qaaf
const profileFaaCancelled: StatisticalStandardProfile = {
  ...profileFaaDotless,
  mappingRules: {
    ...profileFaaDotless.mappingRules,
    'ف': { sourceGrapheme: 'ف', sourceName: 'فاء', action: 'map_single', targetCategoryId: 'faa', description: 'استعادة الفاء' },
    'ق': { sourceGrapheme: 'ق', sourceName: 'قاف', action: 'map_single', targetCategoryId: 'qaaf', description: 'استعادة القاف' },
  }
};
profileFaaCancelled.categories = reconcileProfileCategories(profileFaaCancelled);
const cancelledFaaResult = analyzeTextWithStandard(fullQuranText, profileFaaCancelled);
const restoredFaa = cancelledFaaResult.categoryCounts['faa'] || 0;
const restoredQaaf = cancelledFaaResult.categoryCounts['qaaf'] || 0;
const restoredFaaDotless = cancelledFaaResult.categoryCounts['faa_dotless'] || 0;

console.log(`Cancelled: Restored Faa = ${restoredFaa.toLocaleString()}, Restored Qaaf = ${restoredQaaf.toLocaleString()}, Faa Dotless = ${restoredFaaDotless}`);
if (restoredFaa !== baselineFaa || restoredQaaf !== baselineQaaf) {
  throw new Error(`FAIL: Restored Faa or Qaaf do not match baseline!`);
}
if (restoredFaaDotless !== 0) {
  throw new Error(`FAIL: Faa dotless should be 0 after cancellation, got ${restoredFaaDotless}`);
}
if (cancelledFaaResult.totalUnits !== baselineTotal) {
  throw new Error(`FAIL: Total units changed after cancellation!`);
}
console.log('✓ Cancellation restored Faa and Qaaf to 100% of baseline and reset Faa Dotless cleanly.');

// 4. TEST BAA DOTLESS (ٮ): BAA + TAA + THAA, THEN CANCEL & RESTORE
console.log('\n--- 4. TEST BAA DOTLESS (ٮ) SUMMATION & CANCELLATION ---');
const profileBaaDotless: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'test_baa_dotless',
  name: 'اختبار الباء بلا نقطة',
  isBuiltIn: false,
  mappingRules: {
    ...BASELINE_STANDARD_PROFILE.mappingRules,
    'ب': { sourceGrapheme: 'ب', sourceName: 'باء', action: 'map_single', targetCategoryId: 'baa_dotless', description: 'إسناد الباء' },
    'ت': { sourceGrapheme: 'ت', sourceName: 'تاء', action: 'map_single', targetCategoryId: 'baa_dotless', description: 'إسناد التاء' },
    'ث': { sourceGrapheme: 'ث', sourceName: 'ثاء', action: 'map_single', targetCategoryId: 'baa_dotless', description: 'إسناد الثاء' },
  }
};
profileBaaDotless.categories = reconcileProfileCategories(profileBaaDotless);

const expectedBaaDotless = baselineBaa + baselineTaa + baselineThaa;

// Note: in baseline, category 'taa' includes both open 'ت' and taa marbuta 'ة' (2,344 occurrences).
// If we map 'ب', 'ت', 'ث' and 'ة' to baa_dotless:
const profileBaaDotlessAll: StatisticalStandardProfile = {
  ...profileBaaDotless,
  mappingRules: {
    ...profileBaaDotless.mappingRules,
    '\u0629': { sourceGrapheme: '\u0629', sourceName: 'تاء مربوطة', action: 'map_single', targetCategoryId: 'baa_dotless', description: 'إسناد التاء المربوطة' }
  }
};
profileBaaDotlessAll.categories = reconcileProfileCategories(profileBaaDotlessAll);

const baaDotlessAllResult = analyzeTextWithStandard(fullQuranText, profileBaaDotlessAll);
const countBaaAll = baaDotlessAllResult.categoryCounts['baa_dotless'] || 0;
console.log(`With Taa Marbuta: Baa Dotless = ${countBaaAll.toLocaleString()}, Baseline (Baa+Taa+Thaa) = ${expectedBaaDotless.toLocaleString()}`);

if (countBaaAll !== expectedBaaDotless) {
  throw new Error(`FAIL: Baa Dotless count mismatch with Taa Marbuta! Got ${countBaaAll}, expected ${expectedBaaDotless}`);
}

// Now test cancellation
const profileBaaCancelled: StatisticalStandardProfile = {
  ...profileBaaDotlessAll,
  mappingRules: {
    ...profileBaaDotlessAll.mappingRules,
    'ب': { sourceGrapheme: 'ب', sourceName: 'باء', action: 'map_single', targetCategoryId: 'baa', description: 'استعادة الباء' },
    'ت': { sourceGrapheme: 'ت', sourceName: 'تاء', action: 'map_single', targetCategoryId: 'taa', description: 'استعادة التاء' },
    'ث': { sourceGrapheme: 'ث', sourceName: 'ثاء', action: 'map_single', targetCategoryId: 'thaa', description: 'استعادة الثاء' },
    '\u0629': { sourceGrapheme: '\u0629', sourceName: 'تاء مربوطة', action: 'map_single', targetCategoryId: 'taa', description: 'استعادة التاء المربوطة' },
  }
};
profileBaaCancelled.categories = reconcileProfileCategories(profileBaaCancelled);
const cancelledBaaResult = analyzeTextWithStandard(fullQuranText, profileBaaCancelled);
const restoredBaa = cancelledBaaResult.categoryCounts['baa'] || 0;
const restoredTaa = cancelledBaaResult.categoryCounts['taa'] || 0;
const restoredThaa = cancelledBaaResult.categoryCounts['thaa'] || 0;
const restoredBaaDotless = cancelledBaaResult.categoryCounts['baa_dotless'] || 0;

console.log(`Cancelled: Restored Baa = ${restoredBaa.toLocaleString()}, Taa = ${restoredTaa.toLocaleString()}, Thaa = ${restoredThaa.toLocaleString()}, Baa Dotless = ${restoredBaaDotless}`);
if (restoredBaa !== baselineBaa || restoredTaa !== baselineTaa || restoredThaa !== baselineThaa) {
  throw new Error(`FAIL: Restored Baa/Taa/Thaa do not match baseline!`);
}
if (restoredBaaDotless !== 0) {
  throw new Error(`FAIL: Baa dotless should be 0 after cancellation, got ${restoredBaaDotless}`);
}
if (cancelledBaaResult.totalUnits !== baselineTotal) {
  throw new Error(`FAIL: Total units changed after cancellation!`);
}
console.log('✓ Cancellation restored Baa, Taa, Thaa to 100% of baseline and reset Baa Dotless cleanly.');

// 5. TEST PERSISTENCE OF CATEGORY DEFINITIONS
console.log('\n--- 5. TEST CATEGORY DEFINITIONS PERSISTENCE & AVAILABILITY ---');
// Even when profile has zero rules pointing to special categories:
const emptyCustomProfile: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'custom_empty',
  name: 'معيار مخصص فارغ',
  isBuiltIn: false,
};
emptyCustomProfile.categories = reconcileProfileCategories(emptyCustomProfile);
const available = getAvailableTargetCategories(emptyCustomProfile);
const availableIds = available.map(c => c.id);

console.log(`Available target categories count: ${available.length}`);
if (!availableIds.includes('alif_maqsura')) throw new Error('FAIL: alif_maqsura not in available categories!');
if (!availableIds.includes('faa_dotless')) throw new Error('FAIL: faa_dotless not in available categories!');
if (!availableIds.includes('baa_dotless')) throw new Error('FAIL: baa_dotless not in available categories!');
console.log('✓ Category definitions for ى, ڡ, ٮ are permanently retained and selectable even when unassigned.');

// 6. TEST JSON EXPORT / IMPORT (PERSISTENCE SIMULATION)
console.log('\n--- 6. TEST JSON EXPORT / IMPORT / LOCALSTORAGE PERSISTENCE ---');
const customSavedProfile: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'custom_saved_audit',
  name: 'معيار تدقيق الحفظ والاستعادة',
  isBuiltIn: false,
  mappingRules: {
    ...BASELINE_STANDARD_PROFILE.mappingRules,
    'ي': { sourceGrapheme: 'ي', sourceName: 'ياء', action: 'map_single', targetCategoryId: 'alif_maqsura', description: 'إسناد الياء' },
    'ف': { sourceGrapheme: 'ف', sourceName: 'فاء', action: 'map_single', targetCategoryId: 'faa_dotless', description: 'إسناد الفاء' },
    'ق': { sourceGrapheme: 'ق', sourceName: 'قاف', action: 'map_single', targetCategoryId: 'faa_dotless', description: 'إسناد القاف' },
  }
};
customSavedProfile.categories = reconcileProfileCategories(customSavedProfile);
const savedHash = computeStatisticalProfileHash(customSavedProfile);
customSavedProfile.hash = savedHash;

const preResult = analyzeTextWithStandard(fullQuranText, customSavedProfile);

// Serialize to JSON (as localStorage or export does)
const jsonStr = JSON.stringify(customSavedProfile);
const restoredProfile = JSON.parse(jsonStr) as StatisticalStandardProfile;

const validation = validateStatisticalProfile(restoredProfile);
if (!validation.valid) {
  throw new Error(`FAIL: Restored profile validation failed: ${validation.errors.join(', ')}`);
}
const restoredHash = computeStatisticalProfileHash(restoredProfile);
if (restoredHash !== savedHash) {
  throw new Error(`FAIL: Restored profile hash (${restoredHash}) != saved hash (${savedHash})`);
}

const restoredResult = analyzeTextWithStandard(fullQuranText, restoredProfile);
if (restoredResult.categoryCounts['alif_maqsura'] !== preResult.categoryCounts['alif_maqsura']) {
  throw new Error('FAIL: Restored profile gives different Alif Maqsura count!');
}
if (restoredResult.categoryCounts['faa_dotless'] !== (baselineFaa + baselineQaaf)) {
  throw new Error('FAIL: Restored profile gives different Faa Dotless count!');
}
if (restoredResult.totalUnits !== baselineTotal) {
  throw new Error('FAIL: Restored profile total units changed!');
}
console.log(`Pre-serialization Alif Maqsura: ${preResult.categoryCounts['alif_maqsura']?.toLocaleString()}, Restored: ${restoredResult.categoryCounts['alif_maqsura']?.toLocaleString()}`);
console.log(`Pre-serialization Faa Dotless: ${preResult.categoryCounts['faa_dotless']?.toLocaleString()}, Restored: ${restoredResult.categoryCounts['faa_dotless']?.toLocaleString()}`);
console.log('✓ JSON serialization, validation, hash computation, and mathematical results are 100% stable across reloads.');

console.log('\n================================================================');
console.log('🎉 ALL AUDIT 1 & 2 VERIFICATIONS PASSED WITH ZERO ERRORS!');
console.log('================================================================\n');
