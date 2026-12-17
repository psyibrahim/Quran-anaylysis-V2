import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import fs from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  classifyMatchWithEngine,
  computeUnifiedWordComparison,
  decomposeRasmClusters,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  loadActiveMushafRasmRules,
  matchesSurfaceFormFilter,
  matchRasmClusters,
  parseSearchQuery,
  resolveMushafRasmRules,
  saveActiveMushafRasmRules,
  serializeMushafRasmRulesSignature,
} from '../src/search';
import { MushafRasmSettingsPanel } from '../src/components/search/MushafRasmSettingsPanel';
import { OrthographicSettingsPanel } from '../src/components/search/OrthographicSettingsPanel';
import { SearchModeControl } from '../src/components/search/SearchModeControl';
import {
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';
import {
  executeComprehensiveQuranSearch,
  executeGroupedComprehensiveSearch,
  getSharedGraphicRepository,
} from '../src/labs/wordFrequencies';
import {
  buildLexicalSurahHighlightSpans,
  filterLexicalSurahModalAyahs,
} from '../src/components/LexicalSurahSimulator';
import { filterMuqattaatVerseList } from '../src/components/MuqattaatVerseHeatmap';
import { filterGlobalDiffItems } from '../src/components/MushafGlobalDiffModal';
import { filterTajweedEvents } from '../src/components/PhoneticRadarAnalysis';
import { buildPositionExplorerFilterVerseSpans } from '../src/components/QuranicPositionExplorer';
import {
  DEFAULT_PHONETIC_UNITS_FILTER_STATE,
  filterPhoneticUnitRecords,
  type PhoneticUnitExplorerRecord,
} from '../src/utils/phoneticUnitsAdapter';
import {
  matchesRibbonVerseItem,
  matchesVerseEndingText,
} from '../src/utils/verseEndingsLevel1Engine';

const engine = getSharedSearchEngine();

test('1 & 2 & 3. Mushaf Rasm matchScope: single word partial vs whole_word (clear distinction on substrings inside longer words)', () => {
  // Single word in partial mode: "حمد" matches substring inside "ٱلْحَمْدُ", "مُّحَمَّدٌ", etc.
  const partialRes = engine.search('حمد', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  assert.ok(partialRes.totalMatches > 10, 'partial should match حمد inside longer words');
  assert.ok(
    partialRes.matches.some(m => m.surahNumber === 1 && m.ayahNumber === 2),
    'partial should match ٱلْحَمْدُ in 1:2'
  );

  // Single word in whole_word mode: "حمد" must NOT match "ٱلْحَمْدُ" or "مُّحَمَّدٌ"
  const wholeRes = engine.search('حمد', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
  });
  assert.equal(wholeRes.totalMatches, 0, 'standalone "حمد" without prefixes/suffixes has 0 exact tokens');

  // Verify standalone token match vs prefixed/suffixed tokens for "علم" in Hafs
  const ilmPartial = engine.search('علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const ilmWhole = engine.search('علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
  });
  assert.ok(ilmPartial.totalMatches > ilmWhole.totalMatches);
  assert.ok(ilmWhole.totalMatches > 0);
  // Every whole_word match must have surface clusters equal to "علم" (3 clusters, no prefix/suffix)
  for (const m of ilmWhole.matches) {
    assert.ok(
      !m.matchedSlice.includes('و') && !m.matchedSlice.includes('ي'),
      `whole_word match "${m.matchedSlice}" must not include prefixes/suffixes`
    );
  }
  assert.ok(
    ilmPartial.matches.some(m => m.rawAyahText.slice(Math.max(0, m.rawMatchStart - 2), m.rawMatchEnd + 2).includes('عَلِمُوا')),
    'partial should include علموا'
  );
  assert.equal(
    ilmWhole.matches.some(m => m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd + 2).includes('مُوا')),
    false,
    'whole_word must NOT match inside علموا'
  );

  // Verify classification scopeLabel reflects whole_word cleanly
  const sampleWhole = ilmWhole.matches[0];
  const classifiedWhole = classifyMatchWithEngine(
    sampleWhole,
    {
      surfaceForm: sampleWhole.matchedSlice,
      tokenStart: sampleWhole.rawMatchStart,
      tokenEnd: sampleWhole.rawMatchEnd,
    },
    'mushaf_rasm',
    undefined,
    { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' }
  );
  assert.equal(classifiedWhole.scope, 'whole_word');
});

test('4, 5, 6, 7, 8, 9. Mushaf Rasm slash (/) multi-term parsing: spacing, repeated slashes, leading/trailing slashes, and strict order preservation', () => {
  // 4. Two words without spaces: محمد/عيسى
  const pNoSpace = parseSearchQuery('محمد/عيسى', { mode: 'mushaf_rasm' });
  assert.equal(pNoSpace.kind, 'multi_word');
  assert.deepEqual(pNoSpace.terms, ['محمد', 'عيسى']);

  // 5. Multiple words with varied spaces
  const pSpaced1 = parseSearchQuery('محمد / عيسى / الله', { mode: 'mushaf_rasm' });
  const pSpaced2 = parseSearchQuery('محمد/ عيسى /الله', { mode: 'mushaf_rasm' });
  assert.deepEqual(pSpaced1.terms, ['محمد', 'عيسى', 'الله']);
  assert.deepEqual(pSpaced2.terms, ['محمد', 'عيسى', 'الله']);

  // 6. Exact target case: محمد/عيسى/الله /قال -> 4 independent queries in exact order
  const pFour = parseSearchQuery('محمد/عيسى/الله /قال', { mode: 'mushaf_rasm' });
  assert.equal(pFour.kind, 'multi_word');
  assert.deepEqual(pFour.terms, ['محمد', 'عيسى', 'الله', 'قال']);

  const resFour = engine.search('محمد/عيسى/الله /قال', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [3, 47],
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'whole_word' },
  });
  assert.equal(resFour.termResults.length, 4);
  assert.deepEqual(
    resFour.termResults.map(t => t.term),
    ['محمد', 'عيسى', 'الله', 'قال']
  );

  // 7 & 8. Leading, trailing, or repeated slashes with empty segments are strictly rejected identically to orthographic mode
  for (const invalidSlash of ['/ محمد / عيسى /', 'محمد//عيسى', 'محمد / / عيسى', '///', ' / / ']) {
    const parsedInvalid = parseSearchQuery(invalidSlash, { mode: 'mushaf_rasm' });
    assert.equal(parsedInvalid.kind, 'invalid', `${invalidSlash} must be invalid in mushaf_rasm`);
    assert.equal(parsedInvalid.hasEmptySegments, true);
    assert.equal(parsedInvalid.isTrailingSpaceTerminated, false);
    assert.equal(parsedInvalid.boundaryMode, 'none');
    assert.equal(parsedInvalid.terms.length, 0);
    assert.ok(parsedInvalid.error && parsedInvalid.error.length > 0);
    const resInvalid = engine.search(invalidSlash, { mode: 'mushaf_rasm', reading: 'hafs' });
    assert.equal(resInvalid.parsedQuery.kind, 'invalid');
    assert.equal(resInvalid.totalMatches, 0);
  }

  // 9. Exact term order preservation: قال / محمد vs محمد / قال
  const resOrderA = engine.search('قال / محمد', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [3],
  });
  const resOrderB = engine.search('محمد / قال', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [3],
  });
  assert.deepEqual(
    resOrderA.termResults.map(t => [t.term, t.termIndex]),
    [['قال', 0], ['محمد', 1]]
  );
  assert.deepEqual(
    resOrderB.termResults.map(t => [t.term, t.termIndex]),
    [['محمد', 0], ['قال', 1]]
  );
});

test('10. Both partial and whole_word scopes work across multi-term (/) Rasm queries', () => {
  const multiPartial = engine.search('حمد / علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const multiWhole = engine.search('حمد / علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
  });

  assert.equal(multiPartial.termResults.length, 2);
  assert.equal(multiWhole.termResults.length, 2);
  assert.ok(multiPartial.termResults[0].totalMatches > 0);
  assert.equal(multiWhole.termResults[0].totalMatches, 0);
  assert.ok(multiPartial.termResults[1].totalMatches > multiWhole.termResults[1].totalMatches);
  assert.ok(multiWhole.termResults[1].totalMatches > 0);
});

test('11. Three distinct Mushaf Rasm boundary modes: partial vs ends_at_word_boundary (trailing space) vs whole_word', () => {
  // Space between two words without '/' stays a single consecutive phrase
  const phraseParsed = parseSearchQuery('رحمة الله', { mode: 'mushaf_rasm' });
  assert.equal(phraseParsed.kind, 'phrase');
  assert.deepEqual(phraseParsed.terms, ['رحمة الله']);
  assert.equal(phraseParsed.isTrailingSpaceTerminated, false);
  assert.equal(phraseParsed.boundaryMode, 'none');

  // Trailing space emits independent ends_at_word_boundary semantic (NOT whole_word)
  const spaceParsed = parseSearchQuery('علم ', { mode: 'mushaf_rasm' });
  assert.equal(spaceParsed.kind, 'single_word');
  assert.deepEqual(spaceParsed.terms, ['علم']);
  assert.equal(spaceParsed.isTrailingSpaceTerminated, true);
  assert.equal(spaceParsed.boundaryMode, 'ends_at_word_boundary');

  // Direct cluster-matcher verification for all 3 modes on علم / والعلم / علموا / يعلمون / يعلم
  const qClusters = decomposeRasmClusters('علم');
  const testWords = [
    { word: 'علم', partial: true, endOnly: true, whole: true },
    { word: 'والعلم', partial: true, endOnly: true, whole: false },
    { word: 'علموا', partial: true, endOnly: false, whole: false },
    { word: 'يعلمون', partial: true, endOnly: false, whole: false },
    // Structurally "يعلم" has prefix ي + ends in علم (no suffix), so endOnly matches while whole_word rejects
    { word: 'يعلم', partial: true, endOnly: true, whole: false },
  ];

  for (const row of testWords) {
    const tClusters = decomposeRasmClusters(row.word);
    assert.equal(
      matchRasmClusters(tClusters, qClusters, { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' }, { boundaryMode: 'none' }).length > 0,
      row.partial,
      `partial failed on ${row.word}`
    );
    assert.equal(
      matchRasmClusters(tClusters, qClusters, { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' }, { boundaryMode: 'ends_at_word_boundary' }).length > 0,
      row.endOnly,
      `ends_at_word_boundary failed on ${row.word}`
    );
    assert.equal(
      matchRasmClusters(tClusters, qClusters, { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' }).length > 0,
      row.whole,
      `whole_word failed on ${row.word}`
    );

    // Same contract through engine.isTextMatch
    assert.equal(
      engine.isTextMatch(row.word, 'علم', {
        mode: 'mushaf_rasm',
        mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
      }),
      row.partial
    );
    assert.equal(
      engine.isTextMatch(row.word, 'علم ', {
        mode: 'mushaf_rasm',
        mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
      }),
      row.endOnly
    );
    assert.equal(
      engine.isTextMatch(row.word, 'علم', {
        mode: 'mushaf_rasm',
        mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
      }),
      row.whole
    );
  }

  // Real corpus search (Hafs): partial > ends_at_word_boundary ("علم ") > whole_word
  const noSpacePartial = engine.search('علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const trailingSpaceEnd = engine.search('علم ', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const explicitWhole = engine.search('علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
  });

  assert.ok(noSpacePartial.totalMatches > trailingSpaceEnd.totalMatches);
  assert.ok(trailingSpaceEnd.totalMatches > explicitWhole.totalMatches);

  // Confirm "علم " allows prefix tokens (e.g., وَٱلْعِلْمِ / بِعِلْمٍ) and excludes suffix tokens (عَلِمُوا۟ / يَعْلَمُونَ)
  assert.ok(
    trailingSpaceEnd.matches.some(m => {
      const sp = m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd);
      return sp.length > 0 && /ٱلْعِلْمِ|بِعِلْمٍ/.test(m.rawAyahText);
    })
  );
  assert.equal(
    trailingSpaceEnd.matches.some(m => /عَلِمُوا/.test(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd + 6))),
    false,
    'ends_at_word_boundary must exclude words with suffixes after علم'
  );

  // Surface-form filter checks
  assert.equal(
    matchesSurfaceFormFilter('وَٱلْعِلْمِ', 'علم ', {
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
    }),
    true
  );
  assert.equal(
    matchesSurfaceFormFilter('وَٱلْعِلْمِ', 'علم', {
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
    }),
    false
  );
  assert.equal(
    matchesSurfaceFormFilter('عَلِمُوا', 'علم ', {
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
    }),
    false
  );
  assert.equal(
    matchesSurfaceFormFilter('عِلْمٌ', 'علم ', {
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
    }),
    true
  );

  // WordComparatorLab unified comparison engine: "علم" (partial) > "علم " (ends_at_word_boundary) > explicit whole_word
  const corpus = engine.getCorpus('hafs').map(s => ({
    number: s.number,
    name: s.name,
    isMeccan: s.number >= 80,
    ayahs: s.ayahs.map(a => ({
      numberInSurah: a.numberInSurah,
      numberInQuran: a.numberInQuran ?? a.numberInSurah,
      textUthmani: a.textUthmani,
      textSimple: a.textSimple || a.textUthmani,
    })),
  }));
  const cmp = computeUnifiedWordComparison(
    corpus,
    ['علم', 'علم '],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [],
    { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' }
  );
  assert.equal(cmp.singleStats.length, 2);
  assert.ok(cmp.singleStats[0].totalMatches > cmp.singleStats[1].totalMatches);
  assert.equal(cmp.singleStats[1].totalMatches, trailingSpaceEnd.totalMatches);
  assert.ok(cmp.singleStats[1].totalMatches > explicitWhole.totalMatches);

  // Comprehensive search & grouped comprehensive search respect all 3 modes & reject empty '/' segments
  const repo = getSharedGraphicRepository('hafs');
  const compInvalidSlash = executeComprehensiveQuranSearch({
    query: 'محمد//عيسى',
    riwayah: 'hafs',
    repository: repo,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'whole_word' },
  });
  assert.equal(compInvalidSlash.parsedQuery.kind, 'invalid');
  assert.equal(compInvalidSlash.parsedQuery.hasEmptySegments, true);
  assert.equal(compInvalidSlash.queryItems.length, 0);

  const compSlash = executeComprehensiveQuranSearch({
    query: 'محمد / عيسى',
    riwayah: 'hafs',
    repository: repo,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'whole_word' },
  });
  assert.equal(compSlash.parsedQuery.kind, 'multi_word');
  assert.deepEqual(compSlash.parsedQuery.terms, ['محمد', 'عيسى']);
  assert.equal(compSlash.queryItems.length, 2);

  const compSpace = executeGroupedComprehensiveSearch({
    query: 'علم ',
    riwayah: 'hafs',
    repository: repo,
    searchMode: 'mushaf_rasm',
    groupingMode: 'affixes',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  assert.equal(compSpace.baseResult.parsedQuery.boundaryMode, 'ends_at_word_boundary');
  assert.equal(compSpace.baseResult.rawEngineMatchesCount, trailingSpaceEnd.totalMatches);

  // VerseWordBreakdownModal engine: in Al-Fatihah, "ٱلْحَمْدُ" ends in "حمد" (prefix "ٱل", no suffix)
  const surah1 = engine.getCorpus('hafs')[0];
  const idxPartial = indexSurahForWordBreakdown(surah1.ayahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const idxWhole = indexSurahForWordBreakdown(surah1.ayahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
  });
  assert.ok(evaluateWordBreakdownQuery(idxPartial, 'حمد', 'partial').totalCount > 0);
  assert.equal(evaluateWordBreakdownQuery(idxWhole, 'حمد', 'partial').totalCount, 0);
  assert.equal(evaluateWordBreakdownQuery(idxPartial, 'حمد ', 'partial').totalCount, 1);

  // In Al-Baqarah (surah 2), "علم " matches prefixes like ٱلْعِلْمِ while rejecting يَعْلَمُونَ / عَلِمُوا۟
  const surah2 = engine.getCorpus('hafs')[1];
  const idx2Partial = indexSurahForWordBreakdown(surah2.ayahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const idx2Whole = indexSurahForWordBreakdown(surah2.ayahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
  });
  const bqPartial = evaluateWordBreakdownQuery(idx2Partial, 'علم', 'partial');
  const bqEndOnly = evaluateWordBreakdownQuery(idx2Partial, 'علم ', 'affixes');
  const bqWhole = evaluateWordBreakdownQuery(idx2Whole, 'علم', 'partial');
  assert.ok(bqPartial.totalCount > bqEndOnly.totalCount);
  assert.ok(bqEndOnly.totalCount > bqWhole.totalCount);
  assert.equal(
    bqEndOnly.allMatchedOccurrences.some(o => o.rawText.includes('يَعْلَمُونَ') || o.rawText.includes('عَلِمُوا')),
    false
  );
  assert.equal(
    bqEndOnly.allMatchedOccurrences.some(o => o.rawText.includes('ٱلْعِلْمِ')),
    true
  );
});

test('12. Zero regression in orthographic mode + persistence signature + unified UI parity', () => {
  // Orthographic parser slash rejection preserved + trailing-space boundary semantics now unified
  assert.equal(parseSearchQuery('محمد//عيسى').kind, 'invalid');
  assert.equal(parseSearchQuery('/ محمد / عيسى /').kind, 'invalid');
  assert.equal(parseSearchQuery('علم ').isTrailingSpaceTerminated, true);
  assert.equal(parseSearchQuery('علم ').boundaryMode, 'ends_at_word_boundary');

  // Signature & localStorage persistence for matchScope in mushaf_rasm
  assert.notEqual(
    serializeMushafRasmRulesSignature({ ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' }),
    serializeMushafRasmRulesSignature({ ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' })
  );
  assert.equal(resolveMushafRasmRules({ matchScope: 'whole_word' }).matchScope, 'whole_word');

  const store = new Map<string, string>();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };
  try {
    saveActiveMushafRasmRules({
      ...DEFAULT_MUSHAF_RASM_RULES,
      matchScope: 'whole_word',
    });
    assert.equal(loadActiveMushafRasmRules().matchScope, 'whole_word');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }

  // UI visual parity check: MushafRasmSettingsPanel uses identical minimalist sheet structure & tokens
  const orthoHtml = renderToStaticMarkup(
    React.createElement(OrthographicSettingsPanel, {
      rules: DEFAULT_ORTHOGRAPHIC_RULES,
      presets: BUILTIN_ORTHOGRAPHIC_PRESETS,
      activePresetId: 'builtin_balanced',
      onUpdateRule: () => {},
      onApplyPreset: () => {},
      onSavePreset: () => {},
      onDeletePreset: () => {},
      onResetDefaults: () => {},
      onClose: () => {},
    })
  );
  const rasmHtml = renderToStaticMarkup(
    React.createElement(MushafRasmSettingsPanel, {
      rules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
      onUpdateRule: () => {},
      onResetDefaults: () => {},
      onClose: () => {},
    })
  );

  // Both panels share unified minimalist tokens, segmented match-scope controls, CompactSwitch, header & close action
  assert.ok(rasmHtml.includes('bg-[var(--ortho-bg-primary)]'));
  assert.ok(orthoHtml.includes('bg-[var(--ortho-bg-primary)]'));
  assert.ok(rasmHtml.includes('divide-y divide-[var(--ortho-border-subtle)]'));
  assert.ok(rasmHtml.includes('نطاق المطابقة داخل الكلمات'));
  assert.ok(rasmHtml.includes('جزئية داخل الكلمات'));
  assert.ok(rasmHtml.includes('كلمة كاملة فقط'));
  assert.ok(rasmHtml.includes('إعدادات رسم المصحف'));
  assert.ok(rasmHtml.includes('إغلاق'));

  // SearchModeControl in mushaf_rasm mode reflects active matchScope in summary
  const controlHtml = renderToStaticMarkup(
    React.createElement(SearchModeControl, {
      mode: 'mushaf_rasm',
      onModeChange: () => {},
      rules: DEFAULT_ORTHOGRAPHIC_RULES,
      presets: BUILTIN_ORTHOGRAPHIC_PRESETS,
      activePresetId: 'builtin_balanced',
      isSettingsOpen: false,
      onToggleSettings: () => {},
      onUpdateRule: () => {},
      onApplyPreset: () => {},
      onSavePreset: () => {},
      onDeletePreset: () => {},
      onResetDefaults: () => {},
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'whole_word' },
      isRasmSettingsOpen: false,
      onToggleRasmSettings: () => {},
      onUpdateMushafRasmRule: () => {},
      onResetMushafRasmDefaults: () => {},
    })
  );
  assert.ok(controlHtml.includes('كلمة كاملة'));
  assert.ok(controlHtml.includes('إعدادات رسم المصحف'));
  assert.ok(controlHtml.includes('data-testid="search-mode-rasm-summary"'));
});

test('13. All UI/adapter filters & groupAndClassifyMatches preserve trailing space ends_at_word_boundary in mushaf_rasm', () => {
  const rasmOptions = {
    mode: 'mushaf_rasm' as const,
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' as const },
  };

  // A. groupAndClassifyMatches sidebar filterText must NOT trim trailing space in mushaf_rasm
  const partialRes = engine.search('علم', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
  });
  const groupedNoSpace = groupAndClassifyMatches({
    matches: partialRes.matches,
    mode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
    filterText: 'علم',
  });
  const groupedTrailingSpace = groupAndClassifyMatches({
    matches: partialRes.matches,
    mode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' },
    filterText: 'علم ',
  });
  assert.ok(groupedNoSpace.forms.some(f => f.surfaceForm.includes('عَلِمُوا')));
  assert.equal(groupedTrailingSpace.forms.some(f => f.surfaceForm.includes('عَلِمُوا')), false);
  assert.ok(groupedTrailingSpace.forms.some(f => f.surfaceForm.includes('ٱلْعِلْمِ')));
  assert.ok(groupedTrailingSpace.forms.some(f => f.surfaceForm.includes('عِلْمٌ')));
  assert.ok(groupedNoSpace.forms.length > groupedTrailingSpace.forms.length);

  // B. LexicalSurahSimulator modal filter & highlight spans
  const simAyahs = [
    {
      surahNumber: 2,
      surahName: 'البقرة',
      verseNumber: 120,
      textUthmani: 'وَلَئِنِ ٱتَّبَعْتَ أَهْوَآءَهُم بَعْدَ ٱلَّذِى جَآءَكَ مِنَ ٱلْعِلْمِ',
      matchedWords: {},
    },
    {
      surahNumber: 2,
      surahName: 'البقرة',
      verseNumber: 13,
      textUthmani: 'أَلَآ إِنَّهُمْ هُمُ ٱلسُّفَهَآءُ وَلَـٰكِن لَّا يَعْلَمُونَ',
      matchedWords: {},
    },
  ];
  const simFilteredPartial = filterLexicalSurahModalAyahs(simAyahs, 'all', 'علم', rasmOptions);
  const simFilteredEnd = filterLexicalSurahModalAyahs(simAyahs, 'all', 'علم ', rasmOptions);
  assert.equal(simFilteredPartial.length, 2);
  assert.equal(simFilteredEnd.length, 1);
  assert.equal(simFilteredEnd[0].verseNumber, 120);

  const spansNoSpace = buildLexicalSurahHighlightSpans(simAyahs[1], {}, 'علم', rasmOptions);
  const spansTrailing = buildLexicalSurahHighlightSpans(simAyahs[1], {}, 'علم ', rasmOptions);
  assert.ok(spansNoSpace.length > 0);
  assert.equal(spansTrailing.length, 0);

  // C. MuqattaatVerseHeatmap list filter
  const muqVerses = [
    {
      ayahNumber: 1,
      textUthmani: 'مِنَ ٱلْعِلْمِ',
      textSimple: 'من العلم',
      totalLetters: 7,
      openingLetterCounts: {},
      totalOpeningCount: 0,
      densityPct: 0,
      hasAllLetters: false,
    },
    {
      ayahNumber: 2,
      textUthmani: 'لَّا يَعْلَمُونَ',
      textSimple: 'لا يعلمون',
      totalLetters: 9,
      openingLetterCounts: {},
      totalOpeningCount: 0,
      densityPct: 0,
      hasAllLetters: false,
    },
  ];
  assert.equal(filterMuqattaatVerseList(muqVerses, 'علم', rasmOptions).length, 2);
  const muqEnd = filterMuqattaatVerseList(muqVerses, 'علم ', rasmOptions);
  assert.equal(muqEnd.length, 1);
  assert.equal(muqEnd[0].ayahNumber, 1);

  // D. MushafGlobalDiffModal filter
  const diffItems = [
    {
      id: 'd1',
      surahNumber: 2,
      surahName: 'البقرة',
      kufiAyahNumber: 120,
      madaniAyahNumbers: [120],
      type: 'lexical' as const,
      typeLabel: 'لفظي',
      kufiSnippet: 'ٱلْعِلْمِ',
      madaniSnippet: 'ٱلْعِلْمِ',
      kufiFullText: 'مِنَ ٱلْعِلْمِ',
      madaniFullText: 'مِنَ ٱلْعِلْمِ',
      explanation: '',
    },
    {
      id: 'd2',
      surahNumber: 2,
      surahName: 'البقرة',
      kufiAyahNumber: 13,
      madaniAyahNumbers: [13],
      type: 'lexical' as const,
      typeLabel: 'لفظي',
      kufiSnippet: 'يَعْلَمُونَ',
      madaniSnippet: 'يَعْلَمُونَ',
      kufiFullText: 'لَّا يَعْلَمُونَ',
      madaniFullText: 'لَّا يَعْلَمُونَ',
      explanation: '',
    },
  ];
  assert.equal(
    filterGlobalDiffItems(diffItems, {
      selectedType: 'all',
      selectedVerificationFilter: 'all',
      selectedSurahFilter: 'all',
      searchQuery: 'علم',
      searchOptions: rasmOptions,
    }).length,
    2
  );
  const diffEnd = filterGlobalDiffItems(diffItems, {
    selectedType: 'all',
    selectedVerificationFilter: 'all',
    selectedSurahFilter: 'all',
    searchQuery: 'علم ',
    searchOptions: rasmOptions,
  });
  assert.equal(diffEnd.length, 1);
  assert.equal(diffEnd[0].id, 'd1');

  // E. PhoneticRadarAnalysis tajweed event filter
  const events = [
    {
      id: 'e1',
      category: 'madd' as const,
      subType: 'tabii',
      nameArabic: 'مد',
      verseNumber: 120,
      wordIndex: 1,
      charIndex: 0,
      word: 'ٱلْعِلْمِ',
      ruleGroup: 'madd' as const,
      description: 'موضع اختباري',
    },
    {
      id: 'e2',
      category: 'madd' as const,
      subType: 'tabii',
      nameArabic: 'مد',
      verseNumber: 13,
      wordIndex: 1,
      charIndex: 0,
      word: 'يَعْلَمُونَ',
      ruleGroup: 'madd' as const,
      description: 'موضع اختباري',
    },
  ];
  assert.equal(filterTajweedEvents(events, 'all', 'علم', rasmOptions).length, 2);
  const eventsEnd = filterTajweedEvents(events, 'all', 'علم ', rasmOptions);
  assert.equal(eventsEnd.length, 1);
  assert.equal(eventsEnd[0].id, 'e1');

  // F. PhoneticUnitsExplorer adapter filter
  const baseUnitRecord: Omit<PhoneticUnitExplorerRecord, 'id' | 'rawSegment' | 'orthographicBase' | 'position'> = {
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
    {
      ...baseUnitRecord,
      id: 'u1',
      rawSegment: 'ٱلْعِلْمِ',
      orthographicBase: 'ٱلْعِلْمِ',
      position: { verseNumber: 120, wordIndex: 1, wordText: 'ٱلْعِلْمِ' } as any,
    },
    {
      ...baseUnitRecord,
      id: 'u2',
      rawSegment: 'يَعْلَمُونَ',
      orthographicBase: 'يَعْلَمُونَ',
      position: { verseNumber: 13, wordIndex: 1, wordText: 'يَعْلَمُونَ' } as any,
    },
  ];
  assert.equal(
    filterPhoneticUnitRecords(
      unitRecords,
      { ...DEFAULT_PHONETIC_UNITS_FILTER_STATE, searchQuery: 'علم' },
      rasmOptions
    ).length,
    2
  );
  const unitsEnd = filterPhoneticUnitRecords(
    unitRecords,
    { ...DEFAULT_PHONETIC_UNITS_FILTER_STATE, searchQuery: 'علم ' },
    rasmOptions
  );
  assert.equal(unitsEnd.length, 1);
  assert.equal(unitsEnd[0].id, 'u1');

  // G. QuranicPositionExplorer highlight spans & VerseEndingsLab text matchers
  assert.ok(
    buildPositionExplorerFilterVerseSpans('لَّا يَعْلَمُونَ', 'علم', rasmOptions).length > 0
  );
  assert.equal(
    buildPositionExplorerFilterVerseSpans('لَّا يَعْلَمُونَ', 'علم ', rasmOptions).length,
    0
  );
  assert.equal(
    buildPositionExplorerFilterVerseSpans('مِنَ ٱلْعِلْمِ', 'علم ', rasmOptions).length,
    1
  );

  assert.equal(matchesVerseEndingText('يَعْلَمُونَ', 'علم', rasmOptions), true);
  assert.equal(matchesVerseEndingText('يَعْلَمُونَ', 'علم ', rasmOptions), false);
  assert.equal(matchesVerseEndingText('ٱلْعِلْمِ', 'علم ', rasmOptions), true);
  assert.equal(
    matchesRibbonVerseItem({ verseNumber: 13, lastWord: 'يَعْلَمُونَ' }, 'علم ', rasmOptions),
    false
  );
  assert.equal(
    matchesRibbonVerseItem({ verseNumber: 120, lastWord: 'ٱلْعِلْمِ' }, 'علم ', rasmOptions),
    true
  );

  // H. TopWordsRankingCard preserve trailing space on submit across all modes
  const topWordsSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/labs/wordFrequencies/components/TopWordsRankingCard.tsx'),
    'utf8'
  );
  assert.ok(
    topWordsSource.includes("searchQueryInput.trim() ? searchQueryInput : ''"),
    'TopWordsRankingCard must preserve trailing space on submit across all search modes'
  );
});

test('14. Multi-word slash query ("محمد/عيسى/الله /قال") produces 4 independent terms across parser, engine, WordFrequenciesLab & WordComparatorLab', () => {
  const query = 'محمد/عيسى/الله /قال';
  const parsed = parseSearchQuery(query, { mode: 'mushaf_rasm' });
  assert.equal(parsed.kind, 'multi_word');
  assert.deepEqual(parsed.terms, ['محمد', 'عيسى', 'الله', 'قال']);
  assert.equal(parsed.hasSlashSeparator, true);

  const rasmWholeWithAlef = {
    ...DEFAULT_MUSHAF_RASM_RULES,
    unifyAlef: true,
    matchScope: 'whole_word' as const,
  };

  const engineRes = engine.search(query, {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: rasmWholeWithAlef,
  });
  assert.equal(engineRes.parsedQuery.kind, 'multi_word');
  assert.deepEqual(engineRes.parsedQuery.terms, ['محمد', 'عيسى', 'الله', 'قال']);
  assert.ok(engineRes.matches.some(m => m.termIndex === 0));
  assert.ok(engineRes.matches.some(m => m.termIndex === 1));
  assert.ok(engineRes.matches.some(m => m.termIndex === 2));
  assert.ok(engineRes.matches.some(m => m.termIndex === 3));

  const repo = getSharedGraphicRepository('hafs');
  const grouped = executeGroupedComprehensiveSearch({
    query,
    riwayah: 'hafs',
    repository: repo,
    searchMode: 'mushaf_rasm',
    groupingMode: 'affixes',
    mushafRasmRules: rasmWholeWithAlef,
  });
  assert.equal(grouped.baseResult.parsedQuery.kind, 'multi_word');
  assert.equal(grouped.baseResult.queryItems.length, 4);
  assert.deepEqual(grouped.baseResult.parsedQuery.terms, ['محمد', 'عيسى', 'الله', 'قال']);

  const corpus = engine.getCorpus('hafs').map(s => ({
    number: s.number,
    name: s.name,
    isMeccan: s.number >= 80,
    ayahs: s.ayahs.map(a => ({
      numberInSurah: a.numberInSurah,
      numberInQuran: a.numberInQuran ?? a.numberInSurah,
      textUthmani: a.textUthmani,
      textSimple: a.textSimple || a.textUthmani,
    })),
  }));
  const cmp = computeUnifiedWordComparison(
    corpus,
    [query],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [],
    rasmWholeWithAlef
  );
  assert.equal(cmp.singleStats.length, 1);
  assert.equal(cmp.singleStats[0].items?.length, 4);
});
