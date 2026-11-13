import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_STANDARD_PROFILE,
  BASELINE_28_CATEGORIES,
  ALIF_MAQSURA_CATEGORY,
  resolveTerminalCategory,
  getDirectCategoryTarget,
  getTerminalCategories,
  validateMappingChain,
  formatMappingChain,
  analyzeTextWithStandard,
  reconcileProfileCategories,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine.js';
import {
  computeSurahLetterStatsDynamic,
  getEffectiveSurahsAndStats,
  getEffectiveSimilarityMatrix
} from '../src/utils/statisticalStandardsIntegration.js';
import { StatisticalStandardProfile } from '../src/types/statisticalStandards.js';

test('1. Single-level mapping (A -> B)', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // In baseline, 'ب' maps to category 'baa'
  const resBaa = resolveTerminalCategory('ب', profile);
  assert.equal(resBaa.terminalCategoryId, 'baa');
  assert.equal(resBaa.isChained, false);
  assert.equal(resBaa.isCycle, false);

  // Map 'ب' to 'alif' directly
  profile.mappingRules['ب'] = {
    sourceGrapheme: 'ب',
    sourceName: 'باء',
    action: 'map_single',
    targetCategoryId: 'alif',
    description: 'إسناد مباشر'
  };

  const res = resolveTerminalCategory('ب', profile);
  assert.equal(res.terminalCategoryId, 'alif');
  assert.equal(res.chain.length, 2);
  assert.deepEqual(res.chain, ['ب', 'alif']);
});

test('2. Two-level transitive mapping (A -> B -> C: ئ -> ي -> ى)', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Step 1: Assign Hamza on Yaa (ئ: \u0626) to Yaa (category: 'yaa')
  profile.mappingRules['\u0626'] = {
    sourceGrapheme: '\u0626',
    sourceName: 'ياء مهموزة',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'إسناد الهمزة على الياء إلى فئة الياء'
  };

  // Step 2: Assign Yaa (ي) to Alif Maqsura (category: 'alif_maqsura')
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'إسناد الياء إلى الألف المقصورة'
  };

  // Step 3: Alif Maqsura (ى: \u0649) maps to alif_maqsura (terminal)
  profile.mappingRules['\u0649'] = {
    sourceGrapheme: '\u0649',
    sourceName: 'ألف مقصورة',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'الألف المقصورة المستقلة'
  };

  profile.categories = reconcileProfileCategories(profile);

  // Check transitive resolution for 'ئ'
  const resHamzaYaa = resolveTerminalCategory('\u0626', profile);
  assert.equal(resHamzaYaa.terminalCategoryId, 'alif_maqsura');
  assert.equal(resHamzaYaa.isChained, true);
  assert.deepEqual(resHamzaYaa.chain, ['\u0626', 'yaa', 'alif_maqsura']);
  assert.equal(resHamzaYaa.terminalCategory.symbol, 'ى');

  // Check transitive resolution for 'ي'
  const resYaa = resolveTerminalCategory('ي', profile);
  assert.equal(resYaa.terminalCategoryId, 'alif_maqsura');
  assert.deepEqual(resYaa.chain, ['ي', 'alif_maqsura']);

  // Check terminal categories: 'yaa' must NOT be in terminal categories!
  const terminalCats = getTerminalCategories(profile);
  const terminalIds = terminalCats.map(c => c.id);
  assert.ok(!terminalIds.includes('yaa'), 'Category yaa must not appear in terminal categories');
  assert.ok(terminalIds.includes('alif_maqsura'), 'Category alif_maqsura must appear in terminal categories');

  // Test text analysis with: "شَيْءٌ" (contains yaa and hamza on line) and "قُرْئِ" (contains hamza on yaa ئ)
  const text = 'يَئِسَ هُدَى'; // contains: ي (yaa), ئ (hamza on yaa), ى (alif maqsura)
  const analysis = analyzeTextWithStandard(text, profile);

  // Counts of 'yaa' must be 0!
  assert.equal(analysis.categoryCounts['yaa'] || 0, 0, 'yaa count must be zero');
  // Counts of 'alif_maqsura' must contain all three (ي, ئ, ى = 3 units)
  assert.equal(analysis.categoryCounts['alif_maqsura'], 3, 'alif_maqsura must receive all units from chain');

  // Verify conservation of total units:
  // In 'يَئِسَ هُدَى': ي (alif_maqsura), ئ (alif_maqsura), س (seen), هـ (haa), د (daal), ى (alif_maqsura) = 6 units
  assert.equal(analysis.totalUnits, 6);
  assert.equal(analysis.categoryCounts['alif_maqsura'], 3);
  assert.equal(analysis.categoryCounts['seen'], 1);
  assert.equal(analysis.categoryCounts['haa'], 1);
  assert.equal(analysis.categoryCounts['daal'], 1);

  // Sum of terminal category counts must equal total units
  const sumCounts = terminalCats.reduce((sum, c) => sum + (analysis.categoryCounts[c.id] || 0), 0);
  assert.equal(sumCounts, analysis.totalUnits, 'No double counting and no lost units');
});

test('3. Three-level transitive mapping (A -> B -> C -> D: ئ -> ي -> ى -> ا)', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // ئ -> yaa
  profile.mappingRules['\u0626'] = {
    sourceGrapheme: '\u0626',
    sourceName: 'ياء مهموزة',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'ئ -> yaa'
  };
  // ي -> alif_maqsura
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'ي -> alif_maqsura'
  };
  // ى -> alif
  profile.mappingRules['\u0649'] = {
    sourceGrapheme: '\u0649',
    sourceName: 'ألف مقصورة',
    action: 'map_single',
    targetCategoryId: 'alif',
    description: 'ى -> alif'
  };

  profile.categories = reconcileProfileCategories(profile);

  const resHamzaYaa = resolveTerminalCategory('\u0626', profile);
  assert.equal(resHamzaYaa.terminalCategoryId, 'alif');
  assert.equal(resHamzaYaa.isChained, true);
  assert.deepEqual(resHamzaYaa.chain, ['\u0626', 'yaa', 'alif_maqsura', 'alif']);

  const resYaa = resolveTerminalCategory('ي', profile);
  assert.equal(resYaa.terminalCategoryId, 'alif');
  assert.deepEqual(resYaa.chain, ['ي', 'alif_maqsura', 'alif']);

  const resAlifMaqsura = resolveTerminalCategory('\u0649', profile);
  assert.equal(resAlifMaqsura.terminalCategoryId, 'alif');
  assert.deepEqual(resAlifMaqsura.chain, ['\u0649', 'alif']);

  // Analysis of 'يَئِسَ هُدَى':
  // All 'ي', 'ئ', and 'ى' must now flow completely into 'alif'!
  const analysis = analyzeTextWithStandard('يَئِسَ هُدَى', profile);
  assert.equal(analysis.categoryCounts['yaa'] || 0, 0);
  assert.equal(analysis.categoryCounts['alif_maqsura'] || 0, 0);
  assert.equal(analysis.categoryCounts['alif'], 3);
  assert.equal(analysis.totalUnits, 6);
});

test('4. Many-to-one converging chains', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Map ب, ت, ث to baa_dotless (ٮ)
  ['ب', 'ت', 'ث'].forEach(ch => {
    profile.mappingRules[ch] = {
      sourceGrapheme: ch,
      sourceName: ch,
      action: 'map_single',
      targetCategoryId: 'baa_dotless',
      description: 'إسناد إلى الباء بلا نقطة'
    };
  });

  profile.categories = reconcileProfileCategories(profile);

  const resB = resolveTerminalCategory('ب', profile);
  const resT = resolveTerminalCategory('ت', profile);
  const resTh = resolveTerminalCategory('ث', profile);

  assert.equal(resB.terminalCategoryId, 'baa_dotless');
  assert.equal(resT.terminalCategoryId, 'baa_dotless');
  assert.equal(resTh.terminalCategoryId, 'baa_dotless');

  const text = 'ثَبَتَ'; // ث (1), ب (1), ت (1) -> all 3 to baa_dotless
  const analysis = analyzeTextWithStandard(text, profile);
  assert.equal(analysis.totalUnits, 3);
  assert.equal(analysis.categoryCounts['baa_dotless'], 3);
  assert.equal(analysis.categoryCounts['baa'] || 0, 0);
  assert.equal(analysis.categoryCounts['taa'] || 0, 0);
  assert.equal(analysis.categoryCounts['thaa'] || 0, 0);
});

test('5. Changing intermediate target (A -> B -> C changed to B -> D)', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Start with: ئ -> yaa -> alif_maqsura
  profile.mappingRules['\u0626'] = {
    sourceGrapheme: '\u0626',
    sourceName: 'ياء مهموزة',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'ئ -> yaa'
  };
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'ي -> alif_maqsura'
  };

  assert.equal(resolveTerminalCategory('\u0626', profile).terminalCategoryId, 'alif_maqsura');

  // Change intermediate target: Yaa (ي) -> Daal (daal)
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'daal',
    description: 'ي -> daal'
  };

  // Now both ئ and ي must dynamically resolve to 'daal'
  const resHamza = resolveTerminalCategory('\u0626', profile);
  assert.equal(resHamza.terminalCategoryId, 'daal');
  assert.deepEqual(resHamza.chain, ['\u0626', 'yaa', 'daal']);

  const resYaa = resolveTerminalCategory('ي', profile);
  assert.equal(resYaa.terminalCategoryId, 'daal');
  assert.deepEqual(resYaa.chain, ['ي', 'daal']);

  // And alif_maqsura (ى) remains independent
  const resMaqsura = resolveTerminalCategory('\u0649', profile);
  // In baseline, \u0649 mapped to yaa, so now \u0649 -> yaa -> daal
  assert.equal(resMaqsura.terminalCategoryId, 'daal');
});

test('6. Unmapping intermediate category (A -> B -> C changed to B -> B)', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Start with: ئ -> yaa -> alif_maqsura
  profile.mappingRules['\u0626'] = {
    sourceGrapheme: '\u0626',
    sourceName: 'ياء مهموزة',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'ئ -> yaa'
  };
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'ي -> alif_maqsura'
  };

  assert.equal(resolveTerminalCategory('\u0626', profile).terminalCategoryId, 'alif_maqsura');

  // Unmap Yaa: reset it back to 'yaa'
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'استعادة ياء كفئة مستقلة'
  };

  // Now yaa has no forwarding (target === 'yaa' === cat.id)
  assert.equal(getDirectCategoryTarget('yaa', profile), null);

  // ئ resolves to yaa (terminal)
  const resHamza = resolveTerminalCategory('\u0626', profile);
  assert.equal(resHamza.terminalCategoryId, 'yaa');
  assert.deepEqual(resHamza.chain, ['\u0626', 'yaa']);
  assert.equal(resHamza.isChained, false);

  // 'yaa' is now back in terminal categories!
  const terminalCats = getTerminalCategories(profile);
  assert.ok(terminalCats.some(c => c.id === 'yaa'));
});

test('7. Cycle detection and prevention', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Setup A -> B -> C
  // alif -> baa
  profile.mappingRules['ا'] = {
    sourceGrapheme: 'ا',
    sourceName: 'ألف',
    action: 'map_single',
    targetCategoryId: 'baa',
    description: 'ا -> baa'
  };
  // baa -> taa
  profile.mappingRules['ب'] = {
    sourceGrapheme: 'ب',
    sourceName: 'باء',
    action: 'map_single',
    targetCategoryId: 'taa',
    description: 'ب -> taa'
  };

  // Attempt to set taa (ت) -> alif: this would create: alif -> baa -> taa -> alif!
  const validation = validateMappingChain('ت', 'alif', profile);
  assert.equal(validation.isValid, false, 'Cycle must be rejected');
  assert.ok(validation.error?.includes('حلقة إسناد دائرية مغلقة'), 'Error message must clearly explain the cycle');

  // Setting taa (ت) -> daal is valid
  const validCheck = validateMappingChain('ت', 'daal', profile);
  assert.equal(validCheck.isValid, true);

  // Setting self-assignment (taa -> taa) is valid (unmapping)
  const selfCheck = validateMappingChain('taa', 'taa', profile);
  assert.equal(selfCheck.isValid, true);

  // Test engine resilience: if an invalid cycle were loaded, resolveTerminalCategory must NOT infinite loop
  profile.mappingRules['ت'] = {
    sourceGrapheme: 'ت',
    sourceName: 'تاء',
    action: 'map_single',
    targetCategoryId: 'alif',
    description: 'حلقة دائرية متعمدة للاختبار'
  };

  const cycleRes = resolveTerminalCategory('ا', profile);
  assert.equal(cycleRes.isCycle, true);
  assert.ok(cycleRes.error?.includes('حلقة إسناد دائرية مغلقة'));
});

test('8. Persistence, Hash Determinism & JSON Roundtrip', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Configure transitive chain: ئ -> yaa -> alif_maqsura
  profile.mappingRules['\u0626'] = {
    sourceGrapheme: '\u0626',
    sourceName: 'ياء مهموزة',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'ئ -> yaa'
  };
  profile.mappingRules['ي'] = {
    sourceGrapheme: 'ي',
    sourceName: 'ياء',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'ي -> alif_maqsura'
  };

  profile.categories = reconcileProfileCategories(profile);
  const hash1 = computeStatisticalProfileHash(profile);
  profile.hash = hash1;

  // JSON serialization roundtrip
  const jsonStr = JSON.stringify(profile);
  const restoredProfile: StatisticalStandardProfile = JSON.parse(jsonStr);
  const hash2 = computeStatisticalProfileHash(restoredProfile);

  assert.equal(hash1, hash2, 'Hash must be identical across roundtrip');

  // Verify transitive resolution on restored profile
  const restoredRes = resolveTerminalCategory('\u0626', restoredProfile);
  assert.equal(restoredRes.terminalCategoryId, 'alif_maqsura');
  assert.deepEqual(restoredRes.chain, ['\u0626', 'yaa', 'alif_maqsura']);
});

test('9. Total count conservation and zero double counting across full analysis', () => {
  const profile: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));

  // Configure multiple simultaneous chains:
  // Chain 1: ئ -> yaa -> alif_maqsura
  profile.mappingRules['\u0626'] = { sourceGrapheme: '\u0626', sourceName: 'ياء مهموزة', action: 'map_single', targetCategoryId: 'yaa', description: '' };
  profile.mappingRules['ي'] = { sourceGrapheme: 'ي', sourceName: 'ياء', action: 'map_single', targetCategoryId: 'alif_maqsura', description: '' };

  // Chain 2: ث -> ت -> baa
  profile.mappingRules['ث'] = { sourceGrapheme: 'ث', sourceName: 'ثاء', action: 'map_single', targetCategoryId: 'taa', description: '' };
  profile.mappingRules['ت'] = { sourceGrapheme: 'ت', sourceName: 'تاء', action: 'map_single', targetCategoryId: 'baa', description: '' };

  profile.categories = reconcileProfileCategories(profile);
  const terminalCats = getTerminalCategories(profile);

  // Intermediate categories 'yaa' and 'taa' must not be terminal
  const terminalIds = terminalCats.map(c => c.id);
  assert.ok(!terminalIds.includes('yaa'));
  assert.ok(!terminalIds.includes('taa'));

  const sampleCorpusText = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ قُلْ هُوَ ٱللَّهُ أَحَدٌ ٱللَّهُ ٱلصَّمَدُ لَمْ يَلِدْ وَلَمْ يُولَدْ وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌ';
  const result = analyzeTextWithStandard(sampleCorpusText, profile);

  assert.ok(result.totalUnits > 0);

  // Sum of counts over ALL terminal categories must equal totalUnits exactly
  let sumTerminalCounts = 0;
  for (const cat of terminalCats) {
    sumTerminalCounts += (result.categoryCounts[cat.id] || 0);
  }
  assert.equal(sumTerminalCounts, result.totalUnits, 'Sum of terminal category counts must strictly equal totalUnits');

  // Sum of percentages over all terminal categories must equal 100%
  let sumTerminalPercentages = 0;
  for (const cat of terminalCats) {
    sumTerminalPercentages += (result.categoryPercentages[cat.id] || 0);
  }
  assert.ok(Math.abs(sumTerminalPercentages - 100.0) < 0.001, `Percentages must sum to 100%, got ${sumTerminalPercentages}`);

  // Forwarded categories must have exactly 0 counts
  assert.equal(result.categoryCounts['yaa'] || 0, 0);
  assert.equal(result.categoryCounts['taa'] || 0, 0);
  assert.equal(result.categoryPercentages['yaa'] || 0, 0);
  assert.equal(result.categoryPercentages['taa'] || 0, 0);
});
