import test from 'node:test';
import assert from 'node:assert/strict';
import corpusRaw from '../src/data/quranCorpus.json' with { type: 'json' };
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json' with { type: 'json' };
import surahsRaw from '../src/data/surahs.json' with { type: 'json' };
import surahsFatihahRaw from '../src/data/surahs_fatihah.json' with { type: 'json' };
import surahsPureRaw from '../src/data/surahs_pure.json' with { type: 'json' };
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json' with { type: 'json' };
import { QuranSurahCorpus, SurahData } from '../src/types';
import {
  analyzeSurahVerseEndings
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
const warshCorpus = warshCorpusRaw as QuranSurahCorpus[];
const surahs = surahsRaw as SurahData[];
const surahsFatihah = surahsFatihahRaw as SurahData[];
const surahsPure = surahsPureRaw as SurahData[];
const surahsMadani = surahsMadaniRaw as SurahData[];

test('Verse Endings & Similarity Matrix Strict Alignment Suite', async (t) => {
  await t.test('1. Every Surah across surahs*.json matches independent VerseEndings analysis with zero merged patterns', () => {
    const datasets: [string, SurahData[], QuranSurahCorpus[], boolean][] = [
      ['surahs.json', surahs, corpus, false],
      ['surahs_fatihah.json', surahsFatihah, corpus, false],
      ['surahs_pure.json', surahsPure, corpus, true],
      ['surahs_madani.json', surahsMadani, warshCorpus, false]
    ];

    for (const [label, dataList, corpList, pureFatihah] of datasets) {
      for (let i = 0; i < 114; i++) {
        const sData = dataList[i];
        const rawCorp = corpList[i];
        const sCorpus: QuranSurahCorpus = (pureFatihah && rawCorp.number === 1)
          ? { ...rawCorp, ayahs: rawCorp.ayahs.slice(1) }
          : rawCorp;

        const labAnalysis = analyzeSurahVerseEndings(sCorpus);
        const dataEndings = sData.ayahs?.verseEndings || [];

        const sumLab = labAnalysis.exactEndings.reduce((acc, e) => acc + e.count, 0);
        const sumData = dataEndings.reduce((acc, e) => acc + e.count, 0);
        assert.equal(sumLab, sCorpus.ayahs.length, `${label} Lab sum in Surah ${i + 1}`);
        assert.equal(sumData, sData.totalAyahs, `${label} Data sum in Surah ${i + 1}`);
        assert.equal(sumLab, sumData, `${label} Lab and Data counts match in Surah ${i + 1}`);

        for (const labItem of labAnalysis.exactEndings) {
          const found = dataEndings.find(e => e.pattern === labItem.ending);
          assert.ok(found, `${label} Surah ${i + 1} missing ending '${labItem.ending}'`);
          assert.equal(found.count, labItem.count, `${label} Surah ${i + 1} count mismatch for '${labItem.ending}'`);
        }

        for (const e of dataEndings) {
          assert.ok(!e.pattern.includes(' / '), `${label} Pattern '${e.pattern}' in Surah ${i + 1} must not contain merged ' / '`);
        }
      }
    }
  });

  await t.test('2. Independent Verse Endings in Surat Al-Fatihah (1) vs Surat Al-Baqarah (2)', () => {
    const fatihah = surahs[0];
    const baqarah = surahs[1];

    const fatihahEndings = fatihah.ayahs.verseEndings;
    assert.equal(fatihahEndings.length, 2);
    assert.equal(fatihahEndings.find(e => e.pattern === 'ـِين')?.count, 4);
    assert.equal(fatihahEndings.find(e => e.pattern === 'ـِيم')?.count, 3);
    assert.equal(fatihahEndings.find(e => e.pattern === 'ـُون'), undefined);

    const baqarahEndings = baqarah.ayahs.verseEndings;
    assert.equal(baqarahEndings.find(e => e.pattern === 'ـُون')?.count, 129);
    assert.equal(baqarahEndings.find(e => e.pattern === 'ـِين')?.count, 64);
    assert.equal(baqarahEndings.find(e => e.pattern === 'ـِيم')?.count, 53);

    const res = calculateVerseEndingsSimilarity(fatihah, baqarah);
    assert.ok(res.similarity >= 52.0 && res.similarity <= 56.0, `Expected ~53-54%, got ${res.similarity}%`);
    assert.ok(res.topSharedEnding === 'ـِين' || res.topSharedEnding === 'ـِيم');
  });

  await t.test('3. Statistical Disjunction: Al-Kawthar (108) vs Al-Ikhlas (112) and Al-Masad (111) vs Al-Fil (105)', () => {
    const kawthar = surahs[107];
    const ikhlas = surahs[111];
    const masad = surahs[110];
    const fil = surahs[104];

    assert.equal(kawthar.ayahs.verseEndings[0].pattern, 'ـَر');
    assert.equal(kawthar.ayahs.verseEndings[0].count, 3);
    assert.equal(ikhlas.ayahs.verseEndings[0].pattern, 'ـَد');
    assert.equal(ikhlas.ayahs.verseEndings[0].count, 4);

    const resKawtharIkhlas = calculateVerseEndingsSimilarity(kawthar, ikhlas);
    assert.equal(resKawtharIkhlas.similarity, 0.0);
    assert.equal(resKawtharIkhlas.topSharedEnding, undefined);

    const resMasadFil = calculateVerseEndingsSimilarity(masad, fil);
    assert.equal(resMasadFil.similarity, 0.0);
    assert.equal(resMasadFil.topSharedEnding, undefined);
  });

  await t.test('4. Statistical Precision: Al-Falaq (113) shares exact Dal (ـَد) with Al-Ikhlas (112)', () => {
    const falaq = surahs[112];
    const ikhlas = surahs[111];

    assert.equal(falaq.ayahs.verseEndings.find(e => e.pattern === 'ـَق')?.count, 2);
    assert.equal(falaq.ayahs.verseEndings.find(e => e.pattern === 'ـَد')?.count, 2);
    assert.equal(falaq.ayahs.verseEndings.find(e => e.pattern === 'ـَب')?.count, 1);

    const res = calculateVerseEndingsSimilarity(falaq, ikhlas);
    assert.equal(res.similarity, 66.7);
    assert.equal(res.topSharedEnding, 'ـَد');
  });

  await t.test('5. Full 114x114 Matrix Engine equivalence to metric function', () => {
    const features = extractSurahFeatures(surahs);
    const mat = computeSimilarityMatrix('verse_endings', surahs, undefined, features);

    assert.equal(mat.length, 114);
    assert.equal(mat[0].length, 114);

    for (let i = 0; i < 114; i++) {
      assert.equal(mat[i][i], 100);
      for (let j = i + 1; j < 114; j++) {
        assert.equal(mat[i][j], mat[j][i]);
        assert.ok(!isNaN(mat[i][j]));
      }
    }

    for (let i = 0; i < 25; i++) {
      for (let j = i + 1; j < 25; j++) {
        const direct = calculateVerseEndingsSimilarity(surahs[i], surahs[j]).similarity;
        assert.equal(mat[i][j], direct);
      }
    }
  });

  await t.test('6. Other criteria and weights remain completely untouched', () => {
    assert.equal(SIMILARITY_CRITERIA.length, 6);
    const ids = SIMILARITY_CRITERIA.map(c => c.id);
    assert.deepEqual(ids, ['letters', 'phonetics', 'verse_endings', 'diacritics', 'cadence', 'vocabulary']);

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

    assert.equal(codeComp, manualComp);
  });
});
