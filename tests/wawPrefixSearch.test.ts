import test from 'node:test';
import assert from 'node:assert/strict';
import hafsCorpus from '../src/data/quranCorpus.json';
import warshCorpus from '../src/data/madani/quranCorpus_madani.json';
import { analyzeWawToken } from '../src/utils/statisticalStandardsEngine';
import {
  aggregateSearchResultSet,
  buildContextualSnippet,
  buildHighlightSegments,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  parseDetachedWawBoundaryQuery,
} from '../src/search';
import type { RawSurahData } from '../src/search';

function collectExpectedWawPositions(corpus: RawSurahData[]) {
  const keys = new Set<string>();
  const list: Array<{ surah: number; ayah: number; start: number; end: number; slice: string }> = [];
  const ayahKeys = new Set<string>();
  let shaddahCount = 0;

  for (const surah of corpus) {
    for (const ayah of surah.ayahs) {
      const text = ayah.textUthmani;
      const wordRe = /\S+/g;
      let match: RegExpExecArray | null;
      while ((match = wordRe.exec(text)) !== null) {
        const word = match[0];
        if (!word.includes('و')) continue;
        const analysis = analyzeWawToken(word);
        if (!analysis.wawPrefix || analysis.segments.length !== 2) continue;
        const [prefix, remainder] = analysis.segments;
        if (!prefix || !remainder || prefix + remainder !== word) continue;
        const start = match.index;
        const end = match.index + prefix.length;
        const slice = text.slice(start, end);
        const key = `${surah.number}:${ayah.numberInSurah}:${start}:${end}`;
        assert.equal(keys.has(key), false, `Duplicate expected key ${key}`);
        keys.add(key);
        ayahKeys.add(`${surah.number}:${ayah.numberInSurah}`);
        if (slice.includes('\u0651')) shaddahCount++;
        list.push({ surah: surah.number, ayah: ayah.numberInSurah, start, end, slice });
      }
    }
  }

  return { keys, list, ayahKeys, shaddahCount };
}

test('Waw Prefix Search: exact full-corpus parity with analyzeWawToken (Hafs & Warsh, orthographic, rasm, dotless)', () => {
  const engine = getSharedSearchEngine();

  for (const [reading, corpus] of [
    ['hafs', hafsCorpus as RawSurahData[]],
    ['warsh', warshCorpus as RawSurahData[]],
  ] as const) {
    const expected = collectExpectedWawPositions(corpus);

    for (const opts of [
      { mode: 'orthographic' as const, reading },
      { mode: 'mushaf_rasm' as const, reading },
      { mode: 'orthographic' as const, reading, dotlessSearch: true },
      {
        mode: 'orthographic' as const,
        reading,
        orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const },
      },
    ]) {
      const res = engine.search('و ', opts);
      assert.equal(
        res.totalMatches,
        expected.list.length,
        `${reading} (${opts.mode}, dotless=${Boolean(opts.dotlessSearch)}) totalMatches mismatch`
      );
      assert.equal(
        res.matches.length,
        expected.list.length,
        `${reading} returned matches length mismatch`
      );
      assert.equal(
        res.uniqueAyahsCount,
        expected.ayahKeys.size,
        `${reading} uniqueAyahsCount mismatch`
      );

      const seenKeys = new Set<string>();
      for (const m of res.matches) {
        const key = `${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`;
        assert.equal(seenKeys.has(key), false, `Duplicate search match ${key}`);
        seenKeys.add(key);
        assert.equal(
          expected.keys.has(key),
          true,
          `Unexpected non-prefix waw match in ${reading}: ${key} (${m.matchedSlice})`
        );
        // Exact UTF-16 slice invariant — strictly the prefix, never the whole word
        assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
        assert.ok(
          m.matchedSlice === 'وَ' || m.matchedSlice === 'وَّ',
          `Unexpected matchedSlice "${m.matchedSlice}" at ${key}`
        );
      }

      assert.equal(seenKeys.size, expected.keys.size, `${reading} missed detached waw positions`);
    }
  }
});

test('Waw Prefix Search: mandatory positive & negative examples and exact prefix-only highlighting', () => {
  const engine = getSharedSearchEngine();

  const positiveCases = [
    { text: 'وَمَا', expected: ['وَ'] },
    { text: 'وَٱلْوَالِدَٰتُ', expected: ['وَ'] },
    { text: 'وَالشَّمْسِ', expected: ['وَ'] },
    { text: 'وَوَلَدًا', expected: ['وَ'] },
    { text: 'وَوَالِدٍۢ', expected: ['وَ'] },
    { text: 'وَّكَانُوا۟', expected: ['وَّ'] },
    { text: 'وَّكَانُواْ', expected: ['وَّ'] },
  ];

  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    for (const c of positiveCases) {
      const spans = engine.findMatchesInText(c.text, 'و ', { mode });
      assert.deepEqual(
        spans.map(s => s.matchedSlice),
        c.expected,
        `${mode} failed positive example ${c.text}`
      );
      assert.equal(spans[0].rawStart, 0);
      assert.equal(c.text.slice(spans[0].rawStart, spans[0].rawEnd), c.expected[0]);

      // Verify highlighting covers strictly the detached prefix only
      const segs = buildHighlightSegments(c.text, [
        { rawStart: spans[0].rawStart, rawEnd: spans[0].rawEnd },
      ]);
      const matchedSegs = segs.filter(s => s.isMatch);
      assert.equal(matchedSegs.length, 1);
      assert.equal(matchedSegs[0].text, c.expected[0]);
      assert.equal(segs.map(s => s.text).join(''), c.text);
    }

    const negativeCases = ['وَلَدَ', 'وَالِد', 'وَجْهُ', 'وَعْدَهُۥٓ', 'وُجُوهٌۭ'];
    for (const word of negativeCases) {
      const spans = engine.findMatchesInText(word, 'و ', { mode });
      assert.equal(spans.length, 0, `${mode} must NOT match root-waw word ${word}`);
    }

    // Verify وَوُجُوهٌۭ strictly follows analyzeWawToken decision without hardcoded overrides
    const doubleWujuh = 'وَوُجُوهٌۭ';
    const analysis = analyzeWawToken(doubleWujuh);
    const doubleWujuhSpans = engine.findMatchesInText(doubleWujuh, 'و ', { mode });
    assert.equal(doubleWujuhSpans.length, analysis.wawPrefix ? 1 : 0);
    if (analysis.wawPrefix) {
      assert.equal(doubleWujuhSpans[0].matchedSlice, analysis.segments[0]);
    }
  }

  // Contextual snippet highlight on Surah 90:3 (وَوَالِدٍۢ وَمَا وَلَدَ)
  const s90a3 = engine.search('و ', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] });
  const ayah3Matches = s90a3.matches.filter(m => m.ayahNumber === 3);
  assert.deepEqual(
    ayah3Matches.map(m => m.matchedSlice),
    ['وَ', 'وَ']
  );
  const snippet = buildContextualSnippet(ayah3Matches[0].rawAyahText, 0, ayah3Matches[0].rawAyahText.length, 6, {
    rawMatchStart: ayah3Matches[0].rawMatchStart,
    rawMatchEnd: ayah3Matches[0].rawMatchEnd,
    queryTerm: 'و',
    termIndex: 0,
  });
  assert.equal(snippet.highlightSpans.length, 1);
  assert.equal(
    snippet.matchedText.slice(snippet.highlightSpans[0].rawStart, snippet.highlightSpans[0].rawEnd),
    'وَ'
  );
});

test('Waw Prefix Search: diacritic-sensitive queries in orthographic mode', () => {
  const engine = getSharedSearchEngine();
  const strictDiacritics = { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false };

  const hafsExpected = collectExpectedWawPositions(hafsCorpus as RawSurahData[]);
  const warshExpected = collectExpectedWawPositions(warshCorpus as RawSurahData[]);

  assert.equal(
    engine.search('وَ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics }).totalMatches,
    hafsExpected.list.length
  );
  assert.equal(
    engine.search('وَّ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics }).totalMatches,
    hafsExpected.shaddahCount
  );
  assert.equal(
    engine.search('وَّ ', { mode: 'orthographic', reading: 'warsh', orthographicRules: strictDiacritics }).totalMatches,
    warshExpected.shaddahCount
  );
  assert.equal(
    engine.search('وُ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics }).totalMatches,
    0
  );
  assert.equal(
    engine.search('وِ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics }).totalMatches,
    0
  );
});

test('Waw Prefix Search: preserves bare "و", other trailing-space queries, phrases, "/", and ؤ', () => {
  const engine = getSharedSearchEngine();

  // Bare 'و' WITHOUT trailing space keeps exact pre-existing behavior
  assert.equal(engine.search('و', { mode: 'orthographic', reading: 'hafs' }).totalMatches, 24787);
  assert.equal(engine.search('و', { mode: 'mushaf_rasm', reading: 'hafs' }).totalMatches, 24970);
  assert.equal(engine.search('و', { mode: 'orthographic', reading: 'warsh' }).totalMatches, 25299);
  assert.equal(engine.search('و', { mode: 'mushaf_rasm', reading: 'warsh' }).totalMatches, 25486);

  // Parser helper strictly rejects non-detached-waw queries
  assert.equal(parseDetachedWawBoundaryQuery('و', 'none'), null);
  assert.equal(parseDetachedWawBoundaryQuery('ؤ', 'ends_at_word_boundary'), null);
  assert.equal(parseDetachedWawBoundaryQuery('و ما', 'ends_at_word_boundary'), null);
  assert.equal(parseDetachedWawBoundaryQuery('وما', 'ends_at_word_boundary'), null);
  assert.equal(parseDetachedWawBoundaryQuery('علم', 'ends_at_word_boundary'), null);

  // Other trailing-space queries keep existing word-end behavior (e.g. علم  excludes suffixes)
  const ilmEnd = engine.search('علم ', { mode: 'orthographic', reading: 'hafs' });
  assert.ok(ilmEnd.totalMatches > 0);
  assert.ok(
    ilmEnd.matches.every(m => {
      const next = m.rawAyahText[m.rawMatchEnd] ?? ' ';
      return !/[\u0621-\u064A\u0671]/.test(next);
    })
  );

  // Multi-word '/' query mixing detached waw and normal word
  const multi = engine.search('و / الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] });
  assert.equal(multi.termResults.length, 2);
  const s90Waw = engine.search('و ', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] });
  assert.equal(multi.termResults[0].totalMatches, s90Waw.totalMatches);
  assert.equal(
    multi.termResults[1].totalMatches,
    engine.search('الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] }).totalMatches
  );

  // Phrase query 'و ما' is unaffected
  const phrase = engine.search('و ما', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] });
  assert.equal(phrase.parsedQuery.kind, 'phrase');
  assert.equal(phrase.totalMatches, 0);

  // Grouping, aggregation, pagination, and surface filter
  const paged = engine.search('و ', { mode: 'orthographic', reading: 'hafs', maxReturnedMatches: 50 });
  const agg = aggregateSearchResultSet(paged);
  assert.equal(paged.matches.length, 50);
  assert.equal(paged.termResults[0].matches.length, 50);
  assert.equal(paged.totalMatches, 8483);
  assert.equal(agg.totalRawItemMatches, 8483);
  assert.equal(agg.uniquePositionsCount, 8483);
  assert.equal(agg.uniqueAyahsCount, paged.uniqueAyahsCount);

  const grouped = groupAndClassifyMatches({
    matches: s90Waw.matches,
    mode: 'orthographic',
    boundaryMode: 'ends_at_word_boundary',
    reading: 'hafs',
  });
  assert.equal(grouped.stats.totalMatchesAfter, s90Waw.totalMatches);
  assert.equal(grouped.stats.uniquePositionsAfter, s90Waw.totalMatches);
  assert.equal(grouped.stats.totalAyahsAfter, s90Waw.uniqueAyahsCount);

  assert.equal(matchesSurfaceFormFilter('وَمَا', 'و ', { mode: 'orthographic' }), true);
  assert.equal(matchesSurfaceFormFilter('وَوَلَدًا', 'و ', { mode: 'orthographic' }), true);
  assert.equal(matchesSurfaceFormFilter('وَّكَانُوا۟', 'و ', { mode: 'orthographic' }), true);
  assert.equal(matchesSurfaceFormFilter('وَلَدَ', 'و ', { mode: 'orthographic' }), false);
  assert.equal(matchesSurfaceFormFilter('وَالِد', 'و ', { mode: 'orthographic' }), false);
  assert.equal(matchesSurfaceFormFilter('وَجْهُ', 'و ', { mode: 'orthographic' }), false);
  assert.equal(matchesSurfaceFormFilter('وَعْدَهُۥٓ', 'و ', { mode: 'orthographic' }), false);
});
