import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../src/data/surahs.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import { SurahData } from '../src/types';
import {
  extractSurahFeatures,
  computeSimilarityMatrix
} from '../src/utils/similarityMatrixEngine';
import {
  calculatePhoneticSimilarity,
  calculateVerseEndingsSimilarity,
  calculateDiacriticsSimilarity,
  calculateCadenceSimilarity,
  calculateVocabularySimilarity,
  calculateCompositeSimilarity,
  SimilarityCriterionId
} from '../src/utils/similarityMetrics';
import {
  buildMatrixCacheKey,
  getCachedSimilarityMatrix,
  setCachedSimilarityMatrix,
  clearSimilarityCache
} from '../src/utils/similarityMatrixCache';

const surahs = surahsData as SurahData[];
const n = surahs.length;

test('Similarity Matrix Overhaul - Comprehensive Verification Suite', async (t) => {
  await t.test('1. Feature Extraction & Dataset Dimensions', () => {
    assert.equal(n, 114, 'Surah dataset must contain exactly 114 surahs');
    const features = extractSurahFeatures(surahs);
    assert.equal(features.phoneticVectors.length, 114);
    assert.equal(features.verseEndingMaps.length, 114);
    assert.equal(features.diacriticVectors.length, 114);
    assert.equal(features.cadenceVectors.length, 114);
    assert.equal(features.vocabProbMaps.length, 114);
  });

  await t.test('2. Mathematical Identity & Symmetry on Phonetics', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('phonetics', surahs, similarityMatrixData, features);

    assert.equal(mat.length, 114);
    assert.equal(mat[0].length, 114);

    // Diagonal identity & symmetry
    for (let i = 0; i < n; i++) {
      assert.equal(mat[i][i], 100, `Diagonal at [${i}][${i}] must be 100`);
      for (let j = i + 1; j < n; j++) {
        assert.equal(mat[i][j], mat[j][i], `Matrix must be symmetric at [${i}][${j}]`);
        assert.ok(!isNaN(mat[i][j]), `Value at [${i}][${j}] must not be NaN`);
        assert.ok(isFinite(mat[i][j]), `Value at [${i}][${j}] must be finite`);
      }
    }

    // Compare with legacy calculatePhoneticSimilarity
    for (let i = 0; i < 20; i++) {
      for (let j = i + 1; j < 20; j++) {
        const legacyVal = calculatePhoneticSimilarity(surahs[i], surahs[j]).similarity;
        assert.equal(mat[i][j], legacyVal, `Phonetic similarity must match legacy at [${i}][${j}]`);
      }
    }
  });

  await t.test('3. Mathematical Identity & Symmetry on Verse Endings', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('verse_endings', surahs, similarityMatrixData, features);

    for (let i = 0; i < n; i++) {
      assert.equal(mat[i][i], 100);
      for (let j = i + 1; j < n; j++) {
        assert.equal(mat[i][j], mat[j][i]);
        assert.ok(!isNaN(mat[i][j]));
        assert.ok(isFinite(mat[i][j]));
      }
    }

    for (let i = 0; i < 20; i++) {
      for (let j = i + 1; j < 20; j++) {
        const legacyVal = calculateVerseEndingsSimilarity(surahs[i], surahs[j]).similarity;
        assert.equal(mat[i][j], legacyVal, `Verse endings similarity must match legacy at [${i}][${j}]`);
      }
    }
  });

  await t.test('4. Mathematical Identity & Symmetry on Diacritics', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('diacritics', surahs, similarityMatrixData, features);

    for (let i = 0; i < n; i++) {
      assert.equal(mat[i][i], 100);
      for (let j = i + 1; j < n; j++) {
        assert.equal(mat[i][j], mat[j][i]);
        assert.ok(!isNaN(mat[i][j]));
        assert.ok(isFinite(mat[i][j]));
      }
    }

    for (let i = 0; i < 20; i++) {
      for (let j = i + 1; j < 20; j++) {
        const legacyVal = calculateDiacriticsSimilarity(surahs[i], surahs[j]);
        assert.equal(mat[i][j], legacyVal, `Diacritics similarity must match legacy at [${i}][${j}]`);
      }
    }
  });

  await t.test('5. Mathematical Identity & Symmetry on Cadence', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('cadence', surahs, similarityMatrixData, features);

    for (let i = 0; i < n; i++) {
      assert.equal(mat[i][i], 100);
      for (let j = i + 1; j < n; j++) {
        assert.equal(mat[i][j], mat[j][i]);
        assert.ok(!isNaN(mat[i][j]));
        assert.ok(isFinite(mat[i][j]));
      }
    }

    for (let i = 0; i < 20; i++) {
      for (let j = i + 1; j < 20; j++) {
        const legacyVal = calculateCadenceSimilarity(surahs[i], surahs[j], surahs);
        assert.equal(mat[i][j], legacyVal, `Cadence similarity must match legacy at [${i}][${j}]`);
      }
    }
  });

  await t.test('6. Mathematical Identity & Symmetry on Vocabulary', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('vocabulary', surahs, similarityMatrixData, features);

    for (let i = 0; i < n; i++) {
      assert.equal(mat[i][i], 100);
      for (let j = i + 1; j < n; j++) {
        assert.equal(mat[i][j], mat[j][i]);
        assert.ok(!isNaN(mat[i][j]));
        assert.ok(isFinite(mat[i][j]));
      }
    }

    // Compare with legacy calculateVocabularySimilarity
    for (let i = 0; i < 15; i++) {
      for (let j = i + 1; j < 15; j++) {
        const legacyRes = calculateVocabularySimilarity(surahs[i], surahs[j]);
        const legacyVal = legacyRes.isValid ? legacyRes.similarity : -1;
        assert.ok(Math.abs(mat[i][j] - legacyVal) < 1e-9, `Vocabulary similarity must match legacy at [${i}][${j}]: got ${mat[i][j]}, expected ${legacyVal}`);
      }
    }
  });

  await t.test('7. Multi-tier LRU Cache Operation', () => {
    clearSimilarityCache();
    const key = buildMatrixCacheKey('phonetics', 114, 'test-hash', 'kufi', 28);
    assert.equal(getCachedSimilarityMatrix(key), null, 'Cache initially empty');

    const sampleMat = [[100, 85], [85, 100]];
    setCachedSimilarityMatrix(key, sampleMat);
    const retrieved = getCachedSimilarityMatrix(key);
    assert.deepEqual(retrieved, sampleMat, 'Cache returns exact stored matrix');

    clearSimilarityCache();
    assert.equal(getCachedSimilarityMatrix(key), null, 'Cache cleared cleanly');
  });
});
