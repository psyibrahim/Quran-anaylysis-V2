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
import { computeSurahFrequencyProfile } from '../src/utils/surahFrequencyCalculator';
import { computeHizbFrequencyProfile } from '../src/utils/hizbFrequencyCalculator';

const engine = getSharedSearchEngine();
const hafsCorpus = engine.getCorpus('hafs') as any;
const warshCorpus = engine.getCorpus('warsh') as any;

test('1. Scenario 1: Single input box with "/" ("كتاب / كتب") forms ONE QueryGroup with 2 QueryItems and unified group stats', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب / كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all'
  );

  assert.deepEqual(report.words, ['كتاب / كتب']);
  assert.equal(report.singleStats.length, 1, 'Must produce ONE group row in singleStats');
  assert.equal(report.cooccurrences.length, 0, 'Items in the same group must NOT form cross-group cooccurrence rows');

  assert.ok(report.session);
  assert.equal(report.session.queryGroups.length, 1);
  assert.equal(report.session.queryGroups[0].items.length, 2);
  assert.deepEqual(report.session.queryGroups[0].items.map(i => i.rawQuery), ['كتاب', 'كتب']);

  const groupStat = report.singleStats[0];
  assert.equal(groupStat.totalMatches, 70);
  assert.equal(groupStat.uniquePositionsCount, 70);
  assert.equal(groupStat.totalOccurrences, 70);
  assert.equal(groupStat.overlappingPositionsCount, 0);
  assert.equal(groupStat.ayahCount, 67);

  const items = groupStat.items!;
  assert.equal(items.length, 2);
  assert.equal(items[0].query, 'كتاب');
  assert.equal(items[0].totalMatches, 47);
  assert.equal(items[0].ayahCount, 46);
  assert.equal(items[1].query, 'كتب');
  assert.equal(items[1].totalMatches, 23);
  assert.equal(items[1].ayahCount, 21);

  // Every matching ayah must appear at most once
  const ayahKeys = report.matchingAyahs.map(ay => `${ay.surahNumber}:${ay.verseNumber}`);
  assert.equal(new Set(ayahKeys).size, ayahKeys.length);
  assert.equal(report.matchingAyahs.length, 67);
});

test('2. Scenario 2: Comparing two boxes (group1: "كتاب / كتب", group2: "قرآن") yields true group-to-group comparison & cooccurrence', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب / كتب', 'قرآن'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs',
    'all'
  );

  assert.deepEqual(report.words, ['كتاب / كتب', 'قرآن']);
  assert.equal(report.singleStats.length, 2);
  assert.equal(report.cooccurrences.length, 1);

  const pair = report.cooccurrences[0];
  assert.equal(pair.wordA, 'كتاب / كتب');
  assert.equal(pair.wordB, 'قرآن');
  assert.equal(pair.slotA, 0);
  assert.equal(pair.slotB, 1);
  assert.ok(pair.sharedAyahCount > 0, 'Group 1 (كتاب / كتب) and Group 2 (قرآن) share verses (e.g. 10:37, 15:1, 41:3)');
  assert.equal(
    pair.sharedAyahCount,
    report.matchingAyahs.filter(
      ay => (ay.matchedSlots?.[0]?.length || 0) > 0 && (ay.matchedSlots?.[1]?.length || 0) > 0
    ).length
  );
});

test('3. Scenario 3: Single consecutive phrase ("بسم الله الرحمن الرحيم") preserves strict order & accurate Surah/Hizb sums', () => {
  const basmalahReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['بسم الله الرحمن الرحيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  assert.deepEqual(basmalahReport.words, ['بسم الله الرحمن الرحيم']);
  assert.equal(basmalahReport.singleStats.length, 1);
  assert.equal(basmalahReport.singleStats[0].totalOccurrences, 2);
  assert.deepEqual(
    basmalahReport.matchingAyahs.map(a => `${a.surahNumber}:${a.verseNumber}`),
    ['1:1', '27:30']
  );

  // Mathematical sum invariants across Surah (114) and Hizb (60) simulators must equal 2 (NOT 8 tokens!)
  const surahSummary = computeSurahFrequencyProfile(
    basmalahReport.matchingAyahs,
    basmalahReport.words,
    hafsCorpus
  );
  const surahSum = surahSummary.wordProfiles[0].points.reduce((s, p) => s + p.totalCount, 0);
  assert.equal(surahSum, 2, '114-Surah simulator must sum to 2 phrase occurrences, not 8 tokens');

  const hizbSummary = computeHizbFrequencyProfile(
    basmalahReport.matchingAyahs,
    basmalahReport.words,
    hafsCorpus
  );
  const hizbSum = hizbSummary.wordProfiles[0].points.reduce((s, p) => s + p.totalCount, 0);
  assert.equal(hizbSum, 2, '60-Hizb simulator must sum to 2 phrase occurrences, not 8 tokens');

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

test('4. Scenarios 4 & 9: Mixed ("الله / بسم الله الرحمن الرحيم / الرحمن") inside 1 box separates totalMatches vs uniquePositionsCount', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );

  assert.deepEqual(report.words, ['الله / بسم الله الرحمن الرحيم / الرحمن']);
  assert.equal(report.singleStats.length, 1);

  const grp = report.singleStats[0];
  const items = grp.items!;
  assert.equal(items.length, 3);
  assert.equal(items[0].query, 'الله');
  assert.equal(items[0].totalMatches, 2155);
  assert.equal(items[1].query, 'بسم الله الرحمن الرحيم');
  assert.equal(items[1].totalMatches, 2);
  assert.equal(items[2].query, 'الرحمن');
  assert.equal(items[2].totalMatches, 45);

  // Total raw item-level matches = 2155 + 2 + 45 = 2202
  assert.equal(grp.totalMatches, 2202);
  // Basmalah span in 1:1 & 27:30 overlaps both 'الله' (1 each) and 'الرحمن' (1 each) -> 4 overlapped spans
  assert.equal(grp.uniquePositionsCount, 2198);
  assert.equal(grp.overlappingPositionsCount, 4);
  assert.equal(grp.totalOccurrences, 2198);
  assert.equal(
    (grp.uniqueMeccanPositionsCount ?? 0) + (grp.uniqueMedinanPositionsCount ?? 0),
    grp.uniquePositionsCount
  );

  // Deduplication check: 1:1 and 27:30 appear ONCE and retain ALL 3 item identities
  const keys = report.matchingAyahs.map(a => `${a.surahNumber}:${a.verseNumber}`);
  assert.equal(new Set(keys).size, keys.length);

  for (const [surah, verse] of [
    [1, 1],
    [27, 30],
  ] as const) {
    const matchesForAyah = report.matchingAyahs.filter(
      a => a.surahNumber === surah && a.verseNumber === verse
    );
    assert.equal(matchesForAyah.length, 1, `${surah}:${verse} must appear exactly once`);
    const ay = matchesForAyah[0];
    assert.ok(ay.itemMatchesInAyah);
    assert.equal(ay.itemMatchesInAyah['0:0'].length, 1); // الله
    assert.equal(ay.itemMatchesInAyah['0:1'].length, 4); // بسم الله الرحمن الرحيم (4 tokens)
    assert.equal(ay.itemMatchesInAyah['0:2'].length, 1); // الرحمن
    assert.equal(ay.groupTotalMatchesCount?.[0], 3);
    assert.equal(ay.groupUniquePositionsCount?.[0], 1, 'Basmalah span merges overlapped Allah + Al-Rahman into 1 physical span in this ayah');
  }

  // Surah simulator sum must strictly equal group.uniquePositionsCount (2198)
  const surahSummary = computeSurahFrequencyProfile(report.matchingAyahs, report.words, hafsCorpus);
  const surahSum = surahSummary.wordProfiles[0].points.reduce((s, p) => s + p.totalCount, 0);
  assert.equal(surahSum, 2198);
});

test('5. Scenario 5: partial vs whole_word on "كتاب / كتب" and consecutive phrases', () => {
  const wholeGroup = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب / كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const partialGroup = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب/كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );
  const partialFirstTrailingGroup = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب /كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );

  assert.equal(wholeGroup.singleStats[0].uniquePositionsCount, 70);
  assert.equal(wholeGroup.singleStats[0].ayahCount, 67);
  assert.equal(partialGroup.singleStats[0].uniquePositionsCount, 310);
  assert.equal(partialGroup.singleStats[0].ayahCount, 274);
  assert.equal(partialFirstTrailingGroup.singleStats[0].items![0].totalMatches, 230);
  assert.equal(partialFirstTrailingGroup.singleStats[0].items![1].totalMatches, 55);
  assert.equal(partialFirstTrailingGroup.singleStats[0].uniquePositionsCount, 285);

  const hamdWhole = computeUnifiedWordComparison(
    hafsCorpus,
    ['الحمد لله رب العالمين'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const hamdPartial = computeUnifiedWordComparison(
    hafsCorpus,
    ['الحمد لله رب العالمين'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );
  assert.equal(hamdWhole.singleStats[0].uniquePositionsCount, 4);
  assert.equal(hamdPartial.singleStats[0].uniquePositionsCount, 6);
});

test('6. Scenarios 6, 7 & 8: Written harakat constraints, waqf-crossing phrase (2:255), and Hafs vs Warsh fidelity', () => {
  // Written harakat constraints in word + phrase inside one QueryGroup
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
  assert.equal(right.singleStats[0].items![0].totalMatches, 106);
  assert.equal(right.singleStats[0].items![1].totalMatches, 3); // 1:1, 11:41, 27:30
  assert.equal(wrongPhraseHarakah.singleStats[0].items![0].totalMatches, 106);
  assert.equal(wrongPhraseHarakah.singleStats[0].items![1].totalMatches, 0);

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
  assert.equal(rasmMixed.singleStats[0].items![1].totalMatches, 2);
  const rasmKeys = rasmMixed.matchingAyahs.map(a => `${a.surahNumber}:${a.verseNumber}`);
  assert.equal(new Set(rasmKeys).size, rasmKeys.length);

  // Warsh vs Hafs differences
  const warshGroup = computeUnifiedWordComparison(
    warshCorpus,
    ['كتاب/كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'warsh'
  );
  assert.equal(warshGroup.singleStats[0].items![0].totalMatches, 257);
  assert.equal(warshGroup.singleStats[0].items![1].totalMatches, 53);

  const warshMixed = computeUnifiedWordComparison(
    warshCorpus,
    ['بسم الله الرحمن الرحيم / الحمد لله رب العالمين'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'warsh'
  );
  assert.equal(warshMixed.singleStats[0].items![0].totalMatches, 1); // only 27:30 in Warsh
  assert.equal(warshMixed.singleStats[0].items![1].totalMatches, 4);
  assert.ok(
    warshMixed.matchingAyahs.some(a => a.surahNumber === 1 && a.verseNumber === 1)
  );
});

test('7. Scenario 10: Item-scoped instance/variant exclusions, restorations, whitespace handling, and invalid slash rejection', () => {
  // Extra whitespace & tabs inside single input are normalized cleanly
  const clean = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const messyWhitespace = computeUnifiedWordComparison(
    hafsCorpus,
    ['   الله   /    بسم    الله   الرحمن   الرحيم   /   الرحمن   '],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  assert.deepEqual(messyWhitespace.words, clean.words);
  assert.equal(messyWhitespace.singleStats[0].uniquePositionsCount, clean.singleStats[0].uniquePositionsCount);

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

  // Excluding a phrase instance via group:0:item:1::1:1:0 removes ONLY item 1 in 1:1 while preserving item 0 ('الله') and item 2 ('الرحمن')
  const fatiha1 = clean.matchingAyahs.find(a => a.surahNumber === 1 && a.verseNumber === 1)!;
  const basmalahOccId = fatiha1.itemMatchesInAyah!['0:1'][0].occurrenceId!;
  assert.equal(basmalahOccId, '1:1:0');

  const excludedPhraseReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [],
    [`group:0:item:1::${basmalahOccId}`]
  );
  const exGrp = excludedPhraseReport.singleStats[0];
  assert.equal(exGrp.items![0].totalMatches, 2155, 'Item 0 (الله) must stay intact');
  assert.equal(exGrp.items![1].totalMatches, 1, 'Item 1 (Basmalah) must drop from 2 to 1');
  assert.equal(exGrp.items![2].totalMatches, 45, 'Item 2 (الرحمن) must stay intact');
  assert.equal(exGrp.totalMatches, 2201);
  assert.equal(exGrp.uniquePositionsCount, 2199, 'Removing Basmalah in 1:1 un-merges الله + الرحمن in 1:1 -> +1 unique position!');

  // Restoring (empty exclusions) matches baseline identically
  const restored = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [],
    []
  );
  assert.equal(restored.singleStats[0].uniquePositionsCount, clean.singleStats[0].uniquePositionsCount);
  assert.equal(restored.singleStats[0].totalMatches, clean.singleStats[0].totalMatches);

  // Item-scoped variant exclusion inside 'كتاب / كتب'
  const kitKatBase = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب / كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const firstVariantKitab = kitKatBase.singleStats[0].items![0].variants[0];
  const excludedVarReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب / كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [`group:0:item:0::${firstVariantKitab.surfaceClean}`],
    []
  );
  assert.equal(
    excludedVarReport.singleStats[0].items![0].totalMatches,
    47 - firstVariantKitab.count
  );
  assert.equal(
    excludedVarReport.singleStats[0].items![1].totalMatches,
    23,
    'Excluding variant on item 0 (كتاب) must NOT affect item 1 (كتب)'
  );
  assert.equal(
    excludedVarReport.singleStats[0].uniquePositionsCount,
    70 - firstVariantKitab.count
  );
});

test('8. WordComparatorLab preserves QueryGroup model and item-level controls in UI', () => {
  const labCode = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/WordComparatorLab.tsx'),
    'utf8'
  );

  assert.ok(labCode.includes('computeUnifiedWordComparison'));
  assert.ok(labCode.includes('parseSearchQuery'));
  assert.ok(labCode.includes('TokenSlotEntry'));
  assert.ok(labCode.includes('مجموعات المقارنة'));
  assert.ok(labCode.includes('المجموعة / العنصر'));
  assert.ok(labCode.includes('طابق هذا الموضع'));
  assert.ok(labCode.includes('getMarkTitle'));
});
