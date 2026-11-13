import test from 'node:test';
import assert from 'node:assert/strict';
import corpusRaw from '../src/data/quranCorpus.json' with { type: 'json' };
import surahsRaw from '../src/data/surahs.json' with { type: 'json' };
import { QuranSurahCorpus, SurahData } from '../src/types';
import { 
  analyzeSurahVerseEndings, 
  classifyExactEnding 
} from '../src/utils/verseEndings';
import { 
  calculateVerseEndingsSimilarity,
  calculateLettersSimilarity,
  calculatePhoneticSimilarity,
  calculateDiacriticsSimilarity,
  calculateCadenceSimilarity,
  calculateVocabularySimilarity,
  calculateCompositeSimilarity,
  SIMILARITY_CRITERIA
} from '../src/utils/similarityMetrics';
import { 
  extractSurahFeatures, 
  computeSimilarityMatrix 
} from '../src/utils/similarityMatrixEngine';

const corpus = corpusRaw as QuranSurahCorpus[];
const surahs = surahsRaw as SurahData[];

test('Verse Endings & Similarity Matrix Strict Alignment Suite', async (t) => {
  await t.test('1. Every Surah in surahs.json matches VerseEndingsLab independent endings exactly', () => {
    for (let i = 0; i < 114; i++) {
      const sCorpus = corpus[i];
      const sData = surahs[i];
      const labAnalysis = analyzeSurahVerseEndings(sCorpus);

      const dataEndings = sData.ayahs?.verseEndings || [];
      
      // Sum of counts must match total ayahs
      const sumLab = labAnalysis.exactEndings.reduce((acc, e) => acc + e.count, 0);
      const sumData = dataEndings.reduce((acc, e) => acc + e.count, 0);
      assert.equal(sumLab, sCorpus.ayahs.length, `Lab sum in Surah ${i + 1} must equal total ayahs`);
      assert.equal(sumData, sData.totalAyahs, `Data sum in Surah ${i + 1} must equal total ayahs`);
      assert.equal(sumLab, sumData, `Lab and Data counts must match in Surah ${i + 1}`);

      // Check each independent ending
      for (const labItem of labAnalysis.exactEndings) {
        const found = dataEndings.find(e => e.pattern === labItem.ending);
        assert.ok(found, `Surah ${i + 1} (${sData.name}) missing ending '${labItem.ending}' in similarity matrix data`);
        assert.equal(found.count, labItem.count, `Count mismatch in Surah ${i + 1} for ending '${labItem.ending}'`);
      }

      // Ensure zero merged patterns (no pattern contains ' / ')
      for (const e of dataEndings) {
        assert.ok(!e.pattern.includes(' / '), `Pattern '${e.pattern}' in Surah ${i + 1} must not contain legacy merged ' / '`);
      }
    }
  });

  await t.test('2. Independent Verse Endings in Surat Al-Fatihah (1) vs Surat Al-Baqarah (2)', () => {
    const fatihah = surahs[0];
    const baqarah = surahs[1];

    // Fatihah has only ـين (4) and ـيم (3), ZERO ـون
    const fatihahEndings = fatihah.ayahs.verseEndings;
    assert.equal(fatihahEndings.length, 2);
    assert.equal(fatihahEndings.find(e => e.pattern === 'ـين')?.count, 4);
    assert.equal(fatihahEndings.find(e => e.pattern === 'ـيم')?.count, 3);
    assert.equal(fatihahEndings.find(e => e.pattern === 'ـون'), undefined);

    // Baqarah has ـون (129), ـين (64), ـيم (52)
    const baqarahEndings = baqarah.ayahs.verseEndings;
    assert.equal(baqarahEndings.find(e => e.pattern === 'ـون')?.count, 129);
    assert.equal(baqarahEndings.find(e => e.pattern === 'ـين')?.count, 64);
    assert.equal(baqarahEndings.find(e => e.pattern === 'ـيم')?.count, 52);

    const res = calculateVerseEndingsSimilarity(fatihah, baqarah);
    // Similarity is based strictly on independent endings (ـين and ـيم), not on merged ـون/ـين
    assert.ok(res.similarity >= 53.0 && res.similarity <= 54.0, `Expected ~53.4%, got ${res.similarity}%`);
    assert.ok(res.topSharedEnding === 'ـين' || res.topSharedEnding === 'ـيم');
  });

  await t.test('3. Statistical Disjunction: Al-Kawthar (108) vs Al-Ikhlas (112) and Al-Masad (111) vs Al-Fil (105)', () => {
    const kawthar = surahs[107]; // 108: All 3 end in Ra (ـر)
    const ikhlas = surahs[111];  // 112: All 4 end in Dal (ـد)
    const masad = surahs[110];   // 111: All 5 end in Baa (ـب)
    const fil = surahs[104];     // 105: All 5 end in Lam (ـل)

    assert.equal(kawthar.ayahs.verseEndings[0].pattern, 'ـر');
    assert.equal(kawthar.ayahs.verseEndings[0].count, 3);
    assert.equal(ikhlas.ayahs.verseEndings[0].pattern, 'ـد');
    assert.equal(ikhlas.ayahs.verseEndings[0].count, 4);

    const resKawtharIkhlas = calculateVerseEndingsSimilarity(kawthar, ikhlas);
    assert.equal(resKawtharIkhlas.similarity, 0.0, 'Disjoint verse endings (ـر vs ـد) must have exactly 0.0% similarity');
    assert.equal(resKawtharIkhlas.topSharedEnding, undefined);

    const resMasadFil = calculateVerseEndingsSimilarity(masad, fil);
    assert.equal(resMasadFil.similarity, 0.0, 'Disjoint verse endings (ـب vs ـل) must have exactly 0.0% similarity');
    assert.equal(resMasadFil.topSharedEnding, undefined);
  });

  await t.test('4. Statistical Precision: Al-Falaq (113) shares exact Dal (ـد) with Al-Ikhlas (112)', () => {
    const falaq = surahs[112];  // 113: 2 ـق (40%), 2 ـد (40%), 1 ـب (20%)
    const ikhlas = surahs[111]; // 112: 4 ـد (100%)

    assert.equal(falaq.ayahs.verseEndings.find(e => e.pattern === 'ـق')?.count, 2);
    assert.equal(falaq.ayahs.verseEndings.find(e => e.pattern === 'ـد')?.count, 2);
    assert.equal(falaq.ayahs.verseEndings.find(e => e.pattern === 'ـب')?.count, 1);

    const res = calculateVerseEndingsSimilarity(falaq, ikhlas);
    // Falaq has 40% ـد and Ikhlas has 100% ـد:
    // dot = 40 * 100 = 4000
    // norm1 = sqrt(40^2 + 40^2 + 20^2) = sqrt(3600) = 60
    // norm2 = sqrt(100^2) = 100
    // sim = 4000 / (60 * 100) = 40 / 60 = 66.7%
    assert.equal(res.similarity, 66.7, 'Falaq and Ikhlas share Dal (ـد) with exact 66.7% cosine similarity');
    assert.equal(res.topSharedEnding, 'ـد');
  });

  await t.test('5. Full 114x114 Matrix Engine equivalence to metric function', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('verse_endings', surahs, undefined, features);

    assert.equal(mat.length, 114);
    assert.equal(mat[0].length, 114);

    // Diagonal identity & symmetry
    for (let i = 0; i < 114; i++) {
      assert.equal(mat[i][i], 100);
      for (let j = i + 1; j < 114; j++) {
        assert.equal(mat[i][j], mat[j][i], `Matrix symmetry violated at [${i}][${j}]`);
        assert.ok(!isNaN(mat[i][j]));
      }
    }

    // Spot-check 25 pairs against pairwise calculation
    for (let i = 0; i < 25; i++) {
      for (let j = i + 1; j < 25; j++) {
        const direct = calculateVerseEndingsSimilarity(surahs[i], surahs[j]).similarity;
        assert.equal(mat[i][j], direct, `Engine vs Metric mismatch at [${i}][${j}]`);
      }
    }
  });

  await t.test('6. Other criteria and weights remain completely untouched', () => {
    // Check SIMILARITY_CRITERIA IDs and count
    assert.equal(SIMILARITY_CRITERIA.length, 6);
    const ids = SIMILARITY_CRITERIA.map(c => c.id);
    assert.deepEqual(ids, ['letters', 'phonetics', 'verse_endings', 'diacritics', 'cadence', 'vocabulary']);

    // Check composite weights unchanged: 0.25*L + 0.15*P + 0.20*E + 0.15*D + 0.15*C + 0.10*V
    const s1 = surahs[0];
    const s2 = surahs[1];

    const l = calculateLettersSimilarity(s1, s2);
    const p = calculatePhoneticSimilarity(s1, s2).similarity;
    const e = calculateVerseEndingsSimilarity(s1, s2).similarity;
    const d = calculateDiacriticsSimilarity(s1, s2);
    const c = calculateCadenceSimilarity(s1, s2, surahs);
    const v = calculateVocabularySimilarity(s1, s2);

    const manualComp = Number(((0.25 * l) + (0.15 * p) + (0.20 * e) + (0.15 * d) + (0.15 * c) + (0.10 * v.similarity)).toFixed(1));
    const codeComp = calculateCompositeSimilarity(s1, s2, surahs);

    assert.equal(codeComp, manualComp, 'Composite formula and weights must remain strictly identical');
  });
});
