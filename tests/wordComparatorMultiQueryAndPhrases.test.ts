import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeUnifiedWordComparison,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  parseSearchQuery,
} from '../src/search';

const engine = getSharedSearchEngine();
const hafsCorpus = engine.getCorpus('hafs') as any;
const warshCorpus = engine.getCorpus('warsh') as any;

test('1. Single input with / separator executes independent sub-queries and deduplicates results', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / الرحمن / الرحيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all'
  );

  assert.deepEqual(report.words, ['الله', 'الرحمن', 'الرحيم']);
  assert.equal(report.singleStats.length, 3);
  assert.ok(report.singleStats[0].totalOccurrences > 2000);
  assert.equal(report.singleStats[1].totalOccurrences, 45);
  assert.ok(report.singleStats[2].totalOccurrences > 25);

  // Deduplication check: no ayah may appear more than once in matchingAyahs
  const ayahKeys = report.matchingAyahs.map(ay => `${ay.surahNumber}:${ay.verseNumber}`);
  assert.equal(new Set(ayahKeys).size, ayahKeys.length, 'Every matching ayah must appear at most once');

  // Al-Fatiha 1:1 and 1:3 match multiple queries yet appear once with all matching query identities
  const fatiha1 = report.matchingAyahs.find(ay => ay.surahNumber === 1 && ay.verseNumber === 1)!;
  assert.ok(fatiha1);
  assert.deepEqual(Object.keys(fatiha1.matchedWords), ['الله', 'الرحمن', 'الرحيم']);
  assert.equal(fatiha1.matchedSlots?.[0].length, 1);
  assert.equal(fatiha1.matchedSlots?.[1].length, 1);
  assert.equal(fatiha1.matchedSlots?.[2].length, 1);
});

test('2. Consecutive multi-word phrases preserve strict order, adjacency, and word boundaries without splitting', () => {
  // Valid consecutive phrases
  const basmalahReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['بسم الله الرحمن الرحيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  assert.deepEqual(basmalahReport.words, ['بسم الله الرحمن الرحيم']);
  assert.equal(basmalahReport.singleStats.length, 1, 'Phrase must NOT be decomposed into 4 independent word queries');
  assert.equal(basmalahReport.singleStats[0].totalOccurrences, 2);
  assert.deepEqual(
    basmalahReport.matchingAyahs.map(a => `${a.surahNumber}:${a.verseNumber}`),
    ['1:1', '27:30']
  );

  const hamdReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['الحمد لله رب العالمين'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  assert.deepEqual(hamdReport.words, ['الحمد لله رب العالمين']);
  assert.equal(hamdReport.singleStats.length, 1);
  assert.equal(hamdReport.singleStats[0].totalOccurrences, 4);

  // Partial vs whole_word on multi-word phrase respects outer word boundaries
  const hamdPartial = computeUnifiedWordComparison(
    hafsCorpus,
    ['الحمد لله رب العالمين'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );
  assert.equal(hamdPartial.singleStats[0].totalOccurrences, 6, 'Partial includes وَٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ');

  const qalaLahuWhole = computeUnifiedWordComparison(
    hafsCorpus,
    ['قال له'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const qalaLahuPartial = computeUnifiedWordComparison(
    hafsCorpus,
    ['قال له'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );
  assert.ok(qalaLahuPartial.singleStats[0].totalOccurrences > qalaLahuWhole.singleStats[0].totalOccurrences);
  assert.ok(qalaLahuWhole.singleStats[0].totalOccurrences > 0);

  // Reordered or non-consecutive scattered words must NEVER match as the phrase
  for (const invalidOrderOrScattered of [
    'العالمين رب لله الحمد',
    'الرحيم الرحمن الله بسم',
    'بسم الرحمن',
    'لله العالمين',
  ]) {
    const res = computeUnifiedWordComparison(
      hafsCorpus,
      [invalidOrderOrScattered],
      'orthographic',
      { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
      'hafs'
    );
    assert.equal(
      res.singleStats[0].totalOccurrences,
      0,
      `"${invalidOrderOrScattered}" must not match reordered or non-adjacent words`
    );
  }
});

test('3. Mixed single words + phrases inside one input box preserve source identities and avoid duplicate ayahs', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );

  assert.deepEqual(report.words, ['الله', 'بسم الله الرحمن الرحيم', 'الرحمن']);
  assert.equal(report.singleStats.length, 3);
  assert.equal(report.singleStats[1].totalOccurrences, 2);

  // Ensure matchingAyahs is strictly deduplicated across all 3 queries
  const keys = report.matchingAyahs.map(a => `${a.surahNumber}:${a.verseNumber}`);
  assert.equal(new Set(keys).size, keys.length);

  // Overlapping match ayahs (1:1 and 27:30) appear ONCE and retain ALL 3 query identities
  for (const [surah, verse] of [
    [1, 1],
    [27, 30],
  ] as const) {
    const matchesForAyah = report.matchingAyahs.filter(
      a => a.surahNumber === surah && a.verseNumber === verse
    );
    assert.equal(matchesForAyah.length, 1, `${surah}:${verse} must appear exactly once`);
    const ay = matchesForAyah[0];
    assert.deepEqual(Object.keys(ay.matchedWords), [
      'الله',
      'بسم الله الرحمن الرحيم',
      'الرحمن',
    ]);
    assert.equal(ay.matchedSlots?.[0].length, 1); // الله
    assert.equal(ay.matchedSlots?.[1].length, 4); // بسم الله الرحمن الرحيم (4 tokens)
    assert.equal(ay.matchedSlots?.[2].length, 1); // الرحمن

    // Overlapping tokens: token index 1 (ٱللَّهِ) is present in BOTH slot 0 and slot 1;
    // token index 2 (ٱلرَّحْمَٰنِ) is present in BOTH slot 1 and slot 2.
    assert.equal(ay.matchedSlots![0][0].wordIndex, ay.matchedSlots![1][1].wordIndex);
    assert.equal(ay.matchedSlots![2][0].wordIndex, ay.matchedSlots![1][2].wordIndex);
  }

  // Co-occurrences work across mixed word × phrase pairs
  assert.equal(report.cooccurrences.length, 3);
  const allahWithBasmalah = report.cooccurrences.find(
    c => c.wordA === 'الله' && c.wordB === 'بسم الله الرحمن الرحيم'
  )!;
  assert.equal(allahWithBasmalah.sharedAyahCount, 2);
});

test('4. Active normalization, written harakat constraints, and matchScope are respected in mixed queries', () => {
  // Valid vocalized mixed query matches; wrong harakah on phrase or word is excluded
  const right = computeUnifiedWordComparison(
    hafsCorpus,
    ['عَلِيم / بِسْمِ ٱللَّهِ'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const wrongPhraseHarakah = computeUnifiedWordComparison(
    hafsCorpus,
    ['عَلِيم / بُسْمِ ٱللَّهِ'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  assert.ok(right.singleStats[0].totalOccurrences > 100);
  assert.equal(right.singleStats[1].totalOccurrences, 3); // 1:1, 11:41, 27:30
  assert.equal(wrongPhraseHarakah.singleStats[0].totalOccurrences, right.singleStats[0].totalOccurrences);
  assert.equal(wrongPhraseHarakah.singleStats[1].totalOccurrences, 0);

  // Waqf pause mark inside phrase (2:255) keeps clean surface without double spaces or standalone waqf tokens
  const waqfPhraseReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['القيوم لا تأخذه سنة ولا نوم'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs'
  );
  assert.equal(waqfPhraseReport.matchingAyahs.length, 1);
  const kursiyAyah = waqfPhraseReport.matchingAyahs[0];
  const phraseItems = kursiyAyah.matchedSlots?.[0] || [];
  assert.equal(phraseItems.length, 6, 'Standalone waqf mark ۚ must not be counted as an extra word token');
  assert.ok(!phraseItems[0].tokenRaw.includes('  '), 'Cleaned phrase surface must not contain double spaces');

  // Mushaf Rasm mode works cleanly with mixed '/' word + phrase
  const rasmMixed = computeUnifiedWordComparison(
    hafsCorpus,
    ['ٱلله / بسم ٱلله ٱلرحمٰن ٱلرحيم / ٱلرحمٰن'],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [],
    DEFAULT_MUSHAF_RASM_RULES
  );
  assert.equal(rasmMixed.singleStats[1].totalOccurrences, 2);
  const rasmKeys = rasmMixed.matchingAyahs.map(a => `${a.surahNumber}:${a.verseNumber}`);
  assert.equal(new Set(rasmKeys).size, rasmKeys.length);

  // Warsh corpus isolation: Warsh Fatiha 1:1 is الحمد لله رب العالمين, while 27:30 has بسم الله الرحمن الرحيم
  const warshMixed = computeUnifiedWordComparison(
    warshCorpus,
    ['بسم الله الرحمن الرحيم / الحمد لله رب العالمين'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'warsh'
  );
  assert.equal(warshMixed.singleStats[0].totalOccurrences, 1);
  assert.ok(warshMixed.singleStats[1].totalOccurrences >= 4);
  assert.ok(
    warshMixed.matchingAyahs.some(
      a => a.surahNumber === 1 && a.verseNumber === 1 && Boolean(a.matchedWords['الحمد لله رب العالمين'])
    )
  );
});

test('5. Whitespace normalization, empty separator rejection, and phrase exclusion independence', () => {
  // Extra whitespace & tabs inside single input are normalized cleanly
  const clean = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs'
  );
  const messyWhitespace = computeUnifiedWordComparison(
    hafsCorpus,
    ['   الله   /    بسم    الله   الرحمن   الرحيم   /   الرحمن   '],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs'
  );
  assert.deepEqual(messyWhitespace.words, clean.words);
  assert.deepEqual(
    messyWhitespace.singleStats.map(s => s.totalOccurrences),
    clean.singleStats.map(s => s.totalOccurrences)
  );

  // Empty slash segments are safely rejected without crashing or running partial segments
  for (const invalidStr of ['/', '///', 'الله / / الرحمن', 'الله /', '/ الرحمن']) {
    const parsed = parseSearchQuery(invalidStr);
    assert.equal(parsed.kind, 'invalid');
    const invalidReport = computeUnifiedWordComparison(
      hafsCorpus,
      [invalidStr],
      'orthographic',
      DEFAULT_ORTHOGRAPHIC_RULES,
      'hafs'
    );
    assert.equal(invalidReport.words.length, 0);
    assert.equal(invalidReport.matchingAyahs.length, 0);
    assert.equal(invalidReport.invalidQueries?.length, 1);
  }

  // Excluding a phrase instance via its occurrenceId removes only that phrase occurrence while keeping overlapping 'الله' intact
  const fatiha1 = clean.matchingAyahs.find(a => a.surahNumber === 1 && a.verseNumber === 1)!;
  const basmalahOccId = fatiha1.matchedSlots![1][2].occurrenceId!;
  assert.equal(basmalahOccId, '1:1:0');
  const excludedPhraseReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [`slot:1::${basmalahOccId}`]
  );
  assert.equal(excludedPhraseReport.singleStats[1].totalOccurrences, 1);
  assert.equal(excludedPhraseReport.singleStats[0].totalOccurrences, clean.singleStats[0].totalOccurrences);
  const fatihaAfter = excludedPhraseReport.matchingAyahs.find(a => a.surahNumber === 1 && a.verseNumber === 1)!;
  assert.ok(fatihaAfter, '1:1 stays in results because slot 0 (الله) and slot 2 (الرحمن) still match');
  assert.equal(fatihaAfter.matchedSlots?.[0].length, 1);
  assert.equal(fatihaAfter.matchedSlots?.[1].length, 0);
  assert.equal(fatihaAfter.matchedSlots?.[2].length, 1);
});

test('6. WordComparatorLab uses existing unified search pipeline with multi-query UI attribution', () => {
  const labCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/WordComparatorLab.tsx'),
    'utf8'
  );

  assert.ok(labCode.includes('computeUnifiedWordComparison'));
  assert.ok(labCode.includes('parseSearchQuery'));
  assert.ok(labCode.includes('TokenSlotEntry'));
  assert.ok(labCode.includes('الاستعلامات المستقلة'));
  assert.ok(labCode.includes('طابق هذا الموضع'));
  assert.ok(labCode.includes('getMarkTitle'));
});
