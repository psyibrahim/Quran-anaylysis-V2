import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../src/data/surahs.json';
import letterStatsData from '../src/data/letterStats.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import quranCorpusData from '../src/data/quranCorpus.json';
import { SurahData, LetterStatsData } from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  BUILT_IN_PROFILES,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  QuranSurahCorpus
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  getEffectiveSimilarityMatrix,
  computeSurahLetterStatsDynamic
} from '../src/utils/statisticalStandardsIntegration';
import {
  SIMILARITY_CRITERIA,
  calculateLettersSimilarity,
  calculatePhoneticSimilarity,
  calculateVerseEndingsSimilarity,
  calculateDiacriticsSimilarity,
  calculateCadenceSimilarity,
  calculateVocabularySimilarity,
  calculateCompositeSimilarity,
  getClosestSurahsByCriterion,
  SimilarityCriterionId
} from '../src/utils/similarityMetrics';

const surahs = surahsData as SurahData[];
const letterStats = letterStatsData as LetterStatsData;
const similarityMatrix = similarityMatrixData as number[][];
const corpus = quranCorpusData as QuranSurahCorpus[];

test('Comprehensive Verification of Statistical Standards & Criteria Engine', async (t) => {

  // =========================================================================
  // 1. Audit of Built-in Statistical Standards Presets
  // =========================================================================
  await t.test('1. Built-in Standards Presets Integrity & Character Accounting', async (t2) => {
    assert.equal(BUILT_IN_PROFILES.length, 8, 'Must provide exactly 8 built-in statistical profiles');

    await t2.test('1.1 Preset Baseline 28: Exact Kufi Quran Character Count (325,754)', () => {
      assert.equal(BASELINE_STANDARD_PROFILE.id, 'preset_baseline_28');
      assert.equal(BASELINE_STANDARD_PROFILE.categories.length, 28);
      
      let totalLettersAcrossSurahs = 0;
      surahs.forEach(s => {
        totalLettersAcrossSurahs += s.letters.totalLettersPlain;
      });
      assert.equal(totalLettersAcrossSurahs, 325754, 'Baseline Kufi Quran letters must sum to exactly 325,754');

      // Verify category symbol sum
      const globalLetterSum = Object.values(letterStats.globalStats).reduce((acc, stat) => acc + stat.totalOccurrences, 0);
      assert.equal(globalLetterSum, 325754, 'Global letter occurrences in letterStats must sum to exactly 325,754');

      // Verify canonical baseline mappings: ئ -> yaa, ؤ -> waw
      const resWawHamza = analyzeTextWithStandard('يُؤْمِنُ', BASELINE_STANDARD_PROFILE);
      assert.equal(resWawHamza.categoryCounts['waw'], 1, 'ؤ in يؤمن must map to waw in canonical baseline');
      const resYaaHamza = analyzeTextWithStandard('سُئِلَ', BASELINE_STANDARD_PROFILE);
      assert.equal(resYaaHamza.categoryCounts['yaa'], 1, 'ئ in سئل must map to yaa in canonical baseline');
    });

    await t2.test('1.2 Preset Independent Hamza 29: Standalone Hamza Isolation', () => {
      assert.equal(INDEPENDENT_HAMZA_PROFILE.id, 'preset_independent_hamza_29');
      assert.equal(INDEPENDENT_HAMZA_PROFILE.categories.length, 29);
      
      const hamzaCat = INDEPENDENT_HAMZA_PROFILE.categories.find(c => c.id === 'hamza');
      assert.ok(hamzaCat, 'Must contain independent hamza category');
      assert.equal(hamzaCat.symbol, 'ء');

      // Test dynamic extraction of Surah 1 & Surah 2
      const s1Corpus = corpus.find(c => c.number === 1)!;
      const s1Baseline = computeSurahLetterStatsDynamic(s1Corpus, BASELINE_STANDARD_PROFILE);
      const s1Hamza29 = computeSurahLetterStatsDynamic(s1Corpus, INDEPENDENT_HAMZA_PROFILE);

      // Surah Al-Fatiha has no standalone hamza (ء on line)
      assert.equal(s1Hamza29.plainCounts['ء'] || 0, 0);
      assert.equal(s1Hamza29.totalUnits, s1Baseline.totalUnits, 'Total units in Al-Fatiha must match baseline');

      // Surah 2 (Al-Baqarah) has standalone hamzas
      const s2Corpus = corpus.find(c => c.number === 2)!;
      const s2Baseline = computeSurahLetterStatsDynamic(s2Corpus, BASELINE_STANDARD_PROFILE);
      const s2Hamza29 = computeSurahLetterStatsDynamic(s2Corpus, INDEPENDENT_HAMZA_PROFILE);

      const standaloneHamzasInBaqarah = s2Hamza29.plainCounts['ء'] || 0;
      assert.ok(standaloneHamzasInBaqarah > 0, 'Al-Baqarah must contain standalone hamzas');
      assert.equal(
        s2Baseline.plainCounts['ا'] - s2Hamza29.plainCounts['ا'],
        standaloneHamzasInBaqarah,
        'Standalone hamzas in Baqarah must be subtracted from alif count'
      );
      assert.equal(s2Hamza29.totalUnits, s2Baseline.totalUnits, 'Grand total units must remain strictly invariant');
    });

    await t2.test('1.3 Preset Hamza by Seat 29: Seat Distribution to Waw and Yaa', () => {
      assert.equal(HAMZA_BY_SEAT_PROFILE.id, 'preset_hamza_by_seat');
      assert.equal(HAMZA_BY_SEAT_PROFILE.categories.length, 29);

      // Test text with waw with hamza (ؤ) and yaa with hamza (ئ)
      // In baseline and seat, ؤ maps to waw and ئ maps to yaa
      const testText = 'يُؤْمِنُونَ وَبِالْآخِرَةِ هُمْ يُوقِنُونَ';
      const baselineAnalysis = analyzeTextWithStandard(testText, BASELINE_STANDARD_PROFILE);
      const seatAnalysis = analyzeTextWithStandard(testText, HAMZA_BY_SEAT_PROFILE);

      assert.equal(seatAnalysis.categoryCounts['waw'], baselineAnalysis.categoryCounts['waw']);
      assert.equal(seatAnalysis.categoryCounts['alif'], baselineAnalysis.categoryCounts['alif']);
      assert.equal(seatAnalysis.totalUnits, baselineAnalysis.totalUnits, 'Total units must remain invariant');
    });

    await t2.test('1.4 Preset Unified Alif Family: Aggregation of All Hamzas', () => {
      assert.equal(UNIFIED_ALIF_FAMILY_PROFILE.id, 'preset_unified_alif_family');
      assert.equal(UNIFIED_ALIF_FAMILY_PROFILE.categories.length, 28);
      
      const testText = 'ء أ إ آ ؤ ئ';
      const res = analyzeTextWithStandard(testText, UNIFIED_ALIF_FAMILY_PROFILE);
      assert.equal(res.totalUnits, 6);
      assert.equal(res.categoryCounts['alif'], 6, 'All 6 hamza forms must map to alif in unified profile');
    });

    await t2.test('1.5 Preset Advanced Phonetic: Dagger Alif & Maddah Expansion', () => {
      assert.equal(ADVANCED_PHONETIC_PROFILE.id, 'preset_advanced_phonetic');
      // Test dagger alif (\u0670) and maddah (\u0622)
      const textWithDagger = 'هَٰذَا';
      const baseline = analyzeTextWithStandard(textWithDagger, BASELINE_STANDARD_PROFILE);
      const phonetic = analyzeTextWithStandard(textWithDagger, ADVANCED_PHONETIC_PROFILE);

      // Baseline excludes dagger alif: ه + ذ + ا = 3 units
      assert.equal(baseline.totalUnits, 3);
      // Advanced phonetic counts dagger alif as an alif unit: ه + ا + ذ + ا = 4 units
      assert.equal(phonetic.totalUnits, 4);
      assert.equal(phonetic.categoryCounts['alif'], 2);

      // Test maddah expansion: آ -> [ا, ا]
      const textWithMaddah = 'آمَنَ';
      const baseMaddah = analyzeTextWithStandard(textWithMaddah, BASELINE_STANDARD_PROFILE);
      const phonMaddah = analyzeTextWithStandard(textWithMaddah, ADVANCED_PHONETIC_PROFILE);
      assert.equal(baseMaddah.totalUnits, 3); // آ, م, ن
      assert.equal(phonMaddah.totalUnits, 4); // ا, ا, م, ن (expanded)
      assert.equal(phonMaddah.categoryCounts['alif'], 2);
    });
  });

  // =========================================================================
  // 2. Mathematical Invariants, Zero Handlers & Edge Cases
  // =========================================================================
  await t.test('2. Mathematical Invariants & Edge Cases', async (t2) => {
    await t2.test('2.1 Empty and Whitespace Inputs', () => {
      const res = analyzeTextWithStandard('', BASELINE_STANDARD_PROFILE);
      assert.equal(res.totalUnits, 0);
      assert.equal(res.units.length, 0);
      assert.equal(res.excludedGraphemes.length, 0);
      Object.values(res.categoryCounts).forEach(c => assert.equal(c, 0));

      const whitespaceRes = analyzeTextWithStandard('   \t\n  ', BASELINE_STANDARD_PROFILE);
      assert.equal(whitespaceRes.totalUnits, 0);
    });

    await t2.test('2.2 Diacritics and Waqf Marks Only (Zero Letter Output)', () => {
      const marksOnly = 'ً ٌ ٍ َ ُ ِ ّ ْ ۖ ۗ ۚ ۛ ۜ ۝';
      const res = analyzeTextWithStandard(marksOnly, BASELINE_STANDARD_PROFILE);
      assert.equal(res.totalUnits, 0, 'No letters should be counted from pure diacritics');
      assert.ok(res.excludedGraphemes.length > 0, 'Excluded diacritics should be accounted for');
    });

    await t2.test('2.3 Non-Arabic and Unmapped Graphemes', () => {
      const mixedText = 'بسم 123 ABC الله';
      const res = analyzeTextWithStandard(mixedText, BASELINE_STANDARD_PROFILE);
      // 'بسم' = ب, س, م = 3 letters; 'الله' = ا, ل, ل, ه = 4 letters
      assert.equal(res.totalUnits, 7);
      assert.equal(res.categoryCounts['baa'], 1);
      assert.equal(res.categoryCounts['seen'], 1);
      assert.equal(res.categoryCounts['meem'], 1);
      assert.equal(res.categoryCounts['alif'], 1);
      assert.equal(res.categoryCounts['laam'], 2);
      assert.equal(res.categoryCounts['haa'], 1);
    });

    await t2.test('2.4 Sum Invariance: sum(categoryCounts) === totalUnits for all profiles', () => {
      const sampleSurahCorpus = corpus.find(c => c.number === 112)!; // Surah Al-Ikhlas
      BUILT_IN_PROFILES.forEach(profile => {
        const stats = computeSurahLetterStatsDynamic(sampleSurahCorpus, profile);
        const sumCategories = Object.values(stats.plainCounts).reduce((a, b) => a + b, 0);
        assert.equal(sumCategories, stats.totalUnits, `Sum of categories must strictly equal totalUnits in ${profile.name}`);

        // Percentage sum check
        const sumPct = Object.values(stats.plainPercentages).reduce((a, b) => a + b, 0);
        assert.ok(Math.abs(sumPct - 100) < 0.2, `Sum of percentages should approximate 100% (got ${sumPct}%) in ${profile.name}`);
      });
    });

    await t2.test('2.5 Hash Determinism', () => {
      const h1 = computeStatisticalProfileHash(BASELINE_STANDARD_PROFILE);
      const h2 = computeStatisticalProfileHash(BASELINE_STANDARD_PROFILE);
      assert.equal(h1, h2, 'Hash must be strictly deterministic');

      const modifiedProfile = {
        ...BASELINE_STANDARD_PROFILE,
        mappingRules: {
          ...BASELINE_STANDARD_PROFILE.mappingRules,
          'ب': { ...BASELINE_STANDARD_PROFILE.mappingRules['ب'], action: 'exclude' as const }
        }
      };
      const hModified = computeStatisticalProfileHash(modifiedProfile);
      assert.notEqual(h1, hModified, 'Changing a mapping rule must alter the hash');
    });
  });

  // =========================================================================
  // 3. Dynamic Multi-Lab Standards Integration & Cache Separation
  // =========================================================================
  await t.test('3. Dynamic Integration across All 114 Surahs', async (t2) => {
    await t2.test('3.1 Baseline Profile Dynamic Computation & Memoization', () => {
      const result = getEffectiveSurahsAndStats(corpus, surahs, letterStats, BASELINE_STANDARD_PROFILE);
      assert.equal(result.surahs.length, 114);
      assert.equal(result.letterStats.letters.length, 28);
      // Al-Baqarah verification of yaa and waw incorporating ئ and ؤ
      const s2 = result.surahs[1];
      assert.equal(s2.letters.plainCounts['ي'], 1890, 'Al-Baqarah Yaa must include 74 instances of ئ (1816 + 74 = 1890)');
      assert.equal(s2.letters.plainCounts['و'], 2130, 'Al-Baqarah Waw must include 47 instances of ؤ (2083 + 47 = 2130)');
      assert.equal(s2.letters.plainCounts['ا'], 4465, 'Al-Baqarah Alif must exclude ؤ and ئ (4586 - 121 = 4465)');
    });

    await t2.test('3.2 Independent Hamza 29 Dynamic Computation', () => {
      const result = getEffectiveSurahsAndStats(corpus, surahs, letterStats, INDEPENDENT_HAMZA_PROFILE);
      assert.equal(result.isDynamic, true);
      assert.equal(result.surahs.length, 114);
      assert.equal(result.letterStats.letters.length, 29);
      assert.ok(result.letterStats.letters.includes('ء'));

      // Verify that every surah has 29 category keys in plainCounts
      result.surahs.forEach(s => {
        assert.equal(Object.keys(s.letters.plainCounts).length, 29);
        assert.equal(s.number >= 1 && s.number <= 114, true);
        assert.ok(s.totalChars > 0, `Surah ${s.number} totalChars must be > 0`);
      });

      // Verify globalStats in dynamic letterStats
      assert.equal(Object.keys(result.letterStats.globalStats).length, 29);
      const hamzaStat = result.letterStats.globalStats['ء'];
      assert.ok(hamzaStat);
      assert.ok(hamzaStat.totalOccurrences > 0);
      assert.ok(hamzaStat.percentage > 0);
      assert.ok(hamzaStat.surahsWithZeroCount > 0);
    });

    await t2.test('3.3 Dynamic Similarity Matrix on Non-Baseline Standards', () => {
      const effectiveMatrix = getEffectiveSimilarityMatrix(surahs, similarityMatrix, INDEPENDENT_HAMZA_PROFILE, 'kufi');
      assert.equal(effectiveMatrix.length, 114);
      assert.equal(effectiveMatrix[0].length, 114);

      for (let i = 0; i < 114; i++) {
        assert.equal(effectiveMatrix[i][i], 1.0, `Diagonal at [${i}][${i}] must be 1.0`);
        for (let j = i + 1; j < 114; j++) {
          assert.equal(effectiveMatrix[i][j], effectiveMatrix[j][i], `Matrix must be symmetric at [${i}][${j}]`);
          assert.ok(effectiveMatrix[i][j] >= 0.0 && effectiveMatrix[i][j] <= 1.0, `Value at [${i}][${j}] must be within [0, 1]`);
          assert.ok(!isNaN(effectiveMatrix[i][j]), `Value at [${i}][${j}] must not be NaN`);
        }
      }
    });
  });

  // =========================================================================
  // 4. Verification of All 7 Similarity Criteria (SIMILARITY_CRITERIA)
  // =========================================================================
  await t.test('4. Comprehensive Audit of All 7 Similarity Criteria', async (t2) => {
    const expectedCriteria: SimilarityCriterionId[] = [
      'letters',
      'phonetics',
      'verse_endings',
      'diacritics',
      'cadence',
      'vocabulary',
      'composite'
    ];

    assert.equal(SIMILARITY_CRITERIA.length, 6, 'SIMILARITY_CRITERIA list defines the primary criteria in UI');
    const criteriaIds = SIMILARITY_CRITERIA.map(c => c.id);
    assert.deepEqual(
      criteriaIds, 
      ['letters', 'phonetics', 'verse_endings', 'diacritics', 'cadence', 'vocabulary']
    );

    const s1 = surahs[0]; // Al-Fatiha
    const s2 = surahs[1]; // Al-Baqarah
    const s112 = surahs[111]; // Al-Ikhlas
    const s114 = surahs[113]; // An-Nas

    await t2.test('4.1 Criterion: letters (Cosine similarity of letter frequencies)', () => {
      const selfSim = calculateLettersSimilarity(s1, s1);
      assert.equal(selfSim, 100.0, 'Self similarity must be 100.0%');

      const sim12 = calculateLettersSimilarity(s1, s2);
      const sim21 = calculateLettersSimilarity(s2, s1);
      assert.equal(sim12, sim21, 'Letters similarity must be symmetric');
      assert.ok(sim12 >= 0 && sim12 <= 100, `Sim must be in [0, 100], got ${sim12}`);
    });

    await t2.test('4.2 Criterion: phonetics (13-dimensional makharij & tajweed traits)', () => {
      const selfRes = calculatePhoneticSimilarity(s1, s1);
      assert.equal(selfRes.similarity, 100.0, 'Self similarity must be 100.0%');

      const res12 = calculatePhoneticSimilarity(s1, s2);
      const res21 = calculatePhoneticSimilarity(s2, s1);
      assert.equal(res12.similarity, res21.similarity, 'Phonetics similarity must be symmetric');
      assert.ok(res12.similarity >= 0 && res12.similarity <= 100);
    });

    await t2.test('4.3 Criterion: verse_endings (Rhyme & rawiy distribution)', () => {
      const selfRes = calculateVerseEndingsSimilarity(s1, s1);
      assert.equal(selfRes.similarity, 100.0, 'Self similarity must be 100.0%');

      const res12 = calculateVerseEndingsSimilarity(s1, s2);
      const res21 = calculateVerseEndingsSimilarity(s2, s1);
      assert.equal(res12.similarity, res21.similarity, 'Verse endings similarity must be symmetric');
      assert.ok(res12.similarity >= 0 && res12.similarity <= 100);
    });

    await t2.test('4.4 Criterion: diacritics (9D tashkeel distribution)', () => {
      const selfSim = calculateDiacriticsSimilarity(s1, s1);
      assert.equal(selfSim, 100.0, 'Self similarity must be 100.0%');

      const sim12 = calculateDiacriticsSimilarity(s1, s2);
      const sim21 = calculateDiacriticsSimilarity(s2, s1);
      assert.equal(sim12, sim21, 'Diacritics similarity must be symmetric');
      assert.ok(sim12 >= 0 && sim12 <= 100);
    });

    await t2.test('4.5 Criterion: cadence (Min-Max normalized Euclidean proximity)', () => {
      const selfSim = calculateCadenceSimilarity(s1, s1, surahs);
      assert.equal(selfSim, 100.0, 'Self similarity must be 100.0%');

      const sim12 = calculateCadenceSimilarity(s1, s2, surahs);
      const sim21 = calculateCadenceSimilarity(s2, s1, surahs);
      assert.equal(sim12, sim21, 'Cadence similarity must be symmetric');
      assert.ok(sim12 >= 0 && sim12 <= 100);
    });

    await t2.test('4.6 Criterion: vocabulary (Relative-Frequency Weighted Jaccard)', () => {
      const selfRes = calculateVocabularySimilarity(s1, s1);
      assert.equal(selfRes.similarity, 100.0, 'Self similarity must be 100.0%');
      assert.equal(selfRes.isValid, true);
      assert.ok(selfRes.sharedWordsCount > 0);

      const res12 = calculateVocabularySimilarity(s1, s2);
      const res21 = calculateVocabularySimilarity(s2, s1);
      assert.equal(res12.similarity, res21.similarity, 'Vocabulary similarity must be symmetric');
      assert.equal(res12.sharedWordsCount, res21.sharedWordsCount);
      assert.ok(res12.similarity >= 0 && res12.similarity <= 100);
      assert.ok(res12.guiraud1 > 0 && res12.guiraud2 > 0);
    });

    await t2.test('4.7 Criterion: composite (6-dimensional weighted synthesis)', () => {
      const selfSim = calculateCompositeSimilarity(s1, s1, surahs);
      assert.equal(selfSim, 100.0, 'Composite self-similarity must be 100.0%');

      const sim12 = calculateCompositeSimilarity(s1, s2, surahs);
      const sim21 = calculateCompositeSimilarity(s2, s1, surahs);
      assert.equal(sim12, sim21, 'Composite similarity must be symmetric');
      assert.ok(sim12 >= 0 && sim12 <= 100);
    });

    await t2.test('4.8 getClosestSurahsByCriterion for all criteria', () => {
      expectedCriteria.forEach(crit => {
        const closest = getClosestSurahsByCriterion(s1, surahs, crit, { limit: 5 });
        assert.equal(closest.length, 5, `Must return top 5 closest for criterion: ${crit}`);
        
        // Assert descending order
        for (let i = 0; i < closest.length - 1; i++) {
          assert.ok(
            closest[i].similarity >= closest[i + 1].similarity,
            `Results for ${crit} must be sorted in descending similarity order`
          );
          assert.equal(closest[i].rank, i + 1);
          assert.notEqual(closest[i].surah.number, s1.number, 'Target surah must not be in closest list');
        }
      });
    });
  });

  // =========================================================================
  // 5. Letter Ranking and Ordering Criteria Verification
  // =========================================================================
  await t.test('5. Letter Ranking Criteria & Filter Logic', async (t2) => {
    await t2.test('5.1 Ranking by Count vs Percentage', () => {
      const letter = 'ق';
      const statsByCount = surahs.map(s => ({
        number: s.number,
        name: s.name,
        count: s.letters.plainCounts[letter] || 0,
        pct: s.letters.plainPercentages[letter] || 0
      }));

      // Sort by count desc
      const sortedByCount = [...statsByCount].sort((a, b) => b.count - a.count);
      // Sort by percentage desc
      const sortedByPct = [...statsByCount].sort((a, b) => b.pct - a.pct);

      // Surah Al-Baqarah (2) has the largest count for almost all letters due to size (286 ayahs)
      assert.equal(sortedByCount[0].number, 2, 'Surah 2 should have largest count for Qaaf');
      // But Surah Al-Falaq (113) or a short surah has a much higher percentage density than Al-Baqarah
      assert.notEqual(sortedByPct[0].number, 2, 'Surah 2 should not have highest percentage density');
      assert.equal(sortedByPct[0].number, 113, 'Surah Al-Falaq (113) has highest percentage density of letter Qaaf');
    });

    await t2.test('5.2 Exclude Zero Occurrences Filter', () => {
      const letter = 'ظ'; // Dhaa (rare letter)
      const allOccurrences = surahs.map(s => ({
        number: s.number,
        count: s.letters.plainCounts[letter] || 0
      }));

      const zeroSurahs = allOccurrences.filter(s => s.count === 0);
      const nonZeroSurahs = allOccurrences.filter(s => s.count > 0);

      assert.ok(zeroSurahs.length > 0, 'Letter Dhaa must have surahs with zero occurrences');
      assert.equal(zeroSurahs.length + nonZeroSurahs.length, 114);
      assert.equal(zeroSurahs.length, letterStats.globalStats['ظ'].surahsWithZeroCount);
    });
  });
});
