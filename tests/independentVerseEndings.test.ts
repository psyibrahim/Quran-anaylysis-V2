import { describe, it } from 'node:test';
import assert from 'node:assert';
import corpus from '../src/data/quranCorpus.json' with { type: 'json' };
import { 
  analyzeSurahVerseEndings, 
  classifyExactEnding,
  getMatchingAyahsForRhyme 
} from '../src/utils/verseEndings';

describe('Independent Verse Endings Statistical & Ayat Linking Suite', () => {
  it('1. Verifies exact endings in Surat Al-Fatihah (7 ayahs: 4 ـين and 3 ـيم)', () => {
    const fatihah = corpus.find(s => s.number === 1)!;
    const analysis = analyzeSurahVerseEndings(fatihah);

    assert.strictEqual(analysis.totalVerses, 7);
    assert.strictEqual(analysis.exactEndings.length, 2);

    const endingYaaNoon = analysis.exactEndings.find(e => e.ending === 'ـين');
    const endingYaaMeem = analysis.exactEndings.find(e => e.ending === 'ـيم');

    assert.ok(endingYaaNoon, 'ـين must exist as independent ending');
    assert.ok(endingYaaMeem, 'ـيم must exist as independent ending');

    assert.strictEqual(endingYaaNoon!.count, 4);
    assert.strictEqual(endingYaaMeem!.count, 3);

    // Exact percentages
    assert.strictEqual(endingYaaNoon!.percentage, 57.1);
    assert.strictEqual(endingYaaMeem!.percentage, 42.9);

    // Modal ayat extraction matches exactly 100%
    const resYaaNoon = getMatchingAyahsForRhyme(fatihah.ayahs, { type: 'ending', value: 'ـين' });
    assert.strictEqual(resYaaNoon.matchedAyahs.length, 4);
    assert.deepStrictEqual(
      resYaaNoon.matchedAyahs.map(a => a.ayah.numberInSurah),
      [2, 4, 5, 7]
    );

    const resYaaMeem = getMatchingAyahsForRhyme(fatihah.ayahs, { type: 'ending', value: 'ـيم' });
    assert.strictEqual(resYaaMeem.matchedAyahs.length, 3);
    assert.deepStrictEqual(
      resYaaMeem.matchedAyahs.map(a => a.ayah.numberInSurah),
      [1, 3, 6]
    );
  });

  it('2. Verifies statistical independence in Surat Al-Baqarah (286 ayahs: 129 ـون, 64 ـين, 52 ـيم)', () => {
    const baqarah = corpus.find(s => s.number === 2)!;
    const analysis = analyzeSurahVerseEndings(baqarah);

    assert.strictEqual(analysis.totalVerses, 286);

    const endingWawNoon = analysis.exactEndings.find(e => e.ending === 'ـون');
    const endingYaaNoon = analysis.exactEndings.find(e => e.ending === 'ـين');
    const endingYaaMeem = analysis.exactEndings.find(e => e.ending === 'ـيم');

    assert.ok(endingWawNoon, 'ـون must be distinct from ـين');
    assert.ok(endingYaaNoon, 'ـين must be distinct from ـون');
    assert.ok(endingYaaMeem, 'ـيم must be distinct from ـوم');

    assert.strictEqual(endingWawNoon!.count, 129);
    assert.strictEqual(endingYaaNoon!.count, 64);
    assert.strictEqual(endingYaaMeem!.count, 52);

    assert.strictEqual(endingWawNoon!.percentage, 45.1);
    assert.strictEqual(endingYaaNoon!.percentage, 22.4);
    assert.strictEqual(endingYaaMeem!.percentage, 18.2);

    // Distinct modal extraction
    const resWawNoon = getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'ending', value: 'ـون' });
    assert.strictEqual(resWawNoon.matchedAyahs.length, 129);

    const resYaaNoon = getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'ending', value: 'ـين' });
    assert.strictEqual(resYaaNoon.matchedAyahs.length, 64);

    // Consolidated consonant retrieval retains letter-level aggregation
    const resNoonConsonant = getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'letter', value: 'ن' });
    assert.strictEqual(resNoonConsonant.matchedAyahs.length, 193); // 129 + 64 = 193
  });

  it('3. Verifies Surat Maryam (98 ayahs: 65 ـيا, 21 ـدا)', () => {
    const maryam = corpus.find(s => s.number === 19)!;
    const analysis = analyzeSurahVerseEndings(maryam);

    assert.strictEqual(analysis.totalVerses, 98);

    const endingYaaAlif = analysis.exactEndings.find(e => e.ending === 'ـيا');
    const endingDalAlif = analysis.exactEndings.find(e => e.ending === 'ـدا');

    assert.ok(endingYaaAlif);
    assert.ok(endingDalAlif);

    assert.strictEqual(endingYaaAlif!.count, 66);
    assert.strictEqual(endingDalAlif!.count, 21);

    const resYaaAlif = getMatchingAyahsForRhyme(maryam.ayahs, { type: 'ending', value: 'ـيا' });
    assert.strictEqual(resYaaAlif.matchedAyahs.length, 66);

    const resDalAlif = getMatchingAyahsForRhyme(maryam.ayahs, { type: 'ending', value: 'ـدا' });
    assert.strictEqual(resDalAlif.matchedAyahs.length, 21);
  });

  it('4. Verifies 100% of all 6236 Quranic ayahs have exact matching count in modal extraction', () => {
    let checkedAyahs = 0;
    for (const surah of corpus) {
      const analysis = analyzeSurahVerseEndings(surah);
      let sumCounts = 0;
      for (const e of analysis.exactEndings) {
        sumCounts += e.count;
        const res = getMatchingAyahsForRhyme(surah.ayahs, { type: 'ending', value: e.ending });
        assert.strictEqual(
          res.matchedAyahs.length, 
          e.count, 
          `Mismatch in Surah ${surah.number} for ending ${e.ending}`
        );
      }
      assert.strictEqual(sumCounts, surah.ayahs.length);
      checkedAyahs += sumCounts;
    }
    assert.strictEqual(checkedAyahs, 6236);
  });
});
