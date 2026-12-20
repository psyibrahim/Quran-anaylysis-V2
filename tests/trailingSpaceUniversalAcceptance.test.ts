import test from 'node:test';
import assert from 'node:assert/strict';

import hafsCorpusRaw from '../src/data/quranCorpus.json';
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  computeUnifiedWordComparison,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  doNormalizedTextsMatch,
  findNormalizedOrthographicMatches,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  normalizeOrthographicText,
  parseSearchQuery,
  type SearchMode,
} from '../src/search';
import {
  executeComprehensiveQuranSearch,
  executeGroupedComprehensiveSearch,
  getSharedGraphicRepository,
  searchRepositoryRecords as searchFreqRecordsFromQueries,
} from '../src/labs/wordFrequencies';
import { searchRepositoryRecords as searchFreqRecordsFromAnalytics } from '../src/labs/wordFrequencies/labAnalytics';
import {
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';
import {
  DEFAULT_PHONETIC_UNITS_FILTER_STATE,
  filterPhoneticUnitRecords,
  type PhoneticUnitExplorerRecord,
} from '../src/utils/phoneticUnitsAdapter';
import {
  matchesRibbonVerseItem,
  matchesVerseEndingText,
} from '../src/utils/verseEndingsLevel1Engine';
import { buildPositionExplorerFilterVerseSpans } from '../src/components/QuranicPositionExplorer';
import {
  computeRhymeModalInternalSpans,
  filterRhymeModalAyahs,
} from '../src/components/RhymeVersesModal';
import {
  buildLexicalSurahHighlightSpans,
  filterLexicalSurahModalAyahs,
} from '../src/components/LexicalSurahSimulator';
import { filterMuqattaatVerseList } from '../src/components/MuqattaatVerseHeatmap';
import { filterGlobalDiffItems } from '../src/components/MushafGlobalDiffModal';
import { filterTajweedEvents } from '../src/components/PhoneticRadarAnalysis';
import { filterMutashabihatSwitcherGroups } from '../src/components/mutashabihat/MutashabihatLab';
import { filterMethodologyCatalog } from '../src/components/methodology/MethodologyReferencePage';
import {
  filterComparatorLetterRows,
  filterComparatorSurahs,
} from '../src/components/SurahComparator';
import {
  buildSurahsTokenizationMap,
  computeSahabaClustersAnalysis,
  searchCustomWordInClusters,
} from '../src/components/SahabaClusterWordsAnalysis';
import { DEFAULT_LEXICAL_OPTIONS } from '../src/utils/lexicalFilters';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import type { QuranSurahCorpus, SurahData } from '../src/types';

const engine = getSharedSearchEngine();
const hafsCorpus = hafsCorpusRaw as QuranSurahCorpus[];
const warshCorpus = warshCorpusRaw as QuranSurahCorpus[];

const SAMPLE_CORPUS_PHRASES = [
  'الله',
  'بالله',
  'والله',
  'تالله',
  'اللهم',
  'ولله',
  'فالله',
  'اللهم مالك الملك',
  'بسم الله الرحمن الرحيم',
  'ومن يتق الله يجعل له مخرجا',
];

function stripDiacriticsSimple(s: string): string {
  return s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/ٱ/g, 'ا');
}

test('1. Query Parser preserves trailing-space boundary across ALL search modes without affecting "/" or phrases', () => {
  const modes: SearchMode[] = ['orthographic', 'mushaf_rasm'];

  for (const mode of modes) {
    const plain = parseSearchQuery('الله', { mode });
    assert.equal(plain.kind, 'single_word');
    assert.equal(plain.isTrailingSpaceTerminated, false);
    assert.equal(plain.boundaryMode, 'none');

    const trailing = parseSearchQuery('الله ', { mode });
    assert.equal(trailing.kind, 'single_word');
    assert.deepEqual(trailing.terms, ['الله']);
    assert.equal(trailing.isTrailingSpaceTerminated, true);
    assert.equal(trailing.boundaryMode, 'ends_at_word_boundary');

    const phrasePlain = parseSearchQuery('بسم الله', { mode });
    assert.equal(phrasePlain.kind, 'phrase');
    assert.equal(phrasePlain.isTrailingSpaceTerminated, false);
    assert.equal(phrasePlain.boundaryMode, 'none');

    const phraseTrailing = parseSearchQuery('بسم الله ', { mode });
    assert.equal(phraseTrailing.kind, 'phrase');
    assert.deepEqual(phraseTrailing.terms, ['بسم الله']);
    assert.equal(phraseTrailing.isTrailingSpaceTerminated, true);
    assert.equal(phraseTrailing.boundaryMode, 'ends_at_word_boundary');

    const slashTrailingLast = parseSearchQuery('الله/الرحمن ', { mode });
    assert.equal(slashTrailingLast.kind, 'multi_word');
    assert.deepEqual(slashTrailingLast.terms, ['الله', 'الرحمن']);
    assert.equal(slashTrailingLast.hasSlashSeparator, true);
    assert.deepEqual(slashTrailingLast.termBoundaryModes, ['none', 'ends_at_word_boundary']);
    assert.equal(slashTrailingLast.isTrailingSpaceTerminated, false);
    assert.equal(slashTrailingLast.boundaryMode, 'none');

    const slashTrailingFirst = parseSearchQuery('الله /الرحمن', { mode });
    assert.equal(slashTrailingFirst.kind, 'multi_word');
    assert.deepEqual(slashTrailingFirst.termBoundaryModes, ['none', 'none']);
    assert.equal(slashTrailingFirst.isTrailingSpaceTerminated, false);
    assert.equal(slashTrailingFirst.boundaryMode, 'none');

    const slashTrailingAll = parseSearchQuery('الله / الرحمن ', { mode });
    assert.equal(slashTrailingAll.kind, 'multi_word');
    assert.deepEqual(slashTrailingAll.termBoundaryModes, [
      'none',
      'ends_at_word_boundary',
    ]);
    assert.equal(slashTrailingAll.isTrailingSpaceTerminated, false);
    assert.equal(slashTrailingAll.boundaryMode, 'none');
  }
});

test('2. Acceptance Criteria on "الله" -> "الله " -> "الله" across ALL search modes & whole_word independence (Hafs & Warsh)', () => {
  const modeConfigs: Array<{
    label: string;
    mode: SearchMode;
    orthographicRules?: typeof DEFAULT_ORTHOGRAPHIC_RULES;
    mushafRasmRules?: typeof DEFAULT_MUSHAF_RASM_RULES;
  }> = [
    {
      label: 'orthographic-default-partial',
      mode: 'orthographic',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
    },
    {
      label: 'orthographic-no-alef-unify-partial',
      mode: 'orthographic',
      orthographicRules: {
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        unifyAlef: false,
        matchScope: 'partial',
      },
    },
    {
      label: 'orthographic-harakat-sensitive-partial',
      mode: 'orthographic',
      orthographicRules: {
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        ignoreDiacriticsAndMarks: false,
        matchScope: 'partial',
      },
    },
    {
      label: 'mushaf_rasm-strict-partial',
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
    },
    {
      label: 'mushaf_rasm-unified-alef-partial',
      mode: 'mushaf_rasm',
      mushafRasmRules: {
        ...DEFAULT_MUSHAF_RASM_RULES,
        unifyAlef: true,
        matchScope: 'partial',
      },
    },
  ];

  for (const cfg of modeConfigs) {
    const corpusQueryBase =
      cfg.mode === 'orthographic' && cfg.orthographicRules?.unifyAlef === false
        ? 'علم'
        : cfg.mode === 'mushaf_rasm' && !cfg.mushafRasmRules?.unifyAlef
        ? 'علم'
        : 'الله';
    for (const reading of ['hafs', 'warsh'] as const) {
      // 1) Search base word (without trailing space)
      const resPlain = engine.search(corpusQueryBase, {
        mode: cfg.mode,
        reading,
        orthographicRules: cfg.orthographicRules,
        mushafRasmRules: cfg.mushafRasmRules,
      });

      // 2) Append trailing space -> "<word> " (word-end boundary only)
      const resTrailing = engine.search(`${corpusQueryBase} `, {
        mode: cfg.mode,
        reading,
        orthographicRules: cfg.orthographicRules,
        mushafRasmRules: cfg.mushafRasmRules,
      });

      // 3) Remove trailing space -> "<word>" (restores exact baseline)
      const resRestored = engine.search(corpusQueryBase, {
        mode: cfg.mode,
        reading,
        orthographicRules: cfg.orthographicRules,
        mushafRasmRules: cfg.mushafRasmRules,
      });
      assert.equal(
        resRestored.totalMatches,
        resPlain.totalMatches,
        `${cfg.label}/${reading}: removing trailing space must restore original matches`
      );

      // 4) Whole-word mode MUST stay strictly independent (both start & end boundaries)
      const wholeOpts =
        cfg.mode === 'orthographic'
          ? {
              mode: cfg.mode,
              reading,
              orthographicRules: { ...cfg.orthographicRules!, matchScope: 'whole_word' as const },
            }
          : {
              mode: cfg.mode,
              reading,
              mushafRasmRules: { ...cfg.mushafRasmRules!, matchScope: 'whole_word' as const },
            };
      const resWhole = engine.search(corpusQueryBase, wholeOpts);
      const resWholePlusSpace = engine.search(`${corpusQueryBase} `, wholeOpts);

      assert.equal(
        resWholePlusSpace.totalMatches,
        resWhole.totalMatches,
        `${cfg.label}/${reading}: whole_word must enforce both start+end boundaries even with trailing space`
      );

      // Check expected ordering on real Quran corpus
      assert.ok(
        resTrailing.totalMatches > 0,
        `${cfg.label}/${reading}: "${corpusQueryBase} " must have corpus matches`
      );
      assert.ok(
        resPlain.totalMatches > resTrailing.totalMatches,
        `${cfg.label}/${reading}: partial (${resPlain.totalMatches}) must exceed trailing-space (${resTrailing.totalMatches})`
      );
      assert.ok(
        resTrailing.totalMatches > resWhole.totalMatches,
        `${cfg.label}/${reading}: trailing-space (${resTrailing.totalMatches}) must exceed whole_word (${resWhole.totalMatches})`
      );

      // Check canonical unit words for this mode: "بالله" accepted, "اللهم" & "ولله" rejected
      const testOpts = {
        mode: cfg.mode,
        orthographicRules: cfg.orthographicRules,
        mushafRasmRules: cfg.mushafRasmRules,
      };
      assert.equal(engine.isTextMatch('الله', 'الله ', testOpts), true, `${cfg.label}: الله`);
      assert.equal(engine.isTextMatch('بالله', 'الله ', testOpts), true, `${cfg.label}: بالله`);
      assert.equal(engine.isTextMatch('اللهم', 'الله ', testOpts), false, `${cfg.label}: اللهم`);
      assert.equal(engine.isTextMatch('ولله', 'الله ', testOpts), false, `${cfg.label}: ولله`);

      // Verify whole_word rejects "بالله" while trailing-space accepts it:
      assert.equal(
        engine.isTextMatch('بالله', 'الله', wholeOpts),
        false,
        `${cfg.label}: whole_word must reject بالله`
      );

      // Verify real corpus results for "<word> " never contain a match inside a word with suffix
      for (const m of resTrailing.matches) {
        const tail = m.rawAyahText.slice(m.rawMatchEnd);
        const nextWordChar = tail.match(/^[\u0621-\u064A\u0671-\u06D3]/);
        assert.equal(
          nextWordChar,
          null,
          `${cfg.label}/${reading}: trailing-space match "${m.matchedSlice}" at ${m.surahNumber}:${m.ayahNumber} must end at word boundary, tail="${tail.slice(0, 12)}"`
        );
      }
    }
  }
});

test('3. Orthographic normalizer & hamza-variant matcher honor endsAtWordBoundary across multi-variant positions', () => {
  const hamzaMultiRules = BUILTIN_ORTHOGRAPHIC_PRESETS.find(p => p.id === 'standard_imlaei')?.rules
    ?? DEFAULT_ORTHOGRAPHIC_RULES;

  assert.equal(
    doNormalizedTextsMatch('بالله', 'الله', hamzaMultiRules, { endsAtWordBoundary: true }),
    true
  );
  assert.equal(
    doNormalizedTextsMatch('اللهم', 'الله', hamzaMultiRules, { endsAtWordBoundary: true }),
    false
  );
  assert.equal(
    doNormalizedTextsMatch('ولله', 'الله', hamzaMultiRules, { endsAtWordBoundary: true }),
    false
  );

  // Variant hamza position test (أ/إ/آ equivalence) with trailing word-end boundary
  const variantRules = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyAlef: false,
    hamzaConfig: {
      presetKind: 'custom' as const,
      equivalenceGroups: [['أ', 'إ']],
      riwayahBridges: { wawBridge: false, yaaBridge: false },
      alefHamzaPrecedence: 'hamza_group_overrides_alef' as const,
    },
    matchScope: 'partial' as const,
  };
  const normTarget = normalizeOrthographicText('بإله إلهاً إله', variantRules);
  const normQuery = normalizeOrthographicText('أله', variantRules);
  const rangesEnd = findNormalizedOrthographicMatches(normTarget, normQuery, variantRules, {
    endsAtWordBoundary: true,
  });
  // Only 'بإله' and 'إله' end at word boundary; 'إلهاً' has 'ا' after 'ه' -> excluded
  assert.equal(rangesEnd.length, 2);

  // Diacritics preservation when ignoreDiacriticsAndMarks = false
  const diacriticRules = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ignoreDiacriticsAndMarks: false,
    matchScope: 'partial' as const,
  };
  assert.equal(
    engine.isTextMatch('بِاللَّهِ اللَّهُمَّ', 'اللَّهِ ', {
      mode: 'orthographic',
      orthographicRules: diacriticRules,
    }),
    true
  );
  assert.equal(
    engine.isTextMatch('بِاللَّهُ', 'اللَّهِ ', {
      mode: 'orthographic',
      orthographicRules: diacriticRules,
    }),
    false
  );
});

test('4. Multi-word phrases with trailing space and "/" queries work consistently across modes', () => {
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const opts = {
      mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
    };
    const hay = 'قال بسم اللهم ثم بسم الله هنا';
    const noSpace = engine.findMatchesInText(hay, 'بسم الله', opts);
    const withSpace = engine.findMatchesInText(hay, 'بسم الله ', opts);
    assert.equal(noSpace.length, 2);
    assert.equal(withSpace.length, 1);
    assert.ok(withSpace[0].matchedSlice.includes('بسم الله'));
    assert.ok(!withSpace[0].matchedSlice.includes('اللهم'));

    // Formatting spaces around "/" never trigger word boundaries; only trailing space on the full query constrains the last segment
    const slashNoSpace = engine.search('الله/الرحمن', { ...opts, reading: 'hafs' });
    const slashLeadingOnly = engine.search('   الله/   الرحمن', { ...opts, reading: 'hafs' });
    const slashSpaced = engine.search('الله / الرحمن', { ...opts, reading: 'hafs' });
    assert.equal(slashLeadingOnly.totalMatches, slashNoSpace.totalMatches);
    assert.equal(slashLeadingOnly.uniqueAyahsCount, slashNoSpace.uniqueAyahsCount);
    assert.equal(slashSpaced.totalMatches, slashNoSpace.totalMatches);
    assert.equal(slashSpaced.uniqueAyahsCount, slashNoSpace.uniqueAyahsCount);

    const slashQalPlain = engine.search('الله/قال', { ...opts, reading: 'hafs' });
    const slashQalSpaced = engine.search('الله / قال', { ...opts, reading: 'hafs' });
    const slashQalSecondEnd = engine.search('الله/قال ', { ...opts, reading: 'hafs' });
    const slashQalSpacedEnd = engine.search('الله / قال ', { ...opts, reading: 'hafs' });
    assert.equal(slashQalSpaced.totalMatches, slashQalPlain.totalMatches);
    assert.ok(slashQalSecondEnd.totalMatches < slashQalPlain.totalMatches);
    assert.equal(slashQalSpacedEnd.totalMatches, slashQalSecondEnd.totalMatches);
  }
});

test('5. All shared search adapters, comparison, grouping, frequencies & breakdown honor trailing space in BOTH modes', () => {
  // A. searchResultGrouping: matchesSurfaceFormFilter & groupAndClassifyMatches in orthographic
  const orthoOpts = {
    mode: 'orthographic' as const,
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
  };
  assert.equal(matchesSurfaceFormFilter('بالله', 'الله ', orthoOpts), true);
  assert.equal(matchesSurfaceFormFilter('اللهم', 'الله ', orthoOpts), false);
  assert.equal(matchesSurfaceFormFilter('ولله', 'الله ', orthoOpts), false);

  const partialMatches = engine.search('الله', { ...orthoOpts, reading: 'hafs' }).matches;
  const groupedPlain = groupAndClassifyMatches({
    matches: partialMatches,
    ...orthoOpts,
    filterText: 'الله',
  });
  const groupedEnd = groupAndClassifyMatches({
    matches: partialMatches,
    ...orthoOpts,
    filterText: 'الله ',
  });
  assert.ok(groupedPlain.forms.some(f => stripDiacriticsSimple(f.surfaceForm).includes('اللهم')));
  assert.equal(
    groupedEnd.forms.some(f => stripDiacriticsSimple(f.surfaceForm).includes('اللهم')),
    false
  );
  assert.ok(groupedEnd.forms.some(f => stripDiacriticsSimple(f.surfaceForm).includes('بالله')));

  // B. computeUnifiedWordComparison in orthographic & mushaf_rasm
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const cmpPlain = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله'],
      mode,
      { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
      'hafs',
      'all',
      [],
      [],
      { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' }
    );
    const cmpEnd = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله '],
      mode,
      { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
      'hafs',
      'all',
      [],
      [],
      { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' }
    );
    const cmpWhole = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله'],
      mode,
      { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
      'hafs',
      'all',
      [],
      [],
      { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'whole_word' }
    );
    assert.ok(
      cmpPlain.singleStats[0].totalMatches > cmpEnd.singleStats[0].totalMatches,
      `${mode} comparator: plain > trailing space`
    );
    assert.ok(
      cmpEnd.singleStats[0].totalMatches > cmpWhole.singleStats[0].totalMatches,
      `${mode} comparator: trailing space > whole_word`
    );
  }

  // C. WordFrequenciesLab: executeComprehensiveQuranSearch, executeGroupedComprehensiveSearch, searchRepositoryRecords
  const repo = getSharedGraphicRepository('hafs');
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const freqInputBase = {
      riwayah: 'hafs' as const,
      repository: repo,
      searchMode: mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
    };
    const compPlain = executeComprehensiveQuranSearch({ ...freqInputBase, query: 'الله' });
    const compEnd = executeComprehensiveQuranSearch({ ...freqInputBase, query: 'الله ' });
    assert.ok(compPlain.totalMatchedOccurrencesCount > compEnd.totalMatchedOccurrencesCount);
    assert.equal(
      compEnd.entries.some(e => stripDiacriticsSimple(e.primaryOriginalForm).includes('اللهم')),
      false
    );
    assert.ok(
      compEnd.entries.some(e => stripDiacriticsSimple(e.primaryOriginalForm).includes('بالله'))
    );

    const grpAffixEnd = executeGroupedComprehensiveSearch({
      ...freqInputBase,
      query: 'الله ',
      groupingMode: 'affixes',
    });
    assert.equal(
      grpAffixEnd.scopedEntries.some(e =>
        stripDiacriticsSimple(e.primaryOriginalForm).includes('اللهم')
      ),
      false
    );
    assert.ok(
      grpAffixEnd.scopedEntries.some(e =>
        stripDiacriticsSimple(e.primaryOriginalForm).includes('بالله')
      )
    );
  }

  const repoQueryPlain = searchFreqRecordsFromQueries(repo, 'الله', 100);
  const repoQueryEnd = searchFreqRecordsFromQueries(repo, 'الله ', 100);
  assert.ok(repoQueryPlain.length > repoQueryEnd.length);
  assert.equal(
    repoQueryEnd.some(r => stripDiacriticsSimple(r.key).includes('اللهم')),
    false
  );
  assert.ok(repoQueryEnd.some(r => stripDiacriticsSimple(r.key).endsWith('الله')));

  const repoAnalyticsPlain = searchFreqRecordsFromAnalytics(repo, 'الله', 100);
  const repoAnalyticsEnd = searchFreqRecordsFromAnalytics(repo, 'الله ', 100);
  assert.ok(repoAnalyticsPlain.length > repoAnalyticsEnd.length);
  assert.equal(
    repoAnalyticsEnd.some(r => stripDiacriticsSimple(r.key).includes('اللهم')),
    false
  );
  assert.ok(repoAnalyticsEnd.some(r => stripDiacriticsSimple(r.key).endsWith('الله')));

  // D. VerseWordBreakdownEngine in orthographic & mushaf_rasm (Surah 3 Al-Imran contains اللهم + بالله + الله)
  const alImran = hafsCorpus.find(s => s.number === 3)!;
  const alImranAyahs = alImran.ayahs.map(a => ({
    surahNumber: 3,
    surahName: alImran.name,
    numberInSurah: a.numberInSurah,
    numberInQuran: a.numberInQuran ?? a.numberInSurah,
    textUthmani: a.textUthmani,
  }));
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const idx = indexSurahForWordBreakdown(alImranAyahs, {
      searchMode: mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' },
    });
    const bqPlain = evaluateWordBreakdownQuery(idx, 'الله', 'partial');
    const bqEnd = evaluateWordBreakdownQuery(idx, 'الله ', 'affixes');
    assert.ok(bqPlain.totalCount > bqEnd.totalCount);
    assert.equal(
      bqEnd.allMatchedOccurrences.some(o => stripDiacriticsSimple(o.rawText).includes('اللهم')),
      false
    );
    assert.ok(
      bqEnd.allMatchedOccurrences.some(o => stripDiacriticsSimple(o.rawText).includes('بالله'))
    );
  }
});

test('6. All active UI filter/highlight functions honor trailing space across orthographic & mushaf_rasm', () => {
  const orthoOpts = {
    mode: 'orthographic' as const,
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
  };
  const rasmOpts = {
    mode: 'mushaf_rasm' as const,
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
  };

  for (const opts of [orthoOpts, rasmOpts]) {
    // 1. QuranicPositionExplorer highlight spans
    assert.equal(buildPositionExplorerFilterVerseSpans('بالله', 'الله ', opts).length, 1);
    assert.equal(buildPositionExplorerFilterVerseSpans('اللهم', 'الله ', opts).length, 0);
    assert.equal(buildPositionExplorerFilterVerseSpans('اللهم', 'الله', opts).length, 1);

    // 2. RhymeVersesModal filter & spans
    const rhymeAyahs = [
      {
        surahNumber: 2,
        surahName: 'البقرة',
        ayah: { surahNumber: 2, numberInSurah: 8, textUthmani: 'آمنا بالله' } as any,
        lastWord: 'بالله',
        categoryKey: 'ه',
      },
      {
        surahNumber: 3,
        surahName: 'آل عمران',
        ayah: { surahNumber: 3, numberInSurah: 26, textUthmani: 'قل اللهم' } as any,
        lastWord: 'اللهم',
        categoryKey: 'م',
      },
    ];
    assert.equal(
      filterRhymeModalAyahs(rhymeAyahs, {
        effectiveScope: 'corpus',
        selectedSurahFilter: 'all',
        searchQuery: 'الله',
        searchOptions: opts,
      }).length,
      2
    );
    const rhymeEnd = filterRhymeModalAyahs(rhymeAyahs, {
      effectiveScope: 'corpus',
      selectedSurahFilter: 'all',
      searchQuery: 'الله ',
      searchOptions: opts,
    });
    assert.equal(rhymeEnd.length, 1);
    assert.equal(rhymeEnd[0].lastWord, 'بالله');
    assert.equal(computeRhymeModalInternalSpans('آمنا بالله', 'الله ', opts).length, 1);
    assert.equal(computeRhymeModalInternalSpans('قل اللهم', 'الله ', opts).length, 0);

    // 3. LexicalSurahSimulator modal filter & spans
    const simAyahs = [
      { surahNumber: 2, surahName: 'البقرة', verseNumber: 8, textUthmani: 'آمنا بالله', matchedWords: {} },
      { surahNumber: 3, surahName: 'آل عمران', verseNumber: 26, textUthmani: 'قل اللهم', matchedWords: {} },
    ];
    assert.equal(filterLexicalSurahModalAyahs(simAyahs, 'all', 'الله ', opts).length, 1);
    assert.equal(buildLexicalSurahHighlightSpans(simAyahs[0], {}, 'الله ', opts).length, 1);
    assert.equal(buildLexicalSurahHighlightSpans(simAyahs[1], {}, 'الله ', opts).length, 0);

    // 4. MuqattaatVerseHeatmap filter
    const muqVerses = [
      {
        ayahNumber: 1,
        textUthmani: 'بالله',
        textSimple: 'بالله',
        totalLetters: 5,
        openingLetterCounts: {},
        totalOpeningCount: 0,
        densityPct: 0,
        hasAllLetters: false,
      },
      {
        ayahNumber: 2,
        textUthmani: 'اللهم',
        textSimple: 'اللهم',
        totalLetters: 5,
        openingLetterCounts: {},
        totalOpeningCount: 0,
        densityPct: 0,
        hasAllLetters: false,
      },
    ];
    assert.equal(filterMuqattaatVerseList(muqVerses, 'الله ', opts).length, 1);
    assert.equal(filterMuqattaatVerseList(muqVerses, 'الله', opts).length, 2);

    // 5. MushafGlobalDiffModal filter
    const diffs = [
      {
        id: 'd1',
        surahNumber: 2,
        surahName: 'البقرة',
        kufiAyahNumber: 8,
        madaniAyahNumbers: [8],
        type: 'lexical' as const,
        typeLabel: 'لفظي',
        kufiSnippet: 'بالله',
        madaniSnippet: 'بالله',
        kufiFullText: 'آمنا بالله',
        madaniFullText: 'آمنا بالله',
        explanation: '',
      },
      {
        id: 'd2',
        surahNumber: 3,
        surahName: 'آل عمران',
        kufiAyahNumber: 26,
        madaniAyahNumbers: [26],
        type: 'lexical' as const,
        typeLabel: 'لفظي',
        kufiSnippet: 'اللهم',
        madaniSnippet: 'اللهم',
        kufiFullText: 'قل اللهم',
        madaniFullText: 'قل اللهم',
        explanation: '',
      },
    ];
    assert.equal(
      filterGlobalDiffItems(diffs, {
        selectedType: 'all',
        selectedVerificationFilter: 'all',
        selectedSurahFilter: 'all',
        searchQuery: 'الله ',
        searchOptions: opts,
      }).map(d => d.id).join(','),
      'd1'
    );

    // 6. PhoneticRadarAnalysis tajweed filter
    const events = [
      {
        id: 'e1',
        category: 'madd' as const,
        subType: 'tabii',
        nameArabic: 'مد',
        verseNumber: 8,
        wordIndex: 1,
        charIndex: 0,
        word: 'بالله',
        ruleGroup: 'madd' as const,
        description: '',
      },
      {
        id: 'e2',
        category: 'madd' as const,
        subType: 'tabii',
        nameArabic: 'مد',
        verseNumber: 26,
        wordIndex: 1,
        charIndex: 0,
        word: 'اللهم',
        ruleGroup: 'madd' as const,
        description: '',
      },
    ];
    assert.equal(filterTajweedEvents(events, 'all', 'الله ', opts).map(e => e.id).join(','), 'e1');

    // 7. PhoneticUnitsExplorer filter
    const baseUnit: Omit<PhoneticUnitExplorerRecord, 'id' | 'rawSegment' | 'orthographicBase' | 'position'> = {
      kind: 'consonant',
      phoneme: null,
      originalMarks: [],
      origin: 'letter',
      isRealized: true,
      sourceLetterIndex: 0,
      geminationRole: 'none',
      appliedContext: { pauseMode: 'verse_endings', startMode: 'begin', riwayah: 'hafs' } as any,
      nasalOverlay: { hasKhayshoomOverlap: false, source: 'none' } as any,
      unitIndex: 0,
      effectiveKind: 'consonant',
      effectiveIsRealized: true,
      isAdapterIsolated: false,
      verificationStatus: 'realized',
      ghunnahClassification: 'none',
    };
    const unitRes = filterPhoneticUnitRecords(
      [
        { ...baseUnit, id: 'u1', rawSegment: 'بالله', orthographicBase: 'بالله', position: { verseNumber: 8, wordIndex: 1, wordText: 'بالله' } as any },
        { ...baseUnit, id: 'u2', rawSegment: 'اللهم', orthographicBase: 'اللهم', position: { verseNumber: 26, wordIndex: 1, wordText: 'اللهم' } as any },
      ],
      { ...DEFAULT_PHONETIC_UNITS_FILTER_STATE, searchQuery: 'الله ' },
      opts
    );
    assert.deepEqual(unitRes.map(u => u.id), ['u1']);

    // 8. VerseEndingsLab helpers
    assert.equal(matchesVerseEndingText('بالله', 'الله ', opts), true);
    assert.equal(matchesVerseEndingText('اللهم', 'الله ', opts), false);
    assert.equal(matchesRibbonVerseItem({ verseNumber: 8, lastWord: 'بالله' }, 'الله ', opts), true);
    assert.equal(matchesRibbonVerseItem({ verseNumber: 26, lastWord: 'اللهم' }, 'الله ', opts), false);
  }

  // 9. MutashabihatLab switcher groups filter
  const groups = [
    {
      id: 'g1',
      title: 'آمنا بالله',
      commonPhrase: 'آمنا بالله',
      occurrences: [{ surahNumber: 2, surahName: 'البقرة', ayahNumber: 8, text: 'آمنا بالله' }],
    },
    {
      id: 'g2',
      title: 'قل اللهم',
      commonPhrase: 'قل اللهم',
      occurrences: [{ surahNumber: 3, surahName: 'آل عمران', ayahNumber: 26, text: 'قل اللهم' }],
    },
  ] as any;
  assert.deepEqual(
    filterMutashabihatSwitcherGroups(groups, 'الله ').map(g => g.id),
    ['g1']
  );

  // 10. MethodologyReferencePage filter
  const methAll = filterMethodologyCatalog('مصحف');
  const methEnd = filterMethodologyCatalog('مصحف ');
  assert.ok(methAll.length >= methEnd.length);
  assert.ok(methEnd.length > 0);

  // 11. SurahComparator filters
  const mockSurahs = [
    { number: 1, name: 'سورة بالله', englishName: 'Billah', isMeccan: true },
    { number: 2, name: 'سورة اللهم', englishName: 'Allahumma', isMeccan: true },
  ] as unknown as SurahData[];
  assert.equal(filterComparatorSurahs(mockSurahs, 'الله ').map(s => s.number).join(','), '1');
  assert.equal(
    filterComparatorLetterRows([{ letter: 'م' }, { letter: 'ميم' }, { letter: 'ميمون' }], 'ميم ').length,
    1
  );

  // 12. SahabaClusterWordsAnalysis custom search
  const alImranCorpus = hafsCorpus.filter(s => s.number === 3);
  const tokenMap = buildSurahsTokenizationMap(alImranCorpus, BASELINE_STANDARD_PROFILE);
  const alImranSurahData = alImranCorpus.map(s => ({
    number: s.number,
    name: s.name,
    englishName: 'Aal-i-Imraan',
    revelationType: 'Medinan' as const,
    isMeccan: false,
    totalAyahs: s.ayahs.length,
    ayahs: s.ayahs.map(a => ({
      surahNumber: s.number,
      surahName: s.name,
      numberInSurah: a.numberInSurah,
      numberInQuran: a.numberInQuran ?? a.numberInSurah,
      textUthmani: a.textUthmani,
    })),
  })) as unknown as SurahData[];
  const clustersData = computeSahabaClustersAnalysis({
    surahs: alImranSurahData,
    surahsTokenMap: tokenMap,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
    effectiveNormLevel: 'L2',
  });
  const sahabaPlain = searchCustomWordInClusters({
    query: 'الله',
    clustersAnalysisData: clustersData,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
    effectiveNormLevel: 'L2',
    searchMatchMode: 'contains',
  })!;
  const sahabaEnd = searchCustomWordInClusters({
    query: 'الله ',
    clustersAnalysisData: clustersData,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
    effectiveNormLevel: 'L2',
    searchMatchMode: 'contains',
  })!;
  const sahabaExact = searchCustomWordInClusters({
    query: 'الله',
    clustersAnalysisData: clustersData,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
    effectiveNormLevel: 'L2',
    searchMatchMode: 'exact',
  })!;
  assert.ok(sahabaPlain.totalOccurrences > sahabaEnd.totalOccurrences);
  assert.ok(sahabaEnd.totalOccurrences >= sahabaExact.totalOccurrences);
  assert.equal(
    sahabaEnd.perCluster.some(c =>
      c.clickableWordObj.mergedVariants?.some(v => stripDiacriticsSimple(v.variant).includes('اللهم'))
    ),
    false
  );
  assert.ok(
    SAMPLE_CORPUS_PHRASES.length > 0
  );
});
