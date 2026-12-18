import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyMatchWithEngine,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  extractLexicalSurfaceSpan,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  stripWaqfAndControlMarks,
} from '../src/search';

const engine = getSharedSearchEngine();

test('1. ignoreDiacriticsAndMarks enabled + vocalized query with differing target diacritics emits ignore_diacritics_and_marks', () => {
  const rules = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ignoreDiacriticsAndMarks: true,
  };
  const query = 'عَلِمَ';
  const res = engine.search(query, {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: rules,
  });
  assert.ok(res.matches.length > 0);

  const differingMatch = res.matches.find(
    m => stripWaqfAndControlMarks(m.matchedSlice) !== query
  );
  assert.ok(differingMatch, 'Expected match whose diacritics differ from عَلِمَ');

  const span = extractLexicalSurfaceSpan(
    differingMatch.rawAyahText,
    differingMatch.rawMatchStart,
    differingMatch.rawMatchEnd
  );
  const classified = classifyMatchWithEngine(
    differingMatch,
    span,
    'orthographic',
    rules
  );
  assert.ok(classified.reasonIds.includes('ignore_diacritics_and_marks'));
});

test('2. ignoreDiacriticsAndMarks enabled when match does NOT need it omits ignore_diacritics_and_marks', () => {
  const rules = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyAlef: true,
    ignoreDiacriticsAndMarks: true,
  };

  // Query 'الرحمن' (no diacritics) matching 'ٱلرَّحْمَـٰنِ' needs unify_alef (ٱ -> ا), NOT ignoreDiacriticsAndMarks ablation
  const res = engine.search('الرحمن', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: rules,
  });
  assert.ok(res.matches.length > 0);

  const match = res.matches[0];
  const span = extractLexicalSurfaceSpan(
    match.rawAyahText,
    match.rawMatchStart,
    match.rawMatchEnd
  );
  const classified = classifyMatchWithEngine(
    match,
    span,
    'orthographic',
    rules
  );
  assert.ok(classified.reasonIds.includes('unify_alef'));
  assert.equal(
    classified.reasonIds.includes('ignore_diacritics_and_marks'),
    false,
    'Must not emit ignore_diacritics_and_marks merely because the toggle is enabled'
  );
});

test('3. Literal exact match with ignoreDiacriticsAndMarks enabled returns only literal_exact', () => {
  const rules = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ignoreDiacriticsAndMarks: true,
  };
  const exactQuery = 'بِسْمِ';
  const res = engine.search(exactQuery, {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: rules,
  });
  const exactMatch = res.matches.find(
    m => stripWaqfAndControlMarks(m.matchedSlice) === exactQuery
  );
  assert.ok(exactMatch, 'Expected exact match for بِسْمِ in Surah 1');

  const span = extractLexicalSurfaceSpan(
    exactMatch.rawAyahText,
    exactMatch.rawMatchStart,
    exactMatch.rawMatchEnd
  );
  const classified = classifyMatchWithEngine(
    exactMatch,
    span,
    'orthographic',
    rules
  );
  assert.deepEqual(classified.reasonIds, ['literal_exact']);
  assert.equal(classified.reasonIds.includes('ignore_diacritics_and_marks'), false);
});

test('4. ignoreDiacriticsAndMarks disabled + unvocalized query vs vocalized target falls back to ignore_diacritics_and_marks (not literal_exact)', () => {
  const rules = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ignoreDiacriticsAndMarks: false,
  };
  const res = engine.search('محمد', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [47],
    orthographicRules: rules,
  });
  assert.ok(res.matches.length > 0);

  const match = res.matches[0];
  assert.notEqual(stripWaqfAndControlMarks(match.matchedSlice), 'محمد');
  const span = extractLexicalSurfaceSpan(
    match.rawAyahText,
    match.rawMatchStart,
    match.rawMatchEnd
  );
  const classified = classifyMatchWithEngine(
    match,
    span,
    'orthographic',
    rules
  );
  assert.ok(classified.reasonIds.includes('ignore_diacritics_and_marks'));
  assert.equal(classified.reasonIds.includes('literal_exact'), false);
});

test('5. mushaf_rasm accepts boundaryMode="ends_at_word_boundary" and remains backward-compatible when omitted (defaults to "none")', () => {
  const rasmRules = {
    ...DEFAULT_MUSHAF_RASM_RULES,
    unifyAlef: true,
    matchScope: 'partial' as const,
  };
  const res = engine.search('حمد ', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [1],
    mushafRasmRules: rasmRules,
  });
  assert.ok(res.matches.length > 0);

  const match = res.matches[0];
  const span = extractLexicalSurfaceSpan(
    match.rawAyahText,
    match.rawMatchStart,
    match.rawMatchEnd
  );

  const classifiedDefault = classifyMatchWithEngine(
    match,
    span,
    'mushaf_rasm',
    undefined,
    rasmRules
  );
  const classifiedBoundary = classifyMatchWithEngine(
    match,
    span,
    'mushaf_rasm',
    undefined,
    rasmRules,
    'ends_at_word_boundary'
  );
  assert.deepEqual(classifiedDefault.reasonIds, ['rasm_harakat_ignored']);
  assert.deepEqual(classifiedBoundary.reasonIds, ['rasm_harakat_ignored']);

  const groupedDefault = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'mushaf_rasm',
    mushafRasmRules: rasmRules,
  });
  const groupedBoundary = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'mushaf_rasm',
    mushafRasmRules: rasmRules,
    boundaryMode: 'ends_at_word_boundary',
  });
  assert.equal(groupedDefault.stats.totalMatchesBefore, res.matches.length);
  assert.equal(groupedBoundary.stats.totalMatchesBefore, res.matches.length);
  assert.deepEqual(groupedBoundary.forms[0].occurrences[0].classification.reasonIds, [
    'rasm_harakat_ignored',
  ]);
});

test('6. Simplified rasm_harakat_ignored fallback condition emits rasm_harakat_ignored without rasm_dagger_alif on harakat-only diff', () => {
  const rasmRules = { ...DEFAULT_MUSHAF_RASM_RULES };
  const res = engine.search('محمد', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [47],
    mushafRasmRules: rasmRules,
  });
  assert.ok(res.matches.length > 0);

  const match = res.matches[0];
  const span = extractLexicalSurfaceSpan(
    match.rawAyahText,
    match.rawMatchStart,
    match.rawMatchEnd
  );
  const classified = classifyMatchWithEngine(
    match,
    span,
    'mushaf_rasm',
    undefined,
    rasmRules,
    'none'
  );
  assert.deepEqual(classified.reasonIds, ['rasm_harakat_ignored']);
  assert.equal(classified.reasonIds.includes('rasm_dagger_alif'), false);
});

test('7. groupAndClassifyMatches supports per-term termBoundaryModes for multi-term "/" queries with exact reasonIds', () => {
  const rasmRules = {
    ...DEFAULT_MUSHAF_RASM_RULES,
    unifyAlef: true,
    matchScope: 'partial' as const,
  };
  const multiRes = engine.search('الرحمن / حمد', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [1],
    mushafRasmRules: rasmRules,
  });
  assert.ok(multiRes.matches.length >= 2);

  const grouped = groupAndClassifyMatches({
    matches: multiRes.matches,
    mode: 'mushaf_rasm',
    mushafRasmRules: rasmRules,
    boundaryMode: 'none',
    termBoundaryModes: multiRes.parsedQuery.termBoundaryModes,
  });

  const allOccs = grouped.forms.flatMap(f => f.occurrences);
  const rahmanOcc = allOccs.find(o => o.termIndex === 0);
  const hamdOcc = allOccs.find(o => o.termIndex === 1);
  assert.ok(rahmanOcc, 'Expected termIndex 0 occurrence (الرحمن)');
  assert.ok(hamdOcc, 'Expected termIndex 1 occurrence (حمد)');
  assert.deepEqual(rahmanOcc.classification.reasonIds, ['rasm_dagger_alif', 'rasm_unify_alef']);
  assert.deepEqual(hamdOcc.classification.reasonIds, ['rasm_harakat_ignored']);
});
