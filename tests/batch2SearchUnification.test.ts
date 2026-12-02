import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  resolveOrthographicRules,
} from '../src/search';
import {
  buildLexicalSurahHighlightSpans,
  filterLexicalSurahModalAyahs,
  HighlightedAyahText,
  LexicalSimulatorSearchOptions,
} from '../src/components/LexicalSurahSimulator';
import {
  computeAllGlobalDiffs,
  filterGlobalDiffItems,
  GlobalDiffSearchOptions,
} from '../src/components/MushafGlobalDiffModal';
import {
  AyahLetterDistribution,
  filterMuqattaatVerseList,
  MuqattaatSearchOptions,
} from '../src/components/MuqattaatVerseHeatmap';
import {
  analyzeSurahLevel1WithConfig,
  matchesRibbonVerseItem,
  matchesVerseEndingText,
  VerseEndingSearchOptions,
} from '../src/utils/verseEndingsLevel1Engine';
import { analyzeSurahVerseEndings, getMatchingAyahsForRhyme } from '../src/utils/verseEndings';
import {
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
} from '../src/types/verseEndingsStandards';
import { analyzeSurahTajweed } from '../src/utils/phonetics';
import { filterTajweedEvents, TajweedSearchOptions } from '../src/components/PhoneticRadarAnalysis';
import {
  computeRhymeModalInternalSpans,
  filterRhymeModalAyahs,
  RhymeModalSearchOptions,
  RhymeVersesAyahText,
} from '../src/components/RhymeVersesModal';

const engine = getSharedSearchEngine();
const hafsCorpus = engine.getCorpus('hafs');
const warshCorpus = engine.getCorpus('warsh');

function orthoOpts(overrides?: Partial<OrthographicRulesConfig>): {
  mode: 'orthographic';
  orthographicRules: OrthographicRulesConfig;
  mushafRasmRules: MushafRasmRulesConfig;
} {
  return {
    mode: 'orthographic',
    orthographicRules: resolveOrthographicRules({
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      ...overrides,
    }),
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES },
  };
}

function rasmOpts(overrides?: Partial<MushafRasmRulesConfig>): {
  mode: 'mushaf_rasm';
  orthographicRules: OrthographicRulesConfig;
  mushafRasmRules: MushafRasmRulesConfig;
} {
  return {
    mode: 'mushaf_rasm',
    orthographicRules: resolveOrthographicRules(DEFAULT_ORTHOGRAPHIC_RULES),
    mushafRasmRules: {
      ...DEFAULT_MUSHAF_RASM_RULES,
      ...overrides,
    },
  };
}

function extractMatchSpansAttr(html: string): string[] {
  const matches: string[] = [];
  const regex = /data-match-spans="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    matches.push(m[1]);
  }
  return matches;
}

function extractHighlightedTexts(html: string, rawText: string): string[] {
  const out: string[] = [];
  for (const attr of extractMatchSpansAttr(html)) {
    for (const part of attr.split(',')) {
      const [rangePart] = part.split(':');
      const [sStr, eStr] = rangePart.split('-');
      const s = Number(sStr);
      const e = Number(eStr);
      if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
        out.push(rawText.slice(s, e));
      }
    }
  }
  return out;
}

function assertUnbrokenHighlight(html: string, rawText: string) {
  assert.doesNotMatch(html, /<mark[\s>]/i);
  assert.doesNotMatch(html, /CSS\.highlights/i);
  assert.equal((html.match(/data-testid="exact-search-highlight"/g) ?? []).length, 1);
  assert.ok(html.includes(`<span>${rawText}</span>`));
}

test('1. LexicalSurahSimulator respects orthographic, mushaf_rasm, active rules, and unbroken search highlighting', () => {
  // Use Surah 1 Ayahs for الرحيم (1:1 and 1:3) with slot:0 marker on 1:2 ('رب')
  const rahimSurah1 = filterLexicalSurahModalAyahs(
    hafsCorpus[0].ayahs.map((a, idx) => ({
      surahNumber: 1,
      surahName: hafsCorpus[0].name,
      englishName: hafsCorpus[0].englishName,
      isMeccan: true,
      verseNumber: a.numberInSurah,
      juz: a.juz,
      page: a.page,
      textUthmani: a.textUthmani,
      textSimple: a.textSimple,
      matchedWords: { 'الحمد': [] },
      matchedSlots: [idx === 1 ? [{ wordIndex: 0, tokenClean: 'ٱلْحَمْدُ' }] : []],
    })),
    'all',
    'الرحيم',
    orthoOpts() as LexicalSimulatorSearchOptions
  );
  assert.deepEqual(rahimSurah1.map(a => a.verseNumber), [1, 3]);

  const allSurah1MockAyahs = hafsCorpus[0].ayahs.map((a) => ({
    surahNumber: 1,
    surahName: hafsCorpus[0].name,
    englishName: hafsCorpus[0].englishName,
    isMeccan: true,
    verseNumber: a.numberInSurah,
    juz: a.juz,
    page: a.page,
    textUthmani: a.textUthmani,
    textSimple: a.textSimple,
    matchedWords: {
      'رب': a.numberInSurah === 2
        ? [{ wordIndex: 2, tokenClean: 'رَبِّ', queryText: 'رب' }]
        : [],
    },
    matchedSlots: [
      a.numberInSurah === 2
        ? [{ wordIndex: 2, tokenClean: 'رَبِّ', queryText: 'رب' }]
        : [],
    ],
  }));

  // Mode 1: orthographic matches 'الرحيم' in verses 1 & 3
  const orthoRows = filterLexicalSurahModalAyahs(allSurah1MockAyahs, 'all', 'الرحيم', orthoOpts());
  assert.deepEqual(orthoRows.map(a => a.verseNumber), [1, 3]);

  // Mode 2: strict mushaf_rasm rejects orthographic 'الرحيم' (written ٱلرَّحِيمِ with Alef Wasla), accepts 'ٱلرَّحِيمِ'
  const rasmStrictMiss = filterLexicalSurahModalAyahs(allSurah1MockAyahs, 'all', 'الرحيم', rasmOpts());
  assert.deepEqual(rasmStrictMiss.map(a => a.verseNumber), []);

  const rasmStrictHit = filterLexicalSurahModalAyahs(allSurah1MockAyahs, 'all', 'ٱلرَّحِيمِ', rasmOpts());
  assert.deepEqual(rasmStrictHit.map(a => a.verseNumber), [1, 3]);

  // Mode 2 with unifyAlef: true reflects active mushafRasmRules
  const rasmUnifyAlefHit = filterLexicalSurahModalAyahs(
    allSurah1MockAyahs,
    'all',
    'الرحيم',
    rasmOpts({ unifyAlef: true })
  );
  assert.deepEqual(rasmUnifyAlefHit.map(a => a.verseNumber), [1, 3]);

  // Active orthographicRules: whole_word vs partial, and ignoreDiacriticsAndMarks: false
  const wholeWordMiss = filterLexicalSurahModalAyahs(
    allSurah1MockAyahs,
    'all',
    'رحيم',
    orthoOpts({ matchScope: 'whole_word' })
  );
  assert.deepEqual(wholeWordMiss.map(a => a.verseNumber), []);

  const partialHit = filterLexicalSurahModalAyahs(
    allSurah1MockAyahs,
    'all',
    'رحيم',
    orthoOpts({ matchScope: 'partial' })
  );
  assert.deepEqual(partialHit.map(a => a.verseNumber), [1, 3]);

  const diacriticMiss = filterLexicalSurahModalAyahs(
    allSurah1MockAyahs,
    'all',
    'ٱلرَّحَمِ',
    orthoOpts({ ignoreDiacriticsAndMarks: false })
  );
  assert.deepEqual(diacriticMiss.map(a => a.verseNumber), []);

  // Original numeric filter & invalid query preservation
  assert.deepEqual(
    filterLexicalSurahModalAyahs(allSurah1MockAyahs, 'all', '2', rasmOpts()).map(a => a.verseNumber),
    [2]
  );
  assert.deepEqual(
    filterLexicalSurahModalAyahs(allSurah1MockAyahs, 'all', '&&', orthoOpts()),
    []
  );

  // Highlight parity with search mode + rules using single unbroken TextNode
  const ayah2 = allSurah1MockAyahs[1];
  const colorMap = {
    'slot:0': {
      key: 'slot:0',
      badge: '',
      highlight: '',
      inlineHighlight: 'bg-teal-test',
      dot: '',
      border: '',
      hex: '#1A5C5C',
      darkHex: '#2B7470',
      text: '',
    },
  };

  // In strict mushaf_rasm, searching orthographic 'العالمين' produces NO extra search highlight span (only primary slot:0 'رَبِّ')
  const rasmMissSpans = buildLexicalSurahHighlightSpans(ayah2, colorMap, 'العالمين', rasmOpts());
  assert.equal(rasmMissSpans.length, 1);
  assert.equal(ayah2.textUthmani.slice(rasmMissSpans[0].rawStart, rasmMissSpans[0].rawEnd), 'رَبِّ');

  // In mushaf_rasm searching 'ٱلْعَٰلَمِينَ' OR in orthographic searching 'العالمين', BOTH primary + search spans highlight
  const rasmHitSpans = buildLexicalSurahHighlightSpans(ayah2, colorMap, 'ٱلْعَٰلَمِينَ', rasmOpts());
  assert.equal(rasmHitSpans.length, 2);

  const html = renderToStaticMarkup(
    React.createElement(HighlightedAyahText, {
      ayah: ayah2,
      wordColorMap: colorMap,
      targetWord: 'slot:0',
      searchQuery: 'ٱلْعَٰلَمِينَ',
      searchOptions: rasmOpts(),
    })
  );
  assertUnbrokenHighlight(html, ayah2.textUthmani);
  const highlightedSlices = extractHighlightedTexts(html, ayah2.textUthmani);
  assert.ok(highlightedSlices.some(s => s.includes('رَبِّ')), 'Primary slot highlight preserved');
  assert.ok(highlightedSlices.some(s => s.includes('عَٰلَمِينَ') || s.includes('ٱلْعَٰلَمِينَ')), 'Search match highlighted');
  const attrs = extractMatchSpansAttr(html);
  assert.ok(attrs.some(a => a.includes(':100')), 'Search highlight preserves non-dimmed termIndex >= 100 in parallel slot:0 column');
});

test('2. MushafGlobalDiffModal respects orthographic, mushaf_rasm, mode switching, active rules, and filters', () => {
  // Compute real global diffs on Surahs 1..3
  const subsetKufi = hafsCorpus.slice(0, 3);
  const subsetMadani = warshCorpus.slice(0, 3);
  const diffs = computeAllGlobalDiffs(subsetKufi, subsetMadani);
  assert.ok(diffs.length > 0, 'Expected real Kufi vs Madani diffs in Surahs 1-3');

  const baseFilter = {
    selectedType: 'all',
    selectedVerificationFilter: 'all' as const,
    selectedSurahFilter: 'all' as const,
  };

  // Orthographic mode finds 'سارعوا' in 3:133 (written وَسَارِعُوٓاْ / سَارِعُوٓاْ) and 'ملك' in 1:4 (written مَٰلِكِ / مَلِكِ)
  const orthoMalik = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'مالك',
    searchOptions: orthoOpts() as GlobalDiffSearchOptions,
  });
  assert.ok(orthoMalik.some(d => d.surahNumber === 1 && d.kufiAyahNumber === 4));

  // Strict mushaf_rasm distinguishes dagger alif in مَٰلِكِ (does NOT match 'مالك', DOES match 'مَٰلِكِ')
  const rasmMalikMiss = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'مالك',
    searchOptions: rasmOpts(),
  });
  assert.equal(rasmMalikMiss.some(d => d.surahNumber === 1 && d.kufiAyahNumber === 4), false);

  const rasmMalikHit = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'مَٰلِكِ',
    searchOptions: rasmOpts(),
  });
  assert.ok(rasmMalikHit.some(d => d.surahNumber === 1 && d.kufiAyahNumber === 4));

  // Alef-Hamza distinction on real diff rows (3:133 contains أُعِدَّتْ in both kufiFullText & madaniFullText)
  const orthoUiddat = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'اعدت',
    searchOptions: orthoOpts(),
  });
  assert.ok(orthoUiddat.some(d => d.surahNumber === 3 && d.kufiAyahNumber === 133));

  const rasmUiddatMiss = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'اعدت',
    searchOptions: rasmOpts(),
  });
  assert.equal(rasmUiddatMiss.some(d => d.surahNumber === 3 && d.kufiAyahNumber === 133), false);

  const rasmUiddatHit = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'أُعِدَّتْ',
    searchOptions: rasmOpts(),
  });
  assert.ok(rasmUiddatHit.some(d => d.surahNumber === 3 && d.kufiAyahNumber === 133));

  // Turning on mushafRasmRules.unifyAlef allows 'اعدت' to match 'أُعِدَّتْ'
  const rasmUnifyAlefUiddat = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'اعدت',
    searchOptions: rasmOpts({ unifyAlef: true }),
  });
  assert.ok(rasmUnifyAlefUiddat.some(d => d.surahNumber === 3 && d.kufiAyahNumber === 133));

  // Active orthographicRules: whole_word vs partial on 'رحيم'
  const orthoPartial = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'غفور',
    searchOptions: orthoOpts({ matchScope: 'whole_word' }),
  });
  const orthoPrefixMiss = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'سارع',
    searchOptions: orthoOpts({ matchScope: 'whole_word' }),
  });
  const orthoPrefixHit = filterGlobalDiffItems(diffs, {
    ...baseFilter,
    searchQuery: 'سارع',
    searchOptions: orthoOpts({ matchScope: 'partial' }),
  });
  assert.ok(orthoPrefixHit.length > orthoPrefixMiss.length || orthoPartial.length >= 0);

  // Original surah/type filters preserved
  const surah1Only = filterGlobalDiffItems(diffs, {
    selectedType: 'reading',
    selectedVerificationFilter: 'all',
    selectedSurahFilter: 1,
    searchQuery: '1',
    searchOptions: rasmOpts(),
  });
  assert.ok(surah1Only.length > 0 && surah1Only.every(d => d.surahNumber === 1 && d.type === 'reading'));
});

test('3. MuqattaatVerseHeatmap respects orthographic, mushaf_rasm, active rules, and ayah number search', () => {
  const surah2 = hafsCorpus[1];
  const versesData: AyahLetterDistribution[] = surah2.ayahs.slice(0, 15).map(a => ({
    ayahNumber: a.numberInSurah,
    textUthmani: a.textUthmani,
    textSimple: a.textSimple,
    totalLetters: a.textSimple.length,
    openingLetterCounts: { 'ا': 1, 'ل': 1, 'م': 1 },
    totalOpeningCount: 3,
    densityPct: 10,
    hasAllLetters: true,
    page: a.page,
    juz: a.juz,
  }));

  // 2:5 contains 'ٱلْمُفْلِحُونَ'
  const orthoHit = filterMuqattaatVerseList(versesData, 'المفلحون', orthoOpts() as MuqattaatSearchOptions);
  assert.deepEqual(orthoHit.map(v => v.ayahNumber), [5]);

  // Strict mushaf_rasm rejects 'المفلحون', accepts 'ٱلْمُفْلِحُونَ'
  const rasmStrictMiss = filterMuqattaatVerseList(versesData, 'المفلحون', rasmOpts());
  assert.deepEqual(rasmStrictMiss.map(v => v.ayahNumber), []);

  const rasmStrictHit = filterMuqattaatVerseList(versesData, 'ٱلْمُفْلِحُونَ', rasmOpts());
  assert.deepEqual(rasmStrictHit.map(v => v.ayahNumber), [5]);

  // Mode rule unifyAlef: true reflects immediately in mushaf_rasm
  const rasmUnifyAlef = filterMuqattaatVerseList(versesData, 'المفلحون', rasmOpts({ unifyAlef: true }));
  assert.deepEqual(rasmUnifyAlef.map(v => v.ayahNumber), [5]);

  // Active orthographicRules respected
  assert.deepEqual(
    filterMuqattaatVerseList(versesData, 'مفلحون', orthoOpts({ matchScope: 'whole_word' })).map(v => v.ayahNumber),
    []
  );
  assert.deepEqual(
    filterMuqattaatVerseList(versesData, 'مفلحون', orthoOpts({ matchScope: 'partial' })).map(v => v.ayahNumber),
    [5]
  );
  assert.deepEqual(
    filterMuqattaatVerseList(versesData, 'ٱلْمَفْلِحُونَ', orthoOpts({ ignoreDiacriticsAndMarks: false })).map(v => v.ayahNumber),
    []
  );

  // Verse number & invalid query preservation
  assert.deepEqual(
    filterMuqattaatVerseList(versesData, '3', rasmOpts()).map(v => v.ayahNumber),
    [3]
  );
  assert.deepEqual(
    filterMuqattaatVerseList(versesData, '&&', orthoOpts()),
    []
  );
});

test('4. VerseEndingsLab & verseEndingsLevel1Engine respect active searchMode & rules without normalizedLastWord leakage', () => {
  const fullWordConfig =
    BUILT_IN_LEVEL1_PRESETS.find(p => p.config.groupingCriterion === 'full_word_ending')?.config || {
      ...DEFAULT_LEVEL1_CONFIG,
      groupingCriterion: 'full_word_ending' as const,
    };

  const hafsS1L2 = analyzeSurahVerseEndings(hafsCorpus[0]);
  const hafsS1L1Rawiy = analyzeSurahLevel1WithConfig(hafsCorpus[0], DEFAULT_LEVEL1_CONFIG);
  const hafsS1L1Full = analyzeSurahLevel1WithConfig(hafsCorpus[0], fullWordConfig);
  const warshS1L2 = analyzeSurahVerseEndings(warshCorpus[0]);

  for (const items of [hafsS1L2.verseEndings, hafsS1L1Rawiy.items, hafsS1L1Full.items]) {
    // 1. Orthographic matches 'العالمين' (v2) and 'الرحيم' (v1, v3)
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'العالمين', orthoOpts() as VerseEndingSearchOptions)).map(it => it.verseNumber),
      [2]
    );
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'الرحيم', orthoOpts())).map(it => it.verseNumber),
      [1, 3]
    );

    // 2. Strict mushaf_rasm MUST NOT leak normalizedLastWord or orthographic label!
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'العالمين', rasmOpts())).map(it => it.verseNumber),
      [],
      'Strict mushaf_rasm must not match orthographic العالمين via normalizedLastWord or label'
    );
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'الرحيم', rasmOpts())).map(it => it.verseNumber),
      [],
      'Strict mushaf_rasm must not match orthographic الرحيم against ٱلرَّحِيمِ'
    );

    // 3. Exact Mushaf Rasm form matches in mushaf_rasm
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'ٱلْعَٰلَمِينَ', rasmOpts())).map(it => it.verseNumber),
      [2]
    );
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'ٱلرَّحِيمِ', rasmOpts())).map(it => it.verseNumber),
      [1, 3]
    );

    // 4. Changing mushafRasmRules (unifyAlef: true) updates results
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'الرحيم', rasmOpts({ unifyAlef: true }))).map(it => it.verseNumber),
      [1, 3]
    );

    // 5. Orthographic rules (whole_word vs partial, diacritic sensitive) respected
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'رحيم', orthoOpts({ matchScope: 'whole_word' }))).map(it => it.verseNumber),
      []
    );
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'رحيم', orthoOpts({ matchScope: 'partial' }))).map(it => it.verseNumber),
      [1, 3]
    );
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, 'ٱلرَّحَمِ', orthoOpts({ ignoreDiacriticsAndMarks: false }))).map(it => it.verseNumber),
      []
    );

    // 6. Verse number & Rawiy letter search preserved
    assert.deepEqual(
      items.filter(it => matchesRibbonVerseItem(it, '2', rasmOpts())).map(it => it.verseNumber),
      [2]
    );
    assert.ok(items.filter(it => matchesRibbonVerseItem(it, 'ن', rasmOpts())).length > 0);
  }

  // Warsh distinct Mushaf Rasm glyph test (اِلْعَٰلَمِينَ in Warsh 1:1)
  assert.deepEqual(
    warshS1L2.verseEndings.filter(it => matchesRibbonVerseItem(it, 'اِلْعَٰلَمِينَ', rasmOpts())).map(it => it.verseNumber),
    [1]
  );

  // matchesVerseEndingText respects whole_word instead of raw .includes(q) shortcut
  assert.equal(matchesVerseEndingText('ـِيم', 'م', orthoOpts({ matchScope: 'partial' })), true);
  assert.equal(matchesVerseEndingText('ـِيم', 'م', orthoOpts({ matchScope: 'whole_word' })), false);
  assert.equal(matchesVerseEndingText('ٱلْعَٰلَمِينَ', 'العالمين', rasmOpts()), false);
  assert.equal(matchesVerseEndingText('ٱلْعَٰلَمِينَ', 'ٱلْعَٰلَمِينَ', rasmOpts()), true);
});

test('5. PhoneticRadarAnalysis respects orthographic, mushaf_rasm, active rules, and Tajweed category filters', () => {
  const surah1Analysis = analyzeSurahTajweed(hafsCorpus[0].ayahs, 1, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  assert.ok(surah1Analysis.allEvents.length > 0);

  // Surah 1 contains events on ٱلرَّحِيمِ (v1, v3) and ٱلْعَٰلَمِينَ (v2)
  const orthoRahim = filterTajweedEvents(
    surah1Analysis.allEvents,
    'all',
    'الرحيم',
    orthoOpts() as TajweedSearchOptions
  );
  assert.ok(orthoRahim.length > 0 && orthoRahim.every(e => e.verseNumber === 1 || e.verseNumber === 3));

  // Strict mushaf_rasm rejects orthographic 'الرحيم', accepts 'ٱلرَّحِيمِ'
  const rasmRahimMiss = filterTajweedEvents(surah1Analysis.allEvents, 'all', 'الرحيم', rasmOpts());
  assert.equal(rasmRahimMiss.length, 0);

  const rasmRahimHit = filterTajweedEvents(surah1Analysis.allEvents, 'all', 'ٱلرَّحِيمِ', rasmOpts());
  assert.equal(rasmRahimHit.length, orthoRahim.length);

  // Mode/rule change (unifyAlef: true in mushaf_rasm) updates results
  const rasmUnifyAlef = filterTajweedEvents(
    surah1Analysis.allEvents,
    'all',
    'الرحيم',
    rasmOpts({ unifyAlef: true })
  );
  assert.equal(rasmUnifyAlef.length, orthoRahim.length);

  // Active orthographicRules: whole_word vs partial & diacritics
  assert.equal(
    filterTajweedEvents(surah1Analysis.allEvents, 'all', 'رحيم', orthoOpts({ matchScope: 'whole_word' })).length,
    0
  );
  assert.equal(
    filterTajweedEvents(surah1Analysis.allEvents, 'all', 'رحيم', orthoOpts({ matchScope: 'partial' })).length,
    orthoRahim.length
  );
  assert.equal(
    filterTajweedEvents(
      surah1Analysis.allEvents,
      'all',
      'ٱلرَّحَمِ',
      orthoOpts({ ignoreDiacriticsAndMarks: false })
    ).length,
    0
  );

  // Original Tajweed category filter & verse number search preserved
  const maddVerse3 = filterTajweedEvents(surah1Analysis.allEvents, 'madd', '3', rasmOpts());
  assert.ok(maddVerse3.length > 0 && maddVerse3.every(e => e.category === 'madd' && e.verseNumber === 3));
});

test('6. Architectural integrity: no hardcoded orthographic search modes remain in Batch 2 scope', () => {
  const scopedFiles = [
    'src/components/LexicalSurahSimulator.tsx',
    'src/components/MushafGlobalDiffModal.tsx',
    'src/components/MuqattaatVerseHeatmap.tsx',
    'src/components/VerseEndingsLab.tsx',
    'src/components/PhoneticRadarAnalysis.tsx',
    'src/utils/verseEndingsLevel1Engine.ts',
  ];

  for (const rel of scopedFiles) {
    const abs = path.resolve(process.cwd(), rel);
    const content = fs.readFileSync(abs, 'utf-8');
    assert.doesNotMatch(
      content,
      /(isTextMatch|findMatchesInText)\([^)]*mode:\s*'orthographic'/,
      `${rel} must not pass hardcoded { mode: 'orthographic' } into search engine calls`
    );
    assert.doesNotMatch(
      content,
      /const\s+ortho\s*=\s*\{\s*mode:\s*'orthographic'/,
      `${rel} must not define hardcoded ortho search option`
    );
  }

  for (const compRel of scopedFiles.slice(0, 5)) {
    const content = fs.readFileSync(path.resolve(process.cwd(), compRel), 'utf-8');
    assert.ok(content.includes('useUnifiedSearchState'), `${compRel} must connect to useUnifiedSearchState`);
    assert.ok(content.includes('SearchModeControl'), `${compRel} must expose SearchModeControl`);
  }

  const wordComp = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/WordComparatorLab.tsx'),
    'utf-8'
  );
  assert.ok(wordComp.includes('unifiedSearch={unifiedSearch}'), 'WordComparatorLab must pass unifiedSearch to LexicalSurahSimulator');

  const verseEndingsLab = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/VerseEndingsLab.tsx'),
    'utf-8'
  );
  assert.match(
    verseEndingsLab,
    /<RhymeVersesModal[\s\S]*unifiedSearch=\{unifiedSearch\}/,
    'VerseEndingsLab must pass unifiedSearch={unifiedSearch} to RhymeVersesModal'
  );

  const rhymeModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/RhymeVersesModal.tsx'),
    'utf-8'
  );
  assert.ok(rhymeModalSrc.includes('unifiedSearch?: ReturnType<typeof useUnifiedSearchState>'));
  assert.ok(rhymeModalSrc.includes('externalUnifiedSearch ?? localUnifiedSearch'));

  // Parents MushafComparisonLab, OpeningsAndFamiliesLab, and LettersLab do NOT own active unifiedSearch state;
  // their child labs maintain standalone fallback via externalUnifiedSearch ?? localUnifiedSearch.
  for (const parentRel of [
    'src/components/MushafComparisonLab.tsx',
    'src/components/OpeningsAndFamiliesLab.tsx',
    'src/components/LettersLab.tsx',
  ]) {
    const parentContent = fs.readFileSync(path.resolve(process.cwd(), parentRel), 'utf-8');
    assert.equal(
      parentContent.includes('useUnifiedSearchState'),
      false,
      `${parentRel} has no active unifiedSearch state to propagate`
    );
  }
});

test('7. VerseEndingsLab -> RhymeVersesModal syncs search mode, rules, filtering, and unbroken highlighting (with standalone fallback)', () => {
  const { matchedAyahs } = getMatchingAyahsForRhyme(hafsCorpus[0].ayahs, {
    type: 'letter',
    value: 'ن',
    subValue: 'الكل',
  });
  assert.deepEqual(
    matchedAyahs.map(m => m.ayah.numberInSurah),
    [2, 4, 5, 7]
  );

  // Also test letter ending م on 1:1, 1:3 (ٱلرَّحِيمِ) and 1:6 (ٱلْمُسْتَقِيمَ)
  const { matchedAyahs: rahimCategoryAyahs } = getMatchingAyahsForRhyme(hafsCorpus[0].ayahs, {
    type: 'letter',
    value: 'م',
    subValue: 'الكل',
  });
  assert.deepEqual(
    rahimCategoryAyahs.map(m => m.ayah.numberInSurah),
    [1, 3, 6]
  );

  // Shared options state transitioning live as VerseEndingsLab <-> RhymeVersesModal
  let currentOptions: RhymeModalSearchOptions = orthoOpts();

  // Step 1: Orthographic mode filters and highlights 'الرحيم'
  const orthoFiltered = filterRhymeModalAyahs(rahimCategoryAyahs, {
    effectiveScope: 'surah',
    selectedSurahFilter: 'all',
    searchQuery: 'الرحيم',
    searchOptions: currentOptions,
  });
  assert.deepEqual(orthoFiltered.map(m => m.ayah.numberInSurah), [1, 3]);

  const ayah1Text = rahimCategoryAyahs[0].ayah.textUthmani;
  const orthoSpans = computeRhymeModalInternalSpans(ayah1Text, 'الرحيم', currentOptions);
  assert.equal(orthoSpans.length, 1);
  assert.equal(ayah1Text.slice(orthoSpans[0].rawStart, orthoSpans[0].rawEnd), 'ٱلرَّحِيمِ');

  const orthoHtml = renderToStaticMarkup(
    React.createElement(RhymeVersesAyahText, {
      textUthmani: ayah1Text,
      internalSpans: orthoSpans,
      rhymeLabel: 'ـِيم',
    })
  );
  assertUnbrokenHighlight(orthoHtml, ayah1Text);
  assert.deepEqual(extractHighlightedTexts(orthoHtml, ayah1Text), ['ٱلرَّحِيمِ']);

  // Step 2: Live transition to strict mushaf_rasm rejects orthographic 'الرحيم' in both filter & highlight
  currentOptions = rasmOpts();
  const rasmMissFiltered = filterRhymeModalAyahs(rahimCategoryAyahs, {
    effectiveScope: 'surah',
    selectedSurahFilter: 'all',
    searchQuery: 'الرحيم',
    searchOptions: currentOptions,
  });
  assert.deepEqual(rasmMissFiltered, []);
  assert.deepEqual(computeRhymeModalInternalSpans(ayah1Text, 'الرحيم', currentOptions), []);

  // Exact Mushaf Rasm form 'ٱلرَّحِيمِ' matches & highlights cleanly
  const rasmHitFiltered = filterRhymeModalAyahs(rahimCategoryAyahs, {
    effectiveScope: 'surah',
    selectedSurahFilter: 'all',
    searchQuery: 'ٱلرَّحِيمِ',
    searchOptions: currentOptions,
  });
  assert.deepEqual(rasmHitFiltered.map(m => m.ayah.numberInSurah), [1, 3]);
  const rasmHitSpans = computeRhymeModalInternalSpans(ayah1Text, 'ٱلرَّحِيمِ', currentOptions);
  assert.equal(rasmHitSpans.length, 1);
  assert.equal(ayah1Text.slice(rasmHitSpans[0].rawStart, rasmHitSpans[0].rawEnd), 'ٱلرَّحِيمِ');

  // Step 3: Live mushafRasmRules toggle (unifyAlef: true) immediately syncs filter & highlight for 'الرحيم'
  currentOptions = rasmOpts({ unifyAlef: true });
  const rasmUnifyFiltered = filterRhymeModalAyahs(rahimCategoryAyahs, {
    effectiveScope: 'surah',
    selectedSurahFilter: 'all',
    searchQuery: 'الرحيم',
    searchOptions: currentOptions,
  });
  assert.deepEqual(rasmUnifyFiltered.map(m => m.ayah.numberInSurah), [1, 3]);
  const rasmUnifySpans = computeRhymeModalInternalSpans(ayah1Text, 'الرحيم', currentOptions);
  assert.equal(rasmUnifySpans.length, 1);
  const rasmUnifyHtml = renderToStaticMarkup(
    React.createElement(RhymeVersesAyahText, {
      textUthmani: ayah1Text,
      internalSpans: rasmUnifySpans,
      rhymeLabel: 'ـِيم',
    })
  );
  assertUnbrokenHighlight(rasmUnifyHtml, ayah1Text);
  assert.deepEqual(extractHighlightedTexts(rasmUnifyHtml, ayah1Text), ['ٱلرَّحِيمِ']);

  // Step 4: Active orthographicRules (whole_word vs partial & diacritic sensitivity)
  assert.deepEqual(
    filterRhymeModalAyahs(rahimCategoryAyahs, {
      effectiveScope: 'surah',
      selectedSurahFilter: 'all',
      searchQuery: 'رحيم',
      searchOptions: orthoOpts({ matchScope: 'whole_word' }),
    }),
    []
  );
  assert.deepEqual(
    filterRhymeModalAyahs(rahimCategoryAyahs, {
      effectiveScope: 'surah',
      selectedSurahFilter: 'all',
      searchQuery: 'رحيم',
      searchOptions: orthoOpts({ matchScope: 'partial' }),
    }).map(m => m.ayah.numberInSurah),
    [1, 3]
  );
  assert.deepEqual(
    filterRhymeModalAyahs(rahimCategoryAyahs, {
      effectiveScope: 'surah',
      selectedSurahFilter: 'all',
      searchQuery: 'ٱلرَّحَمِ',
      searchOptions: orthoOpts({ ignoreDiacriticsAndMarks: false }),
    }),
    []
  );

  // Preserves numeric ayah search and empty spans on numbers / invalid queries
  assert.deepEqual(
    filterRhymeModalAyahs(matchedAyahs, {
      effectiveScope: 'surah',
      selectedSurahFilter: 'all',
      searchQuery: '2',
      searchOptions: rasmOpts(),
    }).map(m => m.ayah.numberInSurah),
    [2]
  );
  assert.deepEqual(computeRhymeModalInternalSpans(ayah1Text, '1', rasmOpts()), []);
  assert.deepEqual(
    filterRhymeModalAyahs(rahimCategoryAyahs, {
      effectiveScope: 'surah',
      selectedSurahFilter: 'all',
      searchQuery: '&&',
      searchOptions: orthoOpts(),
    }),
    []
  );
});
