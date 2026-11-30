import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import hafsCorpusRaw from '../src/data/quranCorpus.json';
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import {
  AyahMetaLookupEntry,
  buildContextualSnippet,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  RawSurahData,
  resolveOrthographicRules,
} from '../src/search';
import {
  getOccurrencePaginationState,
  getResponsiveOccurrencePageSize,
  OCCURRENCE_PAGE_SIZE_OPTIONS,
  recalculatePageOnPageSizeChange,
  SearchResultsSidebarPanel,
} from '../src/components/search/SearchResultsSidebarPanel';

const engine = getSharedSearchEngine();

function buildMetaMap(rawCorpus: any[]): Map<string, AyahMetaLookupEntry> {
  const map = new Map<string, AyahMetaLookupEntry>();
  for (const surah of rawCorpus) {
    for (const ayah of surah.ayahs) {
      map.set(`${surah.number}:${ayah.numberInSurah}`, {
        surahNumber: surah.number,
        surahName: surah.name,
        ayahNumber: ayah.numberInSurah,
        juz: ayah.juz,
        page: ayah.page,
      });
    }
  }
  return map;
}

const hafsMeta = buildMetaMap(hafsCorpusRaw as RawSurahData[]);
const warshMeta = buildMetaMap(warshCorpusRaw as RawSurahData[]);

test('Grouping by exact lexical surface form preserves total count and distinct variants', () => {
  const res = engine.search('هدى', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  assert.ok(res.totalMatches > 10, 'Surah 2 must contain multiple matches for هدى');

  const summary = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  const sumGroupCounts = summary.forms.reduce((acc, g) => acc + g.totalCount, 0);
  assert.equal(sumGroupCounts, res.totalMatches, 'Grouped counts must sum exactly to totalMatches');
  assert.equal(summary.stats.totalMatchesBefore, res.totalMatches);
  assert.equal(summary.stats.totalMatchesAfter, res.totalMatches);
  assert.ok(summary.forms.length >= 4, 'Different surface words containing هدى must stay separate');

  // Ensure occurrences inside each group are in canonical Mushaf order
  for (const group of summary.forms) {
    for (let i = 1; i < group.occurrences.length; i++) {
      const prev = group.occurrences[i - 1];
      const curr = group.occurrences[i];
      const ordered =
        prev.surahNumber < curr.surahNumber ||
        (prev.surahNumber === curr.surahNumber &&
          (prev.ayahNumber < curr.ayahNumber ||
            (prev.ayahNumber === curr.ayahNumber &&
              prev.provenance.rawMatchStart <= curr.provenance.rawMatchStart)));
      assert.ok(ordered, `Occurrences for ${group.surfaceForm} must be canonically ordered`);
    }
  }
});

test('Orthographic normalization never merges distinct original lexical forms', () => {
  const permissiveRules: OrthographicRulesConfig = {
    unifyAlef: true,
    unifyHamzaSeats: true,
    unifyTaaMarbutaAndHaa: true,
    unifyAlifMaqsuraAndYaa: true,
    ignoreDiacriticsAndMarks: true,
    matchScope: 'whole_word',
  };

  const res = engine.search('رحمة', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: permissiveRules,
  });

  const summary = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: permissiveRules,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  const surfaces = summary.forms.map(f => f.surfaceForm);
  const hasOpenTaa = surfaces.some(s => s.includes('ت'));
  const hasMarbuta = surfaces.some(s => s.includes('ة'));
  assert.ok(hasOpenTaa, 'Must preserve Uthmani open-taa رحمت forms');
  assert.ok(hasMarbuta, 'Must preserve taa-marbuta رحمة forms');
  // Every group key must be unique and exact
  assert.equal(new Set(surfaces).size, surfaces.length);
});

test('Engine-derived match classification detects whole vs partial and triggered rules accurately', () => {
  const resPartial = engine.search('هدى', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const summaryPartial = groupAndClassifyMatches({
    matches: resPartial.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  const wholeGroups = summaryPartial.forms.filter(f => f.primaryScope === 'whole_word');
  const partialGroups = summaryPartial.forms.filter(f => f.primaryScope === 'partial_word');
  assert.ok(wholeGroups.length > 0, 'Must classify exact word matches like هُدًى as whole_word');
  assert.ok(partialGroups.length > 0, 'Must classify prefixed/suffixed forms like بِٱلْهُدَىٰ as partial_word');

  // Check unify_taa_haa classification
  const taaRules: OrthographicRulesConfig = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyTaaMarbutaAndHaa: true,
    matchScope: 'whole_word',
  };
  const resTaa = engine.search('رحمه', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: taaRules,
  });
  const summaryTaa = groupAndClassifyMatches({
    matches: resTaa.matches,
    mode: 'orthographic',
    orthographicRules: taaRules,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });
  assert.ok(
    summaryTaa.forms.some(f => f.reasonSummaryLabels.some(l => l.includes('التاء المربوطة'))),
    'Must attribute unify_taa_haa rule when querying رحمه matches رحمة/رحمت'
  );

  // Check mushaf_rasm dagger alif & harakat-ignored classification
  const rasmRes = engine.search('سليمن', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
  });
  const rasmSummary = groupAndClassifyMatches({
    matches: rasmRes.matches,
    mode: 'mushaf_rasm',
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });
  assert.ok(rasmSummary.forms.length > 0);
  assert.ok(
    rasmSummary.forms[0].occurrences.some(o =>
      o.classification.reasonIds.includes('rasm_dagger_alif')
    ),
    'Mushaf Rasm query سليمن matching سُلَيْمَٰنَ should record rasm_dagger_alif reason'
  );
});

test('Form-level and single-occurrence exclusions update before/after counts and restore cleanly', () => {
  const res = engine.search('الهدى', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const base = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  assert.ok(base.forms.length >= 2);
  const firstForm = base.forms[0];
  const secondForm =
    base.forms.find(f => f.surfaceForm !== firstForm.surfaceForm && f.occurrences.length >= 2) ||
    base.forms.find(f => f.surfaceForm !== firstForm.surfaceForm)!;
  const singleOcc = secondForm.occurrences[0];

  // Exclude firstForm entirely + one occurrence of secondForm
  const afterExcl = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
    excludedForms: new Set([firstForm.surfaceForm]),
    excludedOccurrenceIds: new Set([singleOcc.id]),
  });

  assert.equal(afterExcl.stats.totalMatchesBefore, base.stats.totalMatchesBefore);
  assert.equal(
    afterExcl.stats.totalMatchesAfter,
    base.stats.totalMatchesBefore - firstForm.totalCount - 1
  );
  assert.equal(afterExcl.excludedFormsList.length, 1);
  assert.equal(afterExcl.excludedFormsList[0].surfaceForm, firstForm.surfaceForm);
  assert.equal(afterExcl.excludedIndividualOccurrences.length, 1);
  assert.equal(afterExcl.excludedIndividualOccurrences[0].id, singleOcc.id);
  assert.ok(!afterExcl.forms.some(f => f.surfaceForm === firstForm.surfaceForm));

  const updatedSecond = afterExcl.forms.find(f => f.surfaceForm === secondForm.surfaceForm);
  if (secondForm.occurrences.length > 1) {
    assert.ok(updatedSecond, 'Form with remaining active occurrences must stay visible');
    assert.equal(updatedSecond!.activeCount, secondForm.totalCount - 1);
  }
});

test('Sorting modes, internal filtering, snippet extraction, and Hafs/Warsh parity work reliably', () => {
  const resWarsh = engine.search('الهدى', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.ok(resWarsh.totalMatches > 20);

  const warshDesc = groupAndClassifyMatches({
    matches: resWarsh.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
    sortBy: 'frequency_desc',
  });

  for (let i = 1; i < warshDesc.forms.length; i++) {
    assert.ok(warshDesc.forms[i - 1].activeCount >= warshDesc.forms[i].activeCount);
  }

  const warshAsc = groupAndClassifyMatches({
    matches: resWarsh.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
    sortBy: 'frequency_asc',
  });
  for (let i = 1; i < warshAsc.forms.length; i++) {
    assert.ok(warshAsc.forms[i - 1].activeCount <= warshAsc.forms[i].activeCount);
  }

  // Filter text in panel preserves global before/after totals while narrowing visible rows
  const filtered = groupAndClassifyMatches({
    matches: resWarsh.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
    filterText: 'بالهدى',
  });
  assert.equal(filtered.stats.totalMatchesAfter, warshDesc.stats.totalMatchesAfter);
  assert.ok(filtered.forms.length > 0 && filtered.forms.length < warshDesc.forms.length);

  // Verify Juz & Page metadata and UTF-16 snippet boundaries
  const sampleOcc = warshDesc.forms[0].occurrences[0];
  assert.ok(typeof sampleOcc.juz === 'number' && sampleOcc.juz >= 1);
  assert.ok(typeof sampleOcc.page === 'number' && sampleOcc.page >= 1);
  const snippet = buildContextualSnippet(
    sampleOcc.provenance.rawAyahText,
    sampleOcc.tokenSpanStart,
    sampleOcc.tokenSpanEnd
  );
  assert.ok(snippet.matchedText.length > 0);
});

test('QuranReader wires SearchResultsSidebarPanel cleanly without parallel search engines', () => {
  const readerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  const panelSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/search/SearchResultsSidebarPanel.tsx'),
    'utf8'
  );

  assert.match(readerSource, /SearchResultsSidebarPanel/);
  assert.match(readerSource, /groupAndClassifyMatches/);
  assert.match(readerSource, /getSharedSearchEngine/);
  assert.match(readerSource, /sidebarCollapsed/);
  assert.match(readerSource, /handleStartSidebarResize/);
  assert.match(readerSource, /resultsDrawerOpen/);
  assert.match(readerSource, /data-testid="results-panel-toggle-btn"/);
  assert.ok(
    !readerSource.includes('إدارة نتائج البحث وتصنيف الصيغ'),
    'Duplicate mobile results card must stay removed'
  );
  assert.ok(
    !readerSource.includes('استعراض النتائج في السور الأخرى'),
    'Duplicate empty-state results button must stay removed'
  );
  assert.match(panelSource, /onSearchScopeChange/);
  assert.match(panelSource, /onJumpToOccurrence/);
  assert.match(panelSource, /onRestoreAllExclusions/);
  assert.match(panelSource, /variant = 'sidebar'/);
  assert.ok(
    !panelSource.includes('max-h-[calc(100vh-6rem)]'),
    'SearchResultsSidebarPanel must not enforce a fixed viewport max-height by default'
  );
  assert.match(panelSource, /pageByForm/);
  assert.match(panelSource, /pageSizeByForm/);
  assert.match(panelSource, /infoOpenByForm/);
  assert.match(panelSource, /\?\? responsivePageSize/);
  assert.match(panelSource, /ResizeObserver/);
  assert.match(panelSource, /getResponsiveOccurrencePageSize/);
  assert.match(panelSource, /recalculatePageOnPageSizeChange/);
  assert.match(panelSource, /getOccurrencePaginationState/);
  assert.match(panelSource, /OCCURRENCE_PAGE_SIZE_OPTIONS/);
  assert.match(panelSource, /occurrence-context-line/);
  assert.match(panelSource, /whitespace-nowrap/);
  assert.match(panelSource, /\[overflow-anchor:none\]/);
  assert.match(readerSource, /\[overflow-anchor:none\]/);
});

test('Per-form occurrence pagination math handles 1, 3, 5, 10, 50, >100 items and clamps cleanly on exclusions', () => {
  assert.deepEqual([...OCCURRENCE_PAGE_SIZE_OPTIONS], [3, 5, 10, 15, 20]);

  // 0 items edge case (default 5)
  const zero = getOccurrencePaginationState(0, 3, 5);
  assert.equal(zero.totalPages, 1);
  assert.equal(zero.currentPage, 1);
  assert.equal(zero.startIndex, 0);
  assert.equal(zero.endIndex, 0);
  assert.equal(zero.displayStart, 0);
  assert.equal(zero.displayEnd, 0);

  // 1 occurrence (default 5)
  const one = getOccurrencePaginationState(1, 1, 5);
  assert.equal(one.totalPages, 1);
  assert.equal(one.currentPage, 1);
  assert.equal(one.displayStart, 1);
  assert.equal(one.displayEnd, 1);

  // 10 occurrences at default 5 (2 pages) and at 10 (1 page)
  const tenAt5 = getOccurrencePaginationState(10, 2, 5);
  assert.equal(tenAt5.totalPages, 2);
  assert.equal(tenAt5.displayStart, 6);
  assert.equal(tenAt5.displayEnd, 10);

  const tenAt10 = getOccurrencePaginationState(10, 1, 10);
  assert.equal(tenAt10.totalPages, 1);
  assert.equal(tenAt10.displayStart, 1);
  assert.equal(tenAt10.displayEnd, 10);

  // 50 occurrences across 5, 10, 15, 20 page sizes
  const fiftyP5 = getOccurrencePaginationState(50, 1, 5);
  assert.equal(fiftyP5.totalPages, 10);
  assert.equal(fiftyP5.displayStart, 1);
  assert.equal(fiftyP5.displayEnd, 5);

  const fiftyP10 = getOccurrencePaginationState(50, 1, 10);
  assert.equal(fiftyP10.totalPages, 5);
  assert.equal(fiftyP10.displayStart, 1);
  assert.equal(fiftyP10.displayEnd, 10);

  const fiftyP15 = getOccurrencePaginationState(50, 4, 15);
  assert.equal(fiftyP15.totalPages, 4);
  assert.equal(fiftyP15.currentPage, 4);
  assert.equal(fiftyP15.displayStart, 46);
  assert.equal(fiftyP15.displayEnd, 50);

  const fiftyP20 = getOccurrencePaginationState(50, 3, 20);
  assert.equal(fiftyP20.totalPages, 3);
  assert.equal(fiftyP20.displayStart, 41);
  assert.equal(fiftyP20.displayEnd, 50);

  // >100 occurrences (e.g. 123 occurrences at default 5 -> 25 pages)
  const manyP5 = getOccurrencePaginationState(123, 25, 5);
  assert.equal(manyP5.totalPages, 25);
  assert.equal(manyP5.currentPage, 25);
  assert.equal(manyP5.displayStart, 121);
  assert.equal(manyP5.displayEnd, 123);

  // Clamping when exclusion drops total from 6 -> 5 while user was on page 2 at default 5
  const clampedAfterExclude = getOccurrencePaginationState(5, 2, 5);
  assert.equal(clampedAfterExclude.totalPages, 1);
  assert.equal(clampedAfterExclude.currentPage, 1);
  assert.equal(clampedAfterExclude.displayStart, 1);
  assert.equal(clampedAfterExclude.displayEnd, 5);
});

test('Real corpus occurrence pagination slices activeOccurrences without duplicates or omissions', () => {
  const queryConfigs = ['رحمة', 'رب', 'قال'];
  const pickedForms = [];

  for (const q of queryConfigs) {
    const res = engine.search(q, {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });

    const summary = groupAndClassifyMatches({
      matches: res.matches,
      mode: 'orthographic',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
      reading: 'hafs',
      ayahMetaMap: hafsMeta,
      sortBy: 'frequency_desc',
    });

    if (q === 'رحمة') {
      const oneOcc = summary.forms.find(f => f.activeCount === 1);
      const tenOcc = summary.forms.find(f => f.activeCount === 10);
      assert.ok(oneOcc, 'Expected 1-occurrence form in رحمة');
      assert.ok(tenOcc, 'Expected 10-occurrence form in رحمة');
      pickedForms.push(oneOcc!, tenOcc!);
    } else if (q === 'رب') {
      const fiftyPlusOcc = summary.forms.find(f => f.activeCount >= 50 && f.activeCount < 60);
      assert.ok(fiftyPlusOcc, 'Expected 50..59-occurrence form in رب');
      pickedForms.push(fiftyPlusOcc!);
    } else if (q === 'قال') {
      const hundredPlusOcc = summary.forms.find(f => f.activeCount > 100);
      assert.ok(hundredPlusOcc, 'Expected >100-occurrence form in قال');
      pickedForms.push(hundredPlusOcc!);
    }
  }

  for (const group of pickedForms) {
    for (const pageSize of OCCURRENCE_PAGE_SIZE_OPTIONS) {
      const firstPage = getOccurrencePaginationState(group.activeOccurrences.length, 1, pageSize);
      const collectedIds: string[] = [];
      for (let p = 1; p <= firstPage.totalPages; p++) {
        const pageState = getOccurrencePaginationState(group.activeOccurrences.length, p, pageSize);
        const slice = group.activeOccurrences.slice(pageState.startIndex, pageState.endIndex);
        assert.equal(slice.length, pageState.displayEnd - pageState.displayStart + 1);
        for (const item of slice) {
          collectedIds.push(item.id);
        }
      }
      assert.equal(
        collectedIds.length,
        group.activeOccurrences.length,
        `All occurrences must be visited across pages for ${group.surfaceForm} (pageSize=${pageSize})`
      );
      assert.equal(
        new Set(collectedIds).size,
        collectedIds.length,
        `Zero duplicate occurrences across pages for ${group.surfaceForm} (pageSize=${pageSize})`
      );
      assert.deepEqual(
        collectedIds,
        group.activeOccurrences.map(o => o.id)
      );
    }
  }
});

test('Responsive 5 vs 3 occurrence page size responds to available panel space and recalculates pages without blanks or duplicates', () => {
  // Drawer space thresholds: >=720x480 => 5, smaller mobile or short landscape => 3
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'drawer', width: 375, height: 667 }), 3);
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'drawer', width: 640, height: 800 }), 3);
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'drawer', width: 800, height: 420 }), 3);
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'drawer', width: 720, height: 480 }), 5);
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'drawer', width: 1024, height: 768 }), 5);

  // Sidebar space thresholds: >=320px => 5, <320px => 3
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'sidebar', width: 360, height: 900 }), 5);
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'sidebar', width: 320, height: 900 }), 5);
  assert.equal(getResponsiveOccurrencePageSize({ variant: 'sidebar', width: 290, height: 900 }), 3);

  // Recalculation when resizing from 5 -> 3 on 13 items
  // Page 1 (items 1..5) -> anchor index 0 -> page 1 of 5 total pages (items 1..3)
  assert.equal(recalculatePageOnPageSizeChange(1, 5, 3, 13), 1);
  // Page 2 (items 6..10) -> anchor index 5 -> floor(5/3)+1 = page 2 (items 4..6, includes item #6)
  assert.equal(recalculatePageOnPageSizeChange(2, 5, 3, 13), 2);
  // Page 3 (items 11..13) -> anchor index 10 -> floor(10/3)+1 = page 4 (items 10..12, includes item #11)
  assert.equal(recalculatePageOnPageSizeChange(3, 5, 3, 13), 4);

  // Recalculation when resizing back from 3 -> 5 on 13 items
  // Page 5 (item 13) -> anchor index 12 -> floor(12/5)+1 = page 3 of 3 total pages (items 11..13, no blank page!)
  const expandedPage = recalculatePageOnPageSizeChange(5, 3, 5, 13);
  assert.equal(expandedPage, 3);
  const expandedState = getOccurrencePaginationState(13, expandedPage, 5);
  assert.equal(expandedState.currentPage, 3);
  assert.equal(expandedState.displayStart, 11);
  assert.equal(expandedState.displayEnd, 13);

  // Edge case: 0 items stays on page 1
  assert.equal(recalculatePageOnPageSizeChange(4, 3, 5, 0), 1);
});

test('Internal panel filter respects active searchMode, orthographicRules, and mushafRasmRules in parity with central engine', () => {
  const testCases: Array<{
    surfaceForm: string;
    filterText: string;
    mode: 'orthographic' | 'mushaf_rasm';
    orthographicRules?: Partial<OrthographicRulesConfig>;
    mushafRasmRules?: Partial<MushafRasmRulesConfig>;
    expected: boolean;
  }> = [
    // Orthographic mode respects unifyTaaMarbutaAndHaa
    {
      surfaceForm: 'رَحْمَةَ',
      filterText: 'رحمه',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, unifyTaaMarbutaAndHaa: false },
      expected: false,
    },
    {
      surfaceForm: 'رَحْمَةَ',
      filterText: 'رحمه',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, unifyTaaMarbutaAndHaa: true },
      expected: true,
    },
    // Orthographic mode respects unifyAlef
    {
      surfaceForm: 'ٱلْحَمْدُ',
      filterText: 'الحمد',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, unifyAlef: false },
      expected: false,
    },
    {
      surfaceForm: 'ٱلْحَمْدُ',
      filterText: 'الحمد',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, unifyAlef: true },
      expected: true,
    },
    // Orthographic mode respects ignoreDiacriticsAndMarks when filterText includes explicit harakat
    {
      surfaceForm: 'رَحْمَةُ',
      filterText: 'رَحْمَةً',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false },
      expected: false,
    },
    {
      surfaceForm: 'رَحْمَةُ',
      filterText: 'رَحْمَةً',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: true },
      expected: true,
    },
    // Orthographic mode respects matchScope whole_word vs partial
    {
      surfaceForm: 'بِٱلْهُدَىٰ',
      filterText: 'هدى',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
      expected: false,
    },
    {
      surfaceForm: 'بِٱلْهُدَىٰ',
      filterText: 'هدى',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
      expected: true,
    },
    // Mushaf Rasm mode: strict defaults distinguish ا vs ٱ, ه vs ة, ت vs ة, and allow omitted dagger alif
    {
      surfaceForm: 'ٱلرَّحِيمِ',
      filterText: 'الرحيم',
      mode: 'mushaf_rasm',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
      expected: false,
    },
    {
      surfaceForm: 'ٱلرَّحِيمِ',
      filterText: 'ٱلرحيم',
      mode: 'mushaf_rasm',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
      expected: true,
    },
    {
      surfaceForm: 'ٱلرَّحِيمِ',
      filterText: 'الرحيم',
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true },
      expected: true,
    },
    {
      surfaceForm: 'رَحْمَةَ',
      filterText: 'رحمه',
      mode: 'mushaf_rasm',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
      expected: false,
    },
    {
      surfaceForm: 'رَحْمَتَ',
      filterText: 'رحمة',
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyTaaMaftuhaAndMarbuta: false },
      expected: false,
    },
    {
      surfaceForm: 'رَحْمَتَ',
      filterText: 'رحمة',
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyTaaMaftuhaAndMarbuta: true },
      expected: true,
    },
    {
      surfaceForm: 'سُلَيْمَٰنَ',
      filterText: 'سليمن',
      mode: 'mushaf_rasm',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
      expected: true,
    },
  ];

  for (const tc of testCases) {
    const actual = matchesSurfaceFormFilter(tc.surfaceForm, tc.filterText, {
      mode: tc.mode,
      orthographicRules: tc.orthographicRules,
      mushafRasmRules: tc.mushafRasmRules,
    });
    const engineExpected = engine.isTextMatch(tc.surfaceForm, tc.filterText, {
      mode: tc.mode,
      orthographicRules: tc.orthographicRules,
      mushafRasmRules: tc.mushafRasmRules,
    });
    assert.equal(
      actual,
      tc.expected,
      `Filter mismatch for mode=${tc.mode}, surface=${tc.surfaceForm}, filter=${tc.filterText}`
    );
    assert.equal(
      actual,
      engineExpected,
      `Filter must match central engine.isTextMatch for mode=${tc.mode}, surface=${tc.surfaceForm}, filter=${tc.filterText}`
    );
  }
});

test('SearchResultsSidebarPanel renders live unifiedSearch modes, active rules filtering, and unbroken highlight alignment', () => {
  const readerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  assert.equal(
    (readerSource.match(/unifiedSearch=\{unifiedSearch\}/g) ?? []).length,
    2,
    'QuranReader must pass unifiedSearch to both desktop sidebar and mobile drawer SearchResultsSidebarPanel'
  );

  const buildMockUnifiedSearch = (
    mode: 'orthographic' | 'mushaf_rasm',
    orthoOverrides?: Partial<OrthographicRulesConfig>,
    rasmOverrides?: Partial<MushafRasmRulesConfig>
  ) =>
    ({
      searchMode: mode,
      setSearchMode: () => {},
      orthographicRules: resolveOrthographicRules({
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        ...orthoOverrides,
      }),
      mushafRasmRules: {
        ...DEFAULT_MUSHAF_RASM_RULES,
        ...rasmOverrides,
      },
      presets: [],
      activePresetId: null,
      isCustomModified: false,
      isRasmCustomModified: false,
      isSettingsOpen: false,
      setIsSettingsOpen: () => {},
      isRasmSettingsOpen: false,
      setIsRasmSettingsOpen: () => {},
      updateRule: () => {},
      updateMushafRasmRule: () => {},
      applyPreset: () => {},
      savePreset: () => [],
      deletePreset: () => [],
      resetDefaultRules: () => {},
      resetDefaultMushafRasmRules: () => {},
    }) as any;

  const renderPanel = ({
    query,
    unifiedSearch,
    filterText = '',
    expandedForm,
    surahFilter,
  }: {
    query: string;
    unifiedSearch: any;
    filterText?: string;
    expandedForm?: string;
    surahFilter?: number[];
  }) => {
    const res = engine.search(query, {
      mode: unifiedSearch.searchMode,
      reading: 'hafs',
      surahFilter,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
    const summary = groupAndClassifyMatches({
      matches: res.matches,
      mode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
      reading: 'hafs',
      ayahMetaMap: hafsMeta,
    });
    const html = renderToStaticMarkup(
      React.createElement(SearchResultsSidebarPanel, {
        query,
        parsedQuery: res.parsedQuery,
        unifiedSearch,
        reading: 'hafs',
        searchScope: surahFilter ? 'surah' : 'quran',
        onSearchScopeChange: () => {},
        currentSurahNumber: 1,
        currentSurahName: 'الفاتحة',
        summary,
        sortBy: 'frequency_desc',
        onSortByChange: () => {},
        filterText,
        onFilterTextChange: () => {},
        expandedForms: expandedForm ? new Set([expandedForm]) : new Set(),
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
    return { res, summary, html };
  };

  // 1. Mode label + switching orthographic -> mushaf_rasm changes engine results & rendered forms
  const orthoState = buildMockUnifiedSearch('orthographic', { unifyTaaMarbutaAndHaa: false });
  const rasmStrictState = buildMockUnifiedSearch('mushaf_rasm');
  const rasmTaaState = buildMockUnifiedSearch('mushaf_rasm', undefined, {
    unifyTaaMaftuhaAndMarbuta: true,
  });

  const orthoPanel = renderPanel({
    query: 'رحمة',
    unifiedSearch: orthoState,
    filterText: 'رحمه',
  });
  assert.ok(orthoPanel.html.includes('البحث الإملائي'));
  // With unifyTaaMarbutaAndHaa: false, filterText 'رحمه' must not match رَحْمَةَ
  assert.ok(!orthoPanel.html.includes('data-testid="form-card-رَحْمَةَ"'));

  const orthoUnifiedTaa = renderPanel({
    query: 'رحمة',
    unifiedSearch: buildMockUnifiedSearch('orthographic', { unifyTaaMarbutaAndHaa: true }),
    filterText: 'رحمه',
  });
  assert.ok(orthoUnifiedTaa.html.includes('data-testid="form-card-رَحْمَةَ"'));

  // 2. Switching to mushaf_rasm updates header, result forms, and internal filtering rules
  const rasmStrictPanel = renderPanel({
    query: 'رحم',
    unifiedSearch: rasmStrictState,
    filterText: 'رحمه',
  });
  assert.ok(rasmStrictPanel.html.includes('رسم المصحف الحقيقي'));
  // In strict mushaf_rasm, 'رحمه' does NOT match رَحْمَةَ or رَحْمَتَ (whereas old looseRules did!)
  assert.ok(!rasmStrictPanel.html.includes('data-testid="form-card-رَحْمَةَ"'));
  assert.ok(!rasmStrictPanel.html.includes('data-testid="form-card-رَحْمَتَ"'));

  const rasmTaaPanel = renderPanel({
    query: 'رحمة',
    unifiedSearch: rasmTaaState,
    filterText: 'رحمة',
  });
  assert.ok(rasmTaaPanel.html.includes('data-testid="form-card-رَحْمَتَ"'));

  // 3. Expanded occurrence snippet highlighting stays unbroken and matches engine offsets in both modes
  const fatihaRasm = renderPanel({
    query: 'رحمن',
    unifiedSearch: rasmStrictState,
    surahFilter: [1],
    expandedForm: 'ٱلرَّحْمَٰنِ',
  });
  assert.doesNotMatch(fatihaRasm.html, /<mark[\s>]/i);
  assert.ok(fatihaRasm.html.includes('data-testid="exact-search-highlight"'));
  assert.ok(fatihaRasm.html.includes('<span>ٱلرَّحْمَٰنِ</span>'));
  const spanMatch = fatihaRasm.html.match(/data-match-spans="([^"]+)"/);
  assert.ok(spanMatch, 'Expected data-match-spans on expanded occurrence highlight');
  const [sStr, eStr] = spanMatch[1].split(':')[0].split('-');
  const highlightedSlice = 'ٱلرَّحْمَٰنِ'.slice(Number(sStr), Number(eStr));
  assert.equal(highlightedSlice, 'رَّحْمَٰنِ');
});



