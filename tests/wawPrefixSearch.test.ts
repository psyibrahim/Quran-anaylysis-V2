import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import hafsCorpus from '../src/data/quranCorpus.json';
import warshCorpus from '../src/data/madani/quranCorpus_madani.json';
import { analyzeWawToken } from '../src/utils/statisticalStandardsEngine';
import {
  aggregateSearchResultSet,
  buildContextualSnippet,
  buildHighlightSegments,
  createOrthographicQueryMatcher,
  decomposeRasmClusters,
  DEFAULT_ORTHOGRAPHIC_RULES,
  DETACHED_WAW_GROUP_LABEL,
  findMatchesWithQueryMatcher,
  getDetachedWawGroupSlices,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  matchRasmClusters,
  normalizeOrthographicText,
  OffsetProvenanceBuilder,
  parseDetachedWawBoundaryQuery,
  parseSearchQuery,
  resolveEffectiveDotlessSearch,
} from '../src/search';
import { searchCorpusWithStandard } from '../src/utils/standardsSearchEngine';
import type { QuranSurahCorpus } from '../src/utils/statisticalStandardsEngine';
import {
  getOccurrencePaginationState,
  SearchResultsSidebarPanel,
} from '../src/components/search/SearchResultsSidebarPanel';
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

function collectTraditionalEndWawPositions(
  corpus: RawSurahData[],
  mode: 'orthographic' | 'mushaf_rasm',
  options?: { dotlessSearch?: boolean }
) {
  const keys = new Set<string>();
  const ayahKeys = new Set<string>();

  if (options?.dotlessSearch) {
    const profile = resolveEffectiveDotlessSearch(true)!.profile;
    const dRes = searchCorpusWithStandard(
      corpus as unknown as QuranSurahCorpus[],
      'و',
      profile,
      { boundaryMode: 'ends_at_word_boundary', forceDotless: true }
    );
    for (const m of dRes.matches) {
      keys.add(`${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`);
      ayahKeys.add(`${m.surahNumber}:${m.ayahNumber}`);
    }
    return { keys, ayahKeys };
  }

  if (mode === 'mushaf_rasm') {
    const qClusters = decomposeRasmClusters('و');
    for (const surah of corpus) {
      for (const ayah of surah.ayahs) {
        const spans = matchRasmClusters(
          decomposeRasmClusters(ayah.textUthmani),
          qClusters,
          undefined,
          { boundaryMode: 'ends_at_word_boundary' }
        );
        for (const sp of spans) {
          keys.add(`${surah.number}:${ayah.numberInSurah}:${sp.rawStart}:${sp.rawEnd}`);
          ayahKeys.add(`${surah.number}:${ayah.numberInSurah}`);
        }
      }
    }
    return { keys, ayahKeys };
  }

  const rules = DEFAULT_ORTHOGRAPHIC_RULES;
  const normQ = normalizeOrthographicText('و', rules);
  const matcher = createOrthographicQueryMatcher(normQ, rules, {
    wholeWordOnly: false,
    endsAtWordBoundary: true,
    checkWrittenDiacritics: false,
  });
  for (const surah of corpus) {
    for (const ayah of surah.ayahs) {
      const normT = normalizeOrthographicText(ayah.textUthmani, rules);
      const ranges = findMatchesWithQueryMatcher(normT, matcher);
      for (const r of ranges) {
        const { rawStart, rawEnd } = OffsetProvenanceBuilder.mapRangeToRaw(
          r.start,
          r.end,
          normT,
          ayah.textUthmani
        );
        keys.add(`${surah.number}:${ayah.numberInSurah}:${rawStart}:${rawEnd}`);
        ayahKeys.add(`${surah.number}:${ayah.numberInSurah}`);
      }
    }
  }
  return { keys, ayahKeys };
}

test('Waw Prefix Search: exact union parity of analyzeWawToken + traditional word-final waw (Hafs & Warsh, orthographic, rasm, dotless)', () => {
  const engine = getSharedSearchEngine();

  for (const [reading, corpus] of [
    ['hafs', hafsCorpus as RawSurahData[]],
    ['warsh', warshCorpus as RawSurahData[]],
  ] as const) {
    const expectedPrefix = collectExpectedWawPositions(corpus);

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
      const isWholeWordOnly =
        opts.mode === 'orthographic' &&
        !opts.dotlessSearch &&
        opts.orthographicRules?.matchScope === 'whole_word';
      const expectedTrad = isWholeWordOnly
        ? { keys: new Set<string>(), ayahKeys: new Set<string>() }
        : collectTraditionalEndWawPositions(corpus, opts.mode, {
            dotlessSearch: opts.dotlessSearch,
          });
      const expectedUnionKeys = new Set([...expectedPrefix.keys, ...expectedTrad.keys]);
      const expectedUnionAyahs = new Set([...expectedPrefix.ayahKeys, ...expectedTrad.ayahKeys]);

      const res = engine.search('و ', { ...opts, includeDetachedWaw: true });
      assert.equal(
        res.totalMatches,
        expectedUnionKeys.size,
        `${reading} (${opts.mode}, dotless=${Boolean(opts.dotlessSearch)}, ww=${Boolean(isWholeWordOnly)}) totalMatches mismatch`
      );
      assert.equal(res.matches.length, expectedUnionKeys.size);
      assert.equal(res.uniqueAyahsCount, expectedUnionAyahs.size);
      assert.equal(
        res.termResults[0].variants.reduce((sum, v) => sum + v.count, 0),
        expectedUnionKeys.size
      );

      const seenKeys = new Set<string>();
      let prefixSeen = 0;
      let tradSeen = 0;
      for (const m of res.matches) {
        const key = `${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`;
        assert.equal(seenKeys.has(key), false, `Duplicate search match ${key}`);
        seenKeys.add(key);
        assert.equal(
          expectedUnionKeys.has(key),
          true,
          `Unexpected waw match in ${reading}: ${key} (${m.matchedSlice})`
        );
        assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
        if (m.wawPrefix) {
          prefixSeen++;
          assert.equal(expectedPrefix.keys.has(key), true);
          assert.ok(m.matchedSlice === 'وَ' || m.matchedSlice === 'وَّ');
        } else {
          tradSeen++;
          assert.equal(expectedTrad.keys.has(key), true);
        }
      }

      assert.equal(seenKeys.size, expectedUnionKeys.size);
      assert.equal(prefixSeen, expectedPrefix.keys.size);
      assert.equal(tradSeen, expectedTrad.keys.size);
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
      const spans = engine.findMatchesInText(c.text, 'و ', { mode, includeDetachedWaw: true });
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

      // When includeDetachedWaw is false/omitted, detached prefixes MUST NOT match
      assert.equal(
        engine.findMatchesInText(c.text, 'و ', { mode, includeDetachedWaw: false }).length,
        0,
        `${mode} with includeDetachedWaw:false must NOT match ${c.text}`
      );
      assert.equal(
        engine.findMatchesInText(c.text, 'و ', { mode }).length,
        0,
        `${mode} with omitted includeDetachedWaw must NOT match ${c.text}`
      );
    }

    const negativeCases = ['وَلَدَ', 'وَالِد', 'وَجْهُ', 'وَعْدَهُۥٓ', 'وُجُوهٌۭ'];
    for (const word of negativeCases) {
      const spans = engine.findMatchesInText(word, 'و ', { mode, includeDetachedWaw: true });
      assert.equal(spans.length, 0, `${mode} must NOT match root-waw word ${word}`);
    }

    // Verify وَوُجُوهٌۭ strictly follows analyzeWawToken decision without hardcoded overrides
    const doubleWujuh = 'وَوُجُوهٌۭ';
    const analysis = analyzeWawToken(doubleWujuh);
    const doubleWujuhSpans = engine.findMatchesInText(doubleWujuh, 'و ', { mode, includeDetachedWaw: true });
    assert.equal(doubleWujuhSpans.length, analysis.wawPrefix ? 1 : 0);
    if (analysis.wawPrefix) {
      assert.equal(doubleWujuhSpans[0].matchedSlice, analysis.segments[0]);
    }
  }

  // Contextual snippet highlight on Surah 90:3 (وَوَالِدٍۢ وَمَا وَلَدَ)
  const s90a3 = engine.search('و ', { mode: 'orthographic', reading: 'hafs', surahFilter: [90], includeDetachedWaw: true });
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

test('Waw Prefix Search: diacritic-sensitive queries in orthographic mode (union of detached + traditional word-final)', () => {
  const engine = getSharedSearchEngine();
  const strictDiacritics = { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false };

  const hafsExpected = collectExpectedWawPositions(hafsCorpus as RawSurahData[]);
  const warshExpected = collectExpectedWawPositions(warshCorpus as RawSurahData[]);

  // 'وَ ' -> 8,483 detached + 487 word-final (e.g. هُوَ, وَهُوَ) = 8,970
  const hafsFatha = engine.search('وَ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics, includeDetachedWaw: true });
  assert.equal(hafsFatha.matches.filter(m => m.wawPrefix).length, hafsExpected.list.length);
  assert.equal(hafsFatha.matches.filter(m => !m.wawPrefix).length, 487);
  assert.equal(hafsFatha.totalMatches, hafsExpected.list.length + 487);

  // 'وَّ ' -> 23 detached + 1 word-final = 24 (Hafs)
  const hafsShaddah = engine.search('وَّ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics, includeDetachedWaw: true });
  assert.equal(hafsShaddah.matches.filter(m => m.wawPrefix).length, hafsExpected.shaddahCount);
  assert.equal(hafsShaddah.matches.filter(m => !m.wawPrefix).length, 1);
  assert.equal(hafsShaddah.totalMatches, hafsExpected.shaddahCount + 1);

  const warshShaddah = engine.search('وَّ ', { mode: 'orthographic', reading: 'warsh', orthographicRules: strictDiacritics, includeDetachedWaw: true });
  assert.equal(warshShaddah.matches.filter(m => m.wawPrefix).length, warshExpected.shaddahCount);

  // Word-final only diacritics (zero detached prefixes, all traditional word-final preserved)
  assert.equal(
    engine.search('وْ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics, includeDetachedWaw: true }).totalMatches,
    460
  );
  assert.equal(
    engine.search('وُ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics, includeDetachedWaw: true }).totalMatches,
    1
  );
  assert.equal(
    engine.search('وِ ', { mode: 'orthographic', reading: 'hafs', orthographicRules: strictDiacritics, includeDetachedWaw: true }).totalMatches,
    32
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

  // Multi-word '/' query: formatting space before '/' does NOT trigger detached-waw boundary
  const multiSpaced = engine.search('و / الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [90], includeDetachedWaw: true });
  const multiTight = engine.search('و/الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [90], includeDetachedWaw: true });
  assert.equal(multiSpaced.totalMatches, multiTight.totalMatches);
  assert.equal(multiSpaced.termResults[0].boundaryMode, 'none');

  // Trailing space on the full query DOES activate detached-waw boundary on the last segment
  const multi = engine.search('الله / و ', { mode: 'orthographic', reading: 'hafs', surahFilter: [90], includeDetachedWaw: true });
  assert.equal(multi.termResults.length, 2);
  const s90Waw = engine.search('و ', { mode: 'orthographic', reading: 'hafs', surahFilter: [90], includeDetachedWaw: true });
  assert.equal(
    multi.termResults[0].totalMatches,
    engine.search('الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] }).totalMatches
  );
  assert.equal(multi.termResults[1].totalMatches, s90Waw.totalMatches);

  // Phrase query 'و ما' is unaffected
  const phrase = engine.search('و ما', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] });
  assert.equal(phrase.parsedQuery.kind, 'phrase');
  assert.equal(phrase.totalMatches, 0);

  // Grouping, aggregation, pagination, and surface filter (union: 8,483 + 1,061 = 9,544)
  const paged = engine.search('و ', { mode: 'orthographic', reading: 'hafs', maxReturnedMatches: 50, includeDetachedWaw: true });
  const agg = aggregateSearchResultSet(paged);
  assert.equal(paged.matches.length, 50);
  assert.equal(paged.termResults[0].matches.length, 50);
  assert.equal(paged.totalMatches, 9544);
  assert.equal(agg.totalRawItemMatches, 9544);
  assert.equal(agg.uniquePositionsCount, 9544);
  assert.equal(agg.uniqueAyahsCount, paged.uniqueAyahsCount);

  const grouped = groupAndClassifyMatches({
    matches: s90Waw.matches,
    mode: 'orthographic',
    boundaryMode: 'ends_at_word_boundary',
    reading: 'hafs',
    includeDetachedWaw: true,
  });
  assert.equal(grouped.stats.totalMatchesAfter, s90Waw.totalMatches);
  assert.equal(grouped.stats.uniquePositionsAfter, s90Waw.totalMatches);
  assert.equal(grouped.stats.totalAyahsAfter, s90Waw.uniqueAyahsCount);

  // Detached waw prefixes AND traditional word-final waw words both pass filter when includeDetachedWaw: true
  assert.equal(matchesSurfaceFormFilter('وَمَا', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), true);
  assert.equal(matchesSurfaceFormFilter('وَوَلَدًا', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), true);
  assert.equal(matchesSurfaceFormFilter('وَّكَانُوا۟', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), true);
  assert.equal(matchesSurfaceFormFilter('أَوْ', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), true);
  assert.equal(matchesSurfaceFormFilter('هُوَ', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), true);
  assert.equal(matchesSurfaceFormFilter('لَوْ', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), true);
  // When includeDetachedWaw is false/omitted, ONLY traditional word-final waw words pass filter
  assert.equal(matchesSurfaceFormFilter('وَمَا', 'و ', { mode: 'orthographic', includeDetachedWaw: false }), false);
  assert.equal(matchesSurfaceFormFilter('وَمَا', 'و ', { mode: 'orthographic' }), false);
  assert.equal(matchesSurfaceFormFilter('وَّكَانُوا۟', 'و ', { mode: 'orthographic', includeDetachedWaw: false }), false);
  assert.equal(matchesSurfaceFormFilter('الواو المفصولة', 'و ', { mode: 'orthographic', includeDetachedWaw: false, isDetachedWawGroup: true }), false);
  assert.equal(matchesSurfaceFormFilter('أَوْ', 'و ', { mode: 'orthographic', includeDetachedWaw: false }), true);
  assert.equal(matchesSurfaceFormFilter('هُوَ', 'و ', { mode: 'orthographic', includeDetachedWaw: false }), true);
  assert.equal(matchesSurfaceFormFilter('لَوْ', 'و ', { mode: 'orthographic', includeDetachedWaw: false }), true);
  // Root-waw words NOT at word end still fail filter
  assert.equal(matchesSurfaceFormFilter('وَلَدَ', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), false);
  assert.equal(matchesSurfaceFormFilter('وَالِد', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), false);
  assert.equal(matchesSurfaceFormFilter('وَجْهُ', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), false);
  assert.equal(matchesSurfaceFormFilter('وَعْدَهُۥٓ', 'و ', { mode: 'orthographic', includeDetachedWaw: true }), false);
});

test('Waw Prefix Grouping: merges all detached waws into ONE «الواو المفصولة» form while keeping أَوْ / هُوَ independent across Hafs & Warsh', () => {
  const engine = getSharedSearchEngine();

  const expectedByReading = {
    hafs: { prefix: 8483, trad: 1061, union: 9544, fatha: 8460, shaddah: 23, ayahs: 4417, surahs: 114, nonWawForms: 50, dotlessUnion: 9601 },
    warsh: { prefix: 8457, trad: 1058, union: 9515, fatha: 8433, shaddah: 24, ayahs: 4402, surahs: 114, nonWawForms: 65, dotlessUnion: 9571 },
  } as const;

  for (const reading of ['hafs', 'warsh'] as const) {
    const exp = expectedByReading[reading];
    const res = engine.search('و ', { mode: 'orthographic', reading, includeDetachedWaw: true });
    assert.equal(res.totalMatches, exp.union);
    assert.equal(res.matches.filter(m => m.wawPrefix === true).length, exp.prefix);
    assert.equal(res.matches.filter(m => !m.wawPrefix).length, exp.trad);

    // Works both WITH explicit boundaryMode and WITHOUT boundaryMode (strictly keyed on match.wawPrefix)
    for (const boundaryMode of ['ends_at_word_boundary', undefined] as const) {
      const grouped = groupAndClassifyMatches({
        matches: res.matches,
        mode: 'orthographic',
        boundaryMode,
        reading,
        includeDetachedWaw: true,
      });

      const wawGroups = grouped.forms.filter(f => f.isDetachedWawGroup);
      const nonWawGroups = grouped.forms.filter(f => !f.isDetachedWawGroup);
      assert.equal(wawGroups.length, 1, `${reading} must have exactly 1 unified detached-waw group`);
      assert.equal(nonWawGroups.length, exp.nonWawForms, `${reading} word-final waw forms must stay independent`);
      assert.equal(grouped.stats.totalFormsBefore, 1 + exp.nonWawForms);
      assert.equal(grouped.stats.totalFormsAfter, 1 + exp.nonWawForms);
      assert.equal(grouped.stats.totalMatchesBefore, exp.union);
      assert.equal(grouped.stats.totalMatchesAfter, exp.union);
      assert.equal(grouped.stats.uniquePositionsBefore, exp.union);
      assert.equal(grouped.stats.uniquePositionsAfter, exp.union);
      assert.equal(grouped.stats.totalAyahsBefore, exp.ayahs);
      assert.equal(grouped.stats.totalAyahsAfter, exp.ayahs);
      assert.equal(grouped.stats.totalSurahsBefore, exp.surahs);
      assert.equal(grouped.stats.totalSurahsAfter, exp.surahs);

      const form = wawGroups[0];
      assert.equal(form.surfaceForm, DETACHED_WAW_GROUP_LABEL);
      assert.equal(form.surfaceForm, 'الواو المفصولة');
      assert.equal(form.isDetachedWawGroup, true);
      assert.equal(form.totalCount, exp.prefix);
      assert.equal(form.activeCount, exp.prefix);
      assert.equal(form.activeOccurrences.length, exp.prefix);

      // Word-final waw words ('أَوْ', 'هُوَ', 'لَوْ', 'وَهُوَ') must remain independent forms
      assert.ok(nonWawGroups.some(g => g.surfaceForm === 'هُوَ'), `${reading}: هُوَ must stay separate`);
      assert.ok(nonWawGroups.some(g => g.surfaceForm === 'أَوْ'), `${reading}: أَوْ must stay separate`);
      assert.ok(nonWawGroups.some(g => g.surfaceForm === 'وَهُوَ'), `${reading}: وَهُوَ must stay separate`);
      assert.equal(
        nonWawGroups.reduce((s, g) => s + g.totalCount, 0),
        exp.trad
      );

      // Both fatha ('وَ') and shaddah+fatha ('وَّ') are merged into the single form
      let fathaCount = 0;
      let shaddahCount = 0;
      for (const occ of form.activeOccurrences) {
        if (occ.provenance.matchedSlice === 'وَ') fathaCount++;
        else if (occ.provenance.matchedSlice === 'وَّ') shaddahCount++;
        else assert.fail(`Unexpected detached waw slice: ${occ.provenance.matchedSlice}`);

        assert.ok(occ.surfaceForm.length > occ.provenance.matchedSlice.length);
        assert.equal(
          occ.provenance.rawAyahText.slice(occ.provenance.rawMatchStart, occ.provenance.rawMatchEnd),
          occ.provenance.matchedSlice
        );
      }
      assert.equal(fathaCount, exp.fatha);
      assert.equal(shaddahCount, exp.shaddah);

      // Root-waw words & standalone word-final words (أَوْ, هُوَ) must NOT appear inside «الواو المفصولة»
      const forbiddenInPrefixGroup = ['وَلَدَ', 'وَلَدٌ', 'وَجْهُ', 'وَالِد', 'وَعْدَهُۥٓ', 'وُجُوهٌۭ', 'أَوْ', 'هُوَ', 'لَوْ'];
      assert.equal(
        form.activeOccurrences.some(occ => forbiddenInPrefixGroup.includes(occ.surfaceForm)),
        false,
        `${reading}: non-prefix words must not appear in unified group`
      );
    }

    // Same unified + independent contract in mushaf_rasm and dotless modes
    const rasmRes = engine.search('و ', { mode: 'mushaf_rasm', reading, includeDetachedWaw: true });
    const rasmGrouped = groupAndClassifyMatches({
      matches: rasmRes.matches,
      mode: 'mushaf_rasm',
      boundaryMode: 'ends_at_word_boundary',
      reading,
      includeDetachedWaw: true,
    });
    assert.equal(rasmGrouped.forms.filter(f => f.isDetachedWawGroup).length, 1);
    assert.equal(rasmGrouped.forms.find(f => f.isDetachedWawGroup)!.totalCount, exp.prefix);
    assert.equal(rasmGrouped.stats.totalMatchesAfter, exp.union);

    const dotlessRes = engine.search('و ', { mode: 'orthographic', dotlessSearch: true, reading, includeDetachedWaw: true });
    const dotlessGrouped = groupAndClassifyMatches({
      matches: dotlessRes.matches,
      mode: 'orthographic',
      boundaryMode: 'ends_at_word_boundary',
      dotlessSearch: true,
      reading,
      includeDetachedWaw: true,
    });
    assert.equal(dotlessGrouped.forms.filter(f => f.isDetachedWawGroup).length, 1);
    assert.equal(dotlessGrouped.forms.find(f => f.isDetachedWawGroup)!.totalCount, exp.prefix);
    assert.equal(dotlessGrouped.stats.totalMatchesAfter, exp.dotlessUnion);
  }
});

test('Waw Prefix Grouping: exclude whole form, exclude single occurrence, filter, pagination, highlighting, and sidebar render', () => {
  const engine = getSharedSearchEngine();
  const hafsRes = engine.search('و ', { mode: 'orthographic', reading: 'hafs', includeDetachedWaw: true });
  const warshRes = engine.search('و ', { mode: 'orthographic', reading: 'warsh', includeDetachedWaw: true });

  // 1. Excluding the unified form excludes ALL detached-waw occurrences while keeping traditional word-final waw forms intact!
  for (const [reading, res, expectedPrefix, expectedTrad, expectedNonWawForms] of [
    ['hafs', hafsRes, 8483, 1061, 50],
    ['warsh', warshRes, 8457, 1058, 65],
  ] as const) {
    const excludedAll = groupAndClassifyMatches({
      matches: res.matches,
      mode: 'orthographic',
      boundaryMode: 'ends_at_word_boundary',
      reading,
      excludedForms: new Set([DETACHED_WAW_GROUP_LABEL]),
    });
    assert.equal(excludedAll.forms.length, expectedNonWawForms);
    assert.equal(excludedAll.stats.totalFormsAfter, expectedNonWawForms);
    assert.equal(excludedAll.stats.totalMatchesAfter, expectedTrad);
    assert.equal(excludedAll.stats.uniquePositionsAfter, expectedTrad);
    assert.equal(excludedAll.stats.excludedFormsCount, 1);
    assert.equal(excludedAll.stats.excludedOccurrencesCount, expectedPrefix);
    assert.equal(excludedAll.excludedFormsList.length, 1);
    assert.equal(excludedAll.excludedFormsList[0].surfaceForm, 'الواو المفصولة');
    assert.equal(excludedAll.excludedFormsList[0].totalCount, expectedPrefix);
  }

  // 2. Excluding a single occurrence keeps all remaining occurrences and retains original word context
  const baseGrouped = groupAndClassifyMatches({
    matches: hafsRes.matches,
    mode: 'orthographic',
    boundaryMode: 'ends_at_word_boundary',
    reading: 'hafs',
  });
  const wawGroup = baseGrouped.forms.find(f => f.isDetachedWawGroup)!;
  const firstOcc = wawGroup.activeOccurrences[0];
  const excludedOne = groupAndClassifyMatches({
    matches: hafsRes.matches,
    mode: 'orthographic',
    boundaryMode: 'ends_at_word_boundary',
    reading: 'hafs',
    excludedOccurrenceIds: new Set([firstOcc.id]),
  });
  const excludedOneWawGroup = excludedOne.forms.find(f => f.isDetachedWawGroup)!;
  assert.equal(excludedOneWawGroup.activeCount, 8482);
  assert.equal(excludedOneWawGroup.totalCount, 8483);
  assert.equal(excludedOne.stats.totalMatchesAfter, 9543);
  assert.equal(excludedOne.stats.excludedOccurrencesCount, 1);
  assert.equal(excludedOne.excludedIndividualOccurrences[0].surfaceForm, firstOcc.surfaceForm);

  // 3. Filtering behaves cleanly for the unified group
  const groupSlices = getDetachedWawGroupSlices(baseGrouped.forms[0]);
  const strictOrtho = { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false };
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'و ', {
      mode: 'orthographic',
      includeDetachedWaw: true,
      isDetachedWawGroup: true,
      detachedWawSlices: groupSlices,
    }),
    true
  );
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'وَ ', {
      mode: 'orthographic',
      orthographicRules: strictOrtho,
      includeDetachedWaw: true,
      isDetachedWawGroup: true,
      detachedWawSlices: groupSlices,
    }),
    true
  );
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'وَّ ', {
      mode: 'orthographic',
      orthographicRules: strictOrtho,
      includeDetachedWaw: true,
      isDetachedWawGroup: true,
      detachedWawSlices: groupSlices,
    }),
    true
  );
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'وُ ', {
      mode: 'orthographic',
      orthographicRules: strictOrtho,
      includeDetachedWaw: true,
      isDetachedWawGroup: true,
      detachedWawSlices: groupSlices,
    }),
    false
  );
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'وَّ ', {
      mode: 'orthographic',
      orthographicRules: strictOrtho,
      includeDetachedWaw: true,
      isDetachedWawGroup: true,
      detachedWawSlices: ['وَ'],
    }),
    false
  );
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'الواو', { mode: 'orthographic', includeDetachedWaw: true, isDetachedWawGroup: true }),
    true
  );
  assert.equal(
    matchesSurfaceFormFilter('الواو المفصولة', 'وَلَد', { mode: 'orthographic', includeDetachedWaw: true, isDetachedWawGroup: true }),
    false
  );

  // Internal filterText 'و ' preserves BOTH «الواو المفصولة» AND word-final waw forms ('هُوَ', 'أَوْ') when includeDetachedWaw: true
  const filteredGrouped = groupAndClassifyMatches({
    matches: hafsRes.matches,
    mode: 'orthographic',
    boundaryMode: 'ends_at_word_boundary',
    reading: 'hafs',
    filterText: 'و ',
    includeDetachedWaw: true,
  });
  assert.equal(filteredGrouped.forms.length, 51);
  assert.equal(filteredGrouped.forms.filter(f => f.isDetachedWawGroup).length, 1);
  assert.ok(filteredGrouped.forms.some(f => f.surfaceForm === 'هُوَ'));
  assert.ok(filteredGrouped.forms.some(f => f.surfaceForm === 'أَوْ'));

  // 4. Pagination covers all 8,483 positions cleanly
  const page1 = getOccurrencePaginationState(baseGrouped.forms[0].activeOccurrences.length, 1, 5);
  assert.equal(page1.totalItems, 8483);
  assert.equal(page1.totalPages, 1697);
  assert.equal(page1.displayStart, 1);
  assert.equal(page1.displayEnd, 5);
  const lastPage = getOccurrencePaginationState(baseGrouped.forms[0].activeOccurrences.length, 1697, 5);
  assert.equal(lastPage.displayStart, 8481);
  assert.equal(lastPage.displayEnd, 8483);

  // 5. Render expanded SearchResultsSidebarPanel and confirm single label, count, and prefix-only highlight
  const html = renderToStaticMarkup(
    React.createElement(SearchResultsSidebarPanel, {
      query: 'و ',
      parsedQuery: parseSearchQuery('و ', { mode: 'orthographic' }),
      searchMode: 'orthographic',
      includeDetachedWaw: true,
      reading: 'hafs',
      searchScope: 'quran',
      onSearchScopeChange: () => {},
      currentSurahNumber: 1,
      currentSurahName: 'الفاتحة',
      summary: baseGrouped,
      sortBy: 'frequency_desc',
      onSortByChange: () => {},
      filterText: '',
      onFilterTextChange: () => {},
      expandedForms: new Set([DETACHED_WAW_GROUP_LABEL]),
      onToggleExpandForm: () => {},
      selectedForms: new Set(),
      onToggleSelectForm: () => {},
      onSelectAllVisibleForms: () => {},
      onClearSelectedForms: () => {},
      onExcludeForm: () => {},
      onExcludeSelectedForms: () => {},
      onExcludeOccurrence: () => {},
      onRestoreForm: () => {},
      onRestoreOccurrence: () => {},
      onRestoreAllExclusions: () => {},
      onJumpToOccurrence: () => {},
      onClearSearch: () => {},
    })
  );
  assert.ok(html.includes('الواو المفصولة'));
  assert.ok(html.includes('8483'));
  assert.ok(html.includes('من أصل'));
  assert.ok(html.includes('1697'));
  // Highlight engine uses unbroken TextNode with data-match-spans="start-end:termIndex"
  const spanAttrs = [...html.matchAll(/data-match-spans="([^"]+)"/g)].map(m => m[1]);
  assert.equal(spanAttrs.length, 5, 'Page 1 must render 5 highlighted occurrence snippets');
  for (let i = 0; i < 5; i++) {
    const occ = baseGrouped.forms[0].activeOccurrences[i];
    const [rangePart] = spanAttrs[i].split(':');
    const [s, e] = rangePart.split('-').map(Number);
    const snippet = buildContextualSnippet(
      occ.provenance.rawAyahText,
      occ.tokenSpanStart,
      occ.tokenSpanEnd,
      3,
      {
        rawMatchStart: occ.provenance.rawMatchStart,
        rawMatchEnd: occ.provenance.rawMatchEnd,
        termIndex: occ.termIndex,
        queryTerm: occ.queryTerm,
      }
    );
    const slice = snippet.matchedText.slice(s, e);
    assert.ok(slice === 'وَ' || slice === 'وَّ', `Unexpected highlighted slice "${slice}"`);
  }
  // Verify a shaddah-waw occurrence ('وَّ') also highlights strictly the prefix
  const shaddahOcc = baseGrouped.forms[0].activeOccurrences.find(o => o.provenance.matchedSlice === 'وَّ');
  assert.ok(shaddahOcc, 'Expected at least one وَّ occurrence in Hafs');
  const shaddahSnippet = buildContextualSnippet(
    shaddahOcc.provenance.rawAyahText,
    shaddahOcc.tokenSpanStart,
    shaddahOcc.tokenSpanEnd,
    3,
    {
      rawMatchStart: shaddahOcc.provenance.rawMatchStart,
      rawMatchEnd: shaddahOcc.provenance.rawMatchEnd,
      termIndex: shaddahOcc.termIndex,
      queryTerm: shaddahOcc.queryTerm,
    }
  );
  assert.equal(shaddahSnippet.highlightSpans.length, 1);
  assert.equal(
    shaddahSnippet.matchedText.slice(
      shaddahSnippet.highlightSpans[0].rawStart,
      shaddahSnippet.highlightSpans[0].rawEnd
    ),
    'وَّ'
  );
});

test('Waw Prefix Grouping: does NOT affect bare "و", normal queries, or non-waw terms in multi-term "/" queries', () => {
  const engine = getSharedSearchEngine();

  // Bare 'و' (without trailing space) keeps separate forms per containing word
  const bareWawS90 = engine.search('و', { mode: 'orthographic', reading: 'hafs', surahFilter: [90] });
  const bareWawGrouped = groupAndClassifyMatches({
    matches: bareWawS90.matches,
    mode: 'orthographic',
    boundaryMode: 'none',
    reading: 'hafs',
  });
  assert.ok(bareWawGrouped.forms.length > 10);
  assert.equal(bareWawGrouped.forms.some(f => f.surfaceForm === 'الواو المفصولة'), false);

  // Mixed multi-term query 'الله / و ': trailing space on the last segment activates detached-waw group,
  // while 'الله' forms remain separate
  const mixedQuery = 'الله / و ';
  const parsedMixed = parseSearchQuery(mixedQuery, { mode: 'orthographic' });
  const mixedRes = engine.search(mixedQuery, { mode: 'orthographic', reading: 'hafs', surahFilter: [2], includeDetachedWaw: true });
  const mixedGrouped = groupAndClassifyMatches({
    matches: mixedRes.matches,
    mode: 'orthographic',
    boundaryMode: parsedMixed.boundaryMode,
    termBoundaryModes: parsedMixed.termBoundaryModes,
    reading: 'hafs',
    includeDetachedWaw: true,
  });
  const wawForms = mixedGrouped.forms.filter(f => f.isDetachedWawGroup);
  const nonWawForms = mixedGrouped.forms.filter(f => !f.isDetachedWawGroup);
  assert.equal(wawForms.length, 1);
  assert.equal(wawForms[0].surfaceForm, 'الواو المفصولة');
  assert.equal(
    wawForms[0].totalCount,
    engine.search('و ', { mode: 'orthographic', reading: 'hafs', surahFilter: [2], includeDetachedWaw: true }).matches.filter(m => m.wawPrefix).length
  );
  assert.ok(nonWawForms.length > 1, 'Non-waw term forms in mixed "/" query must stay independent');
  assert.ok(nonWawForms.some(f => f.surfaceForm.includes('ٱللَّه')));
  assert.ok(nonWawForms.some(f => f.surfaceForm === 'هُوَ'));
  assert.ok(nonWawForms.some(f => f.surfaceForm === 'أَوْ'));

  // Regression: 'أو ' and 'هو ' keep exact word-end matching behavior & standalone forms
  const awRes = engine.search('أو ', { mode: 'orthographic', reading: 'hafs', includeDetachedWaw: true });
  const huRes = engine.search('هو ', { mode: 'orthographic', reading: 'hafs', includeDetachedWaw: true });
  assert.ok(awRes.totalMatches > 250);
  assert.ok(huRes.totalMatches > 400);
  assert.equal(awRes.matches.some(m => m.wawPrefix), false);
  assert.equal(huRes.matches.some(m => m.wawPrefix), false);

  // Dual-waw word 'وَهُوَ' produces TWO distinct spans when ON, ONE word-final span when OFF
  const wahuwaOn = engine.findMatchesInText('وَهُوَ ٱلَّذِى', 'و ', { mode: 'orthographic', includeDetachedWaw: true });
  assert.equal(wahuwaOn.length, 2);
  assert.equal(wahuwaOn[0].rawStart, 0);
  assert.equal(wahuwaOn[0].matchedSlice, 'وَ');
  assert.ok(wahuwaOn[1].rawStart > wahuwaOn[0].rawEnd);
  assert.equal(wahuwaOn[1].matchedSlice, 'وَ');

  const wahuwaOff = engine.findMatchesInText('وَهُوَ ٱلَّذِى', 'و ', { mode: 'orthographic', includeDetachedWaw: false });
  assert.equal(wahuwaOff.length, 1);
  assert.ok(wahuwaOff[0].rawStart > 0);
  assert.equal(wahuwaOff[0].matchedSlice, 'وَ');

  // Waqf marks after word-final waw ('عَدُوٌّۭ ۖ') keep exact raw UTF-16 slice alignment
  const waqfFinal = engine.findMatchesInText('بَعْضُكُمْ لِبَعْضٍ عَدُوٌّۭ ۖ وَلَكُمْ', 'و ', { mode: 'orthographic', includeDetachedWaw: true });
  assert.equal(waqfFinal.length, 2);
  assert.ok(waqfFinal[0].matchedSlice.startsWith('و'));
  assert.ok(waqfFinal[0].rawEnd <= 'بَعْضُكُمْ لِبَعْضٍ عَدُوٌّۭ ۖ وَلَكُمْ'.length);
  assert.equal(waqfFinal[1].matchedSlice, 'وَ');

  // Normal word query starting with waw ('ولد') keeps independent surface forms
  const waladRes = engine.search('ولد', { mode: 'orthographic', reading: 'hafs' });
  const waladGrouped = groupAndClassifyMatches({
    matches: waladRes.matches,
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.ok(waladGrouped.forms.length > 5);
  assert.equal(waladGrouped.forms.some(f => f.surfaceForm === 'الواو المفصولة'), false);
});

test('Waw Visual Split Toggle: includeDetachedWaw OFF vs ON vs omitted on Hafs & Warsh with zero stale cache leakage', () => {
  const engine = getSharedSearchEngine();

  const expected = {
    hafs: { trad: 1061, prefix: 8483, union: 9544, tradForms: 50, dotlessTrad: 1118, dotlessUnion: 9601 },
    warsh: { trad: 1058, prefix: 8457, union: 9515, tradForms: 65, dotlessTrad: 1114, dotlessUnion: 9571 },
  } as const;

  for (const reading of ['hafs', 'warsh'] as const) {
    const exp = expected[reading];

    // Toggle OFF -> ON -> OFF on the exact same engine instance
    const off1 = engine.search('و ', { mode: 'orthographic', reading, includeDetachedWaw: false });
    const omitted = engine.search('و ', { mode: 'orthographic', reading });
    const on = engine.search('و ', { mode: 'orthographic', reading, includeDetachedWaw: true });
    const off2 = engine.search('و ', { mode: 'orthographic', reading, includeDetachedWaw: false });

    for (const r of [off1, omitted, off2]) {
      assert.equal(r.totalMatches, exp.trad, `${reading} OFF totalMatches must be traditional only`);
      assert.equal(r.matches.filter(m => m.wawPrefix === true).length, 0);
      const grouped = groupAndClassifyMatches({
        matches: r.matches,
        mode: 'orthographic',
        boundaryMode: 'ends_at_word_boundary',
        reading,
        includeDetachedWaw: false,
      });
      assert.equal(grouped.forms.some(f => f.isDetachedWawGroup || f.surfaceForm === DETACHED_WAW_GROUP_LABEL), false);
      assert.equal(grouped.forms.length, exp.tradForms);
      assert.ok(grouped.forms.some(f => f.surfaceForm === 'هُوَ'));
      assert.ok(grouped.forms.some(f => f.surfaceForm === 'أَوْ'));
      assert.ok(grouped.forms.some(f => f.surfaceForm === 'وَهُوَ'));
    }

    assert.equal(on.totalMatches, exp.union);
    assert.equal(on.matches.filter(m => m.wawPrefix === true).length, exp.prefix);
    assert.equal(on.matches.filter(m => !m.wawPrefix).length, exp.trad);
    const groupedOn = groupAndClassifyMatches({
      matches: on.matches,
      mode: 'orthographic',
      boundaryMode: 'ends_at_word_boundary',
      reading,
      includeDetachedWaw: true,
    });
    assert.equal(groupedOn.forms.filter(f => f.isDetachedWawGroup).length, 1);
    assert.equal(groupedOn.forms.length, exp.tradForms + 1);
    assert.ok(groupedOn.forms.some(f => f.surfaceForm === 'هُوَ'));
    assert.ok(groupedOn.forms.some(f => f.surfaceForm === 'أَوْ'));

    // mushaf_rasm and dotless parity
    const rasmOff = engine.search('و ', { mode: 'mushaf_rasm', reading, includeDetachedWaw: false });
    assert.equal(rasmOff.totalMatches, exp.trad);
    assert.equal(rasmOff.matches.some(m => m.wawPrefix), false);

    const dotlessOff = engine.search('و ', { mode: 'orthographic', dotlessSearch: true, reading, includeDetachedWaw: false });
    const dotlessOn = engine.search('و ', { mode: 'orthographic', dotlessSearch: true, reading, includeDetachedWaw: true });
    assert.equal(dotlessOff.totalMatches, exp.dotlessTrad);
    assert.equal(dotlessOff.matches.some(m => m.wawPrefix), false);
    assert.equal(dotlessOn.totalMatches, exp.dotlessUnion);
    assert.equal(dotlessOn.matches.filter(m => m.wawPrefix === true).length, exp.prefix);

    // Sidebar SSR renders cleanly without «الواو المفصولة» when OFF
    const groupedOff = groupAndClassifyMatches({
      matches: off1.matches,
      mode: 'orthographic',
      boundaryMode: 'ends_at_word_boundary',
      reading,
      includeDetachedWaw: false,
    });
    const htmlOff = renderToStaticMarkup(
      React.createElement(SearchResultsSidebarPanel, {
        query: 'و ',
        parsedQuery: parseSearchQuery('و ', { mode: 'orthographic' }),
        searchMode: 'orthographic',
        includeDetachedWaw: false,
        reading,
        searchScope: 'quran',
        onSearchScopeChange: () => {},
        currentSurahNumber: 1,
        currentSurahName: 'الفاتحة',
        summary: groupedOff,
        sortBy: 'frequency_desc',
        onSortByChange: () => {},
        filterText: '',
        onFilterTextChange: () => {},
        expandedForms: new Set(),
        onToggleExpandForm: () => {},
        selectedForms: new Set(),
        onToggleSelectForm: () => {},
        onSelectAllVisibleForms: () => {},
        onClearSelectedForms: () => {},
        onExcludeForm: () => {},
        onExcludeSelectedForms: () => {},
        onExcludeOccurrence: () => {},
        onRestoreForm: () => {},
        onRestoreOccurrence: () => {},
        onRestoreAllExclusions: () => {},
        onJumpToOccurrence: () => {},
        onClearSearch: () => {},
      })
    );
    assert.equal(htmlOff.includes('الواو المفصولة'), false, `${reading} sidebar OFF must hide الواو المفصولة`);
    assert.ok(htmlOff.includes('هُوَ'));
    assert.ok(htmlOff.includes('أَوْ'));
  }
});
