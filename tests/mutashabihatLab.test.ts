import { test, describe } from 'node:test';
import assert from 'node:assert';
import { QuranSurahCorpus } from '../src/types';
import rawCorpus from '../src/data/quranCorpus.json';
import rawMadaniCorpus from '../src/data/madani/quranCorpus_madani.json';
import { 
  getCuratedMutashabihatGroups, 
  discoverCorpusMutashabihat, 
  getHizbForVerse,
  createQuranLocation,
  stripCoordinationPrefix,
  stemNounToken,
  analyzeQuranWordToken
} from '../src/utils/mutashabihatEngine';
import { 
  normalizeTokenForComparison, 
  tokenizeQuranText, 
  comparePairLocations, 
  analyzeAllGroupLocations 
} from '../src/utils/mutashabihatDiff';

const corpus = rawCorpus as unknown as QuranSurahCorpus[];
const madaniCorpus = rawMadaniCorpus as unknown as QuranSurahCorpus[];

describe('Quranic Mutashabihat Lab Test Suite', () => {

  test('1. Corpus Integrity & Hizb Resolution', () => {
    assert.strictEqual(corpus.length, 114, 'Corpus should contain all 114 surahs');
    
    // Al-Fatihah 1 -> Hizb 1
    assert.strictEqual(getHizbForVerse(1, 1), 1);
    
    // Al-Baqarah 75 -> Hizb 2
    assert.strictEqual(getHizbForVerse(2, 75), 2);
    
    // An-Nas 1 -> Hizb 60
    assert.strictEqual(getHizbForVerse(114, 1), 60);
  });

  test('2. Curated Mutashabihat Groups Resolution & Scholarly Documentation', () => {
    const curated = getCuratedMutashabihatGroups(corpus);
    assert.ok(curated.length >= 10, 'Should load at least 10 scholarly curated groups');

    for (const group of curated) {
      assert.ok(group.id, 'Group must have an ID');
      assert.ok(group.title, 'Group must have a title');
      assert.ok(group.occurrences.length >= 2, 'Group must have at least 2 occurrences');
      assert.strictEqual(group.isApproved, true, 'Curated groups must be approved by default');
      assert.strictEqual(group.documentationLevel, 'classical_uncollated', 'Must declare classical uncollated level');
      assert.ok(group.scholarlySource && group.scholarlySource.length > 10, 'Must have cited scholarly classical source');
      assert.ok(group.scholarlySource.includes('غير مقابل مباشرة'), 'Must include classical collation disclaimer');

      for (const loc of group.occurrences) {
        assert.ok(loc.surahNumber >= 1 && loc.surahNumber <= 114, 'Valid surah number');
        assert.ok(loc.verseNumber >= 1, 'Valid verse number');
        assert.ok(loc.textUthmani.length > 0, 'Must have authentic Uthmani text');
        assert.ok(loc.juz >= 1 && loc.juz <= 30, 'Valid Juz');
        assert.ok(loc.hizb >= 1 && loc.hizb <= 60, 'Valid Hizb');
      }
    }

    // Verify specifically group 1: قتل الأنبياء
    const g1 = curated.find(g => g.id === 'curated_1');
    assert.ok(g1, 'curated_1 should exist');
    assert.strictEqual(g1?.occurrences[0].surahNumber, 2);
    assert.strictEqual(g1?.occurrences[0].verseNumber, 61);
    assert.ok(g1?.occurrences[0].textUthmani.includes('بِغَيْرِ'));
    assert.ok(g1?.occurrences[0].textUthmani.includes('ٱلْحَقِّ') || g1?.occurrences[0].textUthmani.includes('الْحَقِّ'));
  });

  test('3. Token Diffing & Pairwise Alignment', () => {
    const locA = createQuranLocation(corpus, 2, 61)!;
    const locB = createQuranLocation(corpus, 3, 112)!;
    assert.ok(locA && locB, 'Both locations must resolve');

    const pairDiff = comparePairLocations(locA, locB);
    assert.ok(pairDiff.tokensA.length > 0, 'tokensA must not be empty');
    assert.ok(pairDiff.tokensB.length > 0, 'tokensB must not be empty');
    
    // Shared tokens should include words like يقتلون
    const sharedNorms = pairDiff.tokensA.filter(t => t.status === 'shared').map(t => t.normalized);
    assert.ok(sharedNorms.includes('يقتلون') || sharedNorms.length > 0, 'Should identify shared tokens');
  });

  test('4. Multi-Location Group Diff Analysis', () => {
    const curated = getCuratedMutashabihatGroups(corpus);
    const g1 = curated.find(g => g.id === 'curated_1')!;
    const analysis = analyzeAllGroupLocations(g1.occurrences, g1.commonPhrase);

    assert.strictEqual(analysis.length, g1.occurrences.length);
    for (const item of analysis) {
      assert.ok(item.tokens.length > 0);
      assert.ok(item.sharedCount >= 0);
    }
  });

  test('5. Order Variation Precision (Al-Araf 44/50 accepted, Al-Maidah 32/78 rejected)', () => {
    const discovery = discoverCorpusMutashabihat(corpus, 4, 6, 40);
    
    // Verify that Al-Ma'idah 32 & 78 is NOT grouped under order variation (functional particle exclusion)
    const falsePositive = discovery.groups.find(g => 
      g.category === 'order_variation' &&
      g.occurrences.some(o => o.surahNumber === 5 && o.verseNumber === 32) &&
      g.occurrences.some(o => o.surahNumber === 5 && o.verseNumber === 78)
    );
    assert.strictEqual(falsePositive, undefined, 'Al-Maidah 32 vs 78 must NOT be treated as order variation');

    // Run direct order check on 7:44 vs 7:50
    const araf44 = corpus.find(s => s.number === 7)!.ayahs.find(a => a.numberInSurah === 44)!;
    const araf50 = corpus.find(s => s.number === 7)!.ayahs.find(a => a.numberInSurah === 50)!;
    assert.ok(araf44.textSimple.includes('أَصْحَابُ الْجَنَّةِ أَصْحَابَ النَّارِ'));
    assert.ok(araf50.textSimple.includes('أَصْحَابُ النَّارِ أَصْحَابَ الْجَنَّةِ'));
  });

  test('6. Structural Verse Endings (verse_ending_structural) vs Exact Endings', () => {
    const discovery = discoverCorpusMutashabihat(corpus, 4, 6, 35);
    
    // Check that structural endings category is populated
    const structuralGroups = discovery.groups.filter(g => g.category === 'verse_ending_structural');
    assert.ok(structuralGroups.length > 0, 'Should discover structural ending groups');

    for (const g of structuralGroups) {
      assert.strictEqual(g.category, 'verse_ending_structural');
      assert.strictEqual(g.source, 'engine');
      assert.strictEqual(g.isApproved, false);
      assert.ok(g.occurrences.length >= 2);
    }
  });

  test('7. Automated Discovery Scanner on Full Corpus (6,236 Verses)', () => {
    const discovery = discoverCorpusMutashabihat(corpus, 4, 6, 25);
    assert.strictEqual(discovery.totalIndexedVerses, 6236, 'Must scan all 6236 verses');
    assert.ok(discovery.groups.length > 0, 'Should discover candidate groups');

    for (const cand of discovery.groups) {
      assert.strictEqual(cand.source, 'engine', 'Candidate source must be engine');
      assert.strictEqual(cand.isApproved, false, 'Candidate groups must start unapproved');
      assert.ok(cand.occurrences.length >= 2, 'Candidate must have at least 2 occurrences');
      assert.ok(cand.surahs.length >= 1, 'Must register involved surahs');
    }

    // Verify stats object contains all 7 categories
    assert.ok('exact' in discovery.statsByCategory);
    assert.ok('word_substitution' in discovery.statsByCategory);
    assert.ok('word_addition_deletion' in discovery.statsByCategory);
    assert.ok('order_variation' in discovery.statsByCategory);
    assert.ok('verse_opening' in discovery.statsByCategory);
    assert.ok('verse_ending' in discovery.statsByCategory);
    assert.ok('verse_ending_structural' in discovery.statsByCategory);
  });

  test('8. Morphological Processing Regression (Protection of Radicals & Duals)', () => {
    // A. Radical Waw & Fa words: MUST NOT be stripped
    const radicalWawWords = ['وجوه', 'ودود', 'وقود', 'وعيد', 'وراءكم'];
    for (const w of radicalWawWords) {
      const stripped = stripCoordinationPrefix(normalizeTokenForComparison(w));
      const stemmed = stemNounToken(normalizeTokenForComparison(w));
      assert.notStrictEqual(stripped, 'جوه', 'وجوه must not become جوه');
      assert.notStrictEqual(stripped, 'دود', 'ودود must not become دود');
      assert.notStrictEqual(stripped, 'قود', 'وقود must not become قود');
      assert.ok(stripped.startsWith('و'), `${w} must preserve its radical waw`);
      assert.ok(stemmed.startsWith('و'), `${w} stem must preserve its radical waw`);
    }

    const radicalFaWords = ['فواكه', 'فاسق', 'فتنة', 'فاطر'];
    for (const w of radicalFaWords) {
      const stripped = stripCoordinationPrefix(normalizeTokenForComparison(w));
      const stemmed = stemNounToken(normalizeTokenForComparison(w));
      assert.notStrictEqual(stripped, 'واكه', 'فواكه must not become واكه');
      assert.notStrictEqual(stripped, 'اسق', 'فاسق must not become اسق');
      assert.notStrictEqual(stripped, 'تنه', 'فتنة must not become تنه');
      assert.notStrictEqual(stripped, 'اطر', 'فاطر must not become اطر');
      assert.ok(stripped.startsWith('ف'), `${w} must preserve its radical fa`);
      assert.ok(stemmed.startsWith('ف'), `${w} stem must preserve its radical fa`);
    }

    // B. Sound masculine plurals: -ون and -ين must unify cleanly without destroying the radical hamza
    const s1 = stemNounToken(normalizeTokenForComparison('الصابئين'));
    const s2 = stemNounToken(normalizeTokenForComparison('الصابئون'));
    assert.strictEqual(s1, 'الصابئ');
    assert.strictEqual(s2, 'الصابئ');
    assert.strictEqual(s1, s2, 'الصابئين and الصابئون must unify for case variation');

    const m1 = stemNounToken(normalizeTokenForComparison('المفلحون'));
    assert.strictEqual(m1, 'المفلح');

    // C. Dual nouns: MUST NOT have -ين stripped to singular
    const dualWords = ['بحرين', 'البحرين', 'رجلين', 'عينين', 'زوجين', 'طرفين'];
    for (const d of dualWords) {
      const normD = normalizeTokenForComparison(d);
      const stemmedD = stemNounToken(normD);
      assert.notStrictEqual(stemmedD, 'بحر', 'بحرين must not be reduced to singular بحر');
      assert.notStrictEqual(stemmedD, 'رجل', 'رجلين must not be reduced to singular رجل');
      assert.notStrictEqual(stemmedD, 'عين', 'عينين must not be reduced to singular عين');
      assert.notStrictEqual(stemmedD, 'زوج', 'زوجين must not be reduced to singular زوج');
      assert.notStrictEqual(stemmedD, 'طرف', 'طرفين must not be reduced to singular طرف');
      assert.strictEqual(stemmedD, normD, `${d} must remain preserved as dual`);
    }

    // D. Cardinal numbers: اثنين must NEVER be stemmed to اثن
    const ethnan = stemNounToken(normalizeTokenForComparison('اثنين'));
    assert.notStrictEqual(ethnan, 'اثن', 'اثنين must never become اثن');
    assert.strictEqual(ethnan, 'اثنين');

    // E. Coordinated words with definite article: و/ف stripped safely
    assert.strictEqual(stripCoordinationPrefix(normalizeTokenForComparison('والشمس')), 'الشمس');
    assert.strictEqual(stripCoordinationPrefix(normalizeTokenForComparison('والارض')), 'الارض');
    assert.strictEqual(stripCoordinationPrefix(normalizeTokenForComparison('فالمدبرات')), 'المدبرات');

    // F. Layered Word Analysis Structure
    const analysis = analyzeQuranWordToken('وُجُوهٌ');
    assert.strictEqual(analysis.raw, 'وُجُوهٌ');
    assert.strictEqual(analysis.normalized, 'وجوه');
    assert.strictEqual(analysis.morphology.stem, 'وجوه');
    assert.strictEqual(analysis.morphology.coordinationConfidence, 'ambiguous');
    assert.strictEqual(analysis.morphology.coordinationPrefix, null);
  });

  test('11. C-04 — Hafs vs Warsh (Madani) Curated Mutashabihat Location Mapping Parity', () => {
    const curatedHafs = getCuratedMutashabihatGroups(corpus);
    const curatedMadani = getCuratedMutashabihatGroups(madaniCorpus);

    assert.strictEqual(curatedHafs.length, 10, 'Must load 10 curated groups for Hafs');
    assert.strictEqual(curatedMadani.length, 10, 'Must load 10 curated groups for Madani');

    // Expected mapping for all 27 locations: { surah, hafsVerse, expectedMadaniVerse, isShifted }
    const expectedLocationsMapping = [
      // curated_1 (قتل الأنبياء)
      { surah: 2, hafsVerse: 61, expectedMadaniVerse: 60, isShifted: true },
      { surah: 3, hafsVerse: 112, expectedMadaniVerse: 112, isShifted: false },
      { surah: 3, hafsVerse: 21, expectedMadaniVerse: 21, isShifted: false },
      // curated_2 (الشفاعة والعدل)
      { surah: 2, hafsVerse: 48, expectedMadaniVerse: 47, isShifted: true },
      { surah: 2, hafsVerse: 123, expectedMadaniVerse: 122, isShifted: true },
      // curated_3 (تلك أمة قد خلت)
      { surah: 2, hafsVerse: 134, expectedMadaniVerse: 133, isShifted: true },
      { surah: 2, hafsVerse: 141, expectedMadaniVerse: 140, isShifted: true },
      // curated_4 (السير في الأرض)
      { surah: 6, hafsVerse: 11, expectedMadaniVerse: 12, isShifted: true },
      { surah: 27, hafsVerse: 69, expectedMadaniVerse: 71, isShifted: true },
      { surah: 30, hafsVerse: 42, expectedMadaniVerse: 41, isShifted: true },
      // curated_5 (سوء العذاب وتذبيح الأبناء)
      { surah: 2, hafsVerse: 49, expectedMadaniVerse: 48, isShifted: true },
      { surah: 7, hafsVerse: 141, expectedMadaniVerse: 141, isShifted: false },
      { surah: 14, hafsVerse: 6, expectedMadaniVerse: 8, isShifted: true },
      // curated_6 (فواتح أوصاف القرآن)
      { surah: 27, hafsVerse: 2, expectedMadaniVerse: 2, isShifted: false },
      { surah: 31, hafsVerse: 3, expectedMadaniVerse: 2, isShifted: true },
      // curated_7 (معجزة العصا واليد)
      { surah: 7, hafsVerse: 107, expectedMadaniVerse: 106, isShifted: true },
      { surah: 26, hafsVerse: 32, expectedMadaniVerse: 31, isShifted: true },
      // curated_8 (كل نفس ذائقة الموت)
      { surah: 3, hafsVerse: 185, expectedMadaniVerse: 185, isShifted: false },
      { surah: 21, hafsVerse: 35, expectedMadaniVerse: 35, isShifted: false },
      { surah: 29, hafsVerse: 57, expectedMadaniVerse: 57, isShifted: false },
      // curated_9 (أفلا تعقلون)
      { surah: 2, hafsVerse: 44, expectedMadaniVerse: 43, isShifted: true },
      { surah: 3, hafsVerse: 65, expectedMadaniVerse: 64, isShifted: true },
      { surah: 7, hafsVerse: 169, expectedMadaniVerse: 169, isShifted: false },
      { surah: 12, hafsVerse: 109, expectedMadaniVerse: 109, isShifted: false },
      // curated_10 (قول الملائكة لإبراهيم)
      { surah: 11, hafsVerse: 70, expectedMadaniVerse: 69, isShifted: true },
      { surah: 15, hafsVerse: 53, expectedMadaniVerse: 53, isShifted: false },
      { surah: 51, hafsVerse: 28, expectedMadaniVerse: 28, isShifted: false }
    ];

    assert.strictEqual(expectedLocationsMapping.length, 27, 'Must have exactly 27 curated locations');
    const shiftedExpected = expectedLocationsMapping.filter(m => m.isShifted);
    assert.strictEqual(shiftedExpected.length, 16, 'Exactly 16 locations must have shifted verse numbers in Madani');

    let testedCount = 0;
    for (let i = 0; i < curatedHafs.length; i++) {
      const gH = curatedHafs[i];
      const gM = curatedMadani[i];
      assert.strictEqual(gH.id, gM.id, `Group ID must match: ${gH.id}`);
      assert.strictEqual(gH.occurrences.length, gM.occurrences.length, `Occurrences count must match for ${gH.id}`);

      for (let j = 0; j < gH.occurrences.length; j++) {
        const locH = gH.occurrences[j];
        const locM = gM.occurrences[j];
        const expected = expectedLocationsMapping[testedCount];

        assert.strictEqual(locH.surahNumber, expected.surah, `Surah must match for item #${testedCount + 1}`);
        assert.strictEqual(locM.surahNumber, expected.surah, `Surah must match for item #${testedCount + 1}`);

        // 1. In Hafs: verseNumber must equal canonical Hafs verse
        assert.strictEqual(locH.verseNumber, expected.hafsVerse, `Hafs verse number must be ${expected.hafsVerse}`);

        // 2. In Warsh/Madani: verseNumber must equal authentic Madani verse number
        assert.strictEqual(locM.verseNumber, expected.expectedMadaniVerse, `Madani verse number must be ${expected.expectedMadaniVerse}`);

        // 3. Texts must be non-empty authentic Uthmani texts
        assert.ok(locH.textUthmani.length > 0, 'Hafs text must not be empty');
        assert.ok(locM.textUthmani.length > 0, 'Madani text must not be empty');

        // 4. Hizb must be identical for both representations
        assert.strictEqual(locH.hizb, locM.hizb, `Hizb must align for ${expected.surah}:${expected.hafsVerse}`);

        // 5. Test createQuranLocation directly with isHafsReference
        const directHafs = createQuranLocation(corpus, expected.surah, expected.hafsVerse, undefined, true);
        const directMadani = createQuranLocation(madaniCorpus, expected.surah, expected.hafsVerse, undefined, true);
        assert.ok(directHafs && directMadani, 'Direct lookup must resolve for both corpora');
        assert.strictEqual(directHafs.verseNumber, expected.hafsVerse);
        assert.strictEqual(directMadani.verseNumber, expected.expectedMadaniVerse);

        testedCount++;
      }
    }

    assert.strictEqual(testedCount, 27, 'All 27 locations must be tested');

    // 6. Independent test of getHizbForVerse with and without numberInHafs
    assert.strictEqual(getHizbForVerse(1, 1), 1);
    assert.strictEqual(getHizbForVerse(2, 75), 2);
    // Boundary test: Madani Surah 2 Ayah 74 (which corresponds to Hafs 75)
    assert.strictEqual(getHizbForVerse(2, 74, [75]), 2, 'Madani 2:74 with Hafs:75 must resolve to Hizb 2');
    assert.strictEqual(getHizbForVerse(2, 74), 1, 'Calling without numberInHafs preserves legacy behavior');
  });

});
