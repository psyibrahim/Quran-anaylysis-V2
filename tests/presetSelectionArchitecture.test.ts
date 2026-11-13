import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  BUILT_IN_PROFILES,
  analyzeTextWithStandard,
  reconcileProfileCategories,
  computeStatisticalProfileHash,
  createBaselineMappingRules
} from '../src/utils/statisticalStandardsEngine';
import { StatisticalStandardProfile } from '../src/types/statisticalStandards';

test('Presets Architecture: Stage 1 to Stage 2 Presets Integration Suite', async (t) => {
  
  await t.test('1. Baseline canonical standard is the default and has 0 dotless mappings', () => {
    assert.equal(BASELINE_STANDARD_PROFILE.id, 'preset_baseline_28');
    assert.equal(BASELINE_STANDARD_PROFILE.categories.length, 28);

    // Verify baseline letter rules
    const rules = BASELINE_STANDARD_PROFILE.mappingRules;
    assert.equal(rules['ب'].targetCategoryId, 'baa');
    assert.equal(rules['ت'].targetCategoryId, 'taa');
    assert.equal(rules['ث'].targetCategoryId, 'thaa');
    assert.equal(rules['ن'].targetCategoryId, 'noon');
    assert.equal(rules['ي'].targetCategoryId, 'yaa');
    assert.equal(rules['ج'].targetCategoryId, 'jeem');
    assert.equal(rules['خ'].targetCategoryId, 'khaa');
    assert.equal(rules['د'].targetCategoryId, 'daal');
    assert.equal(rules['ذ'].targetCategoryId, 'thaal');
    assert.equal(rules['ر'].targetCategoryId, 'raa');
    assert.equal(rules['ز'].targetCategoryId, 'zay');
    assert.equal(rules['س'].targetCategoryId, 'seen');
    assert.equal(rules['ش'].targetCategoryId, 'sheen');
    assert.equal(rules['ص'].targetCategoryId, 'saad');
    assert.equal(rules['ض'].targetCategoryId, 'daad');
    assert.equal(rules['ط'].targetCategoryId, 'taa_heavy');
    assert.equal(rules['ظ'].targetCategoryId, 'zaa_heavy');
    assert.equal(rules['ع'].targetCategoryId, 'ayn');
    assert.equal(rules['غ'].targetCategoryId, 'ghayn');
    assert.equal(rules['ف'].targetCategoryId, 'faa');
    assert.equal(rules['ق'].targetCategoryId, 'qaaf');
    assert.equal(rules['\u0629'].targetCategoryId, 'taa');
  });

  await t.test('2. DOTLESS_CATEGORIES_PROFILE is registered in BUILT_IN_PROFILES with exact ID', () => {
    assert.equal(DOTLESS_CATEGORIES_PROFILE.id, 'preset_dotless_categories');
    assert.equal(DOTLESS_CATEGORIES_PROFILE.isBuiltIn, true);
    
    const found = BUILT_IN_PROFILES.find(p => p.id === 'preset_dotless_categories');
    assert.ok(found, 'DOTLESS_CATEGORIES_PROFILE must be present in BUILT_IN_PROFILES');
    assert.equal(found.id, DOTLESS_CATEGORIES_PROFILE.id);
  });

  await t.test('3. Exact 12 mappings table verification for the Dotless Preset', () => {
    const rules = DOTLESS_CATEGORIES_PROFILE.mappingRules;

    // 1. ب، ت، ث -> الباء بلا نقطة (ٮ)
    assert.equal(rules['ب'].targetCategoryId, 'baa_dotless', 'ب must map to baa_dotless');
    assert.equal(rules['ت'].targetCategoryId, 'baa_dotless', 'ت must map to baa_dotless');
    assert.equal(rules['ث'].targetCategoryId, 'baa_dotless', 'ث must map to baa_dotless');

    // 2. ن -> تبقى نوناً دون تغيير (استثناء مقصود)
    assert.equal(rules['ن'].targetCategoryId, 'noon', 'ن must strictly remain noon');

    // 3. ي -> الألف المقصورة (ى)
    assert.equal(rules['ي'].targetCategoryId, 'alif_maqsura', 'ي must map to alif_maqsura');
    assert.equal(rules['\u0649'].targetCategoryId, 'alif_maqsura', 'ى must map to alif_maqsura');
    assert.equal(rules['\u06E6'].targetCategoryId, 'alif_maqsura', 'small yaa must map to alif_maqsura');

    // 4. ج، خ -> الحاء (ح)
    assert.equal(rules['ج'].targetCategoryId, 'haa_pure', 'ج must map to haa_pure');
    assert.equal(rules['خ'].targetCategoryId, 'haa_pure', 'خ must map to haa_pure');
    assert.equal(rules['ح'].targetCategoryId, 'haa_pure', 'ح must remain haa_pure');

    // 5. د، ذ -> الدال (د)
    assert.equal(rules['د'].targetCategoryId, 'daal', 'د must remain daal');
    assert.equal(rules['ذ'].targetCategoryId, 'daal', 'ذ must map to daal');

    // 6. ر، ز -> الراء (ر)
    assert.equal(rules['ر'].targetCategoryId, 'raa', 'ر must remain raa');
    assert.equal(rules['ز'].targetCategoryId, 'raa', 'ز must map to raa');

    // 7. س، ش -> السين (س)
    assert.equal(rules['س'].targetCategoryId, 'seen', 'س must remain seen');
    assert.equal(rules['ش'].targetCategoryId, 'seen', 'ش must map to seen');

    // 8. ص، ض -> الصاد (ص)
    assert.equal(rules['ص'].targetCategoryId, 'saad', 'ص must remain saad');
    assert.equal(rules['ض'].targetCategoryId, 'saad', 'ض must map to saad');

    // 9. ط، ظ -> الطاء (ط)
    assert.equal(rules['ط'].targetCategoryId, 'taa_heavy', 'ط must remain taa_heavy');
    assert.equal(rules['ظ'].targetCategoryId, 'taa_heavy', 'ظ must map to taa_heavy');

    // 10. ع، غ -> العين (ع)
    assert.equal(rules['ع'].targetCategoryId, 'ayn', 'ع must remain ayn');
    assert.equal(rules['غ'].targetCategoryId, 'ayn', 'غ must map to ayn');

    // 11. ف، ق -> الفاء بلا نقطة (ڡ)
    assert.equal(rules['ف'].targetCategoryId, 'faa_dotless', 'ف must map to faa_dotless');
    assert.equal(rules['ق'].targetCategoryId, 'faa_dotless', 'ق must map to faa_dotless');

    // 12. ة -> الهاء (ه)
    assert.equal(rules['\u0629'].targetCategoryId, 'haa', 'ة must map to haa');
  });

  await t.test('4. Dotless preset evaluation on sample text: no double counting and exact category attribution', () => {
    // Test text: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"
    const text = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const resultBaseline = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
    const resultDotless = analyzeTextWithStandard(text, DOTLESS_CATEGORIES_PROFILE);

    // Baseline: 'ب' is counted under 'baa', 'ي' under 'yaa', 'ن' under 'noon'
    assert.equal(resultBaseline.categoryCounts['baa'], 1);
    assert.equal(resultBaseline.categoryCounts['yaa'], 1);
    assert.equal(resultBaseline.categoryCounts['noon'], 1);
    assert.equal(resultBaseline.categoryCounts['baa_dotless'] || 0, 0);
    assert.equal(resultBaseline.categoryCounts['alif_maqsura'] || 0, 0);

    // Dotless Preset: 'ب' -> 'baa_dotless', 'ي' -> 'alif_maqsura', 'ن' remains 'noon'
    assert.equal(resultDotless.categoryCounts['baa_dotless'], 1, 'ب must be counted under baa_dotless');
    assert.equal(resultDotless.categoryCounts['baa'] || 0, 0, 'baa category must be 0');
    assert.equal(resultDotless.categoryCounts['alif_maqsura'], 1, 'ي must be counted under alif_maqsura');
    assert.equal(resultDotless.categoryCounts['yaa'] || 0, 0, 'yaa category must be 0');
    assert.equal(resultDotless.categoryCounts['noon'], 1, 'ن must remain counted under noon');

    // Total produced units must remain identical between baseline and dotless
    assert.equal(
      resultDotless.units.length,
      resultBaseline.units.length,
      'Total units must be strictly conserved without double counting'
    );
  });

  await t.test('5. Switching between presets restores baseline completely without residual mappings', () => {
    // Simulate user selecting dotless preset
    let currentProfile = DOTLESS_CATEGORIES_PROFILE;
    assert.equal(currentProfile.mappingRules['ب'].targetCategoryId, 'baa_dotless');

    // Simulate user switching back to alphabet preset (resetToBaseline)
    currentProfile = BASELINE_STANDARD_PROFILE;
    assert.equal(currentProfile.mappingRules['ب'].targetCategoryId, 'baa');
    assert.equal(currentProfile.mappingRules['ي'].targetCategoryId, 'yaa');
    assert.equal(currentProfile.mappingRules['ف'].targetCategoryId, 'faa');
    assert.equal(currentProfile.mappingRules['ق'].targetCategoryId, 'qaaf');
    assert.equal(currentProfile.mappingRules['\u0629'].targetCategoryId, 'taa');
    assert.equal(currentProfile.id, 'preset_baseline_28');
  });

  await t.test('6. User customization on top of Dotless Preset preserves other 11 mappings and clones as custom', () => {
    // Simulate user customizing 'ج' back to 'jeem' on top of dotless profile
    const clonedProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(DOTLESS_CATEGORIES_PROFILE)),
      id: 'custom_dotless_mod_1',
      name: 'تخصيص: معيار الفئات غير المنقوطة',
      isBuiltIn: false
    };

    // Modify 'ج' back to 'jeem'
    clonedProfile.mappingRules['ج'] = {
      sourceGrapheme: 'ج',
      sourceName: 'جيم',
      action: 'map_single',
      targetCategoryId: 'jeem',
      description: 'استعادة الجيم'
    };

    // Reconcile and verify
    clonedProfile.categories = reconcileProfileCategories(clonedProfile);
    clonedProfile.hash = computeStatisticalProfileHash(clonedProfile);

    // 'ج' is jeem, while 'خ' is still haa_pure
    assert.equal(clonedProfile.mappingRules['ج'].targetCategoryId, 'jeem');
    assert.equal(clonedProfile.mappingRules['خ'].targetCategoryId, 'haa_pure');
    // 'ب' is still baa_dotless
    assert.equal(clonedProfile.mappingRules['ب'].targetCategoryId, 'baa_dotless');
    // 'ن' is still noon
    assert.equal(clonedProfile.mappingRules['ن'].targetCategoryId, 'noon');
    // Original built-in DOTLESS_CATEGORIES_PROFILE is completely unaffected
    assert.equal(DOTLESS_CATEGORIES_PROFILE.mappingRules['ج'].targetCategoryId, 'haa_pure');
  });
});
