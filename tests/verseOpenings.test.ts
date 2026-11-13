import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../src/data/surahs.json';
import { SurahData } from '../src/types';
import { 
  normalizeOpeningWord, 
  tokenizeVerseOpenings, 
  calculateVerseOpeningsSimilarity
} from '../src/utils/verseOpeningsEngine';
import { SIMILARITY_CRITERIA } from '../src/utils/similarityMetrics';
import { computeSimilarityMatrix, extractSurahFeatures } from '../src/utils/similarityMatrixEngine';

const surahs = surahsData as unknown as SurahData[];

test('Verse Openings Engine: Normalization and Clitic Separation', () => {
  // Normalization should strip editorial signs and diacritics
  assert.equal(normalizeOpeningWord('قُلْ'), 'قل');
  assert.equal(normalizeOpeningWord('الْحَمْدُ'), 'الحمد');
  
  // Separation of vocative clitics in verse text
  const tokens = tokenizeVerseOpenings('۞ يَٰٓأَيُّهَا ٱلنَّاسُ ٱتَّقُوا۟ رَبَّكُمُ');
  assert.ok(tokens.length >= 2);
  assert.equal(tokens[0], 'يا');
  assert.equal(tokens[1], 'ايها');
});

test('Verse Openings Engine: M3 Formula and Policy B Adequacy on Benchmark Pairs', () => {
  const surahFalaq = surahs.find(s => s.id === 113 || s.number === 113)!;
  const surahNas = surahs.find(s => s.id === 114 || s.number === 114)!;
  assert.ok(surahFalaq && surahNas, 'Falaq and Nas must exist in dataset');

  const resFalaqNas = calculateVerseOpeningsSimilarity(surahFalaq, surahNas);
  // Falaq and Nas share «قل» and «من شر» (ku=2, kb=2)
  assert.ok(resFalaqNas.similarity > 20 && resFalaqNas.similarity < 30);
  assert.equal(resFalaqNas.sharedBigrams.length, 2); // «قل اعوذ», «من شر»
  assert.equal(resFalaqNas.sharedUnigrams.length, 2); // «قل», «من»
  assert.ok(resFalaqNas.sampleAdequacy >= 30 && resFalaqNas.sampleAdequacy <= 40);

  // Al-Kawthar (108) and An-Nasr (110) share zero openings
  const surahKawthar = surahs.find(s => s.id === 108 || s.number === 108)!;
  const surahNasr = surahs.find(s => s.id === 110 || s.number === 110)!;
  const resKawtharNasr = calculateVerseOpeningsSimilarity(surahKawthar, surahNasr);
  assert.equal(resKawtharNasr.similarity, 0);
  assert.equal(resKawtharNasr.sharedUnigrams.length, 0);
  assert.equal(resKawtharNasr.sharedBigrams.length, 0);

  // Al-Mumtahanah (60) and At-Tahrim (66) - Top pair
  const surahMumtahanah = surahs.find(s => s.id === 60 || s.number === 60)!;
  const surahTahrim = surahs.find(s => s.id === 66 || s.number === 66)!;
  const resTop = calculateVerseOpeningsSimilarity(surahMumtahanah, surahTahrim);
  assert.ok(resTop.similarity > 35 && resTop.similarity < 38);
});

test('Verse Openings in Similarity Matrix: 7th Criterion registered and matrix computed', () => {
  const openingsCriterion = SIMILARITY_CRITERIA.find(c => c.id === 'verse_openings');
  assert.ok(openingsCriterion, 'verse_openings criterion must exist in SIMILARITY_CRITERIA');
  assert.equal(openingsCriterion.shortLabel, 'مطالع الآيات');

  const features = extractSurahFeatures(surahs);
  assert.ok(features.openingsFeatures, 'openingsFeatures must be precomputed');

  const matrix = computeSimilarityMatrix('verse_openings', surahs, undefined, features);
  assert.equal(matrix.length, 114);
  assert.equal(matrix[0].length, 114);
  
  // Diagonal must be 100%
  for (let i = 0; i < 114; i++) {
    assert.equal(matrix[i][i], 100);
  }
  
  // Symmetry
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 20; j++) {
      assert.equal(matrix[i][j], matrix[j][i]);
    }
  }

  // Check benchmark value in the calculated matrix (Falaq 112 index, Nas 113 index)
  assert.ok(matrix[112][113] > 20 && matrix[112][113] < 30);
  assert.equal(matrix[112][113], matrix[113][112]);
});
