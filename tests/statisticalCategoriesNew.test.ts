/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Formal Test Suite for New Statistical Categories:
 * 1. Alif Maqsura (ى)
 * 2. Dotless Faa (ڡ)
 * 
 * Tests strictly verify:
 * - Independent category creation
 * - Selection availability in target options
 * - Single / multi letter assignment
 * - Zero double counting & exact conservation of total units
 * - Complete removal from source categories when reassigned
 * - Clean unassignment / restoration to canonical defaults
 * - Profile serialization, validation, and persistence round-trip
 */

import { test } from 'node:test';
import assert from 'node:assert';
import {
  BASELINE_STANDARD_PROFILE,
  ALIF_MAQSURA_CATEGORY,
  FAA_DOTLESS_CATEGORY,
  DOTLESS_BAA_CATEGORY,
  KNOWN_SPECIAL_CATEGORIES,
  getAvailableTargetCategories,
  reconcileProfileCategories,
  validateStatisticalProfile,
  computeStatisticalProfileHash,
  analyzeTextWithStandard
} from '../src/utils/statisticalStandardsEngine.js';
import {
  getEffectiveSurahsAndStats,
  clearStandardsIntegrationCache
} from '../src/utils/statisticalStandardsIntegration.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Load raw Kufi datasets
const corpusPath = join(process.cwd(), 'src/data/quranCorpus.json');
const surahsPurePath = join(process.cwd(), 'src/data/surahs_pure.json');
const letterStatsPath = join(process.cwd(), 'src/data/letterStats_pure.json');

const rawCorpus = JSON.parse(readFileSync(corpusPath, 'utf8'));
const rawSurahsPure = JSON.parse(readFileSync(surahsPurePath, 'utf8'));
const rawLetterStats = JSON.parse(readFileSync(letterStatsPath, 'utf8'));

test('Condition 1 & 2: New categories exist as independent statistical categories and are always available in target options', () => {
  assert.strictEqual(ALIF_MAQSURA_CATEGORY.id, 'alif_maqsura');
  assert.strictEqual(ALIF_MAQSURA_CATEGORY.symbol, 'ى');
  assert.strictEqual(ALIF_MAQSURA_CATEGORY.label, 'الألف المقصورة');

  assert.strictEqual(FAA_DOTLESS_CATEGORY.id, 'faa_dotless');
  assert.strictEqual(FAA_DOTLESS_CATEGORY.symbol, 'ڡ');
  assert.strictEqual(FAA_DOTLESS_CATEGORY.label, 'الفاء بلا نقطة');

  // Verify getAvailableTargetCategories always includes them even when baseline profile has 28 categories
  const targetCategories = getAvailableTargetCategories(BASELINE_STANDARD_PROFILE);
  const hasAlifMaqsura = targetCategories.some(c => c.id === 'alif_maqsura' && c.symbol === 'ى');
  const hasFaaDotless = targetCategories.some(c => c.id === 'faa_dotless' && c.symbol === 'ڡ');
  const hasBaaDotless = targetCategories.some(c => c.id === 'baa_dotless' && c.symbol === 'ٮ');

  assert.ok(hasAlifMaqsura, 'Target options must always include Alif Maqsura (ى)');
  assert.ok(hasFaaDotless, 'Target options must always include Dotless Faa (ڡ)');
  assert.ok(hasBaaDotless, 'Target options must include Dotless Baa (ٮ)');
});

test('Condition 3 & 9: Baseline profile does not assign any letter automatically and results remain identical', () => {
  // Baseline profile categories count is 28
  assert.strictEqual(BASELINE_STANDARD_PROFILE.categories.length, 28);
  assert.strictEqual(BASELINE_STANDARD_PROFILE.mappingRules['ي'].targetCategoryId, 'yaa');
  assert.strictEqual(BASELINE_STANDARD_PROFILE.mappingRules['ف'].targetCategoryId, 'faa');
  assert.strictEqual(BASELINE_STANDARD_PROFILE.mappingRules['ق'].targetCategoryId, 'qaaf');

  clearStandardsIntegrationCache();
  const baselineResult = getEffectiveSurahsAndStats(
    rawCorpus,
    rawSurahsPure,
    rawLetterStats,
    BASELINE_STANDARD_PROFILE
  );

  assert.strictEqual(baselineResult.isDynamic, false);
  assert.strictEqual(baselineResult.surahs.length, 114);
});

test('Test 1: Assigning Yaa (ي) to Alif Maqsura (ى) transfers all counts and leaves Yaa at zero with no double counting', () => {
  clearStandardsIntegrationCache();

  // 1. Get baseline Yaa count across Kufi corpus
  const baselineEval = getEffectiveSurahsAndStats(
    rawCorpus,
    rawSurahsPure,
    rawLetterStats,
    {
      ...BASELINE_STANDARD_PROFILE,
      id: 'test_baseline_eval',
      isBuiltIn: false
    }
  );
  const baselineYaaCount = baselineEval.letterStats.globalStats['ي'].totalOccurrences;
  assert.ok(baselineYaaCount > 0, 'Baseline Yaa count should be > 0');

  // 2. Create custom profile assigning both 'ي' and '\u0649' to 'alif_maqsura'
  const customProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  customProfile.id = 'profile_test_alif_maqsura';
  customProfile.isBuiltIn = false;
  customProfile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'إسناد الياء إلى الألف المقصورة'
  };
  customProfile.mappingRules['\u0649'] = {
    sourceGrapheme: '\u0649',
    sourceName: 'ألف مقصورة',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'إسناد رسم الألف المقصورة إلى فئة الألف المقصورة'
  };
  customProfile.mappingRules['\u06E6'] = {
    sourceGrapheme: '\u06E6',
    sourceName: 'ياء صغيرة للصلة',
    action: 'contextual',
    targetCategoryId: 'alif_maqsura',
    description: 'إسناد ياء الصلة الداخلية إلى فئة الألف المقصورة'
  };

  // Reconcile categories
  customProfile.categories = reconcileProfileCategories(customProfile);
  customProfile.hash = computeStatisticalProfileHash(customProfile);

  // Validate profile
  const validation = validateStatisticalProfile(customProfile);
  assert.ok(validation.valid, `Validation failed: ${validation.errors.join(', ')}`);

  // Verify category 'alif_maqsura' was auto-added to categories
  assert.ok(customProfile.categories.some((c: any) => c.id === 'alif_maqsura'));

  // Calculate dynamic statistics
  const dynamicResult = getEffectiveSurahsAndStats(
    rawCorpus,
    rawSurahsPure,
    rawLetterStats,
    customProfile
  );

  assert.strictEqual(dynamicResult.isDynamic, true);

  // Check counts:
  // - Category 'ي' must be 0 (since both U+064A and U+0649 were moved to alif_maqsura)
  // - Category 'ى' must receive all baseline Yaa occurrences
  const countYaa = dynamicResult.letterStats.globalStats['ي']?.totalOccurrences || 0;
  const countAlifMaqsura = dynamicResult.letterStats.globalStats['ى']?.totalOccurrences || 0;

  assert.strictEqual(countYaa, 0, 'Original Yaa category must be 0 after reassigning all Yaa to Alif Maqsura');
  assert.strictEqual(countAlifMaqsura, baselineYaaCount, 'Alif Maqsura must receive all occurrences of Yaa');

  // Check conservation of total units across all 114 surahs
  const dynamicGrandTotal = Object.values(dynamicResult.letterStats.globalStats)
    .reduce((sum, stat) => sum + stat.totalOccurrences, 0);
  const baselineGrandTotal = Object.values(baselineEval.letterStats.globalStats)
    .reduce((sum, stat) => sum + stat.totalOccurrences, 0);

  assert.strictEqual(dynamicGrandTotal, baselineGrandTotal, 'Total canonical units must be strictly conserved (zero double counting)');
});

test('Test 2: Assigning Faa (ف) and Qaaf (ق) to Dotless Faa (ڡ) combines their counts into the new category', () => {
  clearStandardsIntegrationCache();

  // 1. Get baseline Faa and Qaaf counts
  const baselineEval = getEffectiveSurahsAndStats(
    rawCorpus,
    rawSurahsPure,
    rawLetterStats,
    {
      ...BASELINE_STANDARD_PROFILE,
      id: 'test_baseline_eval2',
      isBuiltIn: false
    }
  );
  const baselineFaaCount = baselineEval.letterStats.globalStats['ف'].totalOccurrences;
  const baselineQaafCount = baselineEval.letterStats.globalStats['ق'].totalOccurrences;
  assert.ok(baselineFaaCount > 0, 'Baseline Faa count should be > 0');
  assert.ok(baselineQaafCount > 0, 'Baseline Qaaf count should be > 0');

  // 2. Create custom profile assigning both 'ف' and 'ق' to 'faa_dotless'
  const customProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  customProfile.id = 'profile_test_faa_dotless';
  customProfile.isBuiltIn = false;
  customProfile.mappingRules['ف'] = {
    sourceGrapheme: 'ف',
    sourceName: 'فاء',
    action: 'map_single',
    targetCategoryId: 'faa_dotless',
    description: 'إسناد الفاء إلى الفاء بلا نقطة'
  };
  customProfile.mappingRules['ق'] = {
    sourceGrapheme: 'ق',
    sourceName: 'قاف',
    action: 'map_single',
    targetCategoryId: 'faa_dotless',
    description: 'إسناد القاف إلى الفاء بلا نقطة'
  };

  customProfile.categories = reconcileProfileCategories(customProfile);
  customProfile.hash = computeStatisticalProfileHash(customProfile);

  const validation = validateStatisticalProfile(customProfile);
  assert.ok(validation.valid, `Validation failed: ${validation.errors.join(', ')}`);

  // Verify 'faa_dotless' is in categories
  assert.ok(customProfile.categories.some((c: any) => c.id === 'faa_dotless' && c.symbol === 'ڡ'));

  // Calculate dynamic stats
  const dynamicResult = getEffectiveSurahsAndStats(
    rawCorpus,
    rawSurahsPure,
    rawLetterStats,
    customProfile
  );

  const countFaa = dynamicResult.letterStats.globalStats['ف']?.totalOccurrences || 0;
  const countQaaf = dynamicResult.letterStats.globalStats['ق']?.totalOccurrences || 0;
  const countDotlessFaa = dynamicResult.letterStats.globalStats['ڡ']?.totalOccurrences || 0;

  assert.strictEqual(countFaa, 0, 'Faa count must drop to 0');
  assert.strictEqual(countQaaf, 0, 'Qaaf count must drop to 0');
  assert.strictEqual(countDotlessFaa, baselineFaaCount + baselineQaafCount, 'Dotless Faa must exactly equal count(ف) + count(ق)');

  // Verify conservation of total units
  const dynamicGrandTotal = Object.values(dynamicResult.letterStats.globalStats)
    .reduce((sum, stat) => sum + stat.totalOccurrences, 0);
  const baselineGrandTotal = Object.values(baselineEval.letterStats.globalStats)
    .reduce((sum, stat) => sum + stat.totalOccurrences, 0);

  assert.strictEqual(dynamicGrandTotal, baselineGrandTotal, 'Total canonical units must remain exactly conserved');
});

test('Test 3: Free assignment of additional letters (e.g. Baa to Dotless Faa, Kaaf to Alif Maqsura)', () => {
  const customProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  customProfile.id = 'profile_test_free_assignment';
  customProfile.isBuiltIn = false;

  // Assign Baa (ب) to Dotless Faa (ڡ)
  customProfile.mappingRules['ب'] = {
    sourceGrapheme: 'ب',
    sourceName: 'باء',
    action: 'map_single',
    targetCategoryId: 'faa_dotless',
    description: 'تجربة إسناد الباء إلى الفاء بلا نقطة'
  };

  // Assign Kaaf (ك) to Alif Maqsura (ى)
  customProfile.mappingRules['ك'] = {
    sourceGrapheme: 'ك',
    sourceName: 'كاف',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'تجربة إسناد الكاف إلى الألف المقصورة'
  };

  customProfile.categories = reconcileProfileCategories(customProfile);
  customProfile.hash = computeStatisticalProfileHash(customProfile);

  const validation = validateStatisticalProfile(customProfile);
  assert.ok(validation.valid, `Free assignment validation failed: ${validation.errors.join(', ')}`);

  // Test with sample verse
  const testVerse = 'بِكْتَابٍ'; // contains two ب ('بِ' and 'ابٍ') and one ك
  const analysis = analyzeTextWithStandard(testVerse, customProfile);

  assert.strictEqual(analysis.categoryCounts['faa_dotless'], 2, 'Should count both Baa letters into faa_dotless');
  assert.strictEqual(analysis.categoryCounts['alif_maqsura'], 1, 'Should count Kaaf into alif_maqsura');
  assert.strictEqual(analysis.categoryCounts['baa'] || 0, 0, 'Original Baa must be 0');
  assert.strictEqual(analysis.categoryCounts['kaaf'] || 0, 0, 'Original Kaaf must be 0');
});

test('Test 4: Unassigning letters restores original categories and baseline counts', () => {
  // Start with profile that had assignments
  const customProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  customProfile.id = 'profile_test_restore';
  customProfile.isBuiltIn = false;

  customProfile.mappingRules['ي'].targetCategoryId = 'alif_maqsura';
  customProfile.mappingRules['ف'].targetCategoryId = 'faa_dotless';
  customProfile.categories = reconcileProfileCategories(customProfile);

  // Both categories present
  assert.ok(customProfile.categories.some((c: any) => c.id === 'alif_maqsura'));
  assert.ok(customProfile.categories.some((c: any) => c.id === 'faa_dotless'));

  // Now unassign them (revert back to original)
  customProfile.mappingRules['ي'].targetCategoryId = 'yaa';
  customProfile.mappingRules['ف'].targetCategoryId = 'faa';
  customProfile.categories = reconcileProfileCategories(customProfile);

  // Categories should be back to 28
  assert.strictEqual(customProfile.categories.length, 28);
  assert.ok(!customProfile.categories.some((c: any) => c.id === 'alif_maqsura'));
  assert.ok(!customProfile.categories.some((c: any) => c.id === 'faa_dotless'));

  // Test verse
  const analysis = analyzeTextWithStandard('فِي', customProfile);
  assert.strictEqual(analysis.categoryCounts['faa'], 1);
  assert.strictEqual(analysis.categoryCounts['yaa'], 1);
  assert.strictEqual(analysis.categoryCounts['faa_dotless'] || 0, 0);
  assert.strictEqual(analysis.categoryCounts['alif_maqsura'] || 0, 0);
});

test('Test 5: Profile serialization, JSON round-trip, and validation persist assignments cleanly', () => {
  const customProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  customProfile.id = 'profile_json_roundtrip';
  customProfile.name = 'معيار تجريبي للألف المقصورة والفاء بلا نقطة';
  customProfile.isBuiltIn = false;
  customProfile.mappingRules['ي'].targetCategoryId = 'alif_maqsura';
  customProfile.mappingRules['ف'].targetCategoryId = 'faa_dotless';
  customProfile.mappingRules['ق'].targetCategoryId = 'faa_dotless';
  customProfile.categories = reconcileProfileCategories(customProfile);
  customProfile.hash = computeStatisticalProfileHash(customProfile);

  const jsonStr = JSON.stringify(customProfile);
  const deserialized = JSON.parse(jsonStr);

  const validation = validateStatisticalProfile(deserialized);
  assert.ok(validation.valid, `Deserialized validation failed: ${validation.errors.join(', ')}`);
  assert.strictEqual(deserialized.id, 'profile_json_roundtrip');
  assert.strictEqual(deserialized.mappingRules['ي'].targetCategoryId, 'alif_maqsura');
  assert.strictEqual(deserialized.mappingRules['ف'].targetCategoryId, 'faa_dotless');
  assert.strictEqual(deserialized.mappingRules['ق'].targetCategoryId, 'faa_dotless');
});
