import test from 'node:test';
import assert from 'node:assert/strict';

import hafsCorpusRaw from '../src/data/quranCorpus.json';
import {
  computeUnifiedWordComparison,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  parseSearchQuery,
  type SearchMode,
} from '../src/search';
import {
  executeComprehensiveQuranSearch,
  executeGroupedComprehensiveSearch,
  getSharedGraphicRepository,
} from '../src/labs/wordFrequencies';
import {
  buildBreakdownGroupId,
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';
import { filterPrimeDetailForms, type GroupedSurahLexicalForm } from '../src/components/primePositions/PrimeWordsSection';
import {
  buildLexicalSurahHighlightSpans,
  filterLexicalSurahModalAyahs,
} from '../src/components/LexicalSurahSimulator';
import {
  computeRhymeModalInternalSpans,
  filterRhymeModalAyahs,
} from '../src/components/RhymeVersesModal';
import { filterGlobalDiffItems } from '../src/components/MushafGlobalDiffModal';
import { filterMuqattaatVerseList } from '../src/components/MuqattaatVerseHeatmap';
import { buildPositionExplorerFilterVerseSpans } from '../src/components/QuranicPositionExplorer';
import type { QuranSurahCorpus } from '../src/types';

const engine = getSharedSearchEngine();
const hafsCorpus = hafsCorpusRaw as QuranSurahCorpus[];
const hafsRepo = getSharedGraphicRepository('hafs');

function stripDiacriticsSimple(s: string): string {
  return s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/ٱ/g, 'ا');
}

test('1. Mandatory reproduction sequence: محمد -> محم -> محم  -> محم updates parser & search engine immediately across modes', () => {
  const modes: SearchMode[] = ['orthographic', 'mushaf_rasm'];

  for (const mode of modes) {
    const opts = {
      mode,
      reading: 'hafs' as const,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
    };

    // Step 1: محمد
    const p1 = parseSearchQuery('محمد', { mode });
    assert.equal(p1.boundaryMode, 'none');
    const r1 = engine.search('محمد', opts);
    assert.equal(r1.totalMatches, 4, `${mode}: محمد expected 4 matches`);

    // Step 2: محم (delete د)
    const p2 = parseSearchQuery('محم', { mode });
    assert.equal(p2.boundaryMode, 'none');
    const r2 = engine.search('محم', opts);
    assert.equal(r2.totalMatches, 5, `${mode}: محم partial expected 5 matches (4 محمد + 1 محمودا)`);

    // Step 3: محم  (append single trailing space -> ends_at_word_boundary)
    const p3 = parseSearchQuery('محم ', { mode });
    assert.equal(p3.isTrailingSpaceTerminated, true);
    assert.equal(p3.boundaryMode, 'ends_at_word_boundary');
    const r3 = engine.search('محم ', opts);
    assert.equal(r3.totalMatches, 0, `${mode}: محم  must exclude محمد & محمودا`);

    // Step 4: محم (remove trailing space -> restore partial)
    const p4 = parseSearchQuery('محم', { mode });
    assert.equal(p4.boundaryMode, 'none');
    const r4 = engine.search('محم', opts);
    assert.equal(r4.totalMatches, r2.totalMatches, `${mode}: removing trailing space must restore محم matches`);
  }
});

test('2. Prefix + suffix-exclusion sequential oracle (حمد -> حمد  -> حمد) stays distinct from whole_word', () => {
  const orthoPartial = {
    mode: 'orthographic' as const,
    reading: 'hafs' as const,
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
  };
  const orthoWhole = {
    mode: 'orthographic' as const,
    reading: 'hafs' as const,
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const },
  };

  // Sequential transition: أحمد/حمدالله/محمد -> حمد -> حمد  -> حمد
  const resHamidFull = engine.search('حمدالله', orthoPartial);
  assert.equal(resHamidFull.totalMatches, 0);

  const resPartial1 = engine.search('حمد', orthoPartial);
  const resTrailing = engine.search('حمد ', orthoPartial);
  const resPartial2 = engine.search('حمد', orthoPartial);
  const resWhole = engine.search('حمد', orthoWhole);

  assert.ok(resPartial1.totalMatches > resTrailing.totalMatches);
  assert.ok(resTrailing.totalMatches > resWhole.totalMatches);
  assert.equal(resPartial2.totalMatches, resPartial1.totalMatches);

  // Prefix allowed (الحمد / بحمد / وللحمد), suffix excluded (حميد / يحمدون / محمد)
  assert.ok(resTrailing.matches.some(m => stripDiacriticsSimple(m.matchedSlice).includes('الحمد') || /الحمد|بحمد/.test(stripDiacriticsSimple(m.rawAyahText.slice(Math.max(0, m.rawMatchStart - 4), m.rawMatchEnd)))));
  assert.equal(
    resTrailing.matches.some(m => {
      const tail = m.rawAyahText.slice(m.rawMatchEnd).replace(/^[\u064B-\u065F\u0670\u06D6-\u06ED]+/, '');
      return tail.length > 0 && !/^\s/.test(tail);
    }),
    false
  );
  // Ensure whole_word still excludes prefixed forms like الحمد while trailing-space includes them
  assert.ok(resWhole.matches.every(m => !/ال/.test(stripDiacriticsSimple(m.matchedSlice))));
});

test('3. WordComparatorLab (computeUnifiedWordComparison) distinguishes sequential queries in sessionId, boundaryMode, and slot counts', () => {
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const run = (queries: string[]) =>
      computeUnifiedWordComparison(
        hafsCorpus,
        queries,
        mode,
        { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
        'hafs',
        'all',
        [],
        [],
        { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' }
      );

    const step1 = run(['محمد']);
    const step2 = run(['محم']);
    const step3 = run(['محم ']);
    const step4 = run(['محم']);

    assert.equal(step1.singleStats[0].totalMatches, 4);
    assert.equal(step2.singleStats[0].totalMatches, 5);
    assert.equal(step3.singleStats[0].totalMatches, 0);
    assert.equal(step4.singleStats[0].totalMatches, 5);

    // Crucial: sessionId and boundaryMode MUST differentiate 'محم' vs 'محم '
    assert.equal(step2.singleStats[0].boundaryMode, 'none');
    assert.equal(step3.singleStats[0].boundaryMode, 'ends_at_word_boundary');
    assert.notEqual(step2.session.sessionId, step3.session.sessionId);
    assert.equal(step4.session.sessionId, step2.session.sessionId);

    // Side-by-side comparison of ['محم', 'محم '] keeps independent slot stats
    const sideBySide = run(['محم', 'محم ']);
    assert.equal(sideBySide.singleStats.length, 2);
    assert.equal(sideBySide.singleStats[0].totalMatches, 5);
    assert.equal(sideBySide.singleStats[0].boundaryMode, 'none');
    assert.equal(sideBySide.singleStats[1].totalMatches, 0);
    assert.equal(sideBySide.singleStats[1].boundaryMode, 'ends_at_word_boundary');
    assert.notEqual(sideBySide.session.sessionId, step2.session.sessionId);
  }
});

test('4. VerseWordBreakdownEngine buildBreakdownGroupId isolates exclusions between plain and trailing-space transitions', () => {
  const g1 = buildBreakdownGroupId('affixes', 'محم', 'orthographic');
  const g2 = buildBreakdownGroupId('affixes', 'محم ', 'orthographic');
  const g3 = buildBreakdownGroupId('affixes', 'محم ', 'mushaf_rasm');
  assert.notEqual(g1, g2);
  assert.notEqual(g2, g3);

  // Prefix/suffix check in Al-Fatihah (1) across sequential edits: حم -> حمد -> حمد  -> حمد
  const fatihah = hafsCorpus[0];
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const idx = indexSurahForWordBreakdown(fatihah.ayahs, {
      searchMode: mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' },
    });

    const gidPlain = buildBreakdownGroupId('partial', 'حمد', mode);
    const gidEnd = buildBreakdownGroupId('partial', 'حمد ', mode);
    assert.notEqual(gidPlain, gidEnd);

    const s1 = evaluateWordBreakdownQuery(idx, 'حمد', 'partial');
    const s2 = evaluateWordBreakdownQuery(idx, 'حمد ', 'partial');
    const s3 = evaluateWordBreakdownQuery(idx, 'حمد', 'partial');
    assert.equal(s1.totalCount, 1); // ٱلْحَمْدُ
    assert.equal(s2.totalCount, 1);
    assert.equal(s3.totalCount, 1);
  }

  // Surah 17 (Al-Isra, contains مَّحْمُودًا) + Surah 47 (Muhammad, contains مُحَمَّدٌ)
  const surah17 = hafsCorpus.find(s => s.number === 17)!;
  const idx17 = indexSurahForWordBreakdown(surah17.ayahs, {
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  assert.equal(evaluateWordBreakdownQuery(idx17, 'محمد', 'partial').totalCount, 0);
  assert.equal(evaluateWordBreakdownQuery(idx17, 'محم', 'partial').totalCount, 1);
  assert.equal(evaluateWordBreakdownQuery(idx17, 'محم ', 'partial').totalCount, 0);
  assert.equal(evaluateWordBreakdownQuery(idx17, 'محم', 'partial').totalCount, 1);
});

test('5. WordFrequenciesLab comprehensive & grouped searches update accurately through محمد -> محم -> محم  -> محم', () => {
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const base = {
      riwayah: 'hafs' as const,
      repository: hafsRepo,
      searchMode: mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
    };

    const s1 = executeComprehensiveQuranSearch({ ...base, query: 'محمد' });
    const s2 = executeComprehensiveQuranSearch({ ...base, query: 'محم' });
    const s3 = executeComprehensiveQuranSearch({ ...base, query: 'محم ' });
    const s4 = executeComprehensiveQuranSearch({ ...base, query: 'محم' });

    assert.equal(s1.totalMatchedOccurrencesCount, 4);
    assert.equal(s2.totalMatchedOccurrencesCount, 5);
    assert.equal(s3.totalMatchedOccurrencesCount, 0);
    assert.equal(s3.parsedQuery.boundaryMode, 'ends_at_word_boundary');
    assert.equal(s4.totalMatchedOccurrencesCount, 5);

    const g1 = executeGroupedComprehensiveSearch({ ...base, query: 'حمد', groupingMode: 'affixes' });
    const g2 = executeGroupedComprehensiveSearch({ ...base, query: 'حمد ', groupingMode: 'affixes' });
    const g3 = executeGroupedComprehensiveSearch({ ...base, query: 'حمد', groupingMode: 'affixes' });
    assert.ok(g1.baseResult.totalMatchedOccurrencesCount > g2.baseResult.totalMatchedOccurrencesCount);
    assert.equal(g3.baseResult.totalMatchedOccurrencesCount, g1.baseResult.totalMatchedOccurrencesCount);
  }
});

test('6. PrimeWordsSection filterPrimeDetailForms honors trailing-space ends_at_word_boundary and sequential edits', () => {
  const forms: GroupedSurahLexicalForm[] = [
    {
      key: 'محمد',
      sampleToken: 'مُحَمَّدٌ',
      surfaceVariants: [{ token: 'مُحَمَّدٌ', count: 1 }],
      count: 1,
      percentageOfSurahPrimes: 10,
      firstLocalPosition: 2,
      items: [],
    },
    {
      key: 'محمود',
      sampleToken: 'مَحْمُودًا',
      surfaceVariants: [{ token: 'مَحْمُودًا', count: 1 }],
      count: 1,
      percentageOfSurahPrimes: 10,
      firstLocalPosition: 4,
      items: [],
    },
    {
      key: 'حمدا',
      sampleToken: 'حَمْدًا',
      surfaceVariants: [{ token: 'حَمْدًا', count: 1 }],
      count: 1,
      percentageOfSurahPrimes: 10,
      firstLocalPosition: 5,
      items: [],
    },
    {
      key: 'الحمد',
      sampleToken: 'ٱلْحَمْدُ',
      surfaceVariants: [{ token: 'ٱلْحَمْدُ', count: 1 }],
      count: 1,
      percentageOfSurahPrimes: 10,
      firstLocalPosition: 7,
      items: [],
    },
  ];

  // Sequence 1: محمد -> محم -> محم  -> محم
  assert.deepEqual(filterPrimeDetailForms(forms, 'محمد').map(f => f.key), ['محمد']);
  assert.deepEqual(filterPrimeDetailForms(forms, 'محم').map(f => f.key), ['محمد', 'محمود']);
  assert.deepEqual(filterPrimeDetailForms(forms, 'محم ').map(f => f.key), []);
  assert.deepEqual(filterPrimeDetailForms(forms, 'محم').map(f => f.key), ['محمد', 'محمود']);

  // Sequence 2: حمد (matches محمد/حمدا/الحمد) -> حمد  (allows prefixes م/ال in محمد/الحمد, excludes suffix ا in حمدا) -> حمد
  assert.deepEqual(filterPrimeDetailForms(forms, 'حمد').map(f => f.key), ['محمد', 'حمدا', 'الحمد']);
  assert.deepEqual(filterPrimeDetailForms(forms, 'حمد ').map(f => f.key), ['محمد', 'الحمد']);
  assert.deepEqual(filterPrimeDetailForms(forms, 'حمد').map(f => f.key), ['محمد', 'حمدا', 'الحمد']);
});

test('7. All active UI modal/sidebar adapters handle sequential محمد -> محم -> محم  -> محم & mixed numeric+text spans', () => {
  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    const opts = {
      mode,
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
    };

    // Sidebar filter (groups by diacriticized surfaceForm: مُحَمَّدٌ/مُحَمَّدٍ/مُحَمَّدًا = 3, + مَّحْمُودًا = 4)
    const matches = engine.search('محم', { ...opts, reading: 'hafs' }).matches;
    assert.equal(groupAndClassifyMatches({ matches, ...opts, filterText: 'محمد' }).forms.length, 3);
    assert.equal(groupAndClassifyMatches({ matches, ...opts, filterText: 'محم' }).forms.length, 4);
    assert.equal(groupAndClassifyMatches({ matches, ...opts, filterText: 'محم ' }).forms.length, 0);
    assert.equal(groupAndClassifyMatches({ matches, ...opts, filterText: 'محم' }).forms.length, 4);
    assert.equal(matchesSurfaceFormFilter('مُحَمَّدٌ', 'محم ', opts), false);
    assert.equal(matchesSurfaceFormFilter('مُحَمَّدٌ', 'محم', opts), true);

    // LexicalSurahSimulator: sequential + mixed numeric/slash/trailing-space highlight
    const simAyahs = [
      { surahNumber: 47, surahName: 'محمد', verseNumber: 2, textUthmani: 'وَمَا نُزِّلَ عَلَىٰ مُحَمَّدٍ', matchedWords: {} },
      { surahNumber: 17, surahName: 'الإسراء', verseNumber: 79, textUthmani: 'مَقَامًا مَّحْمُودًا', matchedWords: {} },
      { surahNumber: 1, surahName: 'الفاتحة', verseNumber: 2, textUthmani: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَالَمِينَ', matchedWords: {} },
    ];
    assert.equal(filterLexicalSurahModalAyahs(simAyahs, 'all', 'محمد', opts).length, 1);
    assert.equal(filterLexicalSurahModalAyahs(simAyahs, 'all', 'محم', opts).length, 2);
    assert.equal(filterLexicalSurahModalAyahs(simAyahs, 'all', 'محم ', opts).length, 0);
    assert.equal(filterLexicalSurahModalAyahs(simAyahs, 'all', 'محم', opts).length, 2);

    // Mixed numeric + '/' + text query highlight in LexicalSurahSimulator
    const mixedSpans = buildLexicalSurahHighlightSpans(simAyahs[2], {}, '2 / الحمد / رب', opts);
    assert.equal(mixedSpans.length, 2);

    // RhymeVersesModal sequential
    const rhymeAyahs = [
      { surahNumber: 47, surahName: 'محمد', ayah: { surahNumber: 47, numberInSurah: 2, textUthmani: 'مُحَمَّدٍ' } as any, lastWord: 'مُحَمَّدٍ', categoryKey: 'د' },
      { surahNumber: 17, surahName: 'الإسراء', ayah: { surahNumber: 17, numberInSurah: 79, textUthmani: 'مَّحْمُودًا' } as any, lastWord: 'مَّحْمُودًا', categoryKey: 'ا' },
    ];
    assert.equal(filterRhymeModalAyahs(rhymeAyahs, { effectiveScope: 'corpus', selectedSurahFilter: 'all', searchQuery: 'محمد', searchOptions: opts }).length, 1);
    assert.equal(filterRhymeModalAyahs(rhymeAyahs, { effectiveScope: 'corpus', selectedSurahFilter: 'all', searchQuery: 'محم', searchOptions: opts }).length, 2);
    assert.equal(filterRhymeModalAyahs(rhymeAyahs, { effectiveScope: 'corpus', selectedSurahFilter: 'all', searchQuery: 'محم ', searchOptions: opts }).length, 0);
    assert.equal(filterRhymeModalAyahs(rhymeAyahs, { effectiveScope: 'corpus', selectedSurahFilter: 'all', searchQuery: 'محم', searchOptions: opts }).length, 2);
    assert.equal(computeRhymeModalInternalSpans('مُحَمَّدٍ', 'محم ', opts).length, 0);
    assert.equal(computeRhymeModalInternalSpans('مُحَمَّدٍ', 'محم', opts).length, 1);

    // MuqattaatVerseHeatmap + PositionExplorer + GlobalDiffModal
    const muq = [
      { ayahNumber: 2, textUthmani: 'مُحَمَّدٌ', textSimple: 'محمد', totalLetters: 4, openingLetterCounts: {}, totalOpeningCount: 0, densityPct: 0, hasAllLetters: false },
      { ayahNumber: 79, textUthmani: 'مَّحْمُودًا', textSimple: 'محمودا', totalLetters: 6, openingLetterCounts: {}, totalOpeningCount: 0, densityPct: 0, hasAllLetters: false },
    ];
    assert.equal(filterMuqattaatVerseList(muq, 'محمد', opts).length, 1);
    assert.equal(filterMuqattaatVerseList(muq, 'محم', opts).length, 2);
    assert.equal(filterMuqattaatVerseList(muq, 'محم ', opts).length, 0);
    assert.equal(filterMuqattaatVerseList(muq, 'محم', opts).length, 2);

    assert.equal(buildPositionExplorerFilterVerseSpans('مُحَمَّدٌ', 'محم', opts).length, 1);
    assert.equal(buildPositionExplorerFilterVerseSpans('مُحَمَّدٌ', 'محم ', opts).length, 0);
    assert.equal(buildPositionExplorerFilterVerseSpans('مُحَمَّدٌ', 'محم', opts).length, 1);

    const diffs = [
      { id: '1', surahNumber: 47, surahName: 'محمد', kufiAyahNumber: 2, madaniAyahNumbers: [2], type: 'lexical' as const, typeLabel: 'لفظي', kufiSnippet: 'محمد', madaniSnippet: 'محمد', kufiFullText: 'مُحَمَّدٌ', madaniFullText: 'مُحَمَّدٌ', explanation: '' },
    ];
    assert.equal(filterGlobalDiffItems(diffs, { selectedType: 'all', selectedVerificationFilter: 'all', selectedSurahFilter: 'all', searchQuery: 'محم', searchOptions: opts }).length, 1);
    assert.equal(filterGlobalDiffItems(diffs, { selectedType: 'all', selectedVerificationFilter: 'all', selectedSurahFilter: 'all', searchQuery: 'محم ', searchOptions: opts }).length, 0);
    assert.equal(filterGlobalDiffItems(diffs, { selectedType: 'all', selectedVerificationFilter: 'all', selectedSurahFilter: 'all', searchQuery: 'محم', searchOptions: opts }).length, 1);
  }
});
