import test from 'node:test';
import assert from 'node:assert/strict';
import quranCorpusData from '../src/data/quranCorpus.json';
import surahsData from '../src/data/surahs.json';
import letterStatsData from '../src/data/letterStats.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import { SurahData, LetterStatsData } from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  getTerminalCategories,
  resolveTerminalCategory,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  loadStoredStandards,
  saveStoredStandards,
  STORAGE_KEY_STANDARDS,
  QuranSurahCorpus
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  getEffectiveSimilarityMatrix,
  computeSurahLetterStatsDynamic,
  clearStandardsIntegrationCache
} from '../src/utils/statisticalStandardsIntegration';

const corpus = quranCorpusData as QuranSurahCorpus[];
const baseSurahs = surahsData as SurahData[];
const baseLetterStats = letterStatsData as LetterStatsData;
const baseSimilarityMatrix = similarityMatrixData as number[][];

test('Rigorous Audit of Canonical & Archaic Dotless Quranic Standards', async (t) => {

  // =========================================================================
  // Test 1: Canonical Baseline Default Mappings (المعيار الكانوني المرجعي)
  // =========================================================================
  await t.test('1. Canonical Standard Default Mappings (ئ -> ي, ؤ -> و)', async (t2) => {
    // 1.1 Direct mapping rules check
    const ruleYaaHamza = BASELINE_STANDARD_PROFILE.mappingRules['\u0626'];
    const ruleWawHamza = BASELINE_STANDARD_PROFILE.mappingRules['\u0624'];

    assert.ok(ruleYaaHamza, 'Rule for ئ must exist');
    assert.equal(ruleYaaHamza.action, 'map_single');
    assert.equal(ruleYaaHamza.targetCategoryId, 'yaa', 'ئ must target yaa directly in Canonical');

    assert.ok(ruleWawHamza, 'Rule for ؤ must exist');
    assert.equal(ruleWawHamza.action, 'map_single');
    assert.equal(ruleWawHamza.targetCategoryId, 'waw', 'ؤ must target waw directly in Canonical');

    // 1.2 Transitive terminal resolution check
    const resYaaHamza = resolveTerminalCategory('\u0626', BASELINE_STANDARD_PROFILE);
    assert.equal(resYaaHamza.terminalCategoryId, 'yaa', 'Terminal category of ئ must be yaa');
    assert.equal(resYaaHamza.terminalCategory.symbol, 'ي');

    const resWawHamza = resolveTerminalCategory('\u0624', BASELINE_STANDARD_PROFILE);
    assert.equal(resWawHamza.terminalCategoryId, 'waw', 'Terminal category of ؤ must be waw');
    assert.equal(resWawHamza.terminalCategory.symbol, 'و');

    // 1.3 Total categories count must strictly remain 28 (no new categories created)
    const terminalCats = getTerminalCategories(BASELINE_STANDARD_PROFILE);
    assert.equal(terminalCats.length, 28, 'Canonical standard must have exactly 28 terminal categories');
    assert.ok(terminalCats.some(c => c.id === 'yaa' && c.symbol === 'ي'));
    assert.ok(terminalCats.some(c => c.id === 'waw' && c.symbol === 'و'));
    assert.equal(terminalCats.some(c => c.id === 'hamza'), false, 'Canonical must not have standalone hamza category');

    // 1.4 Single-ayah analysis verification
    // "يُؤْمِنُونَ" has ؤ which must count towards waw
    // "سُئِلُوا" has ئ which must count towards yaa
    const sampleAnalysis = analyzeTextWithStandard('يُؤْمِنُ بِالْغَيْبِ وَيُقِيمُونَ الصَّلَاةَ سُئِلُوا', BASELINE_STANDARD_PROFILE);
    assert.ok(sampleAnalysis.categoryCounts['waw'] >= 1);
    assert.ok(sampleAnalysis.categoryCounts['yaa'] >= 1);
  });

  // =========================================================================
  // Test 2: Archaic Dotless Standard Default Mappings & Laam-Alif
  // =========================================================================
  await t.test('2. Archaic Dotless Standard (ئ -> ي, ؤ -> و, ة -> ه + وحدة لا)', async (t2) => {
    // 2.1 Direct mapping rules check
    const ruleYaaHamza = DOTLESS_CATEGORIES_PROFILE.mappingRules['\u0626'];
    const ruleWawHamza = DOTLESS_CATEGORIES_PROFILE.mappingRules['\u0624'];
    const ruleTaaMarbuta = DOTLESS_CATEGORIES_PROFILE.mappingRules['\u0629'];

    assert.ok(ruleYaaHamza, 'Rule for ئ must exist in Dotless');
    assert.equal(ruleYaaHamza.targetCategoryId, 'yaa', 'ئ must target yaa directly');

    assert.ok(ruleWawHamza, 'Rule for ؤ must exist in Dotless');
    assert.equal(ruleWawHamza.targetCategoryId, 'waw', 'ؤ must target waw directly');

    assert.ok(ruleTaaMarbuta, 'Rule for ة must exist in Dotless');
    assert.equal(ruleTaaMarbuta.targetCategoryId, 'haa', 'ة must target haa directly');

    // 2.2 Transitive resolution check
    // In Dotless, yaa forwards to alif_maqsura (ى), so ئ transits: ئ -> yaa -> alif_maqsura
    const resYaa = resolveTerminalCategory('\u0626', DOTLESS_CATEGORIES_PROFILE);
    assert.equal(resYaa.terminalCategoryId, 'alif_maqsura', 'ئ must transitively resolve to alif_maqsura in Dotless');
    assert.equal(resYaa.terminalCategory.symbol, 'ى');
    assert.equal(resYaa.isChained, true);

    const resWaw = resolveTerminalCategory('\u0624', DOTLESS_CATEGORIES_PROFILE);
    assert.equal(resWaw.terminalCategoryId, 'waw', 'ؤ must resolve to waw in Dotless');
    assert.equal(resWaw.terminalCategory.symbol, 'و');

    const resTaaMarbuta = resolveTerminalCategory('\u0629', DOTLESS_CATEGORIES_PROFILE);
    assert.equal(resTaaMarbuta.terminalCategoryId, 'haa', 'ة must resolve to haa in Dotless');
    assert.equal(resTaaMarbuta.terminalCategory.symbol, 'ه');

    // 2.3 Laam-Alif contextual rule enabled by default
    const laamAlifRule = DOTLESS_CATEGORIES_PROFILE.contextualRules.find(
      r => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
    );
    assert.ok(laamAlifRule, 'Laam-Alif rule must exist in contextualRules');
    assert.equal(laamAlifRule.enabled, true, 'Laam-Alif unit must be enabled by default in Dotless standard');

    // 2.4 Terminal categories check: must have 18 categories including 'laam_alif' (لا)
    const terminalCats = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    assert.equal(terminalCats.length, 18, 'Dotless standard with Laam-Alif must have exactly 18 terminal categories');
    const hasLaamAlif = terminalCats.some(c => c.id === 'laam_alif' && c.symbol === 'لا');
    assert.ok(hasLaamAlif, 'Terminal categories must include laam_alif category');

    // 2.5 Unit analysis: Laam-Alif treated as composite unit, not two separate letters
    const sampleLaText = 'لَا إِلَٰهَ إِلَّا ٱللَّهُ'; // Contains "لَا" and "إِلَّا"
    const analysisLa = analyzeTextWithStandard(sampleLaText, DOTLESS_CATEGORIES_PROFILE);
    assert.ok(analysisLa.categoryCounts['laam_alif'] >= 2, 'Must recognize at least 2 composite لا units');
    
    // Verify that composite unit has sourceGrapheme containing both characters
    const laUnits = analysisLa.units.filter(u => u.categoryId === 'laam_alif');
    assert.ok(laUnits.length >= 2);
    laUnits.forEach(u => {
      assert.equal(u.unitChar, 'لا');
      assert.ok(u.sourceGrapheme.startsWith('ل'));
    });
  });

  // =========================================================================
  // Test 3: Standards Switching & Isolation (عدم اختلاط الإعدادات)
  // =========================================================================
  await t.test('3. Standards Switching and Complete Profile Isolation', async (t2) => {
    clearStandardsIntegrationCache();

    // 3.1 Load Canonical
    const canonResult1 = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, BASELINE_STANDARD_PROFILE);
    assert.equal(canonResult1.letterStats.letters.length, 28);
    const s2Canon1 = canonResult1.surahs[1];
    assert.equal(s2Canon1.letters.plainCounts['ي'], 1890);
    assert.equal(s2Canon1.letters.plainCounts['و'], 2130);
    assert.equal(s2Canon1.letters.plainCounts['ا'], 4465);

    // 3.2 Switch to Dotless
    const dotlessResult = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, DOTLESS_CATEGORIES_PROFILE);
    assert.equal(dotlessResult.letterStats.letters.length, 18);
    assert.ok(dotlessResult.letterStats.letters.includes('لا'));
    assert.ok(dotlessResult.letterStats.letters.includes('ٮ'));
    assert.ok(dotlessResult.letterStats.letters.includes('ى'));
    assert.ok(dotlessResult.letterStats.letters.includes('ڡ'));
    const s2Dotless = dotlessResult.surahs[1];
    assert.ok((s2Dotless.letters.plainCounts['لا'] || 0) > 0, 'Al-Baqarah must contain Laam-Alif composite units');

    // 3.3 Switch back to Canonical
    const canonResult2 = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, BASELINE_STANDARD_PROFILE);
    assert.equal(canonResult2.letterStats.letters.length, 28);
    assert.equal(canonResult2.letterStats.letters.includes('لا'), false, 'Canonical must never contain Laam-Alif category');
    assert.equal(canonResult2.letterStats.letters.includes('ٮ'), false, 'Canonical must never contain Dotless Baa');
    const s2Canon2 = canonResult2.surahs[1];
    assert.equal(s2Canon2.letters.plainCounts['ي'], 1890);
    assert.equal(s2Canon2.letters.plainCounts['و'], 2130);
    assert.equal(s2Canon2.letters.plainCounts['ا'], 4465);

    // 3.4 Switch back and forth multiple times
    for (let cycle = 0; cycle < 3; cycle++) {
      const cRes = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, BASELINE_STANDARD_PROFILE);
      assert.equal(cRes.letterStats.letters.length, 28);
      const dRes = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, DOTLESS_CATEGORIES_PROFILE);
      assert.equal(dRes.letterStats.letters.length, 18);
    }
  });

  // =========================================================================
  // Test 4: Statistical Reflection in Full Quran & Similarity Matrix
  // =========================================================================
  await t.test('4. Full Quran Letter Totals & Similarity Matrix Reflection', async (t2) => {
    // 4.1 Canonical Totals
    const canonResult = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, BASELINE_STANDARD_PROFILE);
    const canonTotal = Object.values(canonResult.letterStats.globalStats).reduce((a, b) => a + b.totalOccurrences, 0);
    assert.equal(canonTotal, 325754, 'Canonical grand total must strictly equal 325,754');
    assert.equal(canonResult.letterStats.globalStats['ا'].totalOccurrences, 55714);
    assert.equal(canonResult.letterStats.globalStats['و'].totalOccurrences, 25705);
    assert.equal(canonResult.letterStats.globalStats['ي'].totalOccurrences, 25808);

    // 4.2 Dotless Totals
    const dotlessResult = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, DOTLESS_CATEGORIES_PROFILE);
    const dotlessTotal = Object.values(dotlessResult.letterStats.globalStats).reduce((a, b) => a + b.totalOccurrences, 0);
    const laamAlifTotal = dotlessResult.letterStats.globalStats['لا'].totalOccurrences;
    assert.equal(laamAlifTotal, 4381, 'Total Quranic Laam-Alif composite units must equal 4,381');
    assert.equal(dotlessTotal, 321373, 'Dotless grand total must equal 325,754 - 4,381 = 321,373');
    assert.equal(canonTotal - dotlessTotal, laamAlifTotal, 'Difference between Canonical and Dotless must strictly equal total Laam-Alif count');

    // 4.3 Similarity Matrix Calculation
    const canonMatrix = getEffectiveSimilarityMatrix(canonResult.surahs, baseSimilarityMatrix, BASELINE_STANDARD_PROFILE, 'kufi');
    assert.equal(canonMatrix.length, 114);
    assert.equal(canonMatrix[0].length, 114);
    assert.equal(canonMatrix[0][0], 1.0);

    const dotlessMatrix = getEffectiveSimilarityMatrix(dotlessResult.surahs, baseSimilarityMatrix, DOTLESS_CATEGORIES_PROFILE, 'kufi');
    assert.equal(dotlessMatrix.length, 114);
    assert.equal(dotlessMatrix[0].length, 114);
    assert.equal(dotlessMatrix[0][0], 1.0);

    // Verify matrix values are symmetric and within [0, 1]
    for (let i = 0; i < 114; i += 20) {
      for (let j = 0; j < 114; j += 20) {
        assert.equal(canonMatrix[i][j], canonMatrix[j][i]);
        assert.equal(dotlessMatrix[i][j], dotlessMatrix[j][i]);
        assert.ok(canonMatrix[i][j] >= 0 && canonMatrix[i][j] <= 1);
        assert.ok(dotlessMatrix[i][j] >= 0 && dotlessMatrix[i][j] <= 1);
      }
    }
  });

  // =========================================================================
  // Test 5: Storage & Persistence (إعادة تشغيل التطبيق واستعادة الإعدادات)
  // =========================================================================
  await t.test('5. Persistence and Restoration via Storage Schema', async (t2) => {
    const store = new Map<string, string>();
    const originalLocalStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = {
      getItem: (key: string) => store.get(key) || null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear()
    };

    try {
      // 5.1 Save and load baseline profile ID
      const initialStorage = {
        version: 1,
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        customProfiles: []
      };
      saveStoredStandards(initialStorage);
      const loadedBaseline = loadStoredStandards();
      assert.equal(loadedBaseline.activeProfileId, 'preset_baseline_28');

      // 5.2 Save and load dotless profile ID
      const dotlessStorage = {
        version: 1,
        activeProfileId: DOTLESS_CATEGORIES_PROFILE.id,
        customProfiles: []
      };
      saveStoredStandards(dotlessStorage);
      const loadedDotless = loadStoredStandards();
      assert.equal(loadedDotless.activeProfileId, 'preset_dotless_categories');

      // 5.3 Restore default
      saveStoredStandards(initialStorage);
    } finally {
      if (originalLocalStorage) {
        (globalThis as any).localStorage = originalLocalStorage;
      } else {
        delete (globalThis as any).localStorage;
      }
    }
  });

  // =========================================================================
  // Test 6: Other Standards Unaffected (عدم تأثر المعايير الأخرى)
  // =========================================================================
  await t.test('6. Other Built-in Standards Remain Strictly Unaffected', async (t2) => {
    // 6.1 Unified Alif Family Profile: All hamzas still map to alif
    const unifiedRes = analyzeTextWithStandard('ء أ إ آ ؤ ئ', UNIFIED_ALIF_FAMILY_PROFILE);
    assert.equal(unifiedRes.categoryCounts['alif'], 6, 'Unified profile must still aggregate all 6 hamza variants to alif');

    // 6.2 Independent Hamza Profile: Standalone Hamza is independent
    assert.equal(INDEPENDENT_HAMZA_PROFILE.categories.length, 29);
    const hamzaRes = analyzeTextWithStandard('ء', INDEPENDENT_HAMZA_PROFILE);
    assert.equal(hamzaRes.categoryCounts['hamza'], 1);

    // 6.3 Compound Laam-Alif Profile: 29 categories
    assert.equal(COMPOUND_LAAM_ALIF_PROFILE.categories.length, 29);
    const laamAlifRule = COMPOUND_LAAM_ALIF_PROFILE.contextualRules.find(r => r.type === 'laam_alif');
    assert.equal(laamAlifRule?.enabled, true);
  });
});
