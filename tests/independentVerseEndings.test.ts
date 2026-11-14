import { describe, it } from 'node:test';
import assert from 'node:assert';
import kufiCorpus from '../src/data/quranCorpus.json' with { type: 'json' };
import madaniCorpus from '../src/data/madani/quranCorpus_madani.json' with { type: 'json' };
import {
  analyzeSurahVerseEndings,
  analyzeCorpusVerseEndings,
  classifyExactEnding,
  classifyVerseEnding,
  getMatchingAyahsForRhyme
} from '../src/utils/verseEndings';
import { QuranSurahCorpus } from '../src/types';

const corpus = kufiCorpus as QuranSurahCorpus[];
const warshCorpus = madaniCorpus as QuranSurahCorpus[];

describe('Independent Verse Endings Statistical & Ayat Linking Suite', () => {
  it('1. Verifies exact endings in Surat Al-Fatihah (7 ayahs: 4 ـين and 3 ـيم)', () => {
    const fatihah = corpus.find(s => s.number === 1)!;
    const analysis = analyzeSurahVerseEndings(fatihah);

    assert.strictEqual(analysis.totalVerses, 7);
    assert.strictEqual(analysis.totalClassified, 7);
    assert.strictEqual(analysis.totalUnclassified, 0);
    assert.strictEqual(analysis.exactEndings.length, 2);

    const endingYaaNoon = analysis.exactEndings.find(e => e.ending === 'ـين');
    const endingYaaMeem = analysis.exactEndings.find(e => e.ending === 'ـيم');

    assert.ok(endingYaaNoon, 'ـين must exist as independent ending');
    assert.ok(endingYaaMeem, 'ـيم must exist as independent ending');

    assert.strictEqual(endingYaaNoon!.count, 4);
    assert.strictEqual(endingYaaMeem!.count, 3);
    assert.strictEqual(endingYaaNoon!.percentage, 57.1);
    assert.strictEqual(endingYaaMeem!.percentage, 42.9);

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

  it('2. Verifies independence in Surat Al-Baqarah (ـون: 129, ـين: 64, ـيم: 52, plus rare singletons)', () => {
    const baqarah = corpus.find(s => s.number === 2)!;
    const analysis = analyzeSurahVerseEndings(baqarah);

    assert.strictEqual(analysis.totalVerses, 286);

    const endingWawNoon = analysis.exactEndings.find(e => e.ending === 'ـون');
    const endingYaaNoon = analysis.exactEndings.find(e => e.ending === 'ـين');
    const endingYaaMeem = analysis.exactEndings.find(e => e.ending === 'ـيم');

    assert.ok(endingWawNoon && endingYaaNoon && endingYaaMeem);
    assert.strictEqual(endingWawNoon!.count, 129);
    assert.strictEqual(endingYaaNoon!.count, 64);
    assert.strictEqual(endingYaaMeem!.count, 52);

    assert.strictEqual(getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'pattern', value: 'ـون' }).matchedAyahs.length, 129);
    assert.strictEqual(getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'pattern', value: 'ـين' }).matchedAyahs.length, 64);

    // Letter layer remains available as secondary view
    const resNoonConsonant = getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'letter', value: 'ن' });
    assert.strictEqual(resNoonConsonant.matchedAyahs.length, 193);
  });

  it('3. Verifies Surat Maryam preserves tanween-fath endings independently (ـيًا: 61, ـدًا: 21, ـءًا: 4, ـون: 4, ـزًا: 3, ـيم: 2, ـيا: 1, ـين: 1, ـص: 1)', () => {
    const maryam = corpus.find(s => s.number === 19)!;
    const analysis = analyzeSurahVerseEndings(maryam);

    assert.strictEqual(analysis.totalVerses, 98);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـيًا')?.count, 61);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـدًا')?.count, 21);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـءًا')?.count, 4);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـون')?.count, 4);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـزًا')?.count, 3);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـيم')?.count, 2);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـيا')?.count, 1);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـين')?.count, 1);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـص')?.count, 1);
  });

  it('4. Verifies approved structural distinctions: ـيَهْ (haa sakt), ـهم, ـكم, ـى (un-split), and leen endings', () => {
    const haqqah = corpus.find(s => s.number === 69)!;
    const haqqahAnalysis = analyzeSurahVerseEndings(haqqah);
    assert.strictEqual(haqqahAnalysis.exactEndings.find(e => e.ending === 'ـيَهْ')?.count, 6);
    assert.strictEqual(haqqahAnalysis.exactEndings.find(e => e.ending === 'ـه')?.count, 3);
    assert.strictEqual(haqqahAnalysis.exactEndings.find(e => e.ending === 'ـة')?.count, 23);

    const qariah = corpus.find(s => s.number === 101)!;
    const qariahAnalysis = analyzeSurahVerseEndings(qariah);
    assert.strictEqual(qariahAnalysis.exactEndings.find(e => e.ending === 'ـيَهْ')?.count, 1);

    const quraish = corpus.find(s => s.number === 106)!;
    const quraishAnalysis = analyzeSurahVerseEndings(quraish);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـيش (لين)')?.count, 1);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـيف (لين)')?.count, 1);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـيت (لين)')?.count, 1);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـوف (لين)')?.count, 1);

    // Full Hafs checks
    const hafsGlobal = analyzeCorpusVerseEndings(corpus);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـيَهْ')?.count, 7);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـهم')?.count, 30);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـكم')?.count, 13);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـى')?.count, 233);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـًى')?.count, 8);

    // Full Warsh checks (strictly separated from Hafs)
    const warshGlobal = analyzeCorpusVerseEndings(warshCorpus);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـيَهْ')?.count, 7);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـهم')?.count, 30);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـكم')?.count, 12);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـى')?.count, 234);
  });

  it('5. Handles empty / non-Arabic input explicitly with غير مصنف and reason', () => {
    const emptyRes = classifyVerseEnding('   ۝١٢   ');
    assert.strictEqual(emptyRes.pattern, 'غير مصنف');
    assert.strictEqual(emptyRes.isUnclassified, true);
    assert.ok(emptyRes.unclassifiedReason && emptyRes.unclassifiedReason.length > 0);
    assert.strictEqual(classifyExactEnding(''), 'غير مصنف');
  });

  it('6. Conserves 100% of ayahs across all Hafs (6236) and Warsh (6214) surahs with zero merged patterns', () => {
    for (const [label, list, expectedTotal] of [
      ['Hafs', corpus, 6236],
      ['Warsh', warshCorpus, 6214]
    ] as const) {
      let checkedAyahs = 0;
      for (const surah of list) {
        const analysis = analyzeSurahVerseEndings(surah);
        assert.strictEqual(analysis.totalClassified + analysis.totalUnclassified, surah.ayahs.length);
        let sumCounts = 0;
        for (const e of analysis.exactEndings) {
          assert.ok(!e.ending.includes(' / '), `${label} Surah ${surah.number} pattern '${e.ending}' must not be merged`);
          sumCounts += e.count;
          const res = getMatchingAyahsForRhyme(surah.ayahs, { type: 'pattern', value: e.ending });
          assert.strictEqual(res.matchedAyahs.length, e.count);
        }
        assert.strictEqual(sumCounts, surah.ayahs.length);
        checkedAyahs += sumCounts;
      }
      assert.strictEqual(checkedAyahs, expectedTotal, `${label} total ayahs must be ${expectedTotal}`);

      const globalRes = analyzeCorpusVerseEndings(list);
      assert.strictEqual(globalRes.totalVerses, expectedTotal);
      assert.strictEqual(globalRes.totalClassified + globalRes.totalUnclassified, expectedTotal);
      assert.ok(Math.abs(globalRes.percentagesSum - 100) < 0.5, `${label} percentages sum must be ~100%, got ${globalRes.percentagesSum}`);
    }
  });
});
