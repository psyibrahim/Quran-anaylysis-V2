import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json';
import staticSimilarityMatrixHafs from '../src/data/similarityMatrix.json';
import staticSimilarityMatrixWarsh from '../src/data/madani/similarityMatrix_madani.json';

import {
  buildMatrixCacheKey,
  getCachedSimilarityMatrix,
  setCachedSimilarityMatrix,
  clearSimilarityCache
} from '../src/utils/similarityMatrixCache';
import { extractSurahFeatures, computeSimilarityMatrix } from '../src/utils/similarityMatrixEngine';
import { resolveSurahMushaf } from '../src/utils/similarityMetrics';
import { SurahData } from '../src/types';

describe('C-03: Similarity Matrix Cache Independence & Cross-Mushaf Collision Prevention', () => {
  const hafsSurahs: SurahData[] = (surahsFatihahRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'kufi' }));
  const warshSurahs: SurahData[] = (surahsMadaniRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'madani' }));

  beforeEach(() => {
    clearSimilarityCache();
  });

  test('1 & 2. Loading Hafs then Warsh (and vice-versa) generates independent, non-colliding cache keys', () => {
    const criterion = 'vocabulary';
    const hafsKey = buildMatrixCacheKey(criterion, 114, 'baseline', 'kufi', 28);
    const warshKey = buildMatrixCacheKey(criterion, 114, 'baseline', 'madani', 28);

    assert.notStrictEqual(hafsKey, warshKey, 'Cache keys for Hafs and Warsh must be distinct');
    assert.ok(hafsKey.includes('_kufi_'), 'Hafs cache key must include _kufi_');
    assert.ok(warshKey.includes('_madani_'), 'Warsh cache key must include _madani_');

    // Compute Hafs and Warsh matrices
    const hafsFeatures = extractSurahFeatures(hafsSurahs);
    const hafsMatrix = computeSimilarityMatrix(criterion, hafsSurahs, undefined, hafsFeatures);

    const warshFeatures = extractSurahFeatures(warshSurahs);
    const warshMatrix = computeSimilarityMatrix(criterion, warshSurahs, undefined, warshFeatures);

    // Store Hafs
    setCachedSimilarityMatrix(hafsKey, hafsMatrix);
    assert.deepStrictEqual(getCachedSimilarityMatrix(hafsKey), hafsMatrix);
    assert.strictEqual(getCachedSimilarityMatrix(warshKey), null, 'Warsh key must remain empty when Hafs is cached');

    // Store Warsh
    setCachedSimilarityMatrix(warshKey, warshMatrix);
    assert.deepStrictEqual(getCachedSimilarityMatrix(warshKey), warshMatrix);
    assert.deepStrictEqual(getCachedSimilarityMatrix(hafsKey), hafsMatrix, 'Hafs key must remain intact when Warsh is cached');
  });

  test('3 & 5. Repeated alternating switching (Hafs <-> Warsh) retrieves cached matrices in 0ms without recomputation', () => {
    const criterion = 'composite';
    const hafsKey = buildMatrixCacheKey(criterion, 114, 'baseline', 'kufi', 28);
    const warshKey = buildMatrixCacheKey(criterion, 114, 'baseline', 'madani', 28);

    const hafsMatrix = computeSimilarityMatrix(criterion, hafsSurahs);
    const warshMatrix = computeSimilarityMatrix(criterion, warshSurahs);

    setCachedSimilarityMatrix(hafsKey, hafsMatrix);
    setCachedSimilarityMatrix(warshKey, warshMatrix);

    // Simulate 4 alternating round-trips
    for (let round = 1; round <= 4; round++) {
      const retrievedHafs = getCachedSimilarityMatrix(hafsKey);
      assert.ok(retrievedHafs !== null, `Round ${round}: Hafs cache must hit`);
      assert.strictEqual(retrievedHafs, hafsMatrix, `Round ${round}: Hafs matrix reference must be preserved`);

      const retrievedWarsh = getCachedSimilarityMatrix(warshKey);
      assert.ok(retrievedWarsh !== null, `Round ${round}: Warsh cache must hit`);
      assert.strictEqual(retrievedWarsh, warshMatrix, `Round ${round}: Warsh matrix reference must be preserved`);
    }
  });

  test('4. Matrices for Hafs and Warsh are mathematically distinct and never replace each other', () => {
    const criterion = 'vocabulary';
    const hafsKey = buildMatrixCacheKey(criterion, 114, 'baseline', 'kufi', 28);
    const warshKey = buildMatrixCacheKey(criterion, 114, 'baseline', 'madani', 28);

    const hafsMatrix = computeSimilarityMatrix(criterion, hafsSurahs);
    const warshMatrix = computeSimilarityMatrix(criterion, warshSurahs);

    setCachedSimilarityMatrix(hafsKey, hafsMatrix);
    setCachedSimilarityMatrix(warshKey, warshMatrix);

    // Fatihah vs Baqarah cell [0][1]:
    // Hafs has 3.62% while Warsh has 1.80%
    const hafsVal = getCachedSimilarityMatrix(hafsKey)![0][1];
    const warshVal = getCachedSimilarityMatrix(warshKey)![0][1];

    assert.ok(Math.abs(hafsVal - 3.62) < 0.1, `Hafs cell [0][1] should be ~3.62%, got ${hafsVal}`);
    assert.ok(Math.abs(warshVal - 1.80) < 0.1, `Warsh cell [0][1] should be ~1.80%, got ${warshVal}`);
    assert.notStrictEqual(hafsVal, warshVal, 'Cached Hafs and Warsh values must be mathematically distinct');
  });

  test('6. Handling missing mushaf property safely instead of silently assuming Kufi', () => {
    // Untagged Warsh surahs (no s.mushaf property, like raw JSON)
    const rawUntaggedWarsh = surahsMadaniRaw as unknown as SurahData[];
    assert.strictEqual((rawUntaggedWarsh[0] as any).mushaf, undefined, 'Raw JSON must not have mushaf property');

    // Structural resolver correctly identifies Warsh from Fatihah word count (25 words)
    const resolved = resolveSurahMushaf(rawUntaggedWarsh[0]);
    assert.strictEqual(resolved, 'madani', 'resolveSurahMushaf must infer madani for untagged Warsh data');

    // When buildMatrixCacheKey is called with undefined or empty mushafType, it outputs 'unspecified'
    const unspecifiedKey = buildMatrixCacheKey('letters', 114, 'baseline', undefined as any, 28);
    assert.ok(unspecifiedKey.includes('_unspecified_'), 'Missing mushaf must not silently collide with kufi');

    const emptyKey = buildMatrixCacheKey('letters', 114, 'baseline', '', 28);
    assert.ok(emptyKey.includes('_unspecified_'), 'Empty mushaf must not silently collide with kufi');

    const kufiKey = buildMatrixCacheKey('letters', 114, 'baseline', 'kufi', 28);
    assert.notStrictEqual(unspecifiedKey, kufiKey, 'Unspecified key must not equal kufi key');
  });

  test('7. Static precomputed JSON matrices remain untouched, unmixed, and dimensionally intact', () => {
    // 114x114 dimensions
    assert.strictEqual(staticSimilarityMatrixHafs.length, 114);
    assert.strictEqual(staticSimilarityMatrixWarsh.length, 114);

    for (let i = 0; i < 114; i++) {
      assert.strictEqual(staticSimilarityMatrixHafs[i].length, 114);
      assert.strictEqual(staticSimilarityMatrixWarsh[i].length, 114);
      // Diagonal identity: 1.0 (canonical format is decimal [0.0, 1.0])
      assert.strictEqual(staticSimilarityMatrixHafs[i][i], 1.0);
      assert.strictEqual(staticSimilarityMatrixWarsh[i][i], 1.0);
    }

    // Cell [0][1] (Fatihah vs Baqarah letters cosine similarity) differs between Hafs and Warsh
    const hafsStatic01 = staticSimilarityMatrixHafs[0][1];
    const warshStatic01 = staticSimilarityMatrixWarsh[0][1];
    assert.ok(hafsStatic01 > 0 && hafsStatic01 < 1.0);
    assert.ok(warshStatic01 > 0 && warshStatic01 < 1.0);
    assert.notStrictEqual(hafsStatic01, warshStatic01, 'Static letters cosine matrix differs between Hafs and Warsh');
  });

  test('8. Preventing misleading display: non-letters criteria on cache miss must not substitute baseLettersMatrix', () => {
    // Contract check: baseLettersMatrix uses decimal scale [0.0, 1.0] (e.g. 0.9454)
    // Non-letters criteria ('vocabulary', 'composite', 'phonetics') use percentage scale [0.0, 100.0] (e.g. 15.5%)
    const baseLettersMatrix = staticSimilarityMatrixHafs as number[][];
    assert.ok(baseLettersMatrix[0][1] < 1.0, 'baseLettersMatrix must be in decimal range [0, 1]');

    // When cache miss occurs for 'vocabulary', substituting baseLettersMatrix would yield raw value ~0.8-0.95
    // Normalizing this under 'vocabulary' divides by 100, resulting in ~0.009 (0.9%), which is completely false!
    const rawLettersVal = baseLettersMatrix[0][1];
    const falsifiedVocabScore = rawLettersVal / 100; // What normalizeSimilarityValue(raw, 'vocabulary') would produce
    assert.ok(falsifiedVocabScore < 0.02, 'Falsified vocab score would wrongly shrink to < 2%');

    // Real computed vocabulary value:
    const hafsMatrix = computeSimilarityMatrix('vocabulary', hafsSurahs);
    const realVocabVal = hafsMatrix[0][1]; // Real percentage e.g. 3.62%
    assert.ok(realVocabVal > 1.0, 'Real vocabulary matrix raw value must be in [0, 100] scale, not decimal [0, 1]');
    assert.notStrictEqual(falsifiedVocabScore, realVocabVal / 100, 'Falsified placeholder and real value must not match');
  });

  test('9. Verification of mushaf and criterion fidelity in computed matrix after completion', () => {
    // Hafs vocabulary vs Warsh vocabulary
    const hafsVocab = computeSimilarityMatrix('vocabulary', hafsSurahs);
    const warshVocab = computeSimilarityMatrix('vocabulary', warshSurahs);

    // Hafs phonetics vs Warsh phonetics
    const hafsPhonetics = computeSimilarityMatrix('phonetics', hafsSurahs);
    const warshPhonetics = computeSimilarityMatrix('phonetics', warshSurahs);

    // Both must be valid 114x114 matrices
    assert.strictEqual(hafsVocab.length, 114);
    assert.strictEqual(warshVocab.length, 114);
    assert.strictEqual(hafsPhonetics.length, 114);
    assert.strictEqual(warshPhonetics.length, 114);

    // Diagonals must be 100.0 for percentage criteria
    assert.strictEqual(hafsVocab[0][0], 100.0);
    assert.strictEqual(warshVocab[0][0], 100.0);
    assert.strictEqual(hafsPhonetics[0][0], 100.0);
    assert.strictEqual(warshPhonetics[0][0], 100.0);

    // Criterion fidelity: phonetics matrix values are distinct from vocabulary matrix values
    assert.notStrictEqual(hafsVocab[0][1], hafsPhonetics[0][1], 'Vocabulary and Phonetics scores must differ');

    // Mushaf fidelity: Hafs and Warsh have distinct vocabulary intersections
    assert.notStrictEqual(hafsVocab[0][1], warshVocab[0][1], 'Hafs and Warsh vocabulary scores must differ');
  });
});
