import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json';
import quranCorpusKufiRaw from '../src/data/quranCorpus.json';
import quranCorpusMadaniRaw from '../src/data/madani/quranCorpus_madani.json';

import {
  calculateSurahGoldenRatio,
  clearGoldenRatioCache,
  buildGoldenRatioCacheKey,
  resolveGoldenRatioMushaf,
  getCachedGoldenRatio,
  getGoldenRatioCacheSize,
  PHI,
  PHI_INV
} from '../src/utils/goldenRatio';
import {
  BASELINE_STANDARD_PROFILE,
  getBuiltInProfiles
} from '../src/utils/statisticalStandardsEngine';
import { SurahData, QuranSurahCorpus } from '../src/types';

describe('H-01: Golden Ratio Cache — Cross-Mushaf Isolation & Collision Prevention', () => {
  const hafsSurahs: SurahData[] = (surahsFatihahRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'kufi' }));
  const warshSurahs: SurahData[] = (surahsMadaniRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'madani' }));

  const hafsCorpus = quranCorpusKufiRaw as unknown as QuranSurahCorpus[];
  const warshCorpus = quranCorpusMadaniRaw as unknown as QuranSurahCorpus[];

  const profiles = getBuiltInProfiles();
  const baselineProfile = profiles.find(p => p.id === 'preset_baseline_28') || BASELINE_STANDARD_PROFILE;
  const lamAlifProfile = profiles.find(p => p.id === 'preset_compound_laam_alif')!;

  beforeEach(() => {
    clearGoldenRatioCache();
  });

  test('1. Calculate Surah in Hafs and store in cache with explicit Kufi identity', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;

    assert.strictEqual(getGoldenRatioCacheSize(), 0, 'Cache must start empty');

    const resultHafs = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');

    assert.strictEqual(getGoldenRatioCacheSize(), 1, 'Cache must contain exactly 1 entry');
    assert.strictEqual(resultHafs.mushaf, 'kufi');
    assert.strictEqual(resultHafs.totalAyahs, 7);
    assert.strictEqual(resultHafs.totalWords, 29);
    assert.strictEqual(resultHafs.totalChars, 139);
    assert.strictEqual(resultHafs.goldenAyahNumber, 4);
    assert.strictEqual(resultHafs.goldenWordNumber, 18); // Math.round(29 * PHI_INV) = 18
    assert.strictEqual(resultHafs.goldenCharIndex, 86);  // Math.round(139 * PHI_INV) = 86
    assert.strictEqual(resultHafs.goldenAyahDetail?.textSimple, ayahsHafs[3].textSimple);

    // Verify cache key structure
    const expectedKey = buildGoldenRatioCacheKey(1, 'kufi', baselineProfile.hash, baselineProfile.id);
    assert.ok(expectedKey.includes('_kufi_'), 'Cache key must contain _kufi_');
    assert.strictEqual(getCachedGoldenRatio(expectedKey), resultHafs);
  });

  test('2. Switch to Warsh for the same Surah and verify Hafs result is NOT returned', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;
    const fatihahWarsh = warshSurahs[0];
    const ayahsWarsh = warshCorpus[0].ayahs;

    // Step A: Calculate Hafs
    const resultHafs = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
    assert.strictEqual(getGoldenRatioCacheSize(), 1);

    // Step B: Calculate Warsh for same Surah (1)
    const resultWarsh = calculateSurahGoldenRatio(fatihahWarsh, ayahsWarsh, baselineProfile, 'madani');
    assert.strictEqual(getGoldenRatioCacheSize(), 2, 'Cache must hold 2 independent entries');

    // Crucial check: Warsh result must NOT be the Hafs result
    assert.notStrictEqual(resultWarsh, resultHafs, 'Warsh must never return the cached Hafs object');
    assert.strictEqual(resultWarsh.mushaf, 'madani');
    assert.strictEqual(resultWarsh.totalWords, 25, 'Warsh Fatihah has 25 words (not Hafs 29 words)');
    assert.strictEqual(resultWarsh.totalChars, 120, 'Warsh Fatihah has 120 chars (not Hafs 139 chars)');
    assert.strictEqual(resultWarsh.goldenWordNumber, 15); // Math.round(25 * PHI_INV) = 15
    assert.strictEqual(resultWarsh.goldenCharIndex, 74);  // Math.round(120 * PHI_INV) = 74
    assert.strictEqual(resultWarsh.goldenAyahDetail?.textSimple, 'إياك نعبد وإياك نستعين', 'Warsh verse 4 differs from Hafs verse 4');
  });

  test('3. Prove that Hafs and Warsh results are mathematically and textually distinct', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;
    const fatihahWarsh = warshSurahs[0];
    const ayahsWarsh = warshCorpus[0].ayahs;

    const hafs = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
    const warsh = calculateSurahGoldenRatio(fatihahWarsh, ayahsWarsh, baselineProfile, 'madani');

    // Differences in total words and characters
    assert.strictEqual(hafs.totalWords - warsh.totalWords, 4, 'Hafs Fatihah has 4 more words than Warsh');
    assert.strictEqual(hafs.totalChars - warsh.totalChars, 19, 'Hafs Fatihah has 19 more chars than Warsh');

    // Differences in golden cuts
    assert.notStrictEqual(hafs.goldenWordNumber, warsh.goldenWordNumber, 'Golden word cut must differ (18 vs 15)');
    assert.notStrictEqual(hafs.goldenCharIndex, warsh.goldenCharIndex, 'Golden char cut must differ (86 vs 74)');

    // Textual difference of the golden cut verse
    assert.notStrictEqual(hafs.goldenAyahDetail?.textSimple, warsh.goldenAyahDetail?.textSimple);
    assert.strictEqual(hafs.goldenAyahDetail?.textSimple, ayahsHafs[3].textSimple);
    assert.strictEqual(warsh.goldenAyahDetail?.textSimple, ayahsWarsh[3].textSimple);

    // Textual difference of the golden cut word
    assert.notStrictEqual(hafs.goldenWordDetail?.wordTextSimple, warsh.goldenWordDetail?.wordTextSimple);

    // Textual difference of the golden cut char
    assert.notStrictEqual(hafs.goldenCharDetail?.globalCharIndex, warsh.goldenCharDetail?.globalCharIndex);
  });

  test('4. Return to Hafs and verify that previous result is retrieved without recalculation', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;
    const fatihahWarsh = warshSurahs[0];
    const ayahsWarsh = warshCorpus[0].ayahs;

    // 1. First Hafs call
    const hafsFirst = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
    assert.strictEqual(getGoldenRatioCacheSize(), 1);

    // 2. Switch to Warsh
    const warshResult = calculateSurahGoldenRatio(fatihahWarsh, ayahsWarsh, baselineProfile, 'madani');
    assert.strictEqual(getGoldenRatioCacheSize(), 2);

    // 3. Return to Hafs
    const hafsSecond = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');

    // Must return exact same cached reference without incrementing cache size
    assert.strictEqual(getGoldenRatioCacheSize(), 2, 'Cache size must remain 2 after cache hit');
    assert.strictEqual(hafsSecond, hafsFirst, 'Must return the exact cached Hafs instance');
    assert.strictEqual(hafsSecond.totalWords, 29);
    assert.strictEqual(hafsSecond.totalChars, 139);
  });

  test('5. Repeated alternating switching (Hafs <-> Warsh) retrieves cached matrices without collision', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;
    const fatihahWarsh = warshSurahs[0];
    const ayahsWarsh = warshCorpus[0].ayahs;

    const initialHafs = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
    const initialWarsh = calculateSurahGoldenRatio(fatihahWarsh, ayahsWarsh, baselineProfile, 'madani');

    assert.strictEqual(getGoldenRatioCacheSize(), 2);

    // 10 alternating switches
    for (let round = 1; round <= 10; round++) {
      const retrievedHafs = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
      assert.strictEqual(retrievedHafs, initialHafs, `Round ${round}: Hafs cache reference must be preserved`);
      assert.strictEqual(retrievedHafs.totalWords, 29);
      assert.strictEqual(retrievedHafs.goldenCharIndex, 86);

      const retrievedWarsh = calculateSurahGoldenRatio(fatihahWarsh, ayahsWarsh, baselineProfile, 'madani');
      assert.strictEqual(retrievedWarsh, initialWarsh, `Round ${round}: Warsh cache reference must be preserved`);
      assert.strictEqual(retrievedWarsh.totalWords, 25);
      assert.strictEqual(retrievedWarsh.goldenCharIndex, 74);

      assert.strictEqual(getGoldenRatioCacheSize(), 2, `Round ${round}: Cache size must not grow`);
    }
  });

  test('6. Difference in profileHash or profileId does not reuse non-matching result', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;

    // Baseline standard (28 categories)
    const baselineResult = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
    assert.strictEqual(baselineResult.totalChars, 139);
    assert.strictEqual(baselineResult.goldenCharIndex, 86);

    // Compound Lam-Alif standard (29 categories, 'لا' combined)
    const lamAlifResult = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, lamAlifProfile, 'kufi');
    // In Al-Fatihah, 'لا' in 'ولا الضالين' reduces total units from 139 to 138!
    assert.strictEqual(lamAlifResult.totalChars, 138);
    assert.strictEqual(lamAlifResult.goldenCharIndex, 85);

    assert.notStrictEqual(baselineResult, lamAlifResult, 'Different profile must yield different result');
    assert.notStrictEqual(baselineResult.totalChars, lamAlifResult.totalChars);
    assert.strictEqual(getGoldenRatioCacheSize(), 2, 'Cache must hold distinct keys for different profiles');

    // Re-retrieving baseline returns baseline
    const baselineRecheck = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');
    assert.strictEqual(baselineRecheck, baselineResult);

    // Re-retrieving lam-alif returns lam-alif
    const lamAlifRecheck = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, lamAlifProfile, 'kufi');
    assert.strictEqual(lamAlifRecheck, lamAlifResult);
  });

  test('7. Safe handling of missing mushaf identity without silent assumption of Kufi', () => {
    // Generic untagged surah with no distinguishing text or traits
    const genericUntaggedSurah: SurahData = {
      number: 999,
      name: 'سورة تجريبية',
      englishName: 'Test Surah',
      englishNameTranslation: 'Test',
      revelationType: 'Meccan',
      totalAyahs: 10,
      totalWords: 100,
      totalChars: 500,
      isMeccan: true,
      ayahs: {} as any,
      letters: {} as any,
      vocabularyDiversity: 0.8,
      avgAyahLengthWords: 10,
      avgAyahLengthChars: 50,
      verseLengthStdDev: 2,
      avgWordLength: 5
    };

    // When resolved without explicitMushaf, returns 'unspecified'
    const resolved = resolveGoldenRatioMushaf(genericUntaggedSurah);
    assert.strictEqual(resolved, 'unspecified', 'Untagged surah without distinguishing traits must resolve to unspecified');

    // Calculate with untagged
    const resultUnspecified = calculateSurahGoldenRatio(genericUntaggedSurah, undefined, baselineProfile);
    assert.strictEqual(resultUnspecified.mushaf, 'unspecified');

    // Unspecified sources bypass cache: cache size remains 0, preventing cross-dataset contamination
    assert.strictEqual(getGoldenRatioCacheSize(), 0, 'Unspecified sources must bypass cache to avoid collisions');

    const kufiKey = buildGoldenRatioCacheKey(999, 'kufi', baselineProfile.hash, baselineProfile.id);
    const madaniKey = buildGoldenRatioCacheKey(999, 'madani', baselineProfile.hash, baselineProfile.id);
    assert.strictEqual(getCachedGoldenRatio(kufiKey), undefined, 'Kufi key must remain untouched');
    assert.strictEqual(getCachedGoldenRatio(madaniKey), undefined, 'Madani key must remain untouched');
  });

  test('9. Two different unspecified data sources for the same surah NEVER share or swap results', () => {
    // Source A: Surah 888 with 12 ayahs, 92 words, 380 chars
    const sourceA: SurahData = {
      number: 888,
      name: 'مصدر تجريبي أ',
      englishName: 'Test Source A',
      englishNameTranslation: 'Source A',
      revelationType: 'Meccan',
      totalAyahs: 12,
      totalWords: 92,
      totalChars: 380,
      isMeccan: true,
      ayahs: {} as any,
      letters: {} as any,
      vocabularyDiversity: 0.75,
      avgAyahLengthWords: 7.6,
      avgAyahLengthChars: 31.6,
      verseLengthStdDev: 1.5,
      avgWordLength: 4.1
    };

    // Source B: Surah 888 (same number!) but with completely different content: 30 ayahs, 240 words, 1100 chars
    const sourceB: SurahData = {
      number: 888,
      name: 'مصدر تجريبي ب',
      englishName: 'Test Source B',
      englishNameTranslation: 'Source B',
      revelationType: 'Medinan',
      totalAyahs: 30,
      totalWords: 240,
      totalChars: 1100,
      isMeccan: false,
      ayahs: {} as any,
      letters: {} as any,
      vocabularyDiversity: 0.65,
      avgAyahLengthWords: 8.0,
      avgAyahLengthChars: 36.6,
      verseLengthStdDev: 2.1,
      avgWordLength: 4.5
    };

    // Calculate Source A
    const resultA = calculateSurahGoldenRatio(sourceA, undefined, baselineProfile);
    assert.strictEqual(resultA.mushaf, 'unspecified');
    assert.strictEqual(resultA.totalAyahs, 12);
    assert.strictEqual(resultA.totalWords, 92);
    assert.strictEqual(resultA.totalChars, 380);
    assert.strictEqual(resultA.goldenWordNumber, Math.round(92 * PHI_INV)); // 57

    // Calculate Source B for same surah number (888) and same profile
    const resultB = calculateSurahGoldenRatio(sourceB, undefined, baselineProfile);
    assert.strictEqual(resultB.mushaf, 'unspecified');
    assert.strictEqual(resultB.totalAyahs, 30);
    assert.strictEqual(resultB.totalWords, 240);
    assert.strictEqual(resultB.totalChars, 1100);
    assert.strictEqual(resultB.goldenWordNumber, Math.round(240 * PHI_INV)); // 148

    // Prove 100% independence: Source B did NOT receive cached result of Source A!
    assert.notStrictEqual(resultA, resultB, 'Two different unspecified sources must never share results');
    assert.notStrictEqual(resultA.totalWords, resultB.totalWords, 'Word counts must remain distinct (92 vs 240)');
    assert.notStrictEqual(resultA.goldenWordNumber, resultB.goldenWordNumber, 'Golden cuts must remain distinct (57 vs 148)');
    assert.strictEqual(getGoldenRatioCacheSize(), 0, 'Cache must not hold entries for unspecified sources');
  });

  test('8. Mathematical integrity: golden ratio formulas and convergence calculations remain invariant', () => {
    const fatihahHafs = hafsSurahs[0];
    const ayahsHafs = hafsCorpus[0].ayahs;
    const metrics = calculateSurahGoldenRatio(fatihahHafs, ayahsHafs, baselineProfile, 'kufi');

    // Pure Phi invariant
    assert.strictEqual(metrics.phi, 1.618);
    assert.strictEqual(metrics.goldenSectionPercentage, 61.8);

    // Verse Golden Cut: Math.round(7 * 0.6180339887) = 4
    const expectedAyahsMajor = 4;
    const expectedAyahsMinor = 3;
    const expectedAyahsRatio = Number((expectedAyahsMajor / expectedAyahsMinor).toFixed(4)); // 1.3333
    assert.strictEqual(metrics.goldenAyahNumber, expectedAyahsMajor);
    assert.strictEqual(metrics.ayahsMajorMinorRatio, expectedAyahsRatio);

    const expectedDiffAyahs = Math.abs(expectedAyahsRatio - PHI);
    const expectedConvergenceAyahs = Math.max(0, Number((100 - (expectedDiffAyahs / PHI) * 100).toFixed(1)));
    assert.strictEqual(metrics.ayahsPhiConvergencePct, expectedConvergenceAyahs);

    // Words Golden Cut: Math.round(29 * 0.6180339887) = 18
    const expectedWordsMajor = 18;
    const expectedWordsMinor = 11;
    const expectedWordsRatio = Number((expectedWordsMajor / expectedWordsMinor).toFixed(4)); // 1.6364
    assert.strictEqual(metrics.goldenWordNumber, expectedWordsMajor);
    assert.strictEqual(metrics.wordsMajorMinorRatio, expectedWordsRatio);

    const expectedDiffWords = Math.abs(expectedWordsRatio - PHI);
    const expectedConvergenceWords = Math.max(0, Number((100 - (expectedDiffWords / PHI) * 100).toFixed(1)));
    assert.strictEqual(metrics.wordsPhiConvergencePct, expectedConvergenceWords);
  });
});
