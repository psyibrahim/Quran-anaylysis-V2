import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import surahsPureRaw from '../src/data/surahs_pure.json';
import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json';
import quranCorpusRaw from '../src/data/quranCorpus.json';
import quranCorpusMadaniRaw from '../src/data/madani/quranCorpus_madani.json';

import {
  getSurahWordFrequencyMap,
  calculateVocabularySimilarity,
  calculateCompositeSimilarity,
  resolveSurahMushaf
} from '../src/utils/similarityMetrics';
import { extractSurahFeatures, computeSimilarityMatrix } from '../src/utils/similarityMatrixEngine';
import { SurahData } from '../src/types';

describe('C-02: Fix Vocabulary & Composite Similarity across Hafs and Warsh', () => {
  const hafsSurahs: SurahData[] = (surahsFatihahRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'kufi' }));
  const warshSurahs: SurahData[] = (surahsMadaniRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'madani' }));

  const hafsFatihah = hafsSurahs[0];
  const hafsBaqarah = hafsSurahs[1];
  const warshFatihah = warshSurahs[0];
  const warshBaqarah = warshSurahs[1];

  test('1. getSurahWordFrequencyMap retrieves distinct maps for Kufi vs Madani', () => {
    const kufiFatihahFreq = getSurahWordFrequencyMap(1, 'kufi');
    const madaniFatihahFreq = getSurahWordFrequencyMap(1, 'madani');

    // In Kufi (Hafs), Basmalah is Ayah 1 of Al-Fatiha, containing "بسم" and "الله"
    assert.ok(kufiFatihahFreq['بسم'] > 0, 'Kufi Fatihah must contain "بسم" from Basmalah');
    assert.ok(kufiFatihahFreq['الله'] > 0, 'Kufi Fatihah must contain "الله" from Basmalah');

    // In Madani (Warsh), Basmalah is NOT an Ayah of Al-Fatiha
    assert.strictEqual(madaniFatihahFreq['بسم'], undefined, 'Madani Fatihah must not contain "بسم"');
    assert.strictEqual(madaniFatihahFreq['الله'], undefined, 'Madani Fatihah must not contain "الله"');

    const totalKufiWords = Object.values(kufiFatihahFreq).reduce((a, b) => a + b, 0);
    const totalMadaniWords = Object.values(madaniFatihahFreq).reduce((a, b) => a + b, 0);

    assert.strictEqual(totalKufiWords, 29, 'Kufi Fatihah word count should be 29');
    assert.strictEqual(totalMadaniWords, 25, 'Madani Fatihah word count should be 25');
  });

  test('2. resolveSurahMushaf correctly detects mushaf identity', () => {
    assert.strictEqual(resolveSurahMushaf(hafsFatihah), 'kufi');
    assert.strictEqual(resolveSurahMushaf(warshFatihah), 'madani');

    // Structural fallback detection
    const untaggedHafs = { number: 1, totalWords: 29 } as SurahData;
    const untaggedMadani = { number: 1, totalWords: 25 } as SurahData;
    assert.strictEqual(resolveSurahMushaf(untaggedHafs), 'kufi');
    assert.strictEqual(resolveSurahMushaf(untaggedMadani), 'madani');
  });

  test('3. calculateVocabularySimilarity preserves 100% self-similarity within same mushaf', () => {
    const selfHafs = calculateVocabularySimilarity(hafsFatihah, hafsFatihah);
    assert.strictEqual(selfHafs.isValid, true);
    assert.strictEqual(selfHafs.similarity, 100.0);

    const selfWarsh = calculateVocabularySimilarity(warshFatihah, warshFatihah);
    assert.strictEqual(selfWarsh.isValid, true);
    assert.strictEqual(selfWarsh.similarity, 100.0);
  });

  test('4. calculateVocabularySimilarity prevents false 100% when comparing Hafs vs Warsh for same surah number', () => {
    const crossFatihah = calculateVocabularySimilarity(hafsFatihah, warshFatihah);
    assert.strictEqual(crossFatihah.isValid, true);

    // Because Kufi Fatihah has 29 words (with Basmalah) and Madani has 25 words (without Basmalah),
    // they MUST NOT return 100%. Authentic Weighted Jaccard is ~77.48%.
    assert.notStrictEqual(crossFatihah.similarity, 100.0, 'Comparing Hafs and Warsh Fatihah must not short-circuit to 100%');
    assert.ok(Math.abs(crossFatihah.similarity - 77.48) < 0.1, `Expected ~77.48%, received ${crossFatihah.similarity}%`);

    // Strict symmetry test: WJ(A, B) === WJ(B, A)
    const crossFatihahRev = calculateVocabularySimilarity(warshFatihah, hafsFatihah);
    assert.strictEqual(crossFatihah.similarity, crossFatihahRev.similarity, 'Vocabulary similarity must be strictly symmetric');
  });

  test('5. Fatihah vs Baqarah vocabulary similarity in Hafs vs Warsh reflects authentic differences', () => {
    const hafsFatihahBaqarah = calculateVocabularySimilarity(hafsFatihah, hafsBaqarah);
    const warshFatihahBaqarah = calculateVocabularySimilarity(warshFatihah, warshBaqarah);

    assert.strictEqual(hafsFatihahBaqarah.isValid, true);
    assert.strictEqual(warshFatihahBaqarah.isValid, true);

    // Hafs: ~3.62%
    assert.ok(Math.abs(hafsFatihahBaqarah.similarity - 3.62) < 0.1, `Hafs expected ~3.62%, received ${hafsFatihahBaqarah.similarity}`);
    // Warsh: ~1.80% (directly confirming the diagnostic report finding)
    assert.ok(Math.abs(warshFatihahBaqarah.similarity - 1.80) < 0.1, `Warsh expected ~1.80%, received ${warshFatihahBaqarah.similarity}`);
  });

  test('6. calculateCompositeSimilarity incorporates authentic vocabulary scores with 10% weight', () => {
    const hafsComp = calculateCompositeSimilarity(hafsFatihah, hafsBaqarah, hafsSurahs);
    const warshComp = calculateCompositeSimilarity(warshFatihah, warshBaqarah, warshSurahs);

    assert.ok(hafsComp > 0, `Hafs composite should be positive, received ${hafsComp}`);
    assert.ok(warshComp > 0, `Warsh composite should be positive, received ${warshComp}`);

    // Self-composite should be 100.0% within the same mushaf
    const selfHafsComp = calculateCompositeSimilarity(hafsFatihah, hafsFatihah, hafsSurahs);
    const selfWarshComp = calculateCompositeSimilarity(warshFatihah, warshFatihah, warshSurahs);
    assert.strictEqual(selfHafsComp, 100.0);
    assert.strictEqual(selfWarshComp, 100.0);

    // Cross-mushaf composite for Surah 1 (Hafs Fatihah vs Warsh Fatihah)
    const crossComp = calculateCompositeSimilarity(hafsFatihah, warshFatihah, hafsSurahs);
    assert.ok(crossComp > 0 && crossComp < 100.0, `Cross-mushaf Fatihah composite should not be 100.0%, received ${crossComp}`);
  });

  test('7. similarityMatrixEngine extracts Madani vocabulary features correctly', () => {
    const features = extractSurahFeatures(warshSurahs);
    const vocabMatrix = computeSimilarityMatrix('vocabulary', warshSurahs, undefined, features);

    // Diagonal must be 100.0
    for (let i = 0; i < 114; i++) {
      assert.strictEqual(vocabMatrix[i][i], 100.0, `Diagonal at [${i}][${i}] must be 100.0`);
    }

    // Cell [0][1] (Fatihah vs Baqarah in Warsh) should be ~1.80%
    const warshFatihahBaqarahSim = vocabMatrix[0][1];
    assert.ok(
      Math.abs(warshFatihahBaqarahSim - 1.80) < 0.1,
      `Expected ~1.80% in Warsh vocabulary matrix for [0][1], received ${warshFatihahBaqarahSim}`
    );
  });

  test('8. Supplementary verification: self-equality guard and custom frequency maps', () => {
    const s1 = hafsFatihah;

    // Case 1: Same object reference s1 === s2, but two DIFFERENT custom frequency maps
    const customDiffRes = calculateVocabularySimilarity(s1, s1, {
      wordFrequencies1: { 'الله': 10 },
      wordFrequencies2: { 'الله': 5, 'الرحمن': 5 }
    });
    assert.strictEqual(customDiffRes.isValid, true);
    assert.notStrictEqual(customDiffRes.similarity, 100.0, 'Same object with different custom frequencies must NOT return 100%');
    // WJ: min(1, 0.5) / (max(1, 0.5) + 0.5) = 0.5 / 1.5 = 33.333%
    assert.ok(Math.abs(customDiffRes.similarity - 33.333) < 0.1, `Expected ~33.33%, received ${customDiffRes.similarity}%`);

    // Case 2: Same object reference s1 === s2, with two IDENTICAL custom frequency maps
    const customIdenticalRes = calculateVocabularySimilarity(s1, s1, {
      wordFrequencies1: { 'الله': 10, 'الرحمن': 5 },
      wordFrequencies2: { 'الله': 10, 'الرحمن': 5 }
    });
    assert.strictEqual(customIdenticalRes.isValid, true);
    assert.strictEqual(customIdenticalRes.similarity, 100.0, 'Same object with identical custom frequencies must return 100%');

    // Case 3: Standard self-comparison without custom frequencies
    const standardSelfRes = calculateVocabularySimilarity(s1, s1);
    assert.strictEqual(standardSelfRes.isValid, true);
    assert.strictEqual(standardSelfRes.similarity, 100.0, 'Standard self-comparison must return 100%');

    // Case 4: Same object reference s1 === s2, but comparing across different mushafs via options
    const crossOptionsRes = calculateVocabularySimilarity(s1, s1, {
      mushaf1: 'kufi',
      mushaf2: 'madani'
    });
    assert.strictEqual(crossOptionsRes.isValid, true);
    assert.notStrictEqual(crossOptionsRes.similarity, 100.0, 'Same object across different mushafs must NOT return 100%');
    assert.ok(Math.abs(crossOptionsRes.similarity - 77.48) < 0.1, `Expected ~77.48%, received ${crossOptionsRes.similarity}%`);

    // Case 5: Comparison between different mushafs with matching surah number
    const crossMushafRes = calculateVocabularySimilarity(hafsFatihah, warshFatihah);
    assert.strictEqual(crossMushafRes.isValid, true);
    assert.notStrictEqual(crossMushafRes.similarity, 100.0, 'Cross-mushaf matching surah number must NOT return 100%');
    assert.ok(Math.abs(crossMushafRes.similarity - 77.48) < 0.1, `Expected ~77.48%, received ${crossMushafRes.similarity}%`);
  });
});
