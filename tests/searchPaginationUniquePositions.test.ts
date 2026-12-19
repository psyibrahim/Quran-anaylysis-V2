import test from 'node:test';
import assert from 'node:assert/strict';
import { UnifiedQuranSearchEngine } from '../src/search/searchEngine';
import {
  aggregateSearchResultSet,
  evaluateCentralQuery,
} from '../src/search/queryMatchAggregation';
import type { RawSurahData } from '../src/search/types';

test('1. Exact 100 matches in 80 unique positions: capping returned results to 10 preserves 100 / 80 stats', () => {
  // Build 80 ayahs:
  // - First 20 ayahs contain "الحمد" (matched by BOTH "حمد" and "الحمد" -> overlapping span = 1 unique position, 2 matches)
  // - Next 60 ayahs contain "حمد" only (matched by "حمد" only -> 1 unique position, 1 match)
  // Total matches = (20 * 2) + (60 * 1) = 100
  // Unique physical positions = 20 + 60 = 80
  // Unique ayahs = 80
  const ayahs = Array.from({ length: 80 }, (_, idx) => ({
    numberInSurah: idx + 1,
    textUthmani: idx < 20 ? 'الحمد لله' : 'حمد الله',
  }));
  const syntheticCorpus: RawSurahData[] = [
    {
      number: 1,
      name: 'سورة اختبارية',
      ayahs,
    },
  ];
  const engine = new UnifiedQuranSearchEngine(syntheticCorpus, syntheticCorpus);

  const fullResult = engine.search('حمد / الحمد', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  const fullAgg = aggregateSearchResultSet(fullResult);

  assert.equal(fullAgg.totalRawItemMatches, 100);
  assert.equal(fullAgg.uniquePositionsCount, 80);
  assert.equal(fullAgg.uniqueAyahsCount, 80);
  assert.equal(fullAgg.searchResultSet.matches.length, 100);
  assert.equal(fullAgg.items[0].totalMatches, 80);
  assert.equal(fullAgg.items[0].uniquePositionsCount, 80);
  assert.equal(fullAgg.items[1].totalMatches, 20);
  assert.equal(fullAgg.items[1].uniquePositionsCount, 20);

  // Now cap returned results to first 10 matches
  const cappedResult = engine.search('حمد / الحمد', {
    mode: 'orthographic',
    reading: 'hafs',
    maxReturnedMatches: 10,
  });
  const cappedAgg = aggregateSearchResultSet(cappedResult);

  assert.equal(cappedResult.matches.length, 10);
  assert.equal(cappedAgg.searchResultSet.matches.length, 10);
  assert.equal(cappedAgg.totalRawItemMatches, 100);
  assert.equal(cappedAgg.uniquePositionsCount, 80);
  assert.equal(cappedAgg.uniqueAyahsCount, 80);
  assert.equal(cappedAgg.items[0].totalMatches, 80);
  assert.equal(cappedAgg.items[0].uniquePositionsCount, 80);
  assert.equal(cappedAgg.items[0].uniqueAyahsCount, 80);
  assert.equal(cappedAgg.items[1].totalMatches, 20);
  assert.equal(cappedAgg.items[1].uniquePositionsCount, 20);
  assert.equal(cappedAgg.items[1].uniqueAyahsCount, 20);

  // Token-aligned deduplication must also stay exact
  const cappedAligned = aggregateSearchResultSet(cappedResult, { alignToTokenBounds: true });
  assert.equal(cappedAligned.uniquePositionsCount, 80);
  assert.equal(cappedAligned.items[0].uniquePositionsCount, 80);
  assert.equal(cappedAligned.items[1].uniquePositionsCount, 20);

  // Even when maxReturnedMatches is 0, stats stay 100 / 80
  const zeroCapResult = engine.search('حمد / الحمد', {
    mode: 'orthographic',
    reading: 'hafs',
    maxReturnedMatches: 0,
  });
  const zeroCapAgg = aggregateSearchResultSet(zeroCapResult);
  assert.equal(zeroCapResult.matches.length, 0);
  assert.equal(zeroCapAgg.totalRawItemMatches, 100);
  assert.equal(zeroCapAgg.uniquePositionsCount, 80);
  assert.equal(zeroCapAgg.uniqueAyahsCount, 80);
  assert.equal(zeroCapAgg.items[0].uniquePositionsCount, 80);
  assert.equal(zeroCapAgg.items[1].uniquePositionsCount, 20);
});

test('2. Multiple overlapping and disjoint matches within the same ayah are counted accurately under truncation', () => {
  const syntheticCorpus: RawSurahData[] = [
    {
      number: 1,
      name: 'آية واحدة',
      ayahs: [
        {
          numberInSurah: 1,
          // Two disjoint occurrences of "الله", each overlapped by "لله" or full word
          textUthmani: 'بسم الله الرحمن الله الرحيم',
        },
      ],
    },
  ];
  const engine = new UnifiedQuranSearchEngine(syntheticCorpus, syntheticCorpus);

  // "الله / بسم الله الرحمن / الرحمن" in 1 ayah:
  // - "الله" matches 2 disjoint positions (pos 1 and pos 2)
  // - "بسم الله الرحمن" overlaps pos 1
  // - "الرحمن" overlaps "بسم الله الرحمن"
  // Raw totalMatches = 4, uniquePositions = 2, uniqueAyahs = 1
  const full = aggregateSearchResultSet(
    engine.search('الله / بسم الله الرحمن / الرحمن', {
      mode: 'orthographic',
      reading: 'hafs',
    })
  );
  assert.equal(full.totalRawItemMatches, 4);
  assert.equal(full.uniquePositionsCount, 2);
  assert.equal(full.uniqueAyahsCount, 1);

  const capped = aggregateSearchResultSet(
    engine.search('الله / بسم الله الرحمن / الرحمن', {
      mode: 'orthographic',
      reading: 'hafs',
      maxReturnedMatches: 1,
    })
  );
  assert.equal(capped.searchResultSet.matches.length, 1);
  assert.equal(capped.totalRawItemMatches, 4);
  assert.equal(capped.uniquePositionsCount, 2);
  assert.equal(capped.uniqueAyahsCount, 1);
  assert.equal(capped.items[0].totalMatches, 2);
  assert.equal(capped.items[0].uniquePositionsCount, 2);
  assert.equal(capped.items[1].totalMatches, 1);
  assert.equal(capped.items[1].uniquePositionsCount, 1);
  assert.equal(capped.items[2].totalMatches, 1);
  assert.equal(capped.items[2].uniquePositionsCount, 1);
});

test('3. Multi-term slash (/) queries on real Hafs & Warsh corpora keep exact stats across caps and dedup modes', () => {
  for (const reading of ['hafs', 'warsh'] as const) {
    for (const alignToTokenBounds of [false, true]) {
      const full = evaluateCentralQuery(
        'الله / بسم الله الرحمن الرحيم / الرحمن',
        { mode: 'orthographic', reading },
        { alignToTokenBounds }
      );
      for (const cap of [0, 1, 5, 10, 50]) {
        const capped = evaluateCentralQuery(
          'الله / بسم الله الرحمن الرحيم / الرحمن',
          { mode: 'orthographic', reading, maxReturnedMatches: cap },
          { alignToTokenBounds }
        );
        assert.equal(capped.searchResultSet.matches.length, Math.min(cap, full.searchResultSet.matches.length));
        assert.equal(capped.totalRawItemMatches, full.totalRawItemMatches);
        assert.equal(capped.uniquePositionsCount, full.uniquePositionsCount);
        assert.equal(capped.uniqueAyahsCount, full.uniqueAyahsCount);
        assert.equal(capped.items.length, full.items.length);
        for (let i = 0; i < full.items.length; i++) {
          assert.equal(capped.items[i].totalMatches, full.items[i].totalMatches);
          assert.equal(capped.items[i].uniquePositionsCount, full.items[i].uniquePositionsCount);
          assert.equal(capped.items[i].uniqueAyahsCount, full.items[i].uniqueAyahsCount);
        }
      }
    }
  }
});

test('4. Uncapped queries (no limit or limit >= total) keep identical results and stats', () => {
  const withoutLimit = evaluateCentralQuery('الرحمن / الرحيم', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  const largeLimit = evaluateCentralQuery('الرحمن / الرحيم', {
    mode: 'orthographic',
    reading: 'hafs',
    maxReturnedMatches: 100_000,
  });

  assert.equal(largeLimit.searchResultSet.matches.length, withoutLimit.searchResultSet.matches.length);
  assert.equal(largeLimit.totalRawItemMatches, withoutLimit.totalRawItemMatches);
  assert.equal(largeLimit.uniquePositionsCount, withoutLimit.uniquePositionsCount);
  assert.equal(largeLimit.uniqueAyahsCount, withoutLimit.uniqueAyahsCount);
  assert.deepEqual(
    largeLimit.items.map((it) => ({
      term: it.term,
      total: it.totalMatches,
      pos: it.uniquePositionsCount,
      ayahs: it.uniqueAyahsCount,
      len: it.matches.length,
    })),
    withoutLimit.items.map((it) => ({
      term: it.term,
      total: it.totalMatches,
      pos: it.uniquePositionsCount,
      ayahs: it.uniqueAyahsCount,
      len: it.matches.length,
    }))
  );
});

test('5. Zero-match and invalid queries return exact zeros and empty arrays with or without maxReturnedMatches', () => {
  for (const query of ['كلمةغيرموجودةابدا', '///', '   ']) {
    for (const maxReturnedMatches of [undefined, 0, 10]) {
      const res = evaluateCentralQuery(query, {
        mode: 'orthographic',
        reading: 'hafs',
        ...(maxReturnedMatches !== undefined ? { maxReturnedMatches } : {}),
      });
      assert.equal(res.totalRawItemMatches, 0);
      assert.equal(res.uniquePositionsCount, 0);
      assert.equal(res.uniqueAyahsCount, 0);
      assert.equal(res.searchResultSet.totalMatches, 0);
      assert.equal(res.searchResultSet.uniqueAyahsCount, 0);
      assert.deepEqual(res.searchResultSet.matches, []);
      if (query === 'كلمةغيرموجودةابدا') {
        assert.equal(res.items.length, 1);
        assert.equal(res.items[0].totalMatches, 0);
        assert.equal(res.items[0].uniquePositionsCount, 0);
        assert.equal(res.items[0].uniqueAyahsCount, 0);
        assert.deepEqual(res.items[0].matches, []);
      } else {
        assert.deepEqual(res.items, []);
      }
    }
  }
});
