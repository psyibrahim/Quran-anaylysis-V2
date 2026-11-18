import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeUnifiedWordComparison,
  countMergedUniquePositions,
  countUniquePhysicalSpans,
  deduplicatePhysicalSpans,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  evaluateCentralQuery,
  getSharedSearchEngine,
  parseSearchQuery,
} from '../src/search';
import {
  comprehensivePhraseOccsToSpanItems,
  computeMergedSearchSpansCount,
  DEFAULT_CONSERVATIVE_POLICY,
  executeComprehensiveQuranSearch,
  executeGroupedComprehensiveSearch,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  SearchSpanItem,
} from '../src/labs/wordFrequencies';
import {
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';
import { QuranAyah } from '../src/types';

const engine = getSharedSearchEngine();
const hafsCorpus = engine.getCorpus('hafs');
const warshCorpus = engine.getCorpus('warsh');

const hafsOrthoRepo = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
const warshOrthoRepo = getSharedOrthographicRepository('warsh', DEFAULT_CONSERVATIVE_POLICY);
const hafsGraphicRepo = getSharedGraphicRepository('hafs');
const warshGraphicRepo = getSharedGraphicRepository('warsh');

function getSurahAyahsFromCorpus(
  reading: 'hafs' | 'warsh',
  surahNumber: number
): QuranAyah[] {
  const corpus = reading === 'hafs' ? hafsCorpus : warshCorpus;
  const surah = corpus.find(s => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} must exist in ${reading} corpus`);
  return surah.ayahs.map(a => ({
    number: a.numberInSurah,
    numberInSurah: a.numberInSurah,
    surahNumber,
    text: a.textUthmani,
    textUthmani: a.textUthmani,
    textSimple: a.textSimple || a.textUthmani,
    juz: a.juz ?? 1,
    page: a.page ?? 1,
  }));
}

function collectScopedSpans(
  scoped: ReturnType<typeof executeGroupedComprehensiveSearch>
): SearchSpanItem[] {
  const spans: SearchSpanItem[] = [];
  for (const item of scoped.scopedQueryItems) {
    for (const sp of item.scopedSpans) {
      spans.push({
        spanId: sp.spanId,
        surah: sp.surah,
        ayah: sp.ayah,
        rawMatchStart: sp.rawMatchStart,
        rawMatchEnd: sp.rawMatchEnd,
        rawAyahText: sp.rawAyahText,
        rawText: sp.rawText,
        wordIndices: sp.wordIndices,
        occurrenceId: sp.occurrenceId,
      });
    }
  }
  return spans;
}

const MANDATORY_QUERIES = [
  'الله الرحمن',
  'الله / الرحمن',
  'بسم الله الرحمن الرحيم',
  'بسم الله الرحمن الرحيم / الحمد لله',
  'الله / بسم الله الرحمن الرحيم / الرحمن',
  'الرحمن الرحيم / الله',
] as const;

test('1. Query Parser enforces Space=Phrase and Slash=Independent across all 6 mandatory queries and rejects invalid "/" forms', () => {
  const p1 = parseSearchQuery('الله الرحمن');
  assert.equal(p1.kind, 'phrase');
  assert.deepEqual(p1.terms, ['الله الرحمن']);
  assert.equal(p1.hasSlashSeparator, false);

  const p2 = parseSearchQuery('الله / الرحمن');
  assert.equal(p2.kind, 'multi_word');
  assert.deepEqual(p2.terms, ['الله', 'الرحمن']);
  assert.equal(p2.hasSlashSeparator, true);

  const p3 = parseSearchQuery('بسم الله الرحمن الرحيم');
  assert.equal(p3.kind, 'phrase');
  assert.deepEqual(p3.terms, ['بسم الله الرحمن الرحيم']);

  const p4 = parseSearchQuery('بسم الله الرحمن الرحيم / الحمد لله');
  assert.equal(p4.kind, 'multi_word');
  assert.deepEqual(p4.terms, ['بسم الله الرحمن الرحيم', 'الحمد لله']);

  const p5 = parseSearchQuery('الله / بسم الله الرحمن الرحيم / الرحمن');
  assert.equal(p5.kind, 'multi_word');
  assert.deepEqual(p5.terms, ['الله', 'بسم الله الرحمن الرحيم', 'الرحمن']);

  const p6 = parseSearchQuery('الرحمن الرحيم / الله');
  assert.equal(p6.kind, 'multi_word');
  assert.deepEqual(p6.terms, ['الرحمن الرحيم', 'الله']);

  for (const badQuery of ['/', 'الله /', '/ الرحمن', 'الله // الرحمن', '   /   ']) {
    const parsed = parseSearchQuery(badQuery);
    assert.equal(parsed.kind, 'invalid', `Query "${badQuery}" must be invalid`);
    assert.ok(parsed.error && parsed.error.length > 0);
  }
});

test('2. Invalid "/" queries are consistently rejected across Central Engine, Comparator, Frequencies Lab, and Breakdown Engine', () => {
  const fatihahAyahs = getSurahAyahsFromCorpus('hafs', 1);
  const fatihahIdx = indexSurahForWordBreakdown(fatihahAyahs, { searchMode: 'orthographic' });

  for (const badQuery of ['/', 'الله /', '/ الرحمن', 'الله // الرحمن']) {
    const central = evaluateCentralQuery(badQuery, {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    assert.equal(central.isValid, false);
    assert.equal(central.uniquePositionsCount, 0);

    const comp = computeUnifiedWordComparison(
      hafsCorpus as never,
      [badQuery],
      'orthographic',
      DEFAULT_ORTHOGRAPHIC_RULES,
      'hafs'
    );
    assert.equal(comp.matchingAyahs.length, 0);

    const freq = executeGroupedComprehensiveSearch({
      query: badQuery,
      riwayah: 'hafs',
      repository: hafsOrthoRepo,
      searchMode: 'orthographic',
      groupingMode: 'partial',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    assert.equal(freq.baseResult.parsedQuery.kind, 'invalid');
    assert.equal(freq.scopedEntries.length, 0);
    assert.equal(freq.scopedPhraseEntries.length, 0);
    assert.equal(freq.scopedQueryItems.length, 0);

    const breakdown = evaluateWordBreakdownQuery(fatihahIdx, badQuery, 'exact');
    assert.equal(breakdown.isValid, false);
    assert.equal(breakdown.totalCount, 0);
  }
});

test('3. Mandatory 6 queries: "الله الرحمن" vs "الله / الرحمن" proves Space=Phrase vs Slash=Independent in Hafs & Warsh', () => {
  for (const reading of ['hafs', 'warsh'] as const) {
    const wholeRules = { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const };
    const repo = reading === 'hafs' ? hafsOrthoRepo : warshOrthoRepo;
    // In Hafs, 1:1 is Basmalah (+ 27:30 = 2). In Warsh, 1:1 is الحمد لله رب العالمين, so Basmalah occurs inside 27:30 (= 1).
    const expectedPhraseCount = reading === 'hafs' ? 2 : 1;

    const phraseRes = evaluateCentralQuery('الله الرحمن', {
      mode: 'orthographic',
      reading,
      orthographicRules: wholeRules,
    });
    assert.equal(phraseRes.items.length, 1);
    assert.equal(phraseRes.items[0].kind, 'phrase');
    assert.equal(
      phraseRes.uniquePositionsCount,
      expectedPhraseCount,
      `"الله الرحمن" must match only consecutive occurrences (${expectedPhraseCount}) in ${reading}`
    );

    const slashRes = evaluateCentralQuery('الله / الرحمن', {
      mode: 'orthographic',
      reading,
      orthographicRules: wholeRules,
    });
    assert.equal(slashRes.items.length, 2);
    assert.deepEqual(slashRes.items.map(i => i.kind), ['single_word', 'single_word']);
    assert.ok(slashRes.items[0].totalMatches > 2000, `الله must have >2000 whole-word hits in ${reading}`);
    assert.ok(slashRes.items[1].totalMatches >= 40, `الرحمن must have >=40 whole-word hits in ${reading}`);
    assert.equal(
      slashRes.uniquePositionsCount,
      slashRes.items[0].uniquePositionsCount + slashRes.items[1].uniquePositionsCount,
      'Disjoint whole-word terms الله and الرحمن sum without overlap'
    );

    // Confirm WordFrequenciesLab matches exact same counts
    const freqPhrase = executeGroupedComprehensiveSearch({
      query: 'الله الرحمن',
      riwayah: reading,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'partial',
      orthographicRules: wholeRules,
    });
    assert.equal(freqPhrase.baseResult.totalMatchedOccurrencesCount, expectedPhraseCount);
    assert.equal(freqPhrase.scopedEntries.length, 0);
    assert.equal(freqPhrase.scopedPhraseEntries.length, 1);

    const freqSlash = executeGroupedComprehensiveSearch({
      query: 'الله / الرحمن',
      riwayah: reading,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'partial',
      orthographicRules: wholeRules,
    });
    assert.equal(freqSlash.baseResult.totalMatchedOccurrencesCount, slashRes.uniquePositionsCount);
    assert.equal(freqSlash.scopedQueryItems.length, 2);
  }
});

test('4. Full Cross-Tool Parity across Central Engine, WordComparatorLab, and WordFrequenciesLab for all 6 mandatory queries (Hafs & Warsh, Orthographic whole_word/partial & Mushaf Rasm)', () => {
  const configs = [
    {
      label: 'hafs-ortho-whole',
      reading: 'hafs' as const,
      mode: 'orthographic' as const,
      orthoRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const },
      rasmRules: DEFAULT_MUSHAF_RASM_RULES,
    },
    {
      label: 'hafs-ortho-partial',
      reading: 'hafs' as const,
      mode: 'orthographic' as const,
      orthoRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      rasmRules: DEFAULT_MUSHAF_RASM_RULES,
    },
    {
      label: 'warsh-ortho-whole',
      reading: 'warsh' as const,
      mode: 'orthographic' as const,
      orthoRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const },
      rasmRules: DEFAULT_MUSHAF_RASM_RULES,
    },
    {
      label: 'hafs-rasm-unified-alef',
      reading: 'hafs' as const,
      mode: 'mushaf_rasm' as const,
      orthoRules: DEFAULT_ORTHOGRAPHIC_RULES,
      rasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true },
    },
    {
      label: 'warsh-rasm-unified-alef',
      reading: 'warsh' as const,
      mode: 'mushaf_rasm' as const,
      orthoRules: DEFAULT_ORTHOGRAPHIC_RULES,
      rasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true },
    },
  ];

  for (const cfg of configs) {
    const corpus = cfg.reading === 'hafs' ? hafsCorpus : warshCorpus;
    const repo =
      cfg.mode === 'orthographic'
        ? cfg.reading === 'hafs'
          ? hafsOrthoRepo
          : warshOrthoRepo
        : cfg.reading === 'hafs'
          ? hafsGraphicRepo
          : warshGraphicRepo;

    for (const query of MANDATORY_QUERIES) {
      const central = evaluateCentralQuery(
        query,
        {
          mode: cfg.mode,
          reading: cfg.reading,
          orthographicRules: cfg.orthoRules,
          mushafRasmRules: cfg.rasmRules,
        },
        { alignToTokenBounds: true }
      );

      const comp = computeUnifiedWordComparison(
        corpus as never,
        [query],
        cfg.mode,
        cfg.orthoRules,
        cfg.reading,
        'all',
        [],
        [],
        cfg.rasmRules
      );

      const freq = executeGroupedComprehensiveSearch({
        query,
        riwayah: cfg.reading,
        repository: repo,
        searchMode: cfg.mode,
        groupingMode: 'partial',
        orthographicRules: cfg.orthoRules,
        mushafRasmRules: cfg.rasmRules,
      });

      const freqMergedCount = computeMergedSearchSpansCount(collectScopedSpans(freq));

      assert.equal(
        freq.baseResult.totalMatchedOccurrencesCount,
        central.uniquePositionsCount,
        `[${cfg.label}] "${query}": executeComprehensiveQuranSearch total must equal central uniquePositionsCount`
      );
      assert.equal(
        freqMergedCount,
        central.uniquePositionsCount,
        `[${cfg.label}] "${query}": scoped merged span count must equal central uniquePositionsCount`
      );
      assert.equal(
        comp.singleStats[0].items?.length ?? 0,
        central.items.length,
        `[${cfg.label}] "${query}": Comparator QueryItem count must equal central items.length`
      );
      assert.equal(
        freq.scopedQueryItems.length,
        central.items.length,
        `[${cfg.label}] "${query}": FrequenciesLab scopedQueryItems count must equal central items.length`
      );

      // In whole_word and mushaf_rasm modes where tokens correspond 1:1 with engine spans,
      // check direct ayah-count and per-item count parity with WordComparatorLab.
      assert.equal(
        comp.singleStats[0].ayahCount,
        central.uniqueAyahsCount,
        `[${cfg.label}] "${query}": Comparator ayahCount must equal central uniqueAyahsCount`
      );
      assert.equal(
        freq.baseResult.uniqueAyahsCount,
        central.uniqueAyahsCount,
        `[${cfg.label}] "${query}": FrequenciesLab uniqueAyahsCount must equal central uniqueAyahsCount`
      );

      for (let i = 0; i < central.items.length; i++) {
        assert.equal(
          freq.scopedQueryItems[i].kind,
          central.items[i].kind,
          `[${cfg.label}] "${query}" item[${i}] kind parity`
        );
        assert.equal(
          freq.scopedQueryItems[i].matchesCount,
          central.items[i].uniquePositionsCount,
          `[${cfg.label}] "${query}" item[${i}] matchesCount parity`
        );
        assert.equal(
          freq.scopedQueryItems[i].uniqueAyahsCount,
          central.items[i].uniqueAyahsCount,
          `[${cfg.label}] "${query}" item[${i}] uniqueAyahsCount parity`
        );
        assert.equal(
          comp.singleStats[0].items![i].uniqueAyahCount ?? comp.singleStats[0].items![i].ayahCount,
          central.items[i].uniqueAyahsCount,
          `[${cfg.label}] "${query}" Comparator item[${i}] ayahCount parity`
        );
      }
    }
  }
});

test('5. Overlapping mixed query "الله / بسم الله الرحمن الرحيم / الرحمن" preserves item identity and prevents double counting across ALL tools (including Breakdown Modal)', () => {
  const mixedQuery = 'الله / بسم الله الرحمن الرحيم / الرحمن';
  const wholeRules = { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const };

  // Full Quran check (Hafs)
  const central = evaluateCentralQuery(
    mixedQuery,
    { mode: 'orthographic', reading: 'hafs', orthographicRules: wholeRules },
    { alignToTokenBounds: true }
  );
  assert.equal(central.items.length, 3);
  assert.equal(central.items[0].kind, 'single_word');
  assert.equal(central.items[1].kind, 'phrase');
  assert.equal(central.items[2].kind, 'single_word');
  assert.equal(central.items[1].uniquePositionsCount, 2); // 1:1 & 27:30

  // Raw sum across the 3 items includes 2 occurrences of الله and 2 occurrences of الرحمن inside the 2 Basmalah spans (4 extra counts)
  const rawSum = central.items.reduce((s, it) => s + it.uniquePositionsCount, 0);
  assert.equal(
    rawSum - central.uniquePositionsCount,
    4,
    'Merged unique positions must subtract the 4 nested word spans inside the 2 Basmalah phrases'
  );

  // WordComparatorLab checks
  const comp = computeUnifiedWordComparison(
    hafsCorpus as never,
    [mixedQuery],
    'orthographic',
    wholeRules,
    'hafs'
  );
  const compStat = comp.singleStats[0];
  assert.equal(compStat.items?.length, 3);
  assert.equal(compStat.uniquePositionsCount, central.uniquePositionsCount);
  assert.equal(compStat.overlappingPositionsCount, 4);

  // Direct check on countMergedUniquePositions delegating to countUniquePhysicalSpans
  const deduped = deduplicatePhysicalSpans(central.searchResultSet.matches, {
    alignToTokenBounds: true,
  });
  assert.equal(deduped.length, central.uniquePositionsCount);
  assert.equal(
    countMergedUniquePositions(
      central.searchResultSet.matches.map(m => ({
        surahNumber: m.surahNumber,
        verseNumber: m.ayahNumber,
        rawMatchStart: m.rawMatchStart,
        rawMatchEnd: m.rawMatchEnd,
      }))
    ),
    countUniquePhysicalSpans(central.searchResultSet.matches)
  );

  // Surah Breakdown Modal check on Al-Fatihah (Surah 1) and An-Naml (Surah 27)
  for (const surahNum of [1, 27]) {
    const surahAyahs = getSurahAyahsFromCorpus('hafs', surahNum);
    const idx = indexSurahForWordBreakdown(surahAyahs, {
      searchMode: 'orthographic',
      orthographicRules: wholeRules,
    });
    const res = evaluateWordBreakdownQuery(idx, mixedQuery, 'exact');
    assert.equal(res.isValid, true);

    const centralSurahMatches = central.searchResultSet.matches.filter(
      m => m.surahNumber === surahNum
    );
    const expectedSurahUnique = countUniquePhysicalSpans(centralSurahMatches, {
      alignToTokenBounds: true,
    });
    assert.equal(
      res.totalCount,
      expectedSurahUnique,
      `Surah ${surahNum} breakdown totalCount must match span-deduplicated central engine count`
    );
    // All 3 forms appear in forms list (phrase + individual words in surah)
    assert.ok(res.forms.some(f => f.key === 'بسم الله الرحمن الرحيم'));
    assert.ok(res.forms.some(f => f.key === 'الله'));
    assert.ok(res.forms.some(f => f.key === 'الرحمن'));
  }
});

test('6. Diacritics-strict orthographic mode & Mushaf Rasm strict mode preserve rules across phrases and "/" elements', () => {
  const strictDiacritics = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ignoreDiacriticsAndMarks: false,
    matchScope: 'whole_word' as const,
  };

  // Unvoweled phrase still matches in ignoreDiacritics=true vs strict=false
  const strictRes = evaluateCentralQuery('بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: strictDiacritics,
  });
  const looseRes = evaluateCentralQuery('بسم الله الرحمن الرحيم', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(looseRes.uniquePositionsCount, 2);
  assert.ok(strictRes.uniquePositionsCount <= looseRes.uniquePositionsCount);

  // True Mushaf Rasm strict (unifyAlef=false) vs unified Alef for 'بسم ٱلله ٱلرحمن ٱلرحيم / ٱلحمد لله'
  const rasmWaslQuery = 'بسم ٱلله ٱلرحمن ٱلرحيم / ٱلحمد لله';
  const rasmCentral = evaluateCentralQuery(
    rasmWaslQuery,
    {
      mode: 'mushaf_rasm',
      reading: 'hafs',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    },
    { alignToTokenBounds: true }
  );
  const rasmFreq = executeGroupedComprehensiveSearch({
    query: rasmWaslQuery,
    riwayah: 'hafs',
    repository: hafsGraphicRepo,
    searchMode: 'mushaf_rasm',
    groupingMode: 'partial',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  assert.equal(rasmFreq.baseResult.totalMatchedOccurrencesCount, rasmCentral.uniquePositionsCount);
  assert.equal(rasmFreq.scopedQueryItems.length, 2);
  assert.equal(rasmFreq.scopedQueryItems[0].kind, 'phrase');
  assert.equal(rasmFreq.scopedQueryItems[1].kind, 'phrase');
});

test('7. Element-level, form-level, and occurrence-level exclusions and restorations behave cleanly', () => {
  // 7a. WordFrequenciesLab: phrase spans conversion + span exclusion recalculation
  const scoped = executeGroupedComprehensiveSearch({
    query: 'بسم الله الرحمن الرحيم / الحمد لله',
    riwayah: 'hafs',
    repository: hafsOrthoRepo,
    searchMode: 'orthographic',
    groupingMode: 'partial',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(scoped.scopedPhraseEntries.length, 2);
  const basmalahEntry = scoped.scopedPhraseEntries[0];
  const basmalahSpans = comprehensivePhraseOccsToSpanItems(basmalahEntry.matchedOccurrences);
  assert.equal(computeMergedSearchSpansCount(basmalahSpans), 2);
  // Exclude 1:1 occurrence and confirm remaining count drops to 1, then restore
  const withoutFirst = basmalahSpans.slice(1);
  assert.equal(computeMergedSearchSpansCount(withoutFirst), 1);
  assert.equal(computeMergedSearchSpansCount(basmalahSpans), 2);

  // 7b. WordComparatorLab: exclude item[0] (phrase) occurrences inside Group 0 and verify restoration
  const compBase = computeUnifiedWordComparison(
    hafsCorpus as never,
    ['بسم الله الرحمن الرحيم / الحمد لله'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const totalUnexcluded = compBase.singleStats[0].totalOccurrences;
  const item0OccKeys = (compBase.session?.occurrences ?? [])
    .filter(o => o.groupIndex === 0 && o.itemIndex === 0)
    .map(o => o.scopedInstanceKey);
  const item0Count = compBase.singleStats[0].items![0].totalMatches;
  const compExcludedItem0 = computeUnifiedWordComparison(
    hafsCorpus as never,
    ['بسم الله الرحمن الرحيم / الحمد لله'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [],
    item0OccKeys
  );
  assert.equal(compExcludedItem0.singleStats[0].totalOccurrences, totalUnexcluded - item0Count);
  const compRestored = computeUnifiedWordComparison(
    hafsCorpus as never,
    ['بسم الله الرحمن الرحيم / الحمد لله'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [],
    []
  );
  assert.equal(compRestored.singleStats[0].totalOccurrences, totalUnexcluded);

  // 7c. Breakdown Modal: excluding phrase form vs single occurrence inside Al-Fatihah
  const fatihahAyahs = getSurahAyahsFromCorpus('hafs', 1);
  const fatihahIdx = indexSurahForWordBreakdown(fatihahAyahs, {
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  const baseEval = evaluateWordBreakdownQuery(
    fatihahIdx,
    'الله / بسم الله الرحمن الرحيم / الرحمن',
    'exact'
  );
  assert.equal(baseEval.totalCount, 2); // span [1:1 basmalah] + span [1:3 الرحمن]
  const phraseOcc = baseEval.allMatchedOccurrences.find(o => o.normalizedKey === 'بسم الله الرحمن الرحيم');
  assert.ok(phraseOcc);
  const afterExcludePhrase = evaluateWordBreakdownQuery(
    fatihahIdx,
    'الله / بسم الله الرحمن الرحيم / الرحمن',
    'exact',
    {
      excludedFormKeys: new Set(['بسم الله الرحمن الرحيم']),
      excludedOccurrenceIds: new Set(),
    }
  );
  // Once the Basmalah phrase in 1:1 is excluded, the independent 'الله' and 'الرحمن' in 1:1 remain active (disjoint!), plus 'الرحمن' in 1:3 = 3 active spans!
  assert.equal(afterExcludePhrase.activeCount, 3);
  // Restoring brings activeCount back to 2
  const restored = evaluateWordBreakdownQuery(
    fatihahIdx,
    'الله / بسم الله الرحمن الرحيم / الرحمن',
    'exact'
  );
  assert.equal(restored.activeCount, 2);
});

test('8. Architectural & UI contract: no local phrase toggles, centralized engine usage across tools', () => {
  const freqLabSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const comparatorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/WordComparatorLab.tsx'),
    'utf8'
  );
  const readerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  const breakdownModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/VerseWordBreakdownModal.tsx'),
    'utf8'
  );

  // Must NOT add any phrase-toggle UI in WordFrequenciesLab or elsewhere
  assert.ok(!/phraseMode|usePhrase|togglePhrase|وضع العبارة/i.test(freqLabSrc));
  assert.ok(!/phraseMode|usePhrase|togglePhrase|وضع العبارة/i.test(comparatorSrc));
  assert.ok(!/phraseMode|usePhrase|togglePhrase|وضع العبارة/i.test(readerSrc));

  // WordFrequenciesLab must render per-element '/' strips and unified span helper
  assert.ok(freqLabSrc.includes('explorer-query-items-strip'));
  assert.ok(freqLabSrc.includes('relations-query-items-strip'));
  assert.ok(freqLabSrc.includes('computeMergedSearchSpansCount'));

  // All 4 major search surfaces use centralized src/search primitives
  assert.ok(comparatorSrc.includes('computeUnifiedWordComparison'));
  assert.ok(readerSrc.includes('search') && !readerSrc.includes('new RegExp(searchQuery'));
  assert.ok(breakdownModalSrc.includes('parseSearchQuery'));
  assert.ok(breakdownModalSrc.includes('rawMatchStart'));
});
