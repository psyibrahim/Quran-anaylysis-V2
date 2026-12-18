import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../src/data/surahs.json';
import { SurahData } from '../src/types';
import { 
  normalizeOpeningWord, 
  tokenizeVerseOpenings, 
  calculateVerseOpeningsSimilarity
} from '../src/utils/verseOpeningsEngine';
import { SIMILARITY_CRITERIA, calculateCompositeSimilarity } from '../src/utils/similarityMetrics';
import { extractSurahFeatures } from '../src/utils/similarityMatrixEngine';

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

test('Verse Openings Engine: Remains Independent from Similarity Matrix and Preserves Core Invariants', () => {
  // Architectural separation: SIMILARITY_CRITERIA contains only the 6 primary independent criteria
  const criteriaIds = SIMILARITY_CRITERIA.map(c => c.id);
  assert.equal(SIMILARITY_CRITERIA.length, 6);
  assert.deepEqual(
    criteriaIds,
    ['letters', 'phonetics', 'verse_endings', 'diacritics', 'cadence', 'vocabulary']
  );
  assert.equal(criteriaIds.includes('verse_openings' as any), false);

  // Matrix precomputed features remain decoupled from verse openings
  const features = extractSurahFeatures(surahs);
  assert.equal('openingsFeatures' in features, false);

  // Independent engine invariants: diagonal identity = 100%, valid range [0, 100]
  for (let i = 0; i < 114; i++) {
    const selfRes = calculateVerseOpeningsSimilarity(surahs[i], surahs[i]);
    assert.equal(selfRes.isValid, true);
    assert.equal(selfRes.similarity, 100.0);
    assert.equal(selfRes.rawScore, 1.0);
  }

  // Independent engine invariants: symmetry and bounds across sample pairs
  for (let i = 0; i < 20; i++) {
    for (let j = i + 1; j < 20; j++) {
      const ab = calculateVerseOpeningsSimilarity(surahs[i], surahs[j]);
      const ba = calculateVerseOpeningsSimilarity(surahs[j], surahs[i]);
      assert.equal(ab.isValid, true);
      assert.equal(ba.isValid, true);
      assert.equal(ab.similarity, ba.similarity);
      assert.ok(ab.similarity >= 0 && ab.similarity <= 100);
      assert.ok(ab.sampleAdequacy >= 0 && ab.sampleAdequacy <= 100);
    }
  }

  // Independent engine rejects out-of-range surah indices cleanly
  const invalidRes = calculateVerseOpeningsSimilarity(
    { ...surahs[0], number: 999 },
    surahs[0]
  );
  assert.equal(invalidRes.isValid, false);
  assert.equal(invalidRes.similarity, 0);

  // Composite self-similarity remains valid and anchored to the existing 6D model
  assert.equal(calculateCompositeSimilarity(surahs[0], surahs[0], surahs), 100.0);
});
