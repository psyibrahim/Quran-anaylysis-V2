import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  normalizeOrthographicText,
} from '../src/search';
import { evaluateCentralQuery } from '../src/search/queryMatchAggregation';

const engine = getSharedSearchEngine();

test('Phase 8 Fix 1: Plural -āt nouns with dagger alif never collide with OPEN_TAA_UTHMANI_BASES', () => {
  const cases: Array<[string, string]> = [
    ['بَقَرَٰتٍۢ', 'بقرات'],
    ['جَنَّٰتٍۢ', 'جنات'],
    ['جَنَّٰتٌۭ', 'جنات'],
    ['جَنَّٰتِ', 'جنات'],
    ['جَنَّٰتُ', 'جنات'],
    ['كَلِمَٰتٍۢ', 'كلمات'],
    ['كَلِمَٰتُ', 'كلمات'],
    ['بِكَلِمَٰتٍۢ', 'بكلمات'],
    ['لِكَلِمَٰتِ', 'لكلمات'],
    ['وَٱلْبَٰقِيَٰتُ', 'والباقيات'],
  ];

  for (const [raw, expected] of cases) {
    const actual = normalizeOrthographicText(raw, DEFAULT_ORTHOGRAPHIC_RULES).text;
    assert.equal(actual, expected, `${raw} should normalize to "${expected}", got "${actual}"`);
  }

  // True singular Uthmani open-taa nouns remain mapped to ة
  assert.equal(normalizeOrthographicText('وَجَنَّتُ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'وجنة');
  assert.equal(normalizeOrthographicText('كَلِمَتُ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'كلمة');
  assert.equal(normalizeOrthographicText('رَحْمَتَ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'رحمة');
  assert.equal(normalizeOrthographicText('بَقِيَّتُ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'بقية');

  // Whole-word corpus search recovers all previously missing plurals
  const wholeHafs = (q: string) =>
    engine.search(q, {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: { matchScope: 'whole_word' },
    }).totalMatches;
  const wholeWarsh = (q: string) =>
    engine.search(q, {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: { matchScope: 'whole_word' },
    }).totalMatches;

  assert.equal(wholeHafs('جنات'), 62);
  assert.equal(wholeWarsh('جنات'), 62);
  assert.equal(wholeHafs('بقرات'), 2);
  assert.equal(wholeWarsh('بقرات'), 2);
  assert.equal(wholeHafs('والباقيات'), 2);
  assert.equal(wholeWarsh('والباقيات'), 2);
  // Authentic Hafs/Warsh reading difference: كَلِمَتُ (singular) vs كَلِمَٰتُ (plural)
  assert.equal(wholeHafs('كلمات'), 3);
  assert.equal(wholeWarsh('كلمات'), 7);
  assert.equal(wholeHafs('كلمة'), 23);
  assert.equal(wholeWarsh('كلمة'), 19);
  assert.equal(wholeHafs('كلمات') + wholeHafs('كلمة'), wholeWarsh('كلمات') + wholeWarsh('كلمة'));
});

test('Phase 8 Fix 1b: Past-tense verb لَّعَنَتْ (Hafs 7:38) / لَّعَنَتُ (Warsh 7:36) is not converted to noun لعنة', () => {
  assert.equal(normalizeOrthographicText('لَّعَنَتْ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'لعنت');
  assert.equal(normalizeOrthographicText('لَّعَنَتُ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'لعنت');
  assert.equal(normalizeOrthographicText('لَعْنَتَ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'لعنة');
  assert.equal(normalizeOrthographicText('لَّعْنَتُ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'لعنة');

  const nounHafs = engine.search('لعنة', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { matchScope: 'whole_word' },
  });
  const nounWarsh = engine.search('لعنة', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: { matchScope: 'whole_word' },
  });
  assert.equal(nounHafs.totalMatches, 9);
  assert.equal(nounWarsh.totalMatches, 9);
  assert.equal(
    nounHafs.matches.some(m => m.surahNumber === 7 && m.ayahNumber === 38),
    false,
    'Verb لَّعَنَتْ in Hafs 7:38 must not be returned when searching noun لعنة'
  );
  assert.equal(
    nounWarsh.matches.some(m => m.surahNumber === 7 && m.ayahNumber === 36),
    false,
    'Verb لَّعَنَتُ in Warsh 7:36 must not be returned when searching noun لعنة'
  );

  const verbHafs = engine.search('لَعَنَتْ', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { matchScope: 'whole_word' },
  });
  assert.equal(verbHafs.totalMatches, 1);
  assert.equal(verbHafs.matches[0].surahNumber, 7);
  assert.equal(verbHafs.matches[0].ayahNumber, 38);
});

test('Phase 8 Fix 2: Warsh word-final mim al-jam sila small high waw (U+06E5) does not append literal و', () => {
  assert.equal(normalizeOrthographicText('عَلَيْهِمُۥٓ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'عليهم');
  assert.equal(normalizeOrthographicText('لَهُمُۥٓ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'لهم');
  assert.equal(normalizeOrthographicText('ءَآنذَرْتَهُمُۥٓ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'انذرتهم');

  const alayhimHafs = engine.search('عليهم', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { matchScope: 'whole_word' },
  });
  const alayhimWarsh = engine.search('عليهم', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: { matchScope: 'whole_word' },
  });
  const alayhimWawWarsh = engine.search('عليهمو', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: { matchScope: 'whole_word' },
  });
  assert.equal(alayhimHafs.totalMatches, 214);
  assert.equal(alayhimWarsh.totalMatches, 214);
  assert.equal(alayhimWawWarsh.totalMatches, 0);

  const lahumHafs = engine.search('لهم', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { matchScope: 'whole_word' },
  });
  const lahumWarsh = engine.search('لهم', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: { matchScope: 'whole_word' },
  });
  assert.equal(lahumHafs.totalMatches, 373);
  assert.equal(lahumWarsh.totalMatches, 373);
});

test('Phase 8 Fix 3: Warsh iqlab tanween (single haraka + U+06E2) matches explicit tanween queries', () => {
  const cases: Array<[string, number, number]> = [
    ['عَلِيمٌ', 100, 100],
    ['أَبَدًا', 28, 28],
    ['ءَايَٰتٍ', 10, 10],
    ['بِثَمَنٍ', 1, 1],
  ];

  for (const [query, expectedHafs, expectedWarsh] of cases) {
    const hafsRes = engine.search(query, {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: { ignoreDiacriticsAndMarks: false, matchScope: 'whole_word' },
    });
    const warshRes = engine.search(query, {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: { ignoreDiacriticsAndMarks: false, matchScope: 'whole_word' },
    });
    assert.equal(hafsRes.totalMatches, expectedHafs, `Hafs whole_word "${query}"`);
    assert.equal(warshRes.totalMatches, expectedWarsh, `Warsh whole_word "${query}"`);
  }
});

test('Phase 8 Invariant: Provenance slices, word indices, and deduplication counts stay exact', () => {
  const expectedByReading = {
    // Hafs: الله (2155) + بسم الله (3: 1:1, 11:41, 27:30)
    hafs: { raw: 2158, unique: 2155, ayahs: 1567 },
    // Warsh: الله (2153; excludes Fatiha 1:1 basmalah and 61:14 أَنصَارًا لِّلَّهِ) + بسم الله (2: 11:41, 27:30)
    // Unique ayahs differ due to Madani vs Kufi verse numbering.
    warsh: { raw: 2155, unique: 2153, ayahs: 1564 },
  } as const;

  for (const reading of ['hafs', 'warsh'] as const) {
    const expected = expectedByReading[reading];
    const agg = evaluateCentralQuery('الله / بسم الله', {
      mode: 'orthographic',
      reading,
      orthographicRules: { matchScope: 'whole_word' },
    });
    assert.equal(agg.totalRawItemMatches, expected.raw, `${reading} raw count`);
    assert.equal(agg.uniquePositionsCount, expected.unique, `${reading} unique positions`);
    assert.equal(agg.uniqueAyahsCount, expected.ayahs, `${reading} unique ayahs`);

    for (const m of agg.searchResultSet.matches) {
      assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
      assert.ok(m.matchedWordIndices.length >= 1);
    }
  }
});
