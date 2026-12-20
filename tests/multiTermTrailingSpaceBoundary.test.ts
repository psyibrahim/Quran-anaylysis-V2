import test from 'node:test';
import assert from 'node:assert/strict';

import hafsCorpusRaw from '../src/data/quranCorpus.json';
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import {
  buildHighlightSegments,
  buildLayeredHighlightSpans,
  computeUnifiedWordComparison,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  normalizeOrthographicText,
  normalizeQueryWhitespacePreservingBoundaries,
  parseSearchQuery,
  type SearchMode,
  type SearchOptions,
} from '../src/search';
import {
  executeComprehensiveQuranSearch,
  executeGroupedComprehensiveSearch,
  filterComprehensiveEntriesByGroupingMode,
  getSharedGraphicRepository,
  normalizeWordForSearchMode,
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

function stripMarksAndWasl(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا');
}

function normalizeForModeCheck(word: string, opts: SearchOptions): string {
  return normalizeWordForSearchMode(
    word,
    opts.mode,
    opts.orthographicRules,
    opts.mushafRasmRules
  );
}

function extractHostWord(rawText: string, start: number, end: number): string {
  let l = start;
  while (l > 0 && !/\s/.test(rawText[l - 1])) l--;
  let r = end;
  while (r < rawText.length && !/\s/.test(rawText[r])) r++;
  return rawText.slice(l, r);
}

function createModeOptions(
  mode: SearchMode,
  matchScope: 'partial' | 'whole_word' = 'partial'
): SearchOptions {
  return mode === 'orthographic'
    ? {
        mode: 'orthographic',
        orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope },
      }
    : {
        mode: 'mushaf_rasm',
        mushafRasmRules: {
          ...DEFAULT_MUSHAF_RASM_RULES,
          unifyAlef: true,
          matchScope,
        },
      };
}

const CONTROLLED_TEXT = 'الله بالله والله اللهم قال فقال وقال قالوا ان فان انكم';

test('1. Multi-term "/" queries treat spaces around "/" as formatting-only and apply trailing space only to the last term in BOTH modes', () => {
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const opts = createModeOptions(mode, 'partial');

    // Case 1: 'الله/قال ' -> 1st partial (none), 2nd ends_at_word_boundary
    const q1 = engine.findMatchesInText(CONTROLLED_TEXT, 'الله/قال ', opts);
    const q1Term0 = q1.filter(m => m.termIndex === 0).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    const q1Term1 = q1.filter(m => m.termIndex === 1).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    assert.deepEqual(q1Term0, ['الله', 'بالله', 'والله', 'اللهم']);
    assert.deepEqual(q1Term1, ['قال', 'فقال', 'وقال']);

    // Case 2: 'الله /قال' -> spaces around '/' are formatting-only; BOTH partial (none)
    const q2 = engine.findMatchesInText(CONTROLLED_TEXT, 'الله /قال', opts);
    const q2Term0 = q2.filter(m => m.termIndex === 0).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    const q2Term1 = q2.filter(m => m.termIndex === 1).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    assert.deepEqual(q2Term0, ['الله', 'بالله', 'والله', 'اللهم']);
    assert.deepEqual(q2Term1, ['قال', 'فقال', 'وقال', 'قالوا']);

    // Case 3: 'الله /قال ' -> 1st partial (none), ONLY last term ends_at_word_boundary
    const q3 = engine.findMatchesInText(CONTROLLED_TEXT, 'الله /قال ', opts);
    const q3Term0 = q3.filter(m => m.termIndex === 0).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    const q3Term1 = q3.filter(m => m.termIndex === 1).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    assert.deepEqual(q3Term0, ['الله', 'بالله', 'والله', 'اللهم']);
    assert.deepEqual(q3Term1, ['قال', 'فقال', 'وقال']);

    // Case 4: 'الله/قال' -> both partial (none)
    const q4 = engine.findMatchesInText(CONTROLLED_TEXT, 'الله/قال', opts);
    const q4Term0 = q4.filter(m => m.termIndex === 0).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    const q4Term1 = q4.filter(m => m.termIndex === 1).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    assert.deepEqual(q4Term0, ['الله', 'بالله', 'والله', 'اللهم']);
    assert.deepEqual(q4Term1, ['قال', 'فقال', 'وقال', 'قالوا']);

    // Case 5: 'الله /قال /ان ' -> first two partial (none), ONLY last term ends_at_word_boundary
    const q5 = engine.findMatchesInText(CONTROLLED_TEXT, 'الله /قال /ان ', opts);
    const q5Term0 = q5.filter(m => m.termIndex === 0).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    const q5Term1 = q5.filter(m => m.termIndex === 1).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    const q5Term2 = q5.filter(m => m.termIndex === 2).map(m => extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd));
    assert.deepEqual(q5Term0, ['الله', 'بالله', 'والله', 'اللهم']);
    assert.deepEqual(q5Term1, ['قال', 'فقال', 'وقال', 'قالوا']);
    assert.deepEqual(q5Term2, ['ان', 'فان']);
  }
});

test('2. Real Hafs & Warsh corpus search proves independent per-term matches for all 5 "/" queries in BOTH modes', () => {
  for (const reading of ['hafs', 'warsh'] as const) {
    for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
      const opts = { ...createModeOptions(mode, 'partial'), reading };

      const r1 = engine.search('الله/قال ', opts);
      const r2 = engine.search('الله /قال', opts);
      const r3 = engine.search('الله /قال ', opts);
      const r4 = engine.search('الله/قال', opts);
      const r5 = engine.search('الله /قال /ان ', opts);

      const wordsFor = (res: typeof r1, idx: number) =>
        res.matches
          .filter(m => m.termIndex === idx)
          .map(m =>
            normalizeForModeCheck(
              extractHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd),
              opts
            )
          );

      // Term 0 in r1 ('الله/قال ') allows اللهم; Term 1 rejects قالوا while allowing فقال/وقال
      const r1T0 = wordsFor(r1, 0);
      const r1T1 = wordsFor(r1, 1);
      assert.ok(r1T0.some(w => w.includes('اللهم')), `${reading}/${mode} r1 term0 has اللهم`);
      assert.ok(r1T0.some(w => w === 'بالله'), `${reading}/${mode} r1 term0 allows prefix بالله`);
      assert.equal(r1T1.some(w => w.includes('قالوا')), false, `${reading}/${mode} r1 term1 rejects قالوا`);
      assert.ok(r1T1.some(w => w === 'فقال' || w === 'وقال'), `${reading}/${mode} r1 term1 allows prefix فقال/وقال`);

      // Term 0 and Term 1 in r2 ('الله /قال') both stay partial (space before '/' is formatting-only)
      const r2T0 = wordsFor(r2, 0);
      const r2T1 = wordsFor(r2, 1);
      assert.ok(r2T0.some(w => w.includes('اللهم')), `${reading}/${mode} r2 term0 keeps اللهم`);
      assert.ok(r2T0.some(w => w === 'بالله'), `${reading}/${mode} r2 term0 allows prefix بالله`);
      assert.ok(r2T1.some(w => w.includes('قالوا')), `${reading}/${mode} r2 term1 allows قالوا`);
      assert.ok(r2T1.some(w => w === 'فقال' || w === 'وقال'), `${reading}/${mode} r2 term1 allows prefix فقال/وقال`);

      // r3 ('الله /قال ') keeps term0 partial and rejects suffixes on last term only
      const r3T0 = wordsFor(r3, 0);
      const r3T1 = wordsFor(r3, 1);
      assert.ok(r3T0.some(w => w.includes('اللهم')));
      assert.ok(r3T0.some(w => w === 'بالله'));
      assert.equal(r3T1.some(w => w.includes('قالوا')), false);
      assert.ok(r3T1.some(w => w === 'فقال' || w === 'وقال'));

      // r4 ('الله/قال') allows suffixes on BOTH terms
      const r4T0 = wordsFor(r4, 0);
      const r4T1 = wordsFor(r4, 1);
      assert.ok(r4T0.some(w => w.includes('اللهم')));
      assert.ok(r4T1.some(w => w.includes('قالوا')));

      // Exact parity across formatting spaces around '/'
      assert.equal(r1T0.length, r4T0.length, `${reading}/${mode}: partial term0 unchanged by trailing space on term1`);
      assert.equal(r2T0.length, r4T0.length, `${reading}/${mode}: formatting space before '/' leaves term0 unchanged`);
      assert.equal(r2T1.length, r4T1.length, `${reading}/${mode}: formatting space before '/' leaves term1 unchanged`);
      assert.equal(r3T0.length, r4T0.length, `${reading}/${mode}: formatting space before '/' leaves term0 unchanged with trailing space`);
      assert.equal(r3T1.length, r1T1.length, `${reading}/${mode}: boundary term1 matches regardless of space before '/'`);

      // r5 ('الله /قال /ان ') enforces ends_at_word_boundary ONLY on the last term ('ان')
      const r5T0 = wordsFor(r5, 0);
      const r5T1 = wordsFor(r5, 1);
      const r5T2 = wordsFor(r5, 2);
      assert.ok(r5T0.some(w => w.includes('اللهم')));
      assert.ok(r5T1.some(w => w.includes('قالوا')));
      assert.ok(r5T2.every(w => w.endsWith('ان')), `${reading}/${mode} r5 term2 every match ends with ان`);
      assert.ok(r5T2.some(w => w === 'فان' || w === 'وان'), `${reading}/${mode} r5 term2 allows prefixes فان/وان`);
      assert.equal(r5T2.some(w => w.includes('انهم') || w.includes('انكم')), false, `${reading}/${mode} r5 term2 rejects suffixes`);
    }
  }
});

test('3. Dynamic editing of trailing spaces in multi-term "/" queries updates matches accurately without cache leakage', () => {
  for (const reading of ['hafs', 'warsh'] as const) {
    for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
      const opts = { ...createModeOptions(mode, 'partial'), reading };

      const sigOf = (res: ReturnType<typeof engine.search>) => ({
        totalMatches: res.totalMatches,
        uniqueAyahsCount: res.uniqueAyahsCount,
        t0Count: res.matches.filter(m => m.termIndex === 0).length,
        t1Count: res.matches.filter(m => m.termIndex === 1).length,
      });

      const baselinePlain = sigOf(engine.search('الله/قال', opts));
      const baselineFirst = sigOf(engine.search('الله /قال', opts));
      const baselineSecond = sigOf(engine.search('الله/قال ', opts));
      const baselineBoth = sigOf(engine.search('الله /قال ', opts));

      // Explicit single-edit dynamic transitions:
      // 1) add space to term 1: 'الله/قال' -> 'الله /قال'
      // 2) add space to term 2: 'الله /قال' -> 'الله /قال '
      // 3) delete space from term 1: 'الله /قال ' -> 'الله/قال '
      // 4) delete space from term 2: 'الله/قال ' -> 'الله/قال' (restored)
      // 5) add space to term 2: 'الله/قال' -> 'الله/قال ', add space to term 1 -> 'الله /قال ', delete from term 2 -> 'الله /قال', delete from term 1 -> 'الله/قال'
      const steps: Array<{
        query: string;
        expectT0Suffix: boolean;
        expectT1Suffix: boolean;
        expectT2Suffix?: boolean;
        expectedSig?: typeof baselinePlain;
      }> = [
        { query: 'الله/قال', expectT0Suffix: true, expectT1Suffix: true, expectedSig: baselinePlain },
        { query: 'الله /قال', expectT0Suffix: true, expectT1Suffix: true, expectedSig: baselineFirst },
        { query: 'الله /قال ', expectT0Suffix: true, expectT1Suffix: false, expectedSig: baselineBoth },
        { query: 'الله/قال ', expectT0Suffix: true, expectT1Suffix: false, expectedSig: baselineSecond },
        { query: 'الله/قال', expectT0Suffix: true, expectT1Suffix: true, expectedSig: baselinePlain },
        { query: 'الله/قال ', expectT0Suffix: true, expectT1Suffix: false, expectedSig: baselineSecond },
        { query: 'الله /قال ', expectT0Suffix: true, expectT1Suffix: false, expectedSig: baselineBoth },
        { query: 'الله /قال', expectT0Suffix: true, expectT1Suffix: true, expectedSig: baselineFirst },
        { query: 'الله/قال', expectT0Suffix: true, expectT1Suffix: true, expectedSig: baselinePlain },
        { query: 'الله/قال/ان', expectT0Suffix: true, expectT1Suffix: true, expectT2Suffix: true },
        { query: 'الله /قال /ان ', expectT0Suffix: true, expectT1Suffix: true, expectT2Suffix: false },
        { query: 'الله /قال/ان ', expectT0Suffix: true, expectT1Suffix: true, expectT2Suffix: false },
        { query: 'الله/قال/ان', expectT0Suffix: true, expectT1Suffix: true, expectT2Suffix: true },
      ];

      for (const step of steps) {
        const normalized = normalizeQueryWhitespacePreservingBoundaries(step.query);
        const parsed = parseSearchQuery(normalized, { mode });
        assert.equal(parsed.kind, 'multi_word');

        const res = engine.search(step.query, opts);
        if (step.expectedSig) {
          assert.deepEqual(
            sigOf(res),
            step.expectedSig,
            `${reading}/${mode} dynamic restoration failed at "${step.query}"`
          );
        }

        const t0 = res.matches
          .filter(m => m.termIndex === 0)
          .map(m =>
            normalizeForModeCheck(
              extractHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd),
              opts
            )
          );
        const t1 = res.matches
          .filter(m => m.termIndex === 1)
          .map(m =>
            normalizeForModeCheck(
              extractHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd),
              opts
            )
          );

        assert.equal(
          t0.some(w => w.includes('اللهم')),
          step.expectT0Suffix,
          `${reading}/${mode} dynamic step "${step.query}" term0`
        );
        assert.equal(
          t1.some(w => w.includes('قالوا')),
          step.expectT1Suffix,
          `${reading}/${mode} dynamic step "${step.query}" term1`
        );

        if (step.expectT2Suffix !== undefined) {
          const t2 = res.matches
            .filter(m => m.termIndex === 2)
            .map(m =>
              normalizeForModeCheck(
                extractHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd),
                opts
              )
            );
          assert.equal(
            t2.some(w => w.includes('انهم')),
            step.expectT2Suffix,
            `${reading}/${mode} dynamic step "${step.query}" term2`
          );
        }
      }
    }
  }
});

test('4. Highlighting, grouping, comparisons, WordFrequencies, Breakdown, Phonetics & Sahaba honor per-term "/" spaces without regression', () => {
  const sampleText = 'قل اللهم بالله قال فقال قالوا ان فان انكم';

  // A. Highlighting spans via findMatchesInText -> buildLayeredHighlightSpans / buildHighlightSegments
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const opts = createModeOptions(mode, 'partial');
    const getHighlightedSlices = (query: string) => {
      const rawMatches = engine.findMatchesInText(sampleText, query, opts);
      return buildLayeredHighlightSpans(sampleText, rawMatches).map(seg => ({
        text: seg.text,
        termIndex: seg.termIndex,
      }));
    };

    const h1 = getHighlightedSlices('الله/قال ');
    assert.ok(h1.some(s => s.text === 'الله' && s.termIndex === 0));
    const h1Term1Words = engine
      .findMatchesInText(sampleText, 'الله/قال ', opts)
      .filter(m => m.termIndex === 1)
      .map(m => extractHostWord(sampleText, m.rawStart, m.rawEnd));
    assert.deepEqual(h1Term1Words, ['قال', 'فقال']);

    const h2Term0 = engine
      .findMatchesInText(sampleText, 'الله /قال', opts)
      .filter(m => m.termIndex === 0)
      .map(m => extractHostWord(sampleText, m.rawStart, m.rawEnd));
    const h2Term1 = engine
      .findMatchesInText(sampleText, 'الله /قال', opts)
      .filter(m => m.termIndex === 1)
      .map(m => extractHostWord(sampleText, m.rawStart, m.rawEnd));
    assert.deepEqual(h2Term0, ['اللهم', 'بالله']);
    assert.deepEqual(h2Term1, ['قال', 'فقال', 'قالوا']);

    const h5Segments = buildHighlightSegments(
      sampleText,
      engine.findMatchesInText(sampleText, 'الله /قال /ان ', opts)
    );
    assert.equal(h5Segments.map(s => s.text).join(''), sampleText);
    const highlightedWordTokens = h5Segments.filter(s => s.isMatch).map(s => s.text);
    assert.equal(
      engine
        .findMatchesInText(sampleText, 'الله /قال /ان ', opts)
        .some(m => {
          const w = extractHostWord(sampleText, m.rawStart, m.rawEnd);
          return w === 'انكم';
        }),
      false
    );
    assert.equal(
      engine
        .findMatchesInText(sampleText, 'الله /قال /ان ', opts)
        .some(m => extractHostWord(sampleText, m.rawStart, m.rawEnd) === 'اللهم'),
      true
    );
    assert.equal(
      engine
        .findMatchesInText(sampleText, 'الله /قال /ان ', opts)
        .some(m => extractHostWord(sampleText, m.rawStart, m.rawEnd) === 'قالوا'),
      true,
      `${mode}: earlier segment keeps suffix match under 'الله /قال /ان '`
    );
    assert.ok(highlightedWordTokens.includes('الله'));
    assert.ok(highlightedWordTokens.includes('قال'));
    assert.ok(highlightedWordTokens.includes('ان'));

    // Highlight parity with real Hafs & Warsh Quran verses containing اللهم and قالوا
    for (const [label, corpus] of [['hafs', hafsCorpus], ['warsh', warshCorpus]] as const) {
      const aAllahumma = corpus
        .flatMap(s => s.ayahs)
        .find(a => {
          const p = stripMarksAndWasl(a.textUthmani);
          return p.includes('اللهم') && !p.includes('قال') && engine.findMatchesInText(a.textUthmani, 'الله', opts).length > 0;
        })!.textUthmani;
      const aQalu = corpus
        .flatMap(s => s.ayahs)
        .find(a => {
          const p = stripMarksAndWasl(a.textUthmani);
          return p.includes('قالوا') && !p.includes('لله') && engine.findMatchesInText(a.textUthmani, 'قال', opts).length > 0;
        })!.textUthmani;
      for (const query of ['الله/قال ', 'الله /قال', 'الله /قال ', 'الله/قال'] as const) {
        for (const text of [aAllahumma, aQalu]) {
          const engMatches = engine.findMatchesInText(text, query, opts);
          const layered = buildLayeredHighlightSpans(text, engMatches);
          assert.equal(
            layered.length,
            engMatches.length,
            `${label}/${mode} highlight parity for "${query}"`
          );
          for (let i = 0; i < engMatches.length; i++) {
            assert.equal(layered[i].termIndex, engMatches[i].termIndex);
            assert.equal(layered[i].text, text.slice(layered[i].start, layered[i].end));
          }
        }
      }
      assert.ok(buildLayeredHighlightSpans(aAllahumma, engine.findMatchesInText(aAllahumma, 'الله /قال', opts)).length > 0);
      assert.ok(buildLayeredHighlightSpans(aAllahumma, engine.findMatchesInText(aAllahumma, 'الله/قال ', opts)).length > 0);
      assert.equal(buildLayeredHighlightSpans(aQalu, engine.findMatchesInText(aQalu, 'الله/قال ', opts)).length, 0);
      assert.ok(buildLayeredHighlightSpans(aQalu, engine.findMatchesInText(aQalu, 'الله /قال', opts)).length > 0);
    }
  }

  // B. Surface classification & filtering
  const orthoPartial = createModeOptions('orthographic', 'partial');
  assert.equal(matchesSurfaceFormFilter('اللهم', 'الله/قال ', orthoPartial), true);
  assert.equal(matchesSurfaceFormFilter('قالوا', 'الله/قال ', orthoPartial), false);
  assert.equal(matchesSurfaceFormFilter('فقال', 'الله/قال ', orthoPartial), true);
  assert.equal(matchesSurfaceFormFilter('اللهم', 'الله /قال', orthoPartial), true);
  assert.equal(matchesSurfaceFormFilter('قالوا', 'الله /قال', orthoPartial), true);
  assert.equal(matchesSurfaceFormFilter('انكم', 'الله /قال /ان ', orthoPartial), false);
  assert.equal(matchesSurfaceFormFilter('فان', 'الله /قال /ان ', orthoPartial), true);

  const groupedQ1 = groupAndClassifyMatches({
    matches: engine.search('الله/قال', { ...orthoPartial, reading: 'hafs' }).matches,
    mode: 'orthographic',
    orthographicRules: orthoPartial.orthographicRules,
    filterText: 'الله /قال',
  });
  assert.ok(groupedQ1.forms.some(f => stripMarksAndWasl(f.surfaceForm).includes('اللهم')));
  assert.ok(groupedQ1.forms.some(f => stripMarksAndWasl(f.surfaceForm).includes('قالوا')));

  // C. Unified Word Comparison across Hafs
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const orthoRules = { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const };
    const rasmRules = { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const };

    const cmpPlain = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله/قال'],
      mode,
      orthoRules,
      'hafs',
      'all',
      [],
      [],
      rasmRules
    );
    const cmpSecondEnd = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله/قال '],
      mode,
      orthoRules,
      'hafs',
      'all',
      [],
      [],
      rasmRules
    );
    const cmpFirstEnd = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله /قال'],
      mode,
      orthoRules,
      'hafs',
      'all',
      [],
      [],
      rasmRules
    );
    const cmpBothEnd = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله /قال '],
      mode,
      orthoRules,
      'hafs',
      'all',
      [],
      [],
      rasmRules
    );
    const cmpThreeEnd = computeUnifiedWordComparison(
      hafsCorpus,
      ['الله /قال /ان '],
      mode,
      orthoRules,
      'hafs',
      'all',
      [],
      [],
      rasmRules
    );

    assert.ok(cmpPlain.singleStats[0].totalMatches > cmpSecondEnd.singleStats[0].totalMatches);
    assert.equal(cmpPlain.singleStats[0].totalMatches, cmpFirstEnd.singleStats[0].totalMatches);
    assert.equal(cmpSecondEnd.singleStats[0].totalMatches, cmpBothEnd.singleStats[0].totalMatches);
    assert.ok(cmpFirstEnd.singleStats[0].totalMatches > cmpBothEnd.singleStats[0].totalMatches);
    assert.equal(cmpThreeEnd.session?.queryGroups[0]?.items.length, 3);
    assert.deepEqual(
      cmpThreeEnd.session?.queryGroups[0]?.items.map(i => i.boundaryMode),
      ['none', 'none', 'ends_at_word_boundary']
    );

    for (const [reading, corpus] of [['hafs', hafsCorpus], ['warsh', warshCorpus]] as const) {
      for (const q of ['الله/قال ', 'الله /قال', 'الله /قال ', 'الله/قال'] as const) {
        const engRes = engine.search(q, { ...createModeOptions(mode, 'partial'), reading });
        const cmpRes = computeUnifiedWordComparison(
          corpus,
          [q],
          mode,
          orthoRules,
          reading,
          'all',
          [],
          [],
          rasmRules
        );
        assert.equal(
          cmpRes.singleStats[0].totalMatches,
          engRes.totalMatches,
          `${reading}/${mode} comparison totalMatches parity with engine for "${q}"`
        );
        assert.equal(
          cmpRes.singleStats[0].ayahCount,
          engRes.uniqueAyahsCount,
          `${reading}/${mode} comparison ayahCount parity with engine for "${q}"`
        );
        assert.equal(
          cmpRes.singleStats[0].items?.[0]?.totalMatches,
          engRes.matches.filter(m => m.termIndex === 0).length,
          `${reading}/${mode} comparison item0 parity for "${q}"`
        );
        assert.equal(
          cmpRes.singleStats[0].items?.[1]?.totalMatches,
          engRes.matches.filter(m => m.termIndex === 1).length,
          `${reading}/${mode} comparison item1 parity for "${q}"`
        );
      }
    }
  }

  // D. WordFrequencies: executeComprehensiveQuranSearch, executeGroupedComprehensiveSearch, filterComprehensiveEntriesByGroupingMode, searchRepositoryRecords
  const repo = getSharedGraphicRepository('hafs');
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const baseInput = {
      riwayah: 'hafs' as const,
      repository: repo,
      searchMode: mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
    };

    const wfSecondEnd = executeComprehensiveQuranSearch({ ...baseInput, query: 'الله/قال ' });
    assert.ok(wfSecondEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm).includes('اللهم')));
    assert.equal(
      wfSecondEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm).includes('قالوا')),
      false
    );
    assert.ok(wfSecondEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm) === 'فقال'));

    const wfFirstEnd = executeComprehensiveQuranSearch({ ...baseInput, query: 'الله /قال' });
    assert.equal(
      wfFirstEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm).includes('اللهم')),
      true
    );
    assert.ok(wfFirstEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm).includes('قالوا')));

    const wfBothEnd = executeComprehensiveQuranSearch({ ...baseInput, query: 'الله /قال ' });
    assert.equal(wfBothEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm).includes('اللهم')), true);
    assert.equal(wfBothEnd.entries.some(e => stripMarksAndWasl(e.primaryOriginalForm).includes('قالوا')), false);

    // Grouping mode 'partial': 'الله/قال ' vs 'الله /قال'
    const grpPartialSecondEnd = executeGroupedComprehensiveSearch({
      ...baseInput,
      query: 'الله/قال ',
      groupingMode: 'partial',
    });
    assert.ok(
      grpPartialSecondEnd.scopedEntries.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('اللهم')
      ),
      `${mode}/partial: الله/قال  retains اللهم`
    );
    assert.equal(
      grpPartialSecondEnd.scopedEntries.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('قالوا')
      ),
      false,
      `${mode}/partial: الله/قال  excludes قالوا`
    );

    const wfBothPlain = executeComprehensiveQuranSearch({ ...baseInput, query: 'الله/قال' });
    const directPartialFirstEnd = filterComprehensiveEntriesByGroupingMode(
      wfBothPlain.entries,
      'الله /قال',
      'partial',
      mode,
      baseInput.orthographicRules,
      baseInput.mushafRasmRules,
      repo
    );
    assert.equal(
      directPartialFirstEnd.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('اللهم')
      ),
      true,
      `${mode}/partial direct filter 'الله /قال' retains اللهم`
    );
    assert.ok(
      directPartialFirstEnd.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('قالوا')
      ),
      `${mode}/partial direct filter 'الله /قال' allows قالوا`
    );

    // Grouping mode 'affixes': enclitic-bearing stem 'ان' vs boundary 'ان ' alongside 'الله'
    const grpAffixesSecondEnd = executeGroupedComprehensiveSearch({
      ...baseInput,
      query: 'ان/الله ',
      groupingMode: 'affixes',
    });
    assert.ok(
      grpAffixesSecondEnd.scopedEntries.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('انهم')
      ),
      `${mode}/affixes: ان/الله  retains انهم for non-spaced term 0`
    );
    assert.equal(
      grpAffixesSecondEnd.scopedEntries.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('اللهم')
      ),
      false,
      `${mode}/affixes: ان/الله  excludes اللهم for spaced term 1`
    );

    const wfAnPlain = executeComprehensiveQuranSearch({ ...baseInput, query: 'ان/الله' });
    const directAffixesFirstEnd = filterComprehensiveEntriesByGroupingMode(
      wfAnPlain.entries,
      'ان /الله',
      'affixes',
      mode,
      baseInput.orthographicRules,
      baseInput.mushafRasmRules,
      repo
    );
    assert.equal(
      directAffixesFirstEnd.some(e =>
        normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode)).includes('انهم')
      ),
      true,
      `${mode}/affixes direct filter 'ان /الله' retains انهم`
    );
    assert.ok(
      directAffixesFirstEnd.some(e => {
        const w = normalizeForModeCheck(e.primaryOriginalForm, createModeOptions(mode));
        return w === 'فان' || w === 'وان';
      }),
      `${mode}/affixes direct filter 'ان /الله' retains prefixed فان/وان`
    );
  }

  // Repository search in labQueries.ts & labAnalytics.ts
  for (const searchRepo of [searchFreqRecordsFromQueries, searchFreqRecordsFromAnalytics]) {
    const qSecondEnd = searchRepo(repo, 'الله/قال ', 500).map(r => stripMarksAndWasl(r.key));
    const qFirstEnd = searchRepo(repo, 'الله /قال', 500).map(r => stripMarksAndWasl(r.key));
    const qBothEnd = searchRepo(repo, 'الله /قال ', 500).map(r => stripMarksAndWasl(r.key));
    const qPlain = searchRepo(repo, 'الله/قال', 500).map(r => stripMarksAndWasl(r.key));

    assert.ok(qPlain.includes('اللهم'));
    assert.ok(qPlain.includes('قالوا'));

    assert.ok(qSecondEnd.includes('اللهم'));
    assert.equal(qSecondEnd.includes('قالوا'), false);
    assert.ok(qSecondEnd.some(k => k === 'فقال' || k === 'وقال'));

    assert.equal(qFirstEnd.includes('اللهم'), true);
    assert.ok(qFirstEnd.includes('قالوا'));

    assert.equal(qBothEnd.includes('اللهم'), true);
    assert.equal(qBothEnd.includes('قالوا'), false);
  }

  // E. Verse Word Breakdown Engine on Surah 3 (contains اللهم, بالله, قال, فقال, قالوا)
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
    const bSecondEnd = evaluateWordBreakdownQuery(idx, 'الله/قال ', 'partial');
    const bFirstEnd = evaluateWordBreakdownQuery(idx, 'الله /قال', 'partial');
    const bBothEnd = evaluateWordBreakdownQuery(idx, 'الله /قال ', 'partial');
    assert.ok(bSecondEnd.allMatchedOccurrences.some(o => stripMarksAndWasl(o.rawText).includes('اللهم')));
    assert.equal(bSecondEnd.allMatchedOccurrences.some(o => stripMarksAndWasl(o.rawText).includes('قالوا')), false);
    assert.equal(bFirstEnd.allMatchedOccurrences.some(o => stripMarksAndWasl(o.rawText).includes('اللهم')), true);
    assert.ok(bFirstEnd.allMatchedOccurrences.some(o => stripMarksAndWasl(o.rawText).includes('قالوا')));
    assert.equal(bBothEnd.allMatchedOccurrences.some(o => stripMarksAndWasl(o.rawText).includes('اللهم')), true);
    assert.equal(bBothEnd.allMatchedOccurrences.some(o => stripMarksAndWasl(o.rawText).includes('قالوا')), false);
  }

  // F. Phonetic Units Adapter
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
  const unitRecords: PhoneticUnitExplorerRecord[] = [
    { ...baseUnit, id: 'billah', rawSegment: 'بالله', orthographicBase: 'بالله', position: { verseNumber: 1, wordIndex: 0, wordText: 'بالله' } as any },
    { ...baseUnit, id: 'allahumma', rawSegment: 'اللهم', orthographicBase: 'اللهم', position: { verseNumber: 1, wordIndex: 1, wordText: 'اللهم' } as any },
    { ...baseUnit, id: 'faqal', rawSegment: 'فقال', orthographicBase: 'فقال', position: { verseNumber: 1, wordIndex: 2, wordText: 'فقال' } as any },
    { ...baseUnit, id: 'qalu', rawSegment: 'قالوا', orthographicBase: 'قالوا', position: { verseNumber: 1, wordIndex: 3, wordText: 'قالوا' } as any },
  ];
  assert.deepEqual(
    filterPhoneticUnitRecords(
      unitRecords,
      { ...DEFAULT_PHONETIC_UNITS_FILTER_STATE, searchQuery: 'الله/قال ' },
      orthoPartial
    ).map(u => u.id),
    ['billah', 'allahumma', 'faqal']
  );
  assert.deepEqual(
    filterPhoneticUnitRecords(
      unitRecords,
      { ...DEFAULT_PHONETIC_UNITS_FILTER_STATE, searchQuery: 'الله /قال' },
      orthoPartial
    ).map(u => u.id),
    ['billah', 'allahumma', 'faqal', 'qalu']
  );

  // G. SahabaClusterWordsAnalysis custom search
  const alImranCorpus = [alImran];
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
  const sahabaSecondEnd = searchCustomWordInClusters({
    query: 'الله/قال ',
    clustersAnalysisData: clustersData,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
    effectiveNormLevel: 'L2',
    searchMatchMode: 'contains',
  })!;
  const sahabaFirstEnd = searchCustomWordInClusters({
    query: 'الله /قال',
    clustersAnalysisData: clustersData,
    activeProfile: BASELINE_STANDARD_PROFILE,
    effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
    effectiveNormLevel: 'L2',
    searchMatchMode: 'contains',
  })!;
  const hasVariant = (res: typeof sahabaSecondEnd, needle: string) =>
    res.perCluster.some(c =>
      c.clickableWordObj.mergedVariants?.some(v => stripMarksAndWasl(v.variant).includes(needle))
    );
  assert.equal(hasVariant(sahabaSecondEnd, 'اللهم'), true);
  assert.equal(hasVariant(sahabaSecondEnd, 'قالوا'), false);
  assert.equal(hasVariant(sahabaFirstEnd, 'اللهم'), true);
  assert.equal(hasVariant(sahabaFirstEnd, 'قالوا'), true);
});

test('5. Preservation: whole_word remains independent on multi-term "/" queries and rejects prefixes & suffixes', () => {
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const wholeOpts = createModeOptions(mode, 'whole_word');
    const mPlain = engine.findMatchesInText(CONTROLLED_TEXT, 'الله/قال', wholeOpts);
    const mSpace = engine.findMatchesInText(CONTROLLED_TEXT, 'الله /قال ', wholeOpts);
    assert.deepEqual(
      mPlain.map(m => `${m.termIndex}:${extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd)}`),
      ['0:الله', '1:قال']
    );
    assert.deepEqual(
      mSpace.map(m => `${m.termIndex}:${extractHostWord(CONTROLLED_TEXT, m.rawStart, m.rawEnd)}`),
      ['0:الله', '1:قال']
    );

    for (const reading of ['hafs', 'warsh'] as const) {
      const corpusWholePlain = engine.search('الله/قال', { ...wholeOpts, reading });
      const corpusWholeSecond = engine.search('الله/قال ', { ...wholeOpts, reading });
      const corpusWholeFirst = engine.search('الله /قال', { ...wholeOpts, reading });
      const corpusWholeSpaced = engine.search('الله /قال ', { ...wholeOpts, reading });
      assert.equal(corpusWholeSecond.totalMatches, corpusWholePlain.totalMatches);
      assert.equal(corpusWholeFirst.totalMatches, corpusWholePlain.totalMatches);
      assert.equal(corpusWholeSpaced.totalMatches, corpusWholePlain.totalMatches);
      assert.equal(corpusWholeSpaced.uniqueAyahsCount, corpusWholePlain.uniqueAyahsCount);
      assert.ok(corpusWholePlain.matches.every(m => {
        const rawHost = extractHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd);
        const w =
          mode === 'orthographic'
            ? normalizeOrthographicText(rawHost, wholeOpts.orthographicRules).text
            : normalizeForModeCheck(rawHost, wholeOpts);
        return w === 'الله' || w === 'قال';
      }));
    }
  }
});

test('6. Exact slash-spacing parity matrix (محمد/عيسى variants, multi-part trailing space, and non-slash queries) in BOTH modes & readings', () => {
  const serializeMatches = (res: ReturnType<typeof engine.search>) =>
    res.matches.map(m => ({
      s: m.surahNumber,
      a: m.ayahNumber,
      start: m.rawMatchStart,
      end: m.rawMatchEnd,
      slice: m.matchedSlice,
      term: m.query,
      termIndex: m.termIndex,
    }));

  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    // 1. Parser contract for all requested queries
    for (const q of ['محمد/عيسى', 'محمد / عيسى', 'محمد  /  عيسى']) {
      const p = parseSearchQuery(q, { mode });
      assert.equal(p.kind, 'multi_word');
      assert.deepEqual(p.terms, ['محمد', 'عيسى']);
      assert.deepEqual(p.termBoundaryModes, ['none', 'none']);
      assert.equal(p.isTrailingSpaceTerminated, false);
      assert.equal(p.boundaryMode, 'none');
      assert.equal(normalizeQueryWhitespacePreservingBoundaries(q), 'محمد/عيسى');
    }

    const pTrail = parseSearchQuery('محمد / عيسى ', { mode });
    assert.equal(pTrail.kind, 'multi_word');
    assert.deepEqual(pTrail.terms, ['محمد', 'عيسى']);
    assert.deepEqual(pTrail.termBoundaryModes, ['none', 'ends_at_word_boundary']);
    assert.equal(pTrail.isTrailingSpaceTerminated, false);
    assert.equal(pTrail.boundaryMode, 'none');
    assert.equal(normalizeQueryWhitespacePreservingBoundaries('محمد / عيسى '), 'محمد/عيسى ');

    const pThreeTrail = parseSearchQuery('محمد / عيسى / موسى ', { mode });
    assert.deepEqual(pThreeTrail.terms, ['محمد', 'عيسى', 'موسى']);
    assert.deepEqual(pThreeTrail.termBoundaryModes, ['none', 'none', 'ends_at_word_boundary']);
    assert.equal(normalizeQueryWhitespacePreservingBoundaries('محمد / عيسى / موسى '), 'محمد/عيسى/موسى ');

    // Non-slash queries remain completely unchanged
    const pSingle = parseSearchQuery('محمد', { mode });
    assert.equal(pSingle.isTrailingSpaceTerminated, false);
    assert.equal(pSingle.boundaryMode, 'none');
    assert.deepEqual(pSingle.termBoundaryModes, ['none']);

    const pSingleTrail = parseSearchQuery('محمد ', { mode });
    assert.equal(pSingleTrail.isTrailingSpaceTerminated, true);
    assert.equal(pSingleTrail.boundaryMode, 'ends_at_word_boundary');
    assert.deepEqual(pSingleTrail.termBoundaryModes, ['ends_at_word_boundary']);

    const pPhrase = parseSearchQuery('بسم الله', { mode });
    assert.equal(pPhrase.kind, 'phrase');
    assert.equal(pPhrase.isTrailingSpaceTerminated, false);
    assert.equal(pPhrase.boundaryMode, 'none');

    const pPhraseTrail = parseSearchQuery('بسم الله ', { mode });
    assert.equal(pPhraseTrail.kind, 'phrase');
    assert.equal(pPhraseTrail.isTrailingSpaceTerminated, true);
    assert.equal(pPhraseTrail.boundaryMode, 'ends_at_word_boundary');

    // 2. Corpus search, term order, offsets, and highlight parity across Hafs & Warsh
    const optsBase = createModeOptions(mode, 'partial');
    for (const reading of ['hafs', 'warsh'] as const) {
      const opts = { ...optsBase, reading };
      const rTight = engine.search('محمد/عيسى', opts);
      const rSpaced = engine.search('محمد / عيسى', opts);
      const rMultiSpaced = engine.search('محمد  /  عيسى', opts);
      const rSpacedEnd = engine.search('محمد / عيسى ', opts);
      const rTightEnd = engine.search('محمد/عيسى ', opts);

      assert.deepEqual(serializeMatches(rSpaced), serializeMatches(rTight));
      assert.deepEqual(serializeMatches(rMultiSpaced), serializeMatches(rTight));
      assert.deepEqual(
        rSpaced.termResults.map(t => [t.term, t.termIndex, t.boundaryMode, t.totalMatches]),
        rTight.termResults.map(t => [t.term, t.termIndex, t.boundaryMode, t.totalMatches])
      );
      assert.deepEqual(
        rMultiSpaced.termResults.map(t => [t.term, t.termIndex, t.boundaryMode, t.totalMatches]),
        rTight.termResults.map(t => [t.term, t.termIndex, t.boundaryMode, t.totalMatches])
      );
      assert.deepEqual(serializeMatches(rSpacedEnd), serializeMatches(rTightEnd));
      assert.deepEqual(
        rSpacedEnd.termResults.map(t => t.boundaryMode),
        ['none', 'ends_at_word_boundary']
      );

      // Highlight span parity on a verse containing both/either name
      const sampleAyah = (reading === 'hafs' ? hafsCorpus : warshCorpus)
        .flatMap(s => s.ayahs)
        .find(a => a.textUthmani.includes('مُحَمَّد'))!.textUthmani;
      assert.deepEqual(
        buildLayeredHighlightSpans(sampleAyah, engine.findMatchesInText(sampleAyah, 'محمد / عيسى', opts)),
        buildLayeredHighlightSpans(sampleAyah, engine.findMatchesInText(sampleAyah, 'محمد/عيسى', opts))
      );
      assert.deepEqual(
        buildLayeredHighlightSpans(sampleAyah, engine.findMatchesInText(sampleAyah, 'محمد  /  عيسى', opts)),
        buildLayeredHighlightSpans(sampleAyah, engine.findMatchesInText(sampleAyah, 'محمد/عيسى', opts))
      );
    }
  }
});
