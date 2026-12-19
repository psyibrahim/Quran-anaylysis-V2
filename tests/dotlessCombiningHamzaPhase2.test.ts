import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeTextForStatisticalStandard,
  findStandardsMatchesInText,
  searchCorpusWithStandard,
} from '../src/utils/standardsSearchEngine';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
} from '../src/utils/statisticalStandardsEngine';
import { getSharedSearchEngine } from '../src/search/searchEngine';

const hafsCorpus = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/data/quranCorpus.json'), 'utf8')
);
const warshCorpus = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/data/madani/quranCorpus_madani.json'), 'utf8')
);

function getAyahText(corpus: any, surahNumber: number, ayahNumber: number): string {
  const surahs = Array.isArray(corpus) ? corpus : corpus.surahs;
  const surah = surahs.find((s: any) => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} must exist`);
  const ayah = surah.ayahs.find((a: any) => a.numberInSurah === ayahNumber);
  assert.ok(ayah, `Ayah ${surahNumber}:${ayahNumber} must exist`);
  return ayah.textUthmani;
}

const DOTLESS_DISTINCT = {
  forceDotless: true,
  dotlessMatchMode: 'reader_dotless' as const,
  standaloneHamzaMode: 'distinct' as const,
};

const DOTLESS_PROFILE_HAMZA = {
  forceDotless: true,
  dotlessMatchMode: 'reader_dotless' as const,
  standaloneHamzaMode: 'profile' as const,
};

test('1. U+0654 / U+0655 / U+0621 are omitted in dotless search regardless of standaloneHamzaMode (Hafs & Warsh)', () => {
  // Normalization: hamza forms are omitted while base letters remain intact
  assert.equal(
    normalizeTextForStatisticalStandard('تَسْـَٔلُوا', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    'ٮسلوا'
  );
  assert.equal(
    normalizeTextForStatisticalStandard('فَٱدَّٰرَْٰٔتُمْ', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    'ڡادرٮم'
  );
  assert.equal(
    normalizeTextForStatisticalStandard('أَفْـِٔدَتَهُمْ', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    normalizeTextForStatisticalStandard('أَفْـِٕدَتَهُمْ', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text
  );
  assert.equal(
    normalizeTextForStatisticalStandard('شَيْـًۭٔا', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    'سىا'
  );
  assert.equal(
    normalizeTextForStatisticalStandard('اَ۬لنَّبِيٓـِٕۧنَ', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    'الٮٮىىں'
  );

  // Hafs & Warsh exact counts under full hamza omission
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'شيا', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 133);
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'شيا', DOTLESS_CATEGORIES_PROFILE, { ...DOTLESS_DISTINCT, boundaryMode: 'whole_word' }).totalMatches,
    77
  );
  assert.equal(searchCorpusWithStandard(warshCorpus, 'شيا', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 133);
  assert.equal(
    searchCorpusWithStandard(warshCorpus, 'شيا', DOTLESS_CATEGORIES_PROFILE, { ...DOTLESS_DISTINCT, boundaryMode: 'whole_word' }).totalMatches,
    77
  );

  assert.equal(searchCorpusWithStandard(hafsCorpus, 'أنبءوني', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'انبوني', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1);
  assert.equal(searchCorpusWithStandard(warshCorpus, 'أنبءوني', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1);
  assert.equal(searchCorpusWithStandard(warshCorpus, 'انبوني', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1);

  assert.equal(searchCorpusWithStandard(warshCorpus, 'النبيءين', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 13);
  assert.equal(searchCorpusWithStandard(warshCorpus, 'النبيين', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 13);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'النبيءين', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 13);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'النبيين', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 13);

  // Hafs 2:72 فَٱدَّٰرَْٰٔتُمْ matches فادرتم, and رٮ = 1748 (includes 2:72 + 12:2 & 43:3 قُرْءَٰنًا)
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'فَٱدَّٰرَْٰٔتُمْ', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'فادرتم', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'رٮ', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1748);
  assert.equal(searchCorpusWithStandard(warshCorpus, 'رٮ', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, 1748);
  assert.equal(findStandardsMatchesInText(getAyahText(hafsCorpus, 2, 72), 'رب', DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).length, 1);
});

test('2. Seatless hamza-bearing words now unify with their hamza-free dotless forms', () => {
  const eqPairs: Array<[string, string]> = [
    ['لِيَسُٓـُٔوا', 'لَيْسُوا'],
    ['يَتَّكِـُٔونَ', 'يَبْكُونَ'],
    ['ٱخْسَـُٔوا', 'أَحَسُّوا'],
    ['يَسْـَٔلُكَ', 'يَسْلُكُ'],
    ['بِـَٔالِ', 'بَالُ'],
    ['اَ۬لنَّبِيٓـِٕۧنَ', 'النبيين'],
    ['خَطِيٓـَٔةً', 'خطية'],
    ['تَسْـَٔلُوا', 'تسلوا'],
    ['أَنۢبِـُٔونِى', 'انبوني'],
    ['شَيْـًۭٔا', 'شيا'],
    ['فَٱدَّٰرَْٰٔتُمْ', 'فادرتم'],
  ];
  for (const [withHamza, withoutHamza] of eqPairs) {
    const a = normalizeTextForStatisticalStandard(withHamza, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text;
    const b = normalizeTextForStatisticalStandard(withoutHamza, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text;
    assert.equal(a, b, `Expected unified dotless keys for '${withHamza}' ('${a}') vs '${withoutHamza}' ('${b}')`);
  }
});

test('3. Composite seats (و/ي/ے + tatweel* + U+0654/U+0655) keep their base letters and match ؤ/ئ counterparts in Warsh', () => {
  const eqPairs: Array<[string, string, string]> = [
    ['اِ۪مْرِےٕٖ', 'امرئ', 'امرى'],
    ['شَٰطِےِٕ', 'شطئ', 'سطى'],
    ['اَ۬لسَّيِّےِٕ', 'السيئ', 'السىى'],
    ['اُ۬لسَّيِّےـُٔ', 'السيئ', 'السىى'],
    ['اِ۬للُّؤْلُوِٕ', 'اللؤلؤ', 'اللولو'],
    ['سَيِّيـَٔةٗ', 'سيئة', 'سىىه'],
    ['جِيـْٔنَا', 'جئنا', 'حىٮا'],
    ['شِيـْٔتُم', 'شئتم', 'سىٮم'],
    ['يَسْتَهْزِےـُٔ', 'يستهزئ', 'ىسٮهرى'],
  ];
  for (const [uthmani, dotted, expected] of eqPairs) {
    const nu = normalizeTextForStatisticalStandard(uthmani, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text;
    const nd = normalizeTextForStatisticalStandard(dotted, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text;
    assert.equal(nu, expected, `${uthmani} should normalize to ${expected}`);
    assert.equal(nd, expected, `${dotted} should normalize to ${expected}`);
  }

  const expectedCounts: Array<[string, number, number]> = [
    ['سيئة', 23, 13],
    ['جئنا', 45, 4],
    ['شئتم', 11, 5],
    ['امرئ', 16, 13],
    ['شطئ', 14, 1],
    ['السيئ', 12, 2],
    ['اللؤلؤ', 2, 1],
    ['يستهزئ', 1, 1],
  ];
  for (const [q, tot, ww] of expectedCounts) {
    assert.equal(searchCorpusWithStandard(warshCorpus, q, DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT).totalMatches, tot);
    assert.equal(
      searchCorpusWithStandard(warshCorpus, q, DOTLESS_CATEGORIES_PROFILE, { ...DOTLESS_DISTINCT, boundaryMode: 'whole_word' }).totalMatches,
      ww
    );
  }
});

test('4. Highlight UTF-16 slices stay exact for composite seats, deleted hamza marks, and partial queries', () => {
  const cases: Array<[any, number, number, string, string]> = [
    [hafsCorpus, 2, 72, 'فادرتم', 'فَٱدَّٰرَْٰٔتُمْ'],
    [hafsCorpus, 2, 48, 'شيا', 'شَيْـًۭٔا'],
    [hafsCorpus, 2, 108, 'تسلوا', 'تَسْـَٔلُوا۟'],
    [hafsCorpus, 6, 110, 'أفءدتهم', 'أَفْـِٔدَتَهُمْ'],
    [warshCorpus, 6, 111, 'أفءدتهم', 'أَفْـِٕدَتَهُمْ'],
    [warshCorpus, 2, 60, 'النبيين', 'اَ۬لنَّبِيٓـِٕۧنَ'],
    [warshCorpus, 2, 80, 'سيئة', 'سَيِّيـَٔةٗ'],
    [warshCorpus, 2, 80, 'سيئ', 'سَيِّيـَٔ'],
    [warshCorpus, 24, 11, 'امرئ', 'اِ۪مْرِےٕٖ'],
    [warshCorpus, 28, 30, 'شطئ', 'شَٰطِےِٕ'],
    [warshCorpus, 35, 43, 'السيئ', 'اَ۬لسَّيِّےِٕ'],
    [warshCorpus, 56, 25, 'اللؤلؤ', 'اِ۬للُّؤْلُوِٕ'],
    [warshCorpus, 2, 14, 'يستهزئ', 'يَسْتَهْزِےـُٔ'],
  ];
  for (const [corpus, s, a, query, expectedSlice] of cases) {
    const raw = getAyahText(corpus, s, a);
    const spans = findStandardsMatchesInText(raw, query, DOTLESS_CATEGORIES_PROFILE, DOTLESS_DISTINCT);
    assert.ok(spans.length >= 1, `Expected hit for ${query} in ${s}:${a}`);
    assert.equal(spans[0].matchedSlice, expectedSlice, `Unexpected slice for ${query} in ${s}:${a}`);
    assert.equal(raw.slice(spans[0].rawStart, spans[0].rawEnd), spans[0].matchedSlice);
  }
});

test('5. standaloneHamzaMode=profile and distinct behave identically in dotless search (all hamza omitted)', () => {
  for (const word of ['تَسْـَٔلُوا', 'فَٱدَّٰرَْٰٔتُمْ', 'شَيْـًۭٔا', 'سماء', 'قُرْءَٰنًا']) {
    assert.equal(
      normalizeTextForStatisticalStandard(word, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'profile', true).text,
      normalizeTextForStatisticalStandard(word, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text
    );
  }
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'رٮ', DOTLESS_CATEGORIES_PROFILE, DOTLESS_PROFILE_HAMZA).totalMatches, 1748);
  assert.equal(searchCorpusWithStandard(warshCorpus, 'رٮ', DOTLESS_CATEGORIES_PROFILE, DOTLESS_PROFILE_HAMZA).totalMatches, 1748);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'فادرتم', DOTLESS_CATEGORIES_PROFILE, DOTLESS_PROFILE_HAMZA).totalMatches, 1);
});

test('6. Non-dotless standards, orthographic search, and mushaf_rasm search remain unchanged', () => {
  assert.equal(
    normalizeTextForStatisticalStandard('فَٱدَّٰرَْٰٔتُمْ', BASELINE_STANDARD_PROFILE, 'category', 'profile', false).text,
    'فادرتم'
  );
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'فادرتم', BASELINE_STANDARD_PROFILE, { forceDotless: false }).totalMatches, 1);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'تسلوا', BASELINE_STANDARD_PROFILE, { forceDotless: false }).totalMatches, 4);
  assert.equal(searchCorpusWithStandard(hafsCorpus, 'شيا', BASELINE_STANDARD_PROFILE, { forceDotless: false }).totalMatches, 288);
  assert.equal(searchCorpusWithStandard(warshCorpus, 'النبيين', BASELINE_STANDARD_PROFILE, { forceDotless: false }).totalMatches, 13);

  const hafsEngine = getSharedSearchEngine('hafs');
  const warshEngine = getSharedSearchEngine('warsh');
  assert.equal(warshEngine.search('\u0655', { reading: 'warsh', mode: 'orthographic' }).totalMatches, 37);
  assert.equal(hafsEngine.search('فَٱدَّٰرَْٰٔتُمْ', { reading: 'hafs', mode: 'mushaf_rasm' }).totalMatches, 1);
  assert.equal(hafsEngine.search('فادرتم', { reading: 'hafs', mode: 'mushaf_rasm' }).totalMatches, 0);
  assert.equal(warshEngine.search('اِ۪مْرِےٕٖ', { reading: 'warsh', mode: 'mushaf_rasm' }).totalMatches, 5);
  assert.equal(hafsEngine.search('رٮ', { reading: 'hafs', mode: 'mushaf_rasm' }).totalMatches, 0);

  assert.equal(hafsEngine.search('رٮ', { reading: 'hafs', dotlessSearch: true }).totalMatches, 1748);
  assert.equal(warshEngine.search('رٮ', { reading: 'warsh', dotlessSearch: true }).totalMatches, 1748);
});
