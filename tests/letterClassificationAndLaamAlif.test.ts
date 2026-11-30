import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../src/data/surahs.json';
import letterStatsData from '../src/data/letterStats.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import quranCorpusData from '../src/data/quranCorpus.json';
import { SurahData, LetterStatsData } from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  LAAM_ALIF_CATEGORY,
  DOTLESS_BAA_CATEGORY,
  StatisticalStandardProfile,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  createBaselineMappingRules
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  computeSurahLetterStatsDynamic
} from '../src/utils/statisticalStandardsIntegration';

const surahs = surahsData as SurahData[];
const letterStats = letterStatsData as LetterStatsData;
const corpus = quranCorpusData as any[];

test('Systematic Verification of Letter Classification & Laam-Alif Feature', async (t) => {

  // =========================================================================
  // Test 1: Mapping Baa to Meem (إسناد الباء إلى الميم) and verifying counts
  // =========================================================================
  await t.test('1. Mapping Baa to Meem: dynamic reflection and sum invariance', () => {
    const customProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'custom_baa_to_meem',
      name: 'معيار إسناد الباء إلى الميم',
      mappingRules: {
        ...createBaselineMappingRules(),
        'ب': {
          sourceGrapheme: 'ب',
          sourceName: 'باء',
          action: 'map_single',
          targetCategoryId: 'meem',
          description: 'إسناد الباء إلى الميم'
        }
      }
    };
    customProfile.hash = computeStatisticalProfileHash(customProfile);

    // Test on Surah Al-Fatiha (سورة الفاتحة)
    const s1Corpus = corpus.find(c => c.number === 1)!;
    const baselineStats = computeSurahLetterStatsDynamic(s1Corpus, BASELINE_STANDARD_PROFILE);
    const customStats = computeSurahLetterStatsDynamic(s1Corpus, customProfile);

    // In Al-Fatiha baseline: baa count > 0, meem count > 0
    const originalBaa = baselineStats.plainCounts['ب'] || 0;
    const originalMeem = baselineStats.plainCounts['م'] || 0;
    assert.ok(originalBaa > 0, 'Al-Fatiha must contain baa letters');
    assert.ok(originalMeem > 0, 'Al-Fatiha must contain meem letters');

    // With Baa mapped to Meem:
    // Baa symbol count in customStats must be 0
    assert.equal(customStats.plainCounts['ب'], 0, 'Baa occurrences must be 0 after mapping to Meem');
    // Meem symbol count must equal original Meem + original Baa
    assert.equal(
      customStats.plainCounts['م'],
      originalMeem + originalBaa,
      'Meem count must strictly absorb all Baa occurrences'
    );
    // Grand total letters must remain strictly invariant
    assert.equal(customStats.totalUnits, baselineStats.totalUnits, 'Total units must remain invariant');
  });

  // =========================================================================
  // Test 2: Mapping a letter to a custom category (إسناد حرف إلى تصنيف مخصص جديد)
  // =========================================================================
  await t.test('2. Mapping letter to new custom category', () => {
    const customCat = {
      id: 'custom_labial_group',
      label: 'مجموعة الشفويات',
      symbol: 'شف',
      orderIndex: 30,
      isCustom: true
    };

    const customProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'custom_profile_labials',
      name: 'معيار تصنيف مخصص للشفويات',
      categories: [...BASELINE_STANDARD_PROFILE.categories, customCat],
      mappingRules: {
        ...createBaselineMappingRules(),
        'ف': {
          sourceGrapheme: 'ف',
          sourceName: 'فاء',
          action: 'map_single',
          targetCategoryId: 'custom_labial_group',
          description: 'إسناد الفاء إلى مجموعة الشفويات'
        }
      }
    };
    customProfile.hash = computeStatisticalProfileHash(customProfile);

    const testText = 'فِيهِ شِفَاءٌ لِلنَّاسِ';
    const analysis = analyzeTextWithStandard(testText, customProfile);

    assert.ok(analysis.categoryCounts['custom_labial_group'] > 0, 'Custom category must receive counts');
    assert.equal(analysis.categoryCounts['faa'], 0, 'Original faa category must have 0 counts');
    const customUnit = analysis.units.find(u => u.categoryId === 'custom_labial_group');
    assert.ok(customUnit, 'Produced units must contain custom category');
    assert.equal(customUnit.unitChar, 'شف');
    assert.equal(customUnit.categoryLabel, 'مجموعة الشفويات');
  });

  // =========================================================================
  // Test 3: Laam-Alif in «الأرض» (احتساب «لام ألف» في كلمة «الأرض»)
  // =========================================================================
  await t.test('3. Laam-Alif in «الأرض» (ٱلْأَرْضِ)', () => {
    const laamAlifProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_with_laam_alif',
      name: 'معيار ميزة لام ألف',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };
    laamAlifProfile.hash = computeStatisticalProfileHash(laamAlifProfile);

    // Test text: «ٱلْأَرْضِ»
    const textUthmani = 'ٱلْأَرْضِ';
    const analysis = analyzeTextWithStandard(textUthmani, laamAlifProfile);

    // Units should be:
    // 1. 'ٱ' -> alif
    // 2. 'لا' -> laam_alif (composed of 'ل' and 'أ')
    // 3. 'ر' -> raa
    // 4. 'ض' -> daad
    assert.equal(analysis.totalUnits, 4, '«ٱلْأَرْضِ» with Laam-Alif enabled must yield exactly 4 statistical units');
    assert.equal(analysis.categoryCounts['laam_alif'], 1, 'Must contain exactly 1 «laam_alif» unit');
    assert.equal(analysis.categoryCounts['laam'], 0, 'Must contain 0 «laam» units (consumed in laam-alif)');
    assert.equal(analysis.categoryCounts['alif'], 1, 'Must contain exactly 1 «alif» unit (initial ٱ only, not the hamza after lam)');
    assert.equal(analysis.categoryCounts['raa'], 1, 'Must contain 1 «raa» unit');
    assert.equal(analysis.categoryCounts['daad'], 1, 'Must contain 1 «daad» unit');

    // Also test simple Arabic: «الأرض»
    const textSimple = 'الأرض';
    const analysisSimple = analyzeTextWithStandard(textSimple, laamAlifProfile);
    assert.equal(analysisSimple.totalUnits, 4);
    assert.equal(analysisSimple.categoryCounts['laam_alif'], 1);
    assert.equal(analysisSimple.categoryCounts['laam'], 0);
    assert.equal(analysisSimple.categoryCounts['alif'], 1);
  });

  // =========================================================================
  // Test 4: Negative case «قالة» / «قالت» (عدم احتسابها في «قالة»)
  // =========================================================================
  await t.test('4. No Laam-Alif in «قالة» / «قالت» (Alif before Laam)', () => {
    const laamAlifProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_with_laam_alif',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    const text1 = 'قَالَتْ';
    const analysis1 = analyzeTextWithStandard(text1, laamAlifProfile);
    assert.equal(analysis1.categoryCounts['laam_alif'], 0, '«قَالَتْ» must NOT trigger laam_alif');
    assert.equal(analysis1.categoryCounts['qaaf'], 1);
    assert.equal(analysis1.categoryCounts['alif'], 1);
    assert.equal(analysis1.categoryCounts['laam'], 1);
    assert.equal(analysis1.categoryCounts['taa'], 1);

    const text2 = 'قالة';
    const analysis2 = analyzeTextWithStandard(text2, laamAlifProfile);
    assert.equal(analysis2.categoryCounts['laam_alif'], 0, '«قالة» must NOT trigger laam_alif');
    assert.equal(analysis2.categoryCounts['laam'], 1);
  });

  // =========================================================================
  // Test 5: Word Boundary «أنزل إليك» (عدم احتسابها عبر حدود الكلمات)
  // =========================================================================
  await t.test('5. No Laam-Alif across word boundary in «أنزل إليك»', () => {
    const laamAlifProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_with_laam_alif',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    const text = 'أَنزَلَ إِلَيْكَ';
    const analysis = analyzeTextWithStandard(text, laamAlifProfile);

    assert.equal(analysis.categoryCounts['laam_alif'], 0, '«أَنزَلَ إِلَيْكَ» must NOT form laam_alif across words');
    // In «أنزل» ending with laam, laam must be counted as normal laam
    // In «إليك» containing another laam, total laams in sentence is 2
    assert.equal(analysis.categoryCounts['laam'], 2, 'Both laams in «أنزل» and «إليك» must be counted as normal laams');
    assert.equal(analysis.categoryCounts['alif'], 2, 'Both alifs (أ in أنزل and إ in إليك) must be counted as normal alifs');
  });

  // =========================================================================
  // Test 6: Testing various Alif forms following Laam (اختبار صور الألف المختلفة)
  // =========================================================================
  await t.test('6. Various Alif forms after Laam inside word', () => {
    const laamAlifProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_with_laam_alif',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    // 1. Bare Alif: «لَا»
    const r1 = analyzeTextWithStandard('لَا', laamAlifProfile);
    assert.equal(r1.categoryCounts['laam_alif'], 1, '«لَا» must be 1 laam_alif');
    assert.equal(r1.categoryCounts['laam'], 0);
    assert.equal(r1.categoryCounts['alif'], 0);

    // 2. Alif Hamza Above: «لَأَنتُمْ»
    const r2 = analyzeTextWithStandard('لَأَنتُمْ', laamAlifProfile);
    assert.equal(r2.categoryCounts['laam_alif'], 1, '«لَأَنتُمْ» must contain 1 laam_alif');
    assert.equal(r2.categoryCounts['laam'], 0);

    // 3. Alif Hamza Below: «لِإِخْوَتِهِ» (ل + إ)
    const r3 = analyzeTextWithStandard('لِإِخْوَتِهِ', laamAlifProfile);
    assert.equal(r3.categoryCounts['laam_alif'], 1, '«لِإِخْوَتِهِ» must contain 1 laam_alif');
    assert.equal(r3.categoryCounts['laam'], 0, 'No standalone laam in «لِإِخْوَتِهِ»');

    // 4. Alif Madda: «الآن» (ٱلْآنَ)
    const r4 = analyzeTextWithStandard('ٱلْآنَ', laamAlifProfile);
    assert.equal(r4.categoryCounts['laam_alif'], 1, '«ٱلْآنَ» must contain 1 laam_alif');
    assert.equal(r4.categoryCounts['laam'], 0);
    assert.equal(r4.categoryCounts['alif'], 1, 'Initial ٱ counts as alif');

    // 5. Multiple in sentence: «لَا إِلَٰهَ إِلَّا ٱللَّهُ»
    const r5 = analyzeTextWithStandard('لَا إِلَٰهَ إِلَّا ٱللَّهُ', laamAlifProfile);
    // «لَا» (1) + «إِلَّا» (1) = 2 laam_alif units
    assert.equal(r5.categoryCounts['laam_alif'], 2, '«لَا إِلَٰهَ إِلَّا ٱللَّهُ» must contain exactly 2 laam_alifs');
  });

  // =========================================================================
  // Test 7: Zero double-counting (منع العد المزدوج)
  // =========================================================================
  await t.test('7. Zero double counting: Laam-Alif unit does not increment Laam or Alif', () => {
    const laamAlifProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_with_laam_alif',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    // In «لَا وَلَا»: two «لا» words, no standalone laams
    const text = 'لَا وَلَا';
    const analysis = analyzeTextWithStandard(text, laamAlifProfile);

    // Total laam_alifs = 2 (in لَا and وَلَا)
    // Laams counted as standalone laam must be 0
    assert.equal(analysis.categoryCounts['laam_alif'], 2);
    assert.equal(analysis.categoryCounts['laam'], 0, 'No laams counted as standalone laam in «لَا وَلَا»');
    assert.equal(analysis.categoryCounts['alif'], 0, 'No alifs counted as standalone alif in «لَا وَلَا»');

    // In «لَا إِلَٰهَ إِلَّا هُوَ»:
    // «لَا» (laam_alif)
    // «إِلَٰهَ» (alif + laam + haa) -> 1 standalone laam
    // «إِلَّا» (alif + laam_alif) -> 1 laam_alif, 1 alif
    // «هُوَ» (haa + waw)
    const text2 = 'لَا إِلَٰهَ إِلَّا هُوَ';
    const analysis2 = analyzeTextWithStandard(text2, laamAlifProfile);
    assert.equal(analysis2.categoryCounts['laam_alif'], 2);
    assert.equal(analysis2.categoryCounts['laam'], 1, 'Exactly 1 standalone laam in إِلَٰهَ');

    // Sum of all categories in categoryCounts must strictly equal totalUnits
    const sumCounts = Object.values(analysis.categoryCounts).reduce((a, b) => a + b, 0);
    assert.equal(sumCounts, analysis.totalUnits, 'Sum of all category counts must strictly match totalUnits');
  });

  // =========================================================================
  // Test 8: Disabling returns exact standard counts (إيقاف الميزة وعودة العد الطبيعي)
  // =========================================================================
  await t.test('8. Disabling returns exact baseline counts', () => {
    const disabledProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_disabled_laam_alif',
      enableLaamAlif: false
    };

    const text = 'ٱلْأَرْضِ قَالَتْ أَنزَلَ إِلَيْكَ لَا إِلَٰهَ إِلَّا ٱللَّهُ';
    const baselineResult = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
    const disabledResult = analyzeTextWithStandard(text, disabledProfile);

    assert.equal(disabledResult.totalUnits, baselineResult.totalUnits);
    assert.deepEqual(disabledResult.categoryCounts, baselineResult.categoryCounts);
    assert.equal(disabledResult.categoryCounts['laam_alif'], undefined);
  });

  // =========================================================================
  // Test 9: Re-enabling gives deterministic expected counts (إعادة التفعيل والاطراد)
  // =========================================================================
  await t.test('9. Re-enabling yields strictly deterministic counts', () => {
    const enabledProfile1: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_test_1',
      enableLaamAlif: true
    };
    const enabledProfile2: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_test_2',
      enableLaamAlif: true
    };

    const text = 'ٱلْأَرْضِ قَالَتْ أَنزَلَ إِلَيْكَ لَا إِلَٰهَ إِلَّا ٱللَّهُ';
    const res1 = analyzeTextWithStandard(text, enabledProfile1);
    const res2 = analyzeTextWithStandard(text, enabledProfile2);

    assert.equal(res1.totalUnits, res2.totalUnits);
    assert.deepEqual(res1.categoryCounts, res2.categoryCounts);
    assert.equal(res1.categoryCounts['laam_alif'], 3); // ٱلأرض (1) + لا (1) + إلا (1)
  });

  // =========================================================================
  // Test 10: Non-regression of Baseline Kufi Quran count (325,754)
  // =========================================================================
  await t.test('10. Non-regression of Baseline Kufi Quran count (325,754)', () => {
    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, BASELINE_STANDARD_PROFILE);
    assert.equal(effective.isDynamic, false, 'Baseline standard must hit fast path');

    let totalChars = 0;
    effective.surahs.forEach(s => {
      totalChars += s.letters.totalLettersPlain;
    });
    assert.equal(totalChars, 325754, 'Canonical Quran letters count must strictly equal 325,754');
  });

  // =========================================================================
  // Test 11: Real Quranic verses testing for all Alif variants after Laam
  // (مراجعة جميع صور الألف بعد اللام في آيات قرآنية حقيقية)
  // =========================================================================
  await t.test('11. Real Quranic verses covering all Alif variants after Laam', () => {
    const profileWithLa: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_quran_alif_variants',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    // 1. Al-Baqarah 2:2 — Bare Alif: «لَا رَيْبَ»
    const s2a2 = corpus.find(s => s.number === 2)!.ayahs.find((a: any) => a.numberInSurah === 2)!;
    const res2a2 = analyzeTextWithStandard(s2a2.textUthmani, profileWithLa);
    assert.ok((res2a2.categoryCounts['laam_alif'] || 0) >= 1, 'Al-Baqarah 2:2 must contain at least 1 laam_alif');

    // 2. Al-Baqarah 2:22 — Alif Hamza Above in «ٱلْأَرْضَ»:
    const s2a22 = corpus.find(s => s.number === 2)!.ayahs.find((a: any) => a.numberInSurah === 22)!;
    const res2a22 = analyzeTextWithStandard(s2a22.textUthmani, profileWithLa);
    assert.ok((res2a22.categoryCounts['laam_alif'] || 0) >= 1, 'Al-Baqarah 2:22 must detect laam_alif in ٱلْأَرْضَ');

    // 3. Al-A\'raf 7:18 — Multiple Alifs with Hamza Above in «لَأَمْلَأَنَّ»:
    const word7_18 = 'لَأَمْلَأَنَّ'; // Contains two laam-alifs: لَأَ and ـلَأَ
    const res7_18 = analyzeTextWithStandard(word7_18, profileWithLa);
    assert.equal(res7_18.categoryCounts['laam_alif'], 2, '«لَأَمْلَأَنَّ» must produce exactly 2 laam_alif units');
    assert.equal(res7_18.categoryCounts['laam'] || 0, 0, 'No standalone laam in «لَأَمْلَأَنَّ»');

    // 4. Quraysh 106:1 — Alif Hamza Below in «لِإِيلَٰفِ»:
    const s106a1 = corpus.find(s => s.number === 106)!.ayahs.find((a: any) => a.numberInSurah === 1)!;
    const res106a1 = analyzeTextWithStandard(s106a1.textUthmani, profileWithLa);
    assert.equal(res106a1.categoryCounts['laam_alif'], 1, 'Quraysh 106:1 must detect exactly 1 laam_alif in لِإِيلَٰفِ');

    // 5. Al-Imran 3:158 — Alif Hamza Below in «لَإِلَى»:
    const text3_158 = 'لَإِلَى ٱللَّهِ تُحْشَرُونَ';
    const res3_158 = analyzeTextWithStandard(text3_158, profileWithLa);
    assert.equal(res3_158.categoryCounts['laam_alif'], 1, '«لَإِلَى» must detect 1 laam_alif');

    // 6. Al-Imran 3:159 — Alif Wasla in «لَٱنفَضُّوا۟»:
    const s3a159 = corpus.find(s => s.number === 3)!.ayahs.find((a: any) => a.numberInSurah === 159)!;
    const res3a159 = analyzeTextWithStandard(s3a159.textUthmani, profileWithLa);
    const laWaslaUnits = res3a159.units.filter(u => u.categoryId === 'laam_alif' && u.sourceGrapheme.includes('\u0671'));
    assert.equal(laWaslaUnits.length, 1, 'Al-Imran 3:159 must detect laam_alif with alif wasla in «لَٱنفَضُّوا۟»');

    // 7. Al-Hujurat 49:11 — Alif Wasla in «ٱلِٱسْمُ»:
    const s49a11 = corpus.find(s => s.number === 49)!.ayahs.find((a: any) => a.numberInSurah === 11)!;
    const res49a11 = analyzeTextWithStandard(s49a11.textUthmani, profileWithLa);
    const laWaslaHujurat = res49a11.units.filter(u => u.categoryId === 'laam_alif' && u.sourceGrapheme.includes('\u0671'));
    assert.equal(laWaslaHujurat.length, 1, 'Al-Hujurat 49:11 must detect laam_alif in «ٱلِٱسْمُ»');

    // 8. Alif with Madda in Imla\'i / Standard Arabic «لَآيَةً»:
    const resMadda = analyzeTextWithStandard('لَآيَةً', profileWithLa);
    assert.equal(resMadda.categoryCounts['laam_alif'], 1, '«لَآيَةً» with alif madda must detect 1 laam_alif');

    // 9. Negative test on Uthmani standalone Hamza in Ash-Shu\'ara 26:8 «لَءَايَةًۭ»:
    // In Uthmani script, the hamza is standalone on the line (ء), not an alif letter!
    const s26a8 = corpus.find(s => s.number === 26)!.ayahs.find((a: any) => a.numberInSurah === 8)!;
    const res26a8 = analyzeTextWithStandard(s26a8.textUthmani, profileWithLa);
    // In «لَءَايَةًۭ», 'ل' is followed by 'ء', so it does NOT form laam_alif. Standalone 'ل' is counted.
    assert.equal(res26a8.categoryCounts['laam_alif'] || 0, 0, 'Uthmani «لَءَايَةًۭ» has standalone hamza ء, not alif; must NOT form laam_alif');
    assert.ok((res26a8.categoryCounts['laam'] || 0) >= 1, 'Standalone laam must be preserved');
  });

  // =========================================================================
  // Test 12: Mapping Laam to a custom category when Laam-Alif is enabled
  // (اختبار تأثير إسناد اللام إلى تصنيف مخصص عند تفعيل «لام ألف»)
  // =========================================================================
  await t.test('12. Mapping Laam to a custom category with Laam-Alif active', () => {
    const customLaamCat = {
      id: 'custom_laam_category',
      label: 'اللام المخصصة',
      symbol: 'لم',
      orderIndex: 29,
      isCustom: true
    };

    const profile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_custom_laam_plus_la',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY, customLaamCat],
      mappingRules: {
        ...createBaselineMappingRules(),
        'ل': {
          sourceGrapheme: 'ل',
          sourceName: 'لام',
          action: 'map_single',
          targetCategoryId: 'custom_laam_category',
          description: 'إسناد اللام إلى تصنيف مخصص'
        }
      }
    };
    profile.hash = computeStatisticalProfileHash(profile);

    // Test text: «قَالَ لَا أَقُولُ لَكُمْ»
    // Words:
    // «قَالَ»: qaaf, alif, standalone laam -> must map to custom_laam_category
    // «لَا»: laam_alif -> must map to laam_alif
    // «أَقُولُ»: alif, qaaf, waw, standalone laam -> must map to custom_laam_category
    // «لَكُمْ»: standalone laam (followed by kaf), kaaf, meem -> must map to custom_laam_category
    const testText = 'قَالَ لَا أَقُولُ لَكُمْ';
    const analysis = analyzeTextWithStandard(testText, profile);

    // 1. «laam_alif» must be exactly 1 (from «لَا»)
    assert.equal(analysis.categoryCounts['laam_alif'], 1, 'Must have exactly 1 laam_alif');

    // 2. Original 'laam' category must be 0 (because rule remapped it to custom_laam_category)
    assert.equal(analysis.categoryCounts['laam'] || 0, 0, 'Original laam category must have 0 counts');

    // 3. Custom category 'custom_laam_category' must have exactly 3 (from قَالَ, أَقُولُ, لَكُمْ)
    assert.equal(analysis.categoryCounts['custom_laam_category'], 3, 'Custom category must receive all 3 standalone laams');

    // 4. Units check: the laam_alif unit must retain id 'laam_alif' and symbol 'لا'
    const laUnit = analysis.units.find(u => u.categoryId === 'laam_alif');
    assert.ok(laUnit, 'Laam-Alif unit must exist');
    assert.equal(laUnit.unitChar, 'لا');
    assert.equal(laUnit.categoryId, 'laam_alif');

    // 5. Units check: the custom laam units must have id 'custom_laam_category' and symbol 'لم'
    const customLaamUnits = analysis.units.filter(u => u.categoryId === 'custom_laam_category');
    assert.equal(customLaamUnits.length, 3, 'Must produce exactly 3 custom laam units');
    customLaamUnits.forEach(u => {
      assert.equal(u.unitChar, 'لم');
    });
  });

  // =========================================================================
  // Test 13: Statistical independence of Laam-Alif from custom Alif/Hamza mappings
  // (التأكد من استقلال وحدة «لام ألف» الإحصائي التام عن تصنيف الألف أو الهمزة)
  // =========================================================================
  await t.test('13. Independence of Laam-Alif from custom Alif or Hamza mappings', () => {
    const customHamzaCat = {
      id: 'custom_hamza_category',
      label: 'الهمزات المستقلة',
      symbol: 'همز',
      orderIndex: 30,
      isCustom: true
    };

    const profile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_custom_hamza_plus_la',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY, customHamzaCat],
      mappingRules: {
        ...createBaselineMappingRules(),
        'أ': {
          sourceGrapheme: 'أ',
          sourceName: 'ألف مهموزة فوقها',
          action: 'map_single',
          targetCategoryId: 'custom_hamza_category',
          description: 'إسناد الألف المهموزة إلى تصنيف مخصص'
        }
      }
    };
    profile.hash = computeStatisticalProfileHash(profile);

    // Test text: «أَمَرَ أَلَّا تَسْجُدَ»
    // «أَمَرَ»: 'أ' is standalone (not preceded by 'ل') -> must map to custom_hamza_category
    // «أَلَّا»: first 'أ' is standalone -> maps to custom_hamza_category; then 'ل' + 'ا' forms laam_alif!
    const testText = 'أَمَرَ أَلَّا تَسْجُدَ';
    const analysis = analyzeTextWithStandard(testText, profile);

    // «laam_alif» count = 1 (from «أَلَّا»)
    assert.equal(analysis.categoryCounts['laam_alif'], 1, 'Must have exactly 1 laam_alif');
    // 'custom_hamza_category' count = 2 (first 'أ' in «أَمَرَ» and first 'أ' in «أَلَّا»)
    assert.equal(analysis.categoryCounts['custom_hamza_category'], 2, 'Custom hamza must receive exactly 2 standalone hamzas');
  });

  // =========================================================================
  // Test 14: Diacritics/Tashkeel skipped during lookahead are recorded in excludedGraphemes
  // (التحقق من أن علامات التشكيل التي يتم تجاوزها لا تُفقد من أي إحصاءات)
  // =========================================================================
  await t.test('14. Lookahead diacritics are preserved in excludedGraphemes', () => {
    const profileWithLa: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_diacritics_check',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    // Text: «ٱلْأَرْضِ»
    // Graphemes:
    // [0] ٱ (alif wasla)
    // [1] ل (laam)
    // [2] ْ (sukun on laam - skipped in lookahead)
    // [3] أ (alif with hamza - lookahead target)
    // [4] َ (fatha on hamza)
    // [5] ر (raa)
    // [6] ْ (sukun on raa)
    // [7] ض (daad)
    // [8] ِ (kasra on daad)
    const text = 'ٱلْأَرْضِ';
    const analysis = analyzeTextWithStandard(text, profileWithLa);

    // Verify units:
    assert.equal(analysis.totalUnits, 4); // ٱ, لا, ر, ض

    // Verify that the sukun on the laam was NOT lost and appears in excludedGraphemes:
    const sukunOnLaam = analysis.excludedGraphemes.find(e => e.sourceCharIndex === 2);
    assert.ok(sukunOnLaam, 'Sukun on laam must be present in excludedGraphemes');
    assert.equal(sukunOnLaam.grapheme, 'ْ');
    assert.equal(sukunOnLaam.reason, 'حركة تشكيل داخل مركب لام ألف');

    // Total characters accounted for:
    // Produced units consume: 'ٱ' (1 char), 'ل' + 'أ' (2 chars), 'ر' (1 char), 'ض' (1 char) = 5 chars
    // Excluded diacritics: 4 diacritics (sukun, fatha, sukun, kasra) = 4 chars
    // 5 + 4 = 9 chars (Array.from('ٱلْأَرْضِ').length === 9)
    assert.equal(Array.from(text).length, 9);
    assert.equal(analysis.excludedGraphemes.length, 4, 'Must have exactly 4 excluded diacritics');
  });

  // =========================================================================
  // Test 15: Boundary checks: Waqf marks, verse ends, punctuation, brackets prevent merger
  // (التحقق من عدم حدوث دمج غير مقصود عند وجود علامات وقف أو فواصل أو رموز قرآنية)
  // =========================================================================
  await t.test('15. Strict boundary protection against false mergers', () => {
    const profileWithLa: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_boundary_check',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    // 1. Waqf sign directly adjacent to Laam (no whitespace): «قُلْۚأَمَرْتُ»
    const waqfText = 'قُلْۚأَمَرْتُ';
    const waqfRes = analyzeTextWithStandard(waqfText, profileWithLa);
    assert.equal(waqfRes.categoryCounts['laam_alif'] || 0, 0, 'Waqf mark ۚ between Laam and Alif must prevent merger');
    assert.equal(waqfRes.categoryCounts['laam'], 1, 'Laam must remain standalone');

    // 2. Verse End marker (۝ U+06DD) between Laam and Alif: «قُلْ۝١أَعُوذُ»
    const verseEndText = 'قُلْ\u06DD١أَعُوذُ';
    const verseEndRes = analyzeTextWithStandard(verseEndText, profileWithLa);
    assert.equal(verseEndRes.categoryCounts['laam_alif'] || 0, 0, 'Verse end marker ۝ must prevent merger');
    assert.equal(verseEndRes.categoryCounts['laam'], 1);

    // 3. Ornate Quranic Parentheses: «قُلْ﴾﴿أَعُوذُ»
    const parenText = 'قُلْ﴾﴿أَعُوذُ';
    const parenRes = analyzeTextWithStandard(parenText, profileWithLa);
    assert.equal(parenRes.categoryCounts['laam_alif'] || 0, 0, 'Quranic bracket must prevent merger');

    // 4. Standard punctuation (comma, semicolon, colon, question mark, period):
    const puncCases = ['قُلْ، أَنَا', 'قُلْ؛ أَنَا', 'قُلْ: أَنَا', 'قُلْ؟ أَنَا', 'قُلْ. أَنَا'];
    for (const pText of puncCases) {
      const res = analyzeTextWithStandard(pText, profileWithLa);
      assert.equal(res.categoryCounts['laam_alif'] || 0, 0, `Punctuation in "${pText}" must prevent merger`);
      assert.equal(res.categoryCounts['laam'], 1);
    }
  });

  // =========================================================================
  // Test 16: Full Quran corpus audit: Mathematical proof across all 114 Surahs
  // (فحص شامل للمصحف كاملاً: 114 سورة و6236 آية وتطابق المعيار الحسابي)
  // =========================================================================
  await t.test('16. Full Quran audit across all 114 surahs and 6,236 ayahs', () => {
    const disabledProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_audit_disabled',
      enableLaamAlif: false
    };

    const enabledProfile: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_audit_enabled',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    let totalQuranBaseline = 0;
    let totalQuranDisabled = 0;
    let totalQuranEnabled = 0;
    let totalLaamAlifCount = 0;

    for (const surah of corpus) {
      for (const ayah of surah.ayahs) {
        const text = ayah.textUthmani;
        const resBase = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
        const resDis = analyzeTextWithStandard(text, disabledProfile);
        const resEn = analyzeTextWithStandard(text, enabledProfile);

        // 1. Baseline and Disabled must be 100% identical in every single ayah
        assert.equal(resDis.totalUnits, resBase.totalUnits, `Surah ${surah.number}:${ayah.numberInSurah} disabled total mismatch`);
        assert.deepEqual(resDis.categoryCounts, resBase.categoryCounts, `Surah ${surah.number}:${ayah.numberInSurah} category counts mismatch`);

        // 2. Enabled must satisfy the exact mathematical identity:
        // totalUnits(enabled) === totalUnits(baseline) - count(laam_alif)
        const laCount = resEn.categoryCounts['laam_alif'] || 0;
        assert.equal(
          resEn.totalUnits,
          resBase.totalUnits - laCount,
          `Surah ${surah.number}:${ayah.numberInSurah} identity broken: base=${resBase.totalUnits}, en=${resEn.totalUnits}, la=${laCount}`
        );

        totalQuranBaseline += resBase.totalUnits;
        totalQuranDisabled += resDis.totalUnits;
        totalQuranEnabled += resEn.totalUnits;
        totalLaamAlifCount += laCount;
      }
    }

    // Grand totals verification:
    assert.equal(totalQuranBaseline, 325754, 'Baseline must strictly equal 325,754');
    assert.equal(totalQuranDisabled, 325754, 'Disabled must strictly equal 325,754');
    assert.equal(totalLaamAlifCount, 4381, 'Total Laam-Alif in Quran is exactly 4,381 units');
    assert.equal(totalQuranEnabled, 321373, 'Total with Laam-Alif enabled is exactly 321,373');
    assert.equal(totalQuranBaseline - totalQuranEnabled, totalLaamAlifCount, 'Strict mathematical parity holds');
  });

  // =========================================================================
  // Test 17: Effective Dynamic Integration for entire Quran (getEffectiveSurahsAndStats)
  // (التحقق من دمج الميزة في واجهة التطبيق وحسابات السور بدون أي خطأ)
  // =========================================================================
  await t.test('17. Applet Integration Layer (getEffectiveSurahsAndStats) with Laam-Alif', () => {
    const profileWithLa: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_integration_test',
      enableLaamAlif: true,
      categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
    };

    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, profileWithLa);
    assert.equal(effective.isDynamic, true, 'Laam-Alif profile must trigger dynamic calculation');
    assert.equal(effective.surahs.length, 114, 'Must produce all 114 surahs');

    // Grand sum of all letters in all 114 surahs:
    let sumSurahsTotal = 0;
    let sumSurahsLaamAlif = 0;
    effective.surahs.forEach(s => {
      sumSurahsTotal += s.letters.totalLettersPlain;
      sumSurahsLaamAlif += s.letters.plainCounts['لا'] || 0;
    });

    assert.equal(sumSurahsTotal, 321373, 'Effective surahs total must equal 321,373');
    assert.equal(sumSurahsLaamAlif, 4381, 'Effective surahs Laam-Alif count must equal 4,381');
  });

  // =========================================================================
  // Test 18: Mapping Baa (ب) to Dotless Baa (ٮ - U+066E)
  // (إسناد الباء إلى فئة الباء بلا نقطة ٮ والتحقق من سلامة العد)
  // =========================================================================
  await t.test('18. Mapping Baa (ب) to Dotless Baa (ٮ - U+066E)', () => {
    const profileBaaDotless: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_baa_to_dotless',
      name: 'معيار إسناد الباء إلى الباء بلا نقطة',
      categories: [...BASELINE_STANDARD_PROFILE.categories, DOTLESS_BAA_CATEGORY],
      mappingRules: {
        ...createBaselineMappingRules(),
        'ب': {
          sourceGrapheme: 'ب',
          sourceName: 'باء',
          action: 'map_single',
          targetCategoryId: 'baa_dotless',
          description: 'إسناد الباء إلى فئة الباء بلا نقطة (ٮ)'
        }
      }
    };
    profileBaaDotless.hash = computeStatisticalProfileHash(profileBaaDotless);

    // 1. Text test: «بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ»
    const basmalah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const resBasmalah = analyzeTextWithStandard(basmalah, profileBaaDotless);
    assert.equal(resBasmalah.categoryCounts['baa_dotless'], 1, 'Basmalah must have exactly 1 ٮ unit from baa');
    assert.equal(resBasmalah.categoryCounts['baa'] || 0, 0, 'Original baa must have 0 units');
    assert.equal(resBasmalah.totalUnits, 19, 'Total units in Basmalah must remain 19');

    // 2. Surah Al-Fatiha test
    const s1Corpus = corpus.find(c => c.number === 1)!;
    const baseStats = computeSurahLetterStatsDynamic(s1Corpus, BASELINE_STANDARD_PROFILE);
    const dotlessStats = computeSurahLetterStatsDynamic(s1Corpus, profileBaaDotless);

    const originalBaa = baseStats.plainCounts['ب'];
    assert.equal(originalBaa, 4, 'Al-Fatiha has 4 baa letters');
    assert.equal(dotlessStats.plainCounts['ب'], 0, 'Baa count must be 0 after mapping');
    assert.equal(dotlessStats.plainCounts['ٮ'], 4, 'Dotless baa count must equal original baa count (4)');
    assert.equal(dotlessStats.totalUnits, baseStats.totalUnits, 'Total units must remain invariant (139)');
  });

  // =========================================================================
  // Test 19: Mapping all three homoglyphs (ب، ت، ث) to Dotless Baa (ٮ)
  // (إسناد الباء والتاء والثاء معاً إلى فئة الباء بلا نقطة ٮ والتحقق من عدم العد المزدوج)
  // =========================================================================
  await t.test('19. Mapping Baa, Taa, and Thaa (ب، ت، ث) to Dotless Baa (ٮ)', () => {
    const profileAllThree: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_all_three_to_dotless',
      name: 'معيار توحيد (ب، ت، ث) في الباء بلا نقطة (ٮ)',
      categories: [...BASELINE_STANDARD_PROFILE.categories, DOTLESS_BAA_CATEGORY],
      mappingRules: {
        ...createBaselineMappingRules(),
        'ب': {
          sourceGrapheme: 'ب',
          sourceName: 'باء',
          action: 'map_single',
          targetCategoryId: 'baa_dotless',
          description: 'إسناد الباء إلى فئة الباء بلا نقطة (ٮ)'
        },
        'ت': {
          sourceGrapheme: 'ت',
          sourceName: 'تاء',
          action: 'map_single',
          targetCategoryId: 'baa_dotless',
          description: 'إسناد التاء إلى فئة الباء بلا نقطة (ٮ)'
        },
        'ث': {
          sourceGrapheme: 'ث',
          sourceName: 'ثاء',
          action: 'map_single',
          targetCategoryId: 'baa_dotless',
          description: 'إسناد الثاء إلى فئة الباء بلا نقطة (ٮ)'
        }
      }
    };
    profileAllThree.hash = computeStatisticalProfileHash(profileAllThree);

    // 1. Text test with word containing all three letters: «ثَبَتَ» (thaa, baa, taa)
    const textThabata = 'ثَبَتَ';
    const resThabata = analyzeTextWithStandard(textThabata, profileAllThree);
    assert.equal(resThabata.totalUnits, 3, '«ثَبَتَ» has 3 units');
    assert.equal(resThabata.categoryCounts['baa_dotless'], 3, 'All 3 letters in «ثَبَتَ» must be absorbed into ٮ');
    assert.equal(resThabata.categoryCounts['baa'] || 0, 0);
    assert.equal(resThabata.categoryCounts['taa'] || 0, 0);
    assert.equal(resThabata.categoryCounts['thaa'] || 0, 0);

    // 2. Surah Al-Fatiha verification
    const s1Corpus = corpus.find(c => c.number === 1)!;
    const baseStats = computeSurahLetterStatsDynamic(s1Corpus, BASELINE_STANDARD_PROFILE);
    const dotlessStats = computeSurahLetterStatsDynamic(s1Corpus, profileAllThree);

    // In Al-Fatiha baseline: baa = 4, taa = 3, thaa = 0. Total = 7
    assert.equal(baseStats.plainCounts['ب'], 4);
    assert.equal(baseStats.plainCounts['ت'], 3);
    assert.equal(baseStats.plainCounts['ث'] || 0, 0);

    assert.equal(dotlessStats.plainCounts['ب'], 0, 'Baa must be 0');
    assert.equal(dotlessStats.plainCounts['ت'], 0, 'Taa must be 0');
    assert.equal(dotlessStats.plainCounts['ث'], 0, 'Thaa must be 0');
    assert.equal(dotlessStats.plainCounts['ٮ'], 7, 'Dotless baa must exactly equal sum of (ب + ت + ث) = 7');
    assert.equal(dotlessStats.totalUnits, baseStats.totalUnits, 'Grand total of Al-Fatiha must strictly equal 139');

    // 3. Full Quran audit across all 114 surahs
    let totalQuranDotlessBaa = 0;
    let totalQuranLetters = 0;
    let totalQuranBaselineLetters = 0;

    for (const surah of corpus) {
      for (const ayah of surah.ayahs) {
        const text = ayah.textUthmani;
        const resBase = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
        const res = analyzeTextWithStandard(text, profileAllThree);
        totalQuranLetters += res.totalUnits;
        totalQuranBaselineLetters += resBase.totalUnits;
        totalQuranDotlessBaa += res.categoryCounts['baa_dotless'] || 0;

        // Baa and Thaa have no other graphemes mapping to them, so they must be strictly 0
        assert.equal(res.categoryCounts['baa'] || 0, 0, `Baa must be 0 in ${surah.number}:${ayah.numberInSurah}`);
        assert.equal(res.categoryCounts['thaa'] || 0, 0, `Thaa must be 0 in ${surah.number}:${ayah.numberInSurah}`);

        // In categoryCounts['taa'], only taa marbuta (ة) remains because (ت) was mapped to ٮ
        const taaMarbutaInAyah = Array.from(text).filter(c => c === 'ة').length;
        assert.equal(res.categoryCounts['taa'] || 0, taaMarbutaInAyah, `Only taa marbuta (ة) remains in taa category in ${surah.number}:${ayah.numberInSurah}`);
      }
    }

    // Exact count in Uthmani Quran:
    // baa = 11,491
    // taa maftuha (ت) = 10,520
    // thaa = 1,414
    // Sum = 11,491 + 10,520 + 1,414 = 23,425
    assert.equal(totalQuranDotlessBaa, 23425, 'Total ٮ across entire Quran must equal exactly 23,425');
    assert.equal(totalQuranLetters, 325754, 'Grand total Quran letters must remain strictly invariant at 325,754');
    assert.equal(totalQuranLetters, totalQuranBaselineLetters, 'Total letters must match baseline exactly');
  });

  // =========================================================================
  // Test 20: Freedom of assignment: Mapping any other letter (e.g. Noon ن) to ٮ
  // (حرية إسناد أي حرف آخر دون قيود إلى فئة الباء بلا نقطة)
  // =========================================================================
  await t.test('20. Unrestricted assignment: Mapping Noon (ن) or other letters to ٮ', () => {
    const profileWithNoon: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_noon_to_dotless',
      name: 'معيار إسناد النون إلى الباء بلا نقطة',
      categories: [...BASELINE_STANDARD_PROFILE.categories, DOTLESS_BAA_CATEGORY],
      mappingRules: {
        ...createBaselineMappingRules(),
        'ن': {
          sourceGrapheme: 'ن',
          sourceName: 'نون',
          action: 'map_single',
          targetCategoryId: 'baa_dotless',
          description: 'إسناد النون إلى فئة الباء بلا نقطة'
        }
      }
    };

    const text = 'نَحْنُ نَقُصُّ عَلَيْكَ';
    const res = analyzeTextWithStandard(text, profileWithNoon);
    assert.ok((res.categoryCounts['baa_dotless'] || 0) >= 3, 'All noons must map to ٮ');
    assert.equal(res.categoryCounts['noon'] || 0, 0, 'Original noon category must be 0');
  });

  // =========================================================================
  // Test 21: Zero impact when Dotless Baa is not assigned
  // (عدم التأثير على النتائج أو المعايير الأخرى عند عدم إسناد أي حرف إليها)
  // =========================================================================
  await t.test('21. Zero impact on results when ٮ is unassigned', () => {
    // When baa_dotless is present in categories but no rule targets it
    const profilePassive: StatisticalStandardProfile = {
      ...JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE)),
      id: 'profile_dotless_passive',
      name: 'معيار يحتوي على فئة ٮ دون إسناد',
      categories: [...BASELINE_STANDARD_PROFILE.categories, DOTLESS_BAA_CATEGORY]
    };

    const text = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const resBase = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
    const resPassive = analyzeTextWithStandard(text, profilePassive);

    assert.equal(resPassive.totalUnits, resBase.totalUnits);
    assert.equal(resPassive.categoryCounts['baa_dotless'], 0, 'Unassigned ٮ must have count 0');
    assert.equal(resPassive.categoryCounts['baa'], resBase.categoryCounts['baa'], 'Baa count must be unaltered');
  });

});

