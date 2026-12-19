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
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  analyzeTextWithStandard,
} from '../src/utils/statisticalStandardsEngine';
import { getSharedSearchEngine } from '../src/search/searchEngine';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';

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

const DOTLESS_OPTS = {
  forceDotless: true,
  dotlessMatchMode: 'reader_dotless' as const,
};

test('1. All 9 hamza code points disappear from dotless normalization while base carriers remain intact', () => {
  const hamzaCodePoints = ['\u0621', '\u0654', '\u0655', '\u0623', '\u0625', '\u0622', '\u0671', '\u0624', '\u0626'];
  const profiles = [
    DOTLESS_CATEGORIES_PROFILE,
    BASELINE_STANDARD_PROFILE,
    INDEPENDENT_HAMZA_PROFILE,
    HAMZA_BY_SEAT_PROFILE,
  ];

  for (const profile of profiles) {
    // Pure deleted forms emit empty string
    for (const del of ['\u0621', '\u0654', '\u0655']) {
      assert.equal(
        normalizeTextForStatisticalStandard(del, profile, 'reader_dotless', 'distinct', true).text,
        '',
        `${profile.id}: U+${del.charCodeAt(0).toString(16).toUpperCase()} must be deleted`
      );
    }
    // Alef-hamza carriers retain base alef (ا)
    for (const alef of ['\u0623', '\u0625', '\u0622', '\u0671']) {
      assert.equal(
        normalizeTextForStatisticalStandard(alef, profile, 'reader_dotless', 'distinct', true).text,
        'ا',
        `${profile.id}: ${alef} must retain base ا`
      );
    }
    // Waw-hamza retains base waw (و)
    assert.equal(
      normalizeTextForStatisticalStandard('\u0624', profile, 'reader_dotless', 'distinct', true).text,
      'و'
    );
    // Yaa-hamza retains base dotless yaa (ى)
    assert.equal(
      normalizeTextForStatisticalStandard('\u0626', profile, 'reader_dotless', 'distinct', true).text,
      'ى'
    );

    // Combined full-corpus sanity string contains zero hamza glyphs
    const combined = normalizeTextForStatisticalStandard('ءأإآٱؤئٕٔ', profile, 'reader_dotless', 'distinct', true).text;
    assert.equal(combined, 'ااااوى');
    for (const cp of hamzaCodePoints) {
      assert.ok(!combined.includes(cp), `${profile.id}: normalized output must not contain ${cp}`);
    }
  }
});

test('2. Mandatory real-corpus examples across Hafs and Warsh (total & whole-word counts)', () => {
  const checks: Array<{ label: string; corpus: any; query: string; total: number; wholeWord: number }> = [
    // شيئاً (with ئ -> ىى) vs شيا (matches Uthmani شَيْـًۭٔا -> سىا)
    { label: 'Hafs', corpus: hafsCorpus, query: 'شيئاً', total: 1, wholeWord: 1 },
    { label: 'Warsh', corpus: warshCorpus, query: 'شيئاً', total: 1, wholeWord: 1 },
    { label: 'Hafs', corpus: hafsCorpus, query: 'شيا', total: 133, wholeWord: 77 },
    { label: 'Warsh', corpus: warshCorpus, query: 'شيا', total: 133, wholeWord: 77 },
    // نسياً -> ٮسىا contains partial سىا
    { label: 'Hafs', corpus: hafsCorpus, query: 'نسياً', total: 5, wholeWord: 3 },
    { label: 'Warsh', corpus: warshCorpus, query: 'نسياً', total: 5, wholeWord: 3 },
    // أنبءوني and انبوني unify completely
    { label: 'Hafs', corpus: hafsCorpus, query: 'أنبءوني', total: 1, wholeWord: 1 },
    { label: 'Hafs', corpus: hafsCorpus, query: 'انبوني', total: 1, wholeWord: 1 },
    { label: 'Warsh', corpus: warshCorpus, query: 'أنبءوني', total: 1, wholeWord: 1 },
    { label: 'Warsh', corpus: warshCorpus, query: 'انبوني', total: 1, wholeWord: 1 },
    // النبيءين and النبيين unify completely
    { label: 'Hafs', corpus: hafsCorpus, query: 'النبيءين', total: 13, wholeWord: 9 },
    { label: 'Hafs', corpus: hafsCorpus, query: 'النبيين', total: 13, wholeWord: 9 },
    { label: 'Warsh', corpus: warshCorpus, query: 'النبيءين', total: 13, wholeWord: 9 },
    { label: 'Warsh', corpus: warshCorpus, query: 'النبيين', total: 13, wholeWord: 9 },
    // Confirmed reversal of Phase 2 on 2:72 + 12:2 & 43:3 قُرْءَٰنًا
    { label: 'Hafs', corpus: hafsCorpus, query: 'فادرتم', total: 1, wholeWord: 1 },
    { label: 'Warsh', corpus: warshCorpus, query: 'فادرتم', total: 1, wholeWord: 1 },
    { label: 'Hafs', corpus: hafsCorpus, query: 'رٮ', total: 1748, wholeWord: 128 },
    { label: 'Warsh', corpus: warshCorpus, query: 'رٮ', total: 1748, wholeWord: 128 },
  ];

  for (const c of checks) {
    const tot = searchCorpusWithStandard(c.corpus, c.query, DOTLESS_CATEGORIES_PROFILE, DOTLESS_OPTS).totalMatches;
    const ww = searchCorpusWithStandard(c.corpus, c.query, DOTLESS_CATEGORIES_PROFILE, {
      ...DOTLESS_OPTS,
      boundaryMode: 'whole_word',
    }).totalMatches;
    assert.equal(tot, c.total, `${c.label} '${c.query}' totalMatches expected ${c.total}, got ${tot}`);
    assert.equal(ww, c.wholeWord, `${c.label} '${c.query}' whole_word expected ${c.wholeWord}, got ${ww}`);
  }

  // Partial query سىا explicitly matches inside نسياً (Hafs 19:23 & Warsh 19:22)
  const hafsMaryam = getAyahText(hafsCorpus, 19, 23);
  const warshMaryam = getAyahText(warshCorpus, 19, 22);
  const hafsSpans = findStandardsMatchesInText(hafsMaryam, 'سىا', DOTLESS_CATEGORIES_PROFILE, DOTLESS_OPTS);
  const warshSpans = findStandardsMatchesInText(warshMaryam, 'سىا', DOTLESS_CATEGORIES_PROFILE, DOTLESS_OPTS);
  assert.ok(hafsSpans.some((m) => m.matchedSlice === 'سْيًۭا'), 'Hafs 19:23 نَسْيًۭا must partially match سىا');
  assert.ok(warshSpans.some((m) => m.matchedSlice === 'سْياٗ'), 'Warsh 19:22 نِسْياٗ must partially match سىا');

  // Partial query رٮ matches inside قُرْءَٰنًا (Hafs 12:2 & 43:3)
  const hafsYusuf2 = getAyahText(hafsCorpus, 12, 2);
  const yusufSpans = findStandardsMatchesInText(hafsYusuf2, 'رٮ', DOTLESS_CATEGORIES_PROFILE, DOTLESS_OPTS);
  assert.equal(yusufSpans.length, 2, 'Hafs 12:2 must match رٮ in both قُرْءَٰنًا and عَرَبِيًّۭا');
  assert.ok(yusufSpans.every((m) => hafsYusuf2.slice(m.rawStart, m.rawEnd) === m.matchedSlice));
});

test('3. Exact rawStart / rawEnd highlight slices for leading, medial, composite, and trailing hamza', () => {
  const cases: Array<[any, number, number, string, string]> = [
    [hafsCorpus, 2, 48, 'شيا', 'شَيْـًۭٔا'],
    [hafsCorpus, 2, 31, 'انبوني', 'أَنۢبِـُٔونِى'],
    [hafsCorpus, 2, 72, 'فادرتم', 'فَٱدَّٰرَْٰٔتُمْ'],
    [hafsCorpus, 9, 102, 'شيئا', 'سَيِّئًا'],
    [warshCorpus, 2, 60, 'النبيين', 'اَ۬لنَّبِيٓـِٕۧنَ'],
    [warshCorpus, 2, 80, 'سيئة', 'سَيِّيـَٔةٗ'],
    [warshCorpus, 56, 25, 'اللؤلؤ', 'اِ۬للُّؤْلُوِٕ'],
    [warshCorpus, 24, 11, 'امرئ', 'اِ۪مْرِےٕٖ'],
  ];

  for (const [corpus, s, a, query, expectedSlice] of cases) {
    const raw = getAyahText(corpus, s, a);
    const spans = findStandardsMatchesInText(raw, query, DOTLESS_CATEGORIES_PROFILE, DOTLESS_OPTS);
    assert.ok(spans.length >= 1, `Expected match for '${query}' in ${s}:${a}`);
    assert.equal(spans[0].matchedSlice, expectedSlice);
    assert.equal(raw.slice(spans[0].rawStart, spans[0].rawEnd), spans[0].matchedSlice);
  }
});

test('4. Leading standalone hamza (ءَامَنُوا) preserves exact UTF-16 offset without corrupting highlight span', () => {
  const sample = 'وَقَالُوا ءَامَنَّا';
  const spans = findStandardsMatchesInText(sample, 'امنا', DOTLESS_CATEGORIES_PROFILE, DOTLESS_OPTS);
  assert.equal(spans.length, 1);
  assert.equal(sample.slice(spans[0].rawStart, spans[0].rawEnd), spans[0].matchedSlice);
  assert.ok(spans[0].matchedSlice.endsWith('مَنَّا'));
});

test('5. No unintended collisions for unrelated letters or double-yaa vs single-yaa base carriers', () => {
  // Base carriers stay distinct from single-letter forms (ئ->ى preserves length)
  assert.notEqual(
    normalizeTextForStatisticalStandard('شيئاً', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    normalizeTextForStatisticalStandard('شيا', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text
  );
  // Distinct non-hamza skeleton groups never collide
  assert.notEqual(
    normalizeTextForStatisticalStandard('سأل', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    normalizeTextForStatisticalStandard('صال', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text
  );
  assert.notEqual(
    normalizeTextForStatisticalStandard('مؤمن', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    normalizeTextForStatisticalStandard('ممن', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text
  );
  assert.notEqual(
    normalizeTextForStatisticalStandard('جئنا', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text,
    normalizeTextForStatisticalStandard('حنا', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'distinct', true).text
  );
});

test('6. Diacritics-free display, orthographic search, mushaf_rasm search, and statistical counting remain untouched', () => {
  // Diacritics-free display (dotlessDisplay.ts) still preserves hamza glyphs
  const displayNoTashkeel = transformQuranTextForDisplay('ءَامَنُوا شَيْـًٔا سَيِّئَةً قُرْءَٰنًا', {
    removeDots: false,
    stripTashkeel: true,
  }).text;
  assert.ok(displayNoTashkeel.includes('ء'), 'Diacritics-free display must keep ء');
  assert.ok(displayNoTashkeel.includes('ئ'), 'Diacritics-free display must keep ئ');

  // Statistical counting still counts hamza according to profile rules
  const stats = analyzeTextWithStandard('أَنۢبِـُٔونِى قُرْءَٰنًا', INDEPENDENT_HAMZA_PROFILE);
  assert.ok((stats.categoryCounts['hamza'] ?? 0) > 0, 'Statistical counting must remain untouched');

  // Orthographic and mushaf_rasm search engines remain completely isolated
  const hafsEngine = getSharedSearchEngine('hafs');
  const warshEngine = getSharedSearchEngine('warsh');
  assert.equal(warshEngine.search('\u0655', { reading: 'warsh', mode: 'orthographic' }).totalMatches, 37);
  assert.equal(hafsEngine.search('فَٱدَّٰرَْٰٔتُمْ', { reading: 'hafs', mode: 'mushaf_rasm' }).totalMatches, 1);
  assert.equal(hafsEngine.search('فادرتم', { reading: 'hafs', mode: 'mushaf_rasm' }).totalMatches, 0);
  assert.equal(hafsEngine.search('انبوني', { reading: 'hafs', mode: 'orthographic' }).totalMatches, 0);
  assert.equal(warshEngine.search('النبيين', { reading: 'warsh', mode: 'orthographic' }).totalMatches, 0);

  // Central reader dotless search applies the new rule symmetrically
  assert.equal(hafsEngine.search('انبوني', { reading: 'hafs', dotlessSearch: true }).totalMatches, 1);
  assert.equal(warshEngine.search('النبيين', { reading: 'warsh', dotlessSearch: true }).totalMatches, 13);
  assert.equal(hafsEngine.search('رٮ', { reading: 'hafs', dotlessSearch: true }).totalMatches, 1748);
  assert.equal(warshEngine.search('رٮ', { reading: 'warsh', dotlessSearch: true }).totalMatches, 1748);
});
