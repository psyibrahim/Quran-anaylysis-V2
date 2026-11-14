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

describe('Independent Verse Endings Two-Level Phonetic Classification Suite', () => {
  it('1. Verifies Level 1 (Rawiy) & Level 2 (Phonetic Ending) in Surat Al-Fatihah (7 ayahs: 4 ـِين and 3 ـِيم)', () => {
    const fatihah = corpus.find(s => s.number === 1)!;
    const analysis = analyzeSurahVerseEndings(fatihah);

    assert.strictEqual(analysis.totalVerses, 7);
    assert.strictEqual(analysis.totalClassified, 7);
    assert.strictEqual(analysis.totalUnclassified, 0);
    assert.strictEqual(analysis.percentagesSum, 100);
    assert.strictEqual(analysis.rawiyPercentagesSum, 100);
    assert.strictEqual(analysis.exactEndings.length, 2);
    assert.strictEqual(analysis.letterFrequencies.length, 2);

    const endingYaaNoon = analysis.exactEndings.find(e => e.ending === 'ـِين');
    const endingYaaMeem = analysis.exactEndings.find(e => e.ending === 'ـِيم');

    assert.ok(endingYaaNoon, 'ـِين must exist as independent phonetic ending');
    assert.ok(endingYaaMeem, 'ـِيم must exist as independent phonetic ending');

    assert.strictEqual(endingYaaNoon!.count, 4);
    assert.strictEqual(endingYaaMeem!.count, 3);
    assert.strictEqual(endingYaaNoon!.percentage, 57.1);
    assert.strictEqual(endingYaaMeem!.percentage, 42.9);

    const resYaaNoon = getMatchingAyahsForRhyme(fatihah.ayahs, { type: 'ending', value: 'ـِين' });
    assert.strictEqual(resYaaNoon.matchedAyahs.length, 4);
    assert.deepStrictEqual(
      resYaaNoon.matchedAyahs.map(a => a.ayah.numberInSurah),
      [2, 4, 5, 7]
    );

    const resYaaMeem = getMatchingAyahsForRhyme(fatihah.ayahs, { type: 'ending', value: 'ـِيم' });
    assert.strictEqual(resYaaMeem.matchedAyahs.length, 3);
    assert.deepStrictEqual(
      resYaaMeem.matchedAyahs.map(a => a.ayah.numberInSurah),
      [1, 3, 6]
    );
  });

  it('2. Verifies independence in Surat Al-Baqarah (ـُون: 129, ـِين: 64, ـِيم: 53) and Rawiy grouping (ن: 193)', () => {
    const baqarah = corpus.find(s => s.number === 2)!;
    const analysis = analyzeSurahVerseEndings(baqarah);

    assert.strictEqual(analysis.totalVerses, 286);
    assert.strictEqual(analysis.percentagesSum, 100);
    assert.strictEqual(analysis.rawiyPercentagesSum, 100);

    const endingWawNoon = analysis.exactEndings.find(e => e.ending === 'ـُون');
    const endingYaaNoon = analysis.exactEndings.find(e => e.ending === 'ـِين');
    const endingYaaMeem = analysis.exactEndings.find(e => e.ending === 'ـِيم');

    assert.ok(endingWawNoon && endingYaaNoon && endingYaaMeem);
    assert.strictEqual(endingWawNoon!.count, 129);
    assert.strictEqual(endingYaaNoon!.count, 64);
    assert.strictEqual(endingYaaMeem!.count, 53); // Includes 2:1 الم (recited ـِيم)

    assert.strictEqual(getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'pattern', value: 'ـُون' }).matchedAyahs.length, 129);
    assert.strictEqual(getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'pattern', value: 'ـِين' }).matchedAyahs.length, 64);

    // Level 1 Rawiy groups both ـُون and ـِين under ن
    const resNoonConsonant = getMatchingAyahsForRhyme(baqarah.ayahs, { type: 'letter', value: 'ن' });
    assert.strictEqual(resNoonConsonant.matchedAyahs.length, 193);
    assert.ok(resNoonConsonant.subVariants.some(sv => sv.label === 'ـُون' && sv.count === 129));
    assert.ok(resNoonConsonant.subVariants.some(sv => sv.label === 'ـِين' && sv.count === 64));
  });

  it('3. Verifies Surat Maryam Level 1 Rawiy ا (90 ayahs across 8 patterns) vs Level 2 phonetic breakdown', () => {
    const maryam = corpus.find(s => s.number === 19)!;
    const analysis = analyzeSurahVerseEndings(maryam);

    assert.strictEqual(analysis.totalVerses, 98);
    // Level 1 Rawiy: Tanween Fath + Alif stop on ا
    const rawiyAlif = analysis.letterFrequencies.find(l => l.letter === 'ا');
    assert.strictEqual(rawiyAlif?.count, 90);
    assert.strictEqual(rawiyAlif?.phoneticPatternsCount, 8);

    // Level 2 Phonetic Endings preserve shaddah, hamza, madd, and tanween distinctions
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـيًّا')?.count, 60);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـدًا')?.count, 12);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـدًّا')?.count, 9);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـءًا')?.count, 4);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـُون')?.count, 4);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـزًّا')?.count, 2);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـِيم')?.count, 2);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـَاد')?.count, 1); // كهيعص
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـزًا')?.count, 1);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـيًا')?.count, 1);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـيَّا')?.count, 1);
    assert.strictEqual(analysis.exactEndings.find(e => e.ending === 'ـِين')?.count, 1);
  });

  it('4. Verifies Level 1 Rawiy ف grouping (مختلف، خوف، صيف) & Level 2 separation + Surat Al-Qamar & Al-Haqqah', () => {
    // Core linguistic example: مختلف / خوف / صيف -> ALL share Rawiy ف in Level 1, yet separate in Level 2
    const mukhtalif = classifyVerseEnding('مُّخْتَلِفٍۢ');
    const khawf = classifyVerseEnding('خَوْفٍۭ');
    const sayf = classifyVerseEnding('وَٱلصَّيْفِ');

    assert.strictEqual(mukhtalif.rhymeLetter, 'ف');
    assert.strictEqual(khawf.rhymeLetter, 'ف');
    assert.strictEqual(sayf.rhymeLetter, 'ف');
    assert.strictEqual(mukhtalif.pattern, 'ـِف');
    assert.strictEqual(khawf.pattern, 'ـَوْف');
    assert.strictEqual(sayf.pattern, 'ـَيْف');

    // Global Rawiy ف across Hafs (4 ayahs: عسق، مختلف، صيف، خوف) and Warsh (3 ayahs)
    const hafsGlobal = analyzeCorpusVerseEndings(corpus);
    const hafsFaa = hafsGlobal.rawiyCategories.find(c => c.letter === 'ف');
    assert.ok(hafsFaa);
    assert.strictEqual(hafsFaa!.count, 4);
    assert.deepStrictEqual(
      hafsFaa!.phoneticPatterns.map(p => p.pattern).sort(),
      ['ـَاف', 'ـِف', 'ـَوْف', 'ـَيْف'].sort()
    );

    // Surat Al-Qamar (54): 100% monorhyme Rawiy ر (55/55) split into 5 Level 2 phonetic patterns
    const qamar = corpus.find(s => s.number === 54)!;
    const qamarAnalysis = analyzeSurahVerseEndings(qamar);
    assert.strictEqual(qamarAnalysis.letterFrequencies.length, 1);
    assert.strictEqual(qamarAnalysis.letterFrequencies[0].letter, 'ر');
    assert.strictEqual(qamarAnalysis.letterFrequencies[0].count, 55);
    assert.strictEqual(qamarAnalysis.exactEndings.length, 5);
    assert.strictEqual(qamarAnalysis.exactEndings.find(e => e.ending === 'ـِر')?.count, 21);
    assert.strictEqual(qamarAnalysis.exactEndings.find(e => e.ending === 'ـُر')?.count, 18);
    assert.strictEqual(qamarAnalysis.exactEndings.find(e => e.ending === 'ـَر')?.count, 11);
    assert.strictEqual(qamarAnalysis.exactEndings.find(e => e.ending === 'ـِرّ')?.count, 4);
    assert.strictEqual(qamarAnalysis.exactEndings.find(e => e.ending === 'ـَرّ')?.count, 1);

    // Surat Al-Haqqah (69) & Al-Qariah (101) & Quraish (106)
    const haqqah = corpus.find(s => s.number === 69)!;
    const haqqahAnalysis = analyzeSurahVerseEndings(haqqah);
    assert.strictEqual(haqqahAnalysis.exactEndings.find(e => e.ending === 'ـيَهْ')?.count, 6);
    assert.strictEqual(haqqahAnalysis.exactEndings.find(e => e.ending === 'ـُوه')?.count, 3);
    assert.strictEqual(haqqahAnalysis.exactEndings.find(e => e.ending === 'ـَة')?.count, 23);
    assert.strictEqual(haqqahAnalysis.letterFrequencies.find(l => l.letter === 'ه')?.count, 32);

    const qariah = corpus.find(s => s.number === 101)!;
    const qariahAnalysis = analyzeSurahVerseEndings(qariah);
    assert.strictEqual(qariahAnalysis.exactEndings.find(e => e.ending === 'ـيَهْ')?.count, 1);
    assert.strictEqual(qariahAnalysis.letterFrequencies.find(l => l.letter === 'ه')?.count, 9);

    const quraish = corpus.find(s => s.number === 106)!;
    const quraishAnalysis = analyzeSurahVerseEndings(quraish);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـَيْش')?.count, 1);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـَيْف')?.count, 1);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـَيْت')?.count, 1);
    assert.strictEqual(quraishAnalysis.exactEndings.find(e => e.ending === 'ـَوْف')?.count, 1);
    assert.strictEqual(quraishAnalysis.letterFrequencies.find(l => l.letter === 'ف')?.count, 2);

    // Full Hafs structural counts
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـيَهْ')?.count, 7);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـهُمْ')?.count, 30);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـكُمْ')?.count, 13);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـَى')?.count, 224);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـًى')?.count, 17);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـَة')?.count, 122);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـُوه')?.count, 3);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـِيه')?.count, 9);
    assert.strictEqual(hafsGlobal.categories.find(c => c.pattern === 'ـءًا')?.count, 7);
    assert.strictEqual(hafsGlobal.totalRawiyCategories, 27);
    assert.strictEqual(hafsGlobal.totalCategories, 141);

    // Full Warsh checks (strictly separated from Hafs, including Warsh orthography edge cases)
    const warshGlobal = analyzeCorpusVerseEndings(warshCorpus);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـيَهْ')?.count, 7);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـهُمْ')?.count, 29);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـهِمْ')?.count, 1);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـكُمْ')?.count, 12);
    assert.strictEqual(warshGlobal.categories.find(c => c.pattern === 'ـَى')?.count, 227);
    assert.strictEqual(warshGlobal.totalRawiyCategories, 27);
    assert.strictEqual(warshGlobal.totalCategories, 136);

    // Specific Warsh edge cases:
    assert.strictEqual(classifyVerseEnding(warshCorpus[11].ayahs[40].textUthmani).pattern, 'ـَان'); // 12:41 تَسْتَفْتِيَٰنِ
    assert.strictEqual(classifyVerseEnding(warshCorpus[31].ayahs[17].textUthmani).pattern, 'ـُون'); // 32:18 يَسْتَوُۥنَ
    assert.strictEqual(classifyVerseEnding(warshCorpus[53].ayahs[15].textUthmani).pattern, 'ـُر'); // 54:16 وَنُذُرِۦ
    assert.strictEqual(classifyVerseEnding(warshCorpus[88].ayahs[15].textUthmani).pattern, 'ـَن'); // 89:16 أَكْرَمَنِۦ
  });

  it('5. Handles empty / non-Arabic input explicitly with غير مصنف and reason', () => {
    const emptyRes = classifyVerseEnding('   ۝١٢   ');
    assert.strictEqual(emptyRes.pattern, 'غير مصنف');
    assert.strictEqual(emptyRes.rhymeLetter, 'غير مصنف');
    assert.strictEqual(emptyRes.isUnclassified, true);
    assert.ok(emptyRes.unclassifiedReason && emptyRes.unclassifiedReason.length > 0);
    assert.strictEqual(classifyExactEnding(''), 'غير مصنف');
  });

  it('6. Conserves 100% of ayahs & exact 100% sums across BOTH levels on Hafs (6236) and Warsh (6214)', () => {
    for (const [label, list, expectedTotal] of [
      ['Hafs', corpus, 6236],
      ['Warsh', warshCorpus, 6214]
    ] as const) {
      let checkedAyahs = 0;
      for (const surah of list) {
        const analysis = analyzeSurahVerseEndings(surah);
        assert.strictEqual(analysis.totalClassified + analysis.totalUnclassified, surah.ayahs.length);
        assert.strictEqual(analysis.percentagesSum, 100, `${label} Surah ${surah.number} Level 2 exact sum must be 100%`);
        assert.strictEqual(analysis.rawiyPercentagesSum, 100, `${label} Surah ${surah.number} Level 1 exact sum must be 100%`);

        let sumCounts = 0;
        for (const e of analysis.exactEndings) {
          assert.ok(!e.ending.includes(' / '), `${label} Surah ${surah.number} pattern '${e.ending}' must not be merged`);
          sumCounts += e.count;
          const res = getMatchingAyahsForRhyme(surah.ayahs, { type: 'pattern', value: e.ending });
          assert.strictEqual(res.matchedAyahs.length, e.count);
        }
        assert.strictEqual(sumCounts, surah.ayahs.length);

        const sumRawiyCounts = analysis.letterFrequencies.reduce((acc, lf) => acc + lf.count, 0);
        assert.strictEqual(sumRawiyCounts, surah.ayahs.length, `${label} Surah ${surah.number} Rawiy counts sum`);

        checkedAyahs += sumCounts;
      }
      assert.strictEqual(checkedAyahs, expectedTotal, `${label} total ayahs must be ${expectedTotal}`);

      const globalRes = analyzeCorpusVerseEndings(list);
      assert.strictEqual(globalRes.totalVerses, expectedTotal);
      assert.strictEqual(globalRes.totalClassified, expectedTotal);
      assert.strictEqual(globalRes.totalUnclassified, 0);
      assert.strictEqual(globalRes.percentagesSum, 100, `${label} global Level 2 exact percentage sum must be 100%`);
      assert.strictEqual(globalRes.rawiyPercentagesSum, 100, `${label} global Level 1 exact percentage sum must be 100%`);

      // Zero hidden singletons: categories with count === 1 are preserved explicitly
      assert.ok(globalRes.categories.some(c => c.count === 1), `${label} Level 2 must preserve singletons explicitly`);
    }
  });
});
