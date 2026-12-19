import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildHighlightSegments,
  DEFAULT_ORTHOGRAPHIC_RULES,
  evaluateCentralQuery,
  getSharedSearchEngine,
  groupAndClassifyMatches,
} from '../src/search';
import { computeUnifiedWordComparison } from '../src/search/wordComparisonUnified';
import { buildWholeQuranSurahResultGroups } from '../src/utils/readerWholeQuranSearch';
import { searchCorpusWithStandard } from '../src/utils/standardsSearchEngine';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { getSharedGraphicRepository } from '../src/labs/wordFrequencies/corpusLoader';
import { executeComprehensiveQuranSearch } from '../src/labs/wordFrequencies/comprehensiveSearch';
import { SearchResultsSidebarPanel } from '../src/components/search/SearchResultsSidebarPanel';
import type { QuranSurahCorpus } from '../src/types';

const hafs: QuranSurahCorpus[] = JSON.parse(
  fs.readFileSync('src/data/quranCorpus.json', 'utf8')
);
const warsh: QuranSurahCorpus[] = JSON.parse(
  fs.readFileSync('src/data/madani/quranCorpus_madani.json', 'utf8')
);

const engine = getSharedSearchEngine();

test('1. Count type separation: matches vs unique positions vs ayahs vs term items (Hafs & Warsh)', () => {
  const hafsAllah = evaluateCentralQuery('الله', { mode: 'orthographic', reading: 'hafs' });
  assert.equal(hafsAllah.totalRawItemMatches, 2557);
  assert.equal(hafsAllah.uniquePositionsCount, 2557);
  assert.equal(hafsAllah.uniqueAyahsCount, 1746);
  assert.equal(hafsAllah.items.length, 1);

  const warshAllah = evaluateCentralQuery('الله', { mode: 'orthographic', reading: 'warsh' });
  assert.equal(warshAllah.totalRawItemMatches, 2555);
  assert.equal(warshAllah.uniquePositionsCount, 2555);
  assert.equal(warshAllah.uniqueAyahsCount, 1743);
  assert.equal(warshAllah.items.length, 1);

  const hafsMulti = evaluateCentralQuery('محمد/عيسى/الله', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.equal(hafsMulti.items.length, 3);
  assert.deepEqual(
    hafsMulti.items.map((it) => it.totalMatches),
    [4, 25, 2557]
  );
  assert.equal(hafsMulti.totalRawItemMatches, 2586);
  assert.equal(hafsMulti.uniquePositionsCount, 2586);
  assert.equal(hafsMulti.uniqueAyahsCount, 1754);
});

test('2. Repetition within a single ayah counts every occurrence, 1 ayah, and highlights every occurrence', () => {
  const hafs282 = engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
  });
  const matchesHafs282 = hafs282.matches.filter((m) => m.ayahNumber === 282);
  assert.equal(matchesHafs282.length, 6);
  const segsHafs282 = buildHighlightSegments(
    matchesHafs282[0].rawAyahText,
    matchesHafs282.map((m) => ({
      rawStart: m.rawMatchStart,
      rawEnd: m.rawMatchEnd,
      term: m.query,
      termIndex: m.termIndex,
    }))
  );
  assert.equal(segsHafs282.filter((s) => s.isMatch).length, 6);

  const warsh255 = engine.search('الله', {
    mode: 'orthographic',
    reading: 'warsh',
    surahFilter: [2],
  });
  const matchesWarsh255 = warsh255.matches.filter((m) => m.ayahNumber === 255);
  assert.equal(matchesWarsh255.length, 2);
  const segsWarsh255 = buildHighlightSegments(
    matchesWarsh255[0].rawAyahText,
    matchesWarsh255.map((m) => ({
      rawStart: m.rawMatchStart,
      rawEnd: m.rawMatchEnd,
      term: m.query,
      termIndex: m.termIndex,
    }))
  );
  assert.equal(segsWarsh255.filter((s) => s.isMatch).length, 2);

  // Grouping a single repeated ayah yields 6 matches, 6 unique positions, and 1 ayah
  const grouped282 = groupAndClassifyMatches({
    matches: matchesHafs282,
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.equal(grouped282.stats.totalMatchesAfter, 6);
  assert.equal(grouped282.stats.uniquePositionsAfter, 6);
  assert.equal(grouped282.stats.totalAyahsAfter, 1);
});

test('3. Overlapping slash (/) alternatives preserve raw counts while deduplicating unique positions', () => {
  const dup = evaluateCentralQuery('الله/الله', { mode: 'orthographic', reading: 'hafs' });
  assert.equal(dup.totalRawItemMatches, 5114);
  assert.equal(dup.uniquePositionsCount, 2557);
  assert.equal(dup.uniqueAyahsCount, 1746);

  const groupedDup = groupAndClassifyMatches({
    matches: dup.searchResultSet.matches,
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.equal(groupedDup.stats.totalMatchesBefore, 5114);
  assert.equal(groupedDup.stats.totalMatchesAfter, 5114);
  assert.equal(groupedDup.stats.uniquePositionsBefore, 2557);
  assert.equal(groupedDup.stats.uniquePositionsAfter, 2557);
  assert.equal(groupedDup.stats.totalAyahsAfter, 1746);

  const overlap = evaluateCentralQuery('الله/اللهم', { mode: 'orthographic', reading: 'hafs' });
  assert.equal(overlap.totalRawItemMatches, 2562);
  assert.equal(overlap.uniquePositionsCount, 2557);
  assert.equal(overlap.uniqueAyahsCount, 1746);

  const mixed = evaluateCentralQuery('الله/بسم الله الرحمن الرحيم/الرحمن', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.equal(mixed.totalRawItemMatches, 2607);
  assert.equal(mixed.uniquePositionsCount, 2603);
  assert.equal(mixed.uniqueAyahsCount, 1789);

  const comp = computeUnifiedWordComparison(
    hafs,
    ['الله/الله'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs'
  );
  assert.equal(comp.singleStats[0].uniquePositionsCount, 2557);
  assert.equal(comp.singleStats[0].totalMatches, 5114);
  assert.equal(comp.singleStats[0].overlappingPositionsCount, 2557);
  assert.equal(comp.singleStats[0].ayahCount, 1746);
});

test('4. Pagination preserves exact totals, unique positions, and deterministic non-duplicating pages', () => {
  for (const q of ['الله', 'الله/الله', 'محمد/عيسى/الله', 'الله/اللهم']) {
    const full = evaluateCentralQuery(q, { mode: 'orthographic', reading: 'hafs' });
    for (const cap of [0, 1, 10, 20, 100000]) {
      const capped = evaluateCentralQuery(q, {
        mode: 'orthographic',
        reading: 'hafs',
        maxReturnedMatches: cap,
      });
      assert.equal(capped.searchResultSet.matches.length, Math.min(cap, full.totalRawItemMatches));
      assert.equal(capped.totalRawItemMatches, full.totalRawItemMatches);
      assert.equal(capped.uniquePositionsCount, full.uniquePositionsCount);
      assert.equal(capped.uniqueAyahsCount, full.uniqueAyahsCount);
      capped.items.forEach((it, idx) => {
        assert.equal(it.totalMatches, full.items[idx].totalMatches);
        assert.equal(it.uniquePositionsCount, full.items[idx].uniquePositionsCount);
        assert.equal(it.uniqueAyahsCount, full.items[idx].uniqueAyahsCount);
      });
    }
  }

  // Standards search engine pagination
  const stdFull = searchCorpusWithStandard(hafs, 'الله/الله', BASELINE_STANDARD_PROFILE);
  const std10 = searchCorpusWithStandard(hafs, 'الله/الله', BASELINE_STANDARD_PROFILE, {
    maxReturnedMatches: 10,
  });
  assert.equal(std10.matches.length, 10);
  assert.equal(std10.totalMatches, stdFull.totalMatches);
  assert.equal(std10.uniqueAyahsCount, stdFull.uniqueAyahsCount);

  // Whole-Quran progressive paging continuity and uniqueness
  const all = engine.search('الله', { mode: 'orthographic', reading: 'hafs' });
  const byAyah = new Map<string, typeof all.matches>();
  for (const m of all.matches) {
    const key = `${m.surahNumber}:${m.ayahNumber}`;
    const arr = byAyah.get(key) ?? [];
    arr.push(m);
    byAyah.set(key, arr);
  }
  const p30 = buildWholeQuranSurahResultGroups(hafs, byAyah, 30);
  const p60 = buildWholeQuranSurahResultGroups(hafs, byAyah, 60);
  const p30Keys = p30.visibleGroups.flatMap((g) =>
    g.visibleAyahs.map((a) => `${g.surah.number}:${a.numberInSurah}`)
  );
  const p60Keys = p60.visibleGroups.flatMap((g) =>
    g.visibleAyahs.map((a) => `${g.surah.number}:${a.numberInSurah}`)
  );
  assert.equal(p30.totalAyahs, 1746);
  assert.equal(p60.totalAyahs, 1746);
  assert.equal(p30.totalOccurrences, 2557);
  assert.equal(p60.totalOccurrences, 2557);
  assert.equal(new Set(p60Keys).size, 60);
  assert.ok(p30Keys.every((k, i) => p60Keys[i] === k));
});

test('5. Hafs and Warsh results, caches, and word frequency repositories remain strictly isolated', () => {
  const h1 = engine.search('عَلِيمًا', { mode: 'orthographic', reading: 'hafs' });
  const w1 = engine.search('عَلِيمًا', { mode: 'orthographic', reading: 'warsh' });
  const h2 = engine.search('عَلِيمًا', { mode: 'orthographic', reading: 'hafs' });
  assert.equal(h1.totalMatches, 22);
  assert.equal(w1.totalMatches, 22);
  assert.equal(h2.totalMatches, 22);
  assert.equal(h1.uniqueAyahsCount, h2.uniqueAyahsCount);

  const hafsRepo = getSharedGraphicRepository('hafs');
  const warshRepo = getSharedGraphicRepository('warsh');
  const wfHafs = executeComprehensiveQuranSearch({
    query: 'الله/الله',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
  });
  const wfWarsh = executeComprehensiveQuranSearch({
    query: 'الله/الله',
    riwayah: 'warsh',
    repository: warshRepo,
    searchMode: 'orthographic',
  });
  assert.equal(wfHafs.totalMatchedOccurrencesCount, 2557);
  assert.equal(wfHafs.rawEngineMatchesCount, 5114);
  assert.equal(wfWarsh.totalMatchedOccurrencesCount, 2555);
  assert.equal(wfWarsh.rawEngineMatchesCount, 5110);
  assert.throws(() =>
    executeComprehensiveQuranSearch({
      query: 'الله',
      riwayah: 'warsh',
      repository: hafsRepo,
      searchMode: 'orthographic',
    })
  );
});

test('6. Sorting never mutates counts and sidebar filtering preserves unfiltered totals while reporting filtered counts', () => {
  const allHafs = engine.search('الله', { mode: 'orthographic', reading: 'hafs' });
  for (const sortBy of ['frequency_desc', 'frequency_asc', 'mushaf_order', 'arabic_alpha'] as const) {
    const grouped = groupAndClassifyMatches({
      matches: allHafs.matches,
      mode: 'orthographic',
      reading: 'hafs',
      sortBy,
    });
    assert.equal(grouped.stats.totalFormsAfter, 14);
    assert.equal(grouped.stats.totalMatchesAfter, 2557);
    assert.equal(grouped.stats.uniquePositionsAfter, 2557);
    assert.equal(grouped.stats.totalAyahsAfter, 1746);
  }

  const filtered = groupAndClassifyMatches({
    matches: allHafs.matches,
    mode: 'orthographic',
    reading: 'hafs',
    filterText: 'بالله',
  });
  assert.equal(filtered.forms.length, 2);
  assert.equal(filtered.stats.totalFormsAfter, 14);
  assert.equal(filtered.stats.totalMatchesAfter, 2557);
  assert.equal(filtered.stats.uniquePositionsAfter, 2557);
  assert.equal(filtered.stats.totalAyahsAfter, 1746);

  const htmlFiltered = renderToStaticMarkup(
    React.createElement(SearchResultsSidebarPanel, {
      query: 'الله',
      parsedQuery: allHafs.parsedQuery,
      searchMode: 'orthographic',
      reading: 'hafs',
      searchScope: 'quran',
      onSearchScopeChange: () => {},
      currentSurahNumber: 1,
      currentSurahName: 'الفاتحة',
      summary: filtered,
      sortBy: 'frequency_desc',
      onSortByChange: () => {},
      filterText: 'بالله',
      onFilterTextChange: () => {},
      expandedForms: new Set<string>(),
      onToggleExpandForm: () => {},
      selectedForms: new Set<string>(),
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
  assert.ok(htmlFiltered.includes('search-results-filter-summary'));
  assert.ok(htmlFiltered.includes('المعروض بعد التصفية:'));
  assert.ok(htmlFiltered.includes('من أصل'));
});

test('7. SearchResultsSidebarPanel clearly separates unique positions from raw term matches for overlapping / queries', () => {
  const dup = engine.search('الله/الله', { mode: 'orthographic', reading: 'hafs' });
  const summary = groupAndClassifyMatches({
    matches: dup.matches,
    mode: 'orthographic',
    reading: 'hafs',
  });
  const html = renderToStaticMarkup(
    React.createElement(SearchResultsSidebarPanel, {
      query: 'الله/الله',
      parsedQuery: dup.parsedQuery,
      searchMode: 'orthographic',
      reading: 'hafs',
      searchScope: 'quran',
      onSearchScopeChange: () => {},
      currentSurahNumber: 1,
      currentSurahName: 'الفاتحة',
      summary,
      sortBy: 'frequency_desc',
      onSortByChange: () => {},
      filterText: '',
      onFilterTextChange: () => {},
      expandedForms: new Set<string>(),
      onToggleExpandForm: () => {},
      selectedForms: new Set<string>(),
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
  assert.ok(html.includes('2557'));
  assert.ok(html.includes('موضع فريد'));
  assert.ok(html.includes('5114 تطابق'));
  assert.ok(html.includes('1746'));
});

test('8. Phase 4 UI guards: QuranicPositionExplorer scope reset, WordComparatorLab unique column, VerseCollectorPanel rules reset', () => {
  const explorerSrc = fs.readFileSync('src/components/QuranicPositionExplorer.tsx', 'utf8');
  assert.match(explorerSrc, /searchScope,\s*selectedSurahNumber,\s*excludedPositionTermIndices/);
  assert.ok(explorerSrc.includes('wordSearchResult.uniquePositionsCount'));
  assert.ok(explorerSrc.includes('wordSearchResult.uniqueAyahsCount'));

  const comparatorSrc = fs.readFileSync('src/components/WordComparatorLab.tsx', 'utf8');
  assert.ok(comparatorSrc.includes('item.uniquePositionsCount.toLocaleString'));

  const collectorSrc = fs.readFileSync('src/components/mutashabihat/VerseCollectorPanel.tsx', 'utf8');
  assert.ok(collectorSrc.includes('unifiedSearch.orthographicRules'));
  assert.ok(collectorSrc.includes('unifiedSearch.mushafRasmRules'));

  const readerSrc = fs.readFileSync('src/components/QuranReader.tsx', 'utf8');
  assert.ok(readerSrc.includes('scopeActiveUniquePositionsCount'));
  assert.ok(readerSrc.includes('currentSurahActiveUniquePositionsCount'));
});
