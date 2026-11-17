import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  normalizeOrthographicText,
} from '../src/search';
import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  executeGroupedComprehensiveSearch,
  getSharedOrthographicRepository,
} from '../src/labs/wordFrequencies';
import {
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';

const engine = getSharedSearchEngine();

test('Acceptance Matrix 1: Unvocalized query in partial vs whole_word respects Quranic word boundaries', () => {
  const partial = engine.search('عليم', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const whole = engine.search('عليم', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });

  // Partial matches prefixed forms such as ٱلْعَلِيمُ / بِعَلِيمٍ
  assert.ok(partial.totalMatches > whole.totalMatches);
  assert.ok(partial.matches.some(m => m.matchedSlice.startsWith('ٱلْ') || m.rawAyahText.slice(Math.max(0, m.rawMatchStart - 4), m.rawMatchEnd).includes('ٱلْ')));
  assert.ok(whole.totalMatches > 100);

  // Every whole_word match must correspond to a full word (no prefix/suffix outside matchedSlice)
  for (const m of whole.matches) {
    const tokens = engine.getVerseTokens(m.surahNumber, m.ayahNumber, 'hafs');
    assert.equal(m.matchedWordIndices.length, 1);
    const tok = tokens.find(t => t.wordIndex === m.matchedWordIndices[0]);
    assert.ok(tok);
    const normTok = normalizeOrthographicText(tok.rawText, DEFAULT_ORTHOGRAPHIC_RULES).text;
    assert.equal(normTok, 'عليم');
  }
});

test('Acceptance Matrix 2: Written harakat constraints (partial vocalization, full vocalization, wrong harakah)', () => {
  const sampleVerse = 'فَإِن تَابُوا۟ فَعَلِيمٌ بِهِمْ وَعَلَمٌ لَهُمْ وعليم بلا شكل';

  // Single harakah in query (لِ in علِيم) matches عَلِيمٌ, excludes عَلَمٌ and unvocalized عليم
  const partialSingle = engine.findMatchesInText(sampleVerse, 'علِيم', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  assert.equal(partialSingle.length, 1);
  assert.match(partialSingle[0].matchedSlice, /عَلِيم/);

  // Explicit fatha + kasra in whole_word matches فَعَلِيمٌ ONLY when partial, or عَلِيمٌ when standalone
  const vsStandalone = 'ذَٰلِكَ عَلِيمٌ وَهُوَ ٱلْعَلِيمُ وَعليْمٌ وَعليم';
  const wholeMultiHarakah = engine.findMatchesInText(vsStandalone, 'عَلِيم', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(wholeMultiHarakah.length, 1);
  assert.equal(wholeMultiHarakah[0].matchedSlice, 'عَلِيمٌ');

  const partialMultiHarakah = engine.findMatchesInText(vsStandalone, 'عَلِيم', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  // Matches standalone عَلِيمٌ and ٱلْعَلِيمُ, excludes وَعليْمٌ (missing fatha on ع and wrong sukun on ي? no missing kasra on ل) and unvocalized وَعليم
  assert.equal(partialMultiHarakah.length, 2);

  // Wrong harakah excludes all valid matches in both partial and whole_word
  for (const scope of ['partial', 'whole_word'] as const) {
    const wrongPartial = engine.findMatchesInText(vsStandalone, 'عُلِيم', {
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: scope },
    });
    assert.equal(wrongPartial.length, 0, `Wrong harakah must exclude match in ${scope}`);
  }

  // Real corpus test: عُلِيم has 0 occurrences in Hafs while عَلِيم matches hundreds
  const realRight = engine.search('عَلِيم', { mode: 'orthographic', reading: 'hafs' });
  const realWrong = engine.search('عُلِيم', { mode: 'orthographic', reading: 'hafs' });
  assert.ok(realRight.totalMatches > 150);
  assert.equal(realWrong.totalMatches, 0);
});

test('Acceptance Matrix 3: Multi-harakah shaddah + Unicode combining mark ordering invariance', () => {
  // \u0651\u064E (shaddah then fatha) vs \u064E\u0651 (fatha then shaddah)
  const orderShaddahFatha = 'عَل\u0651\u064Eمَ';
  const orderFathaShaddah = 'عَل\u064E\u0651مَ';
  const plainTarget = 'عَل\u0651\u064Eمَ عَلَ\u0645َ علم';

  const res1 = engine.findMatchesInText(plainTarget, orderShaddahFatha, {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  const res2 = engine.findMatchesInText(plainTarget, orderFathaShaddah, {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(res1.length, 1);
  assert.equal(res2.length, 1);
  assert.equal(res1[0].rawStart, res2[0].rawStart);
  assert.equal(res1[0].rawEnd, res2[0].rawEnd);

  // Real corpus check: both combining orders find the exact same count of ٱللَّهِ in Hafs
  const allahOrderA = engine.search('ٱلل\u0651\u064Eهِ', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  const allahOrderB = engine.search('ٱلل\u064E\u0651هِ', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.ok(allahOrderA.totalMatches > 800);
  assert.equal(allahOrderA.totalMatches, allahOrderB.totalMatches);

  // Shaddah required when written: اللَهِ (no shaddah in query) vs اللَّهِ (shaddah in query) against تَلَهِ (no shaddah)
  const shaddahVsPlain = 'تَلَهِ تَلَّهِ';
  assert.equal(
    engine.findMatchesInText(shaddahVsPlain, 'لَّهِ', {
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    }).length,
    1
  );
});

test('Acceptance Matrix 4: Quranic annotation/waqf/silent-zero marks do not masquerade as harakat', () => {
  // \u06DF (small high rounded zero) on فَشَرِبُوا۟ is NOT sukun (\u0652)
  assert.equal(
    engine.isTextMatch('فَشَرِبُوا۟', 'فَشَرِبُوْا', {
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES },
    }),
    false
  );
  // Real sukun \u0652 matches real sukun and unwritten sukun does not break match
  assert.equal(
    engine.isTextMatch('قُلْ هُوَ', 'قُلْ', {
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    }),
    true
  );
  // Waqf marks and small high annotation marks (ۭ, ۢ, ۖ) inside/after words do not block harakat match
  assert.equal(
    engine.isTextMatch('عَلِيمٌۭ ۖ وَعَلِيمٌۢ', 'عَلِيمٌ', {
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    }),
    true
  );
});

test('Acceptance Matrix 5: Multi-word phrases preserve word order, boundaries, and harakat in partial vs whole_word', () => {
  const synth = 'قَالَ هُمْ فِي قَالَ لَهُمْ وَلَهُ بِسْمِ ٱللَّهِ';

  const partialPhrase = engine.findMatchesInText(synth, 'قال له', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  assert.equal(partialPhrase.length, 1, 'Partial phrase matches inside قَالَ لَهُمْ');

  const wholePhrase = engine.findMatchesInText(synth, 'قال له', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(wholePhrase.length, 0, 'Whole-word phrase rejects قَالَ لَهُمْ since لَهُمْ has suffix م');

  // Reversed word order must NOT match
  assert.equal(
    engine.findMatchesInText(synth, 'له قال', {
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    }).length,
    0
  );

  // Real corpus check: "لم يلد" whole_word vs "قل هو"
  const qulHuwaWhole = engine.search('قُلْ هُوَ', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.ok(qulHuwaWhole.totalMatches >= 1);
  assert.ok(qulHuwaWhole.matches.some(m => m.surahNumber === 112 && m.ayahNumber === 1));

  // Unvocalized phrase respects whole_word across corpus: "قال له" whole_word finds exact two-word boundaries
  const qalaLahuPartial = engine.search('قال له', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const qalaLahuWhole = engine.search('قال له', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.ok(qalaLahuPartial.totalMatches > qalaLahuWhole.totalMatches);
  assert.ok(qalaLahuWhole.totalMatches > 0);
  for (const m of qalaLahuWhole.matches) {
    assert.equal(normalizeOrthographicText(m.matchedSlice, DEFAULT_ORTHOGRAPHIC_RULES).text, 'قال له');
    assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
  }
});

test('Acceptance Matrix 6: Hafs and Warsh isolation and Warsh tanween glyph compatibility', () => {
  // Standard tanween damm عَلِيمٌ matches Warsh open dammatan عَلِيمٞ (U+065E)
  const warshAlim = engine.search('عَلِيمٌ', {
    mode: 'orthographic',
    reading: 'warsh',
    surahFilter: [2],
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.ok(warshAlim.totalMatches > 0);
  assert.ok(warshAlim.matches.some(m => m.matchedSlice.includes('\u065E')));

  // Reading differences stay preserved: Hafs عَلِيمٌۢ vs wrong kasratan عَلِيمٍ
  const warshWrongTanween = engine.search('عَلِيمٍ', {
    mode: 'orthographic',
    reading: 'warsh',
    surahFilter: [2],
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(warshWrongTanween.totalMatches, 0);

  // Warsh yeh barree stays distinct to Warsh in mushaf_rasm
  const warshYeh = engine.search('فے', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [2] });
  const hafsYeh = engine.search('فے', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] });
  assert.ok(warshYeh.totalMatches > 0);
  assert.equal(hafsYeh.totalMatches, 0);
});

test('Acceptance Matrix 7: Analytical tools propagate matchScope toggle and written harakat identically', () => {
  // 1. WordFrequenciesLab (executeGroupedComprehensiveSearch in Explorer & Relations)
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  const labHamduPartial = executeGroupedComprehensiveSearch({
    query: 'حمد',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const labHamduWhole = executeGroupedComprehensiveSearch({
    query: 'حمد',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.ok(labHamduPartial.scopedEntries.length > 0, 'Partial scope finds الحمد / بحمد');
  assert.equal(labHamduWhole.scopedEntries.length, 0, 'Whole-word scope excludes الحمد / بحمد when searching حمد');

  const labMalaikaAffixPartial = executeGroupedComprehensiveSearch({
    query: 'ملائكة',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const labMalaikaWhole = executeGroupedComprehensiveSearch({
    query: 'ملائكة',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  const partialCount = labMalaikaAffixPartial.scopedEntries.reduce((s, e) => s + e.matchedCount, 0);
  const wholeCount = labMalaikaWhole.scopedEntries.reduce((s, e) => s + e.matchedCount, 0);
  assert.equal(partialCount, 73);
  assert.ok(wholeCount > 0 && wholeCount < partialCount, 'Whole-word mode must exclude والملئكة and ملئكته');

  // Harakat filtering in WordFrequenciesLab
  const labHarakahValid = executeGroupedComprehensiveSearch({
    query: 'عَلِيم',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'partial',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const labHarakahWrong = executeGroupedComprehensiveSearch({
    query: 'عُلِيم',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'partial',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  assert.ok(labHarakahValid.scopedEntries.length > 0);
  assert.equal(labHarakahWrong.scopedEntries.length, 0);

  // 2. WordComparatorLab (computeUnifiedWordComparison)
  const hafsCorpus = engine.getCorpus('hafs') as any;
  const compPartial = computeUnifiedWordComparison(
    hafsCorpus,
    ['عَلِيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );
  const compWhole = computeUnifiedWordComparison(
    hafsCorpus,
    ['عَلِيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const compWrong = computeUnifiedWordComparison(
    hafsCorpus,
    ['عُلِيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    'hafs'
  );
  assert.ok(compPartial.singleStats[0].totalOccurrences > compWhole.singleStats[0].totalOccurrences);
  assert.ok(compWhole.singleStats[0].totalOccurrences > 100);
  assert.equal(compWrong.singleStats[0].totalOccurrences, 0);

  // 3. VerseHeatmap & VerseWordBreakdownModal (evaluateWordBreakdownQuery)
  const fatihah = hafsCorpus[0].ayahs;
  const idxPartial = indexSurahForWordBreakdown(fatihah, {
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const idxWhole = indexSurahForWordBreakdown(fatihah, {
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });

  // "حمد" inside "ٱلْحَمْدُ"
  assert.equal(evaluateWordBreakdownQuery(idxPartial, 'حمد', 'affixes').totalCount, 1);
  assert.equal(evaluateWordBreakdownQuery(idxWhole, 'حمد', 'affixes').totalCount, 0);
  assert.equal(evaluateWordBreakdownQuery(idxWhole, 'حمد', 'partial').totalCount, 0);

  // Written harakat in VerseWordBreakdownModal: مَٰلِكِ (1:4) vs مُلِك / مَالِكِ
  assert.equal(evaluateWordBreakdownQuery(idxWhole, 'مَالِكِ', 'exact').totalCount, 1);
  assert.equal(evaluateWordBreakdownQuery(idxWhole, 'مُلِكِ', 'exact').totalCount, 0);

  // 4. QuranReader result grouping preserves match offsets & scope
  const readerRes = engine.search('رَحْمَة', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  const grouped = groupAndClassifyMatches({
    matches: readerRes.matches,
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.ok(grouped.stats.totalMatchesAfter > 0);
  assert.ok(grouped.forms.every(f => f.primaryScope === 'whole_word'));
});
