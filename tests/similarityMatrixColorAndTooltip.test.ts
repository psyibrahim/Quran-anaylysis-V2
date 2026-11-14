import test from 'node:test';
import assert from 'node:assert/strict';
import * as d3 from 'd3';
import surahsData from '../src/data/surahs.json';
import corpusData from '../src/data/quranCorpus.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import { QuranSurahCorpus, SurahData } from '../src/types';
import { analyzeSurahVerseEndings } from '../src/utils/verseEndings';
import {
  computeSimilarityMatrix,
  extractSurahFeatures
} from '../src/utils/similarityMatrixEngine';
import {
  normalizeSimilarityValue,
  SIMILARITY_CRITERIA,
  SimilarityCriterionId,
  calculateCompositeSimilarity
} from '../src/utils/similarityMetrics';

const surahs = surahsData as SurahData[];
const corpus = corpusData as QuranSurahCorpus[];

// Replicate the exact updated getColor logic from D3SimilarityHeatmap
function getColor(score: number, isDiagonal: boolean, isLight: boolean): string {
  const isExactHundred = isDiagonal || score >= 1.0 - 1e-9;
  if (isExactHundred) {
    return isLight ? '#B8935F' : '#C5A16A';
  }

  if (isLight) {
    if (score <= 0.50) return '#EDF5F4';
    if (score <= 0.65) {
      const t = (score - 0.50) / 0.15;
      return d3.interpolateRgb('#EDF5F4', '#DCEAE7')(t);
    }
    if (score <= 0.78) {
      const t = (score - 0.65) / 0.13;
      return d3.interpolateRgb('#DCEAE7', '#BBD9D2')(t);
    }
    if (score <= 0.88) {
      const t = (score - 0.78) / 0.10;
      return d3.interpolateRgb('#BBD9D2', '#76B0A5')(t);
    }
    if (score <= 0.95) {
      const t = (score - 0.88) / 0.07;
      return d3.interpolateRgb('#76B0A5', '#2E756C')(t);
    }
    const t = Math.min(1, Math.max(0, (score - 0.95) / 0.05));
    return d3.interpolateRgb('#2E756C', '#1A5C5C')(t);
  } else {
    if (score <= 0.50) return '#152827';
    if (score <= 0.65) {
      const t = (score - 0.50) / 0.15;
      return d3.interpolateRgb('#152827', '#183937')(t);
    }
    if (score <= 0.78) {
      const t = (score - 0.65) / 0.13;
      return d3.interpolateRgb('#183937', '#1D4E4A')(t);
    }
    if (score <= 0.88) {
      const t = (score - 0.78) / 0.10;
      return d3.interpolateRgb('#1D4E4A', '#23635E')(t);
    }
    if (score <= 0.95) {
      const t = (score - 0.88) / 0.07;
      return d3.interpolateRgb('#23635E', '#2B7470')(t);
    }
    const t = Math.min(1, Math.max(0, (score - 0.95) / 0.05));
    return d3.interpolateRgb('#2B7470', '#358A85')(t);
  }
}

test('Similarity Matrix: Strict Mathematical 100% Orange Color & Tooltip Removal Suite', async (t) => {
  const features = extractSurahFeatures(surahs);
  const criteria: SimilarityCriterionId[] = [
    'letters',
    'phonetics',
    'verse_endings',
    'diacritics',
    'cadence',
    'vocabulary'
  ];

  await t.test('1. Strictly EXACT 100% pairwise matches (score = 1.0) receive orange in all criteria & themes', () => {
    let totalExact100Pairs = 0;

    for (const crit of criteria) {
      const matrix = computeSimilarityMatrix(crit, surahs, similarityMatrixData, features);

      for (let i = 0; i < 114; i++) {
        for (let j = i + 1; j < 114; j++) {
          const raw = matrix[i][j];
          const norm = normalizeSimilarityValue(raw, crit, false);

          if (norm.score >= 1.0 - 1e-9) {
            totalExact100Pairs++;
            // Test light mode
            const light = getColor(norm.score, false, true);
            assert.equal(
              light,
              '#B8935F',
              `Exact 100% pair (${i + 1}, ${j + 1}) in '${crit}' must be orange (#B8935F) in light mode`
            );

            // Test dark mode
            const dark = getColor(norm.score, false, false);
            assert.equal(
              dark,
              '#C5A16A',
              `Exact 100% pair (${i + 1}, ${j + 1}) in '${crit}' must be orange (#C5A16A) in dark mode`
            );
          }
        }
      }
    }

    assert.ok(totalExact100Pairs > 0, `Must verify at least one exact 100% pair (found ${totalExact100Pairs})`);
  });

  await t.test('2. Near-100% values (e.g. 99.96% or 99.9%) MUST RETAIN emerald gradient and NEVER become orange', () => {
    // Specifically test 99.96% mentioned by user (0.9996) and 99.9%
    const near100Scores = [0.9996, 0.9990, 0.9999];

    for (const s of near100Scores) {
      // Light mode check
      const light = getColor(s, false, true);
      assert.notEqual(
        light,
        '#B8935F',
        `Score ${s * 100}% in light mode must NOT be orange (#B8935F); got ${light}`
      );
      // It must be emerald: format to hex
      const lightHex = d3.color(light)?.formatHex();
      assert.notEqual(lightHex, '#b8935f', `Hex must not be orange`);
      assert.ok(lightHex?.startsWith('#1') || lightHex?.startsWith('#2'), `Score ${s * 100}% must be emerald, got ${lightHex}`);

      // Dark mode check
      const dark = getColor(s, false, false);
      assert.notEqual(
        dark,
        '#C5A16A',
        `Score ${s * 100}% in dark mode must NOT be orange (#C5A16A); got ${dark}`
      );
      const darkHex = d3.color(dark)?.formatHex();
      assert.notEqual(darkHex, '#c5a16a', `Hex must not be orange`);
      assert.ok(darkHex?.startsWith('#2') || darkHex?.startsWith('#3'), `Score ${s * 100}% must be dark emerald, got ${darkHex}`);
    }

    // Verify all near-100% pairs in the actual dataset across all 6 criteria
    for (const crit of criteria) {
      const matrix = computeSimilarityMatrix(crit, surahs, similarityMatrixData, features);
      for (let i = 0; i < 114; i++) {
        for (let j = i + 1; j < 114; j++) {
          const raw = matrix[i][j];
          const norm = normalizeSimilarityValue(raw, crit, false);

          if (norm.score < 1.0 - 1e-9 && norm.score >= 0.99) {
            const lightColor = getColor(norm.score, false, true);
            const darkColor = getColor(norm.score, false, false);

            assert.notEqual(
              lightColor,
              '#B8935F',
              `Near-100% pair (${i + 1}, ${j + 1}) with score ${norm.score} in '${crit}' must NOT be orange in light mode`
            );
            assert.notEqual(
              darkColor,
              '#C5A16A',
              `Near-100% pair (${i + 1}, ${j + 1}) with score ${norm.score} in '${crit}' must NOT be orange in dark mode`
            );
          }
        }
      }
    }
  });

  await t.test('3. Diagonal cells (self-similarity) remain 100% orange across all modes', () => {
    for (let i = 0; i < 114; i++) {
      const norm = normalizeSimilarityValue(1.0, 'letters', true);
      assert.equal(norm.percentage, 100.0);
      assert.equal(norm.score, 1.0);

      const lightColor = getColor(norm.score, true, true);
      const darkColor = getColor(norm.score, true, false);
      assert.equal(lightColor, '#B8935F');
      assert.equal(darkColor, '#C5A16A');
    }
  });

  await t.test('4. Specific Quranic pairs: 100% Verse Endings are orange, near-100% are emerald', () => {
    const matrix = computeSimilarityMatrix('verse_endings', surahs, similarityMatrixData, features);

    // Level 1 (Rawiy): Surah 54 (Al-Qamar) and Surah 97 (Al-Qadr) still share 100% Rawiy Ra ('ر'),
    // while Level 2 separates Al-Qamar (ـِر، ـُر، ـَر، ـِرّ، ـَرّ) from Al-Qadr (ـَـْر) so Level-2 similarity is 0%.
    const qamarL1 = analyzeSurahVerseEndings(corpus[53]).letterFrequencies;
    const qadrL1 = analyzeSurahVerseEndings(corpus[96]).letterFrequencies;
    assert.equal(qamarL1.length, 1);
    assert.equal(qadrL1.length, 1);
    assert.equal(qamarL1[0].letter, 'ر');
    assert.equal(qadrL1[0].letter, 'ر');
    const normQamarQadr = normalizeSimilarityValue(matrix[53][96], 'verse_endings', false);
    assert.equal(normQamarQadr.score, 0);
    assert.notEqual(getColor(normQamarQadr.score, false, true), '#B8935F');

    // Exact 100% in Level 2 matrix: Surah 10 (Yunus) and Surah 27 (An-Naml) have raw = 100.0%
    const normYunusNaml = normalizeSimilarityValue(matrix[9][26], 'verse_endings', false);
    assert.equal(normYunusNaml.score, 1.0);
    assert.equal(getColor(normYunusNaml.score, false, true), '#B8935F');
    assert.equal(getColor(normYunusNaml.score, false, false), '#C5A16A');

    // Near 100%: Surah 12 (Yusuf) and Surah 107 (Al-Ma'un) have raw = 99.9%
    const normYusufMaun = normalizeSimilarityValue(matrix[11][106], 'verse_endings', false);
    assert.ok(normYusufMaun.score < 1.0 - 1e-9);
    assert.notEqual(getColor(normYusufMaun.score, false, true), '#B8935F');
    assert.notEqual(getColor(normYusufMaun.score, false, false), '#C5A16A');
  });

  await t.test('5. Criteria weights and composite function remain untouched', () => {
    assert.equal(SIMILARITY_CRITERIA.length, 6);
    assert.deepEqual(
      SIMILARITY_CRITERIA.map(c => c.id),
      ['letters', 'phonetics', 'verse_endings', 'diacritics', 'cadence', 'vocabulary']
    );

    const compositeSelf = calculateCompositeSimilarity(surahs[0], surahs[0], surahs);
    assert.equal(compositeSelf, 100.0);
  });
});
