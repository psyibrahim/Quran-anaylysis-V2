import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import type { QuranSurahCorpus } from '../src/types';
import { computeUnifiedWordComparison } from '../src/search/wordComparisonUnified';
import { DEFAULT_MUSHAF_RASM_RULES, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import {
  buildWordFamilyGroups,
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  executeGroupedComprehensiveSearch,
  getSharedOrthographicRepository,
} from '../src/labs/wordFrequencies';
import { analyzeCorpusVerseEndings, analyzeSurahVerseEndings } from '../src/utils/verseEndings';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  matchesRibbonVerseItem,
  matchesVerseEndingText,
} from '../src/utils/verseEndingsLevel1Engine';
import {
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
} from '../src/types/verseEndingsStandards';

const ROOT = process.cwd();
const hafsCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const warshCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];

test('Phase 3A Axis 1: wordComparisonUnified merges repeated matchSpans per wordIndex and isolates matchedGroups vs excludedGroups', () => {
  const fathCorpus = hafsCorpus.filter(s => s.number === 48);
  const report = computeUnifiedWordComparison(
    fathCorpus,
    ['م'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );

  const ayah29 = report.matchingAyahs.find(a => a.verseNumber === 29);
  assert.ok(ayah29 && ayah29.matchedSlots);

  const muhammadItems = ayah29.matchedSlots[0].filter(it => it.tokenRaw.includes('مُّحَمَّد'));
  assert.equal(muhammadItems.length, 1, 'Expected exactly one WordOccurItem per wordIndex for مُحَمَّدٌ');
  const muhammadItem = muhammadItems[0];
  assert.ok(muhammadItem.matchSpans && muhammadItem.matchSpans.length === 2);
  assert.ok(
    muhammadItem.matchSpans[0].rawStart < muhammadItem.matchSpans[1].rawStart,
    'Expected merged matchSpans sorted by rawStart'
  );
  assert.equal(
    ayah29.matchedSlots[0].filter(it => it.wordIndex === muhammadItem.wordIndex).length,
    1
  );

  // Exclude only the مُحَمَّدٌ word instance in 48:29 and verify excludedGroups merges spans separately from matchedGroups
  const excludedReport = computeUnifiedWordComparison(
    fathCorpus,
    ['م'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    undefined,
    [],
    [`48:29:${muhammadItem.wordIndex}`]
  );
  const excludedAyah29 = excludedReport.matchingAyahs.find(a => a.verseNumber === 29);
  assert.ok(excludedAyah29 && excludedAyah29.matchedSlots && excludedAyah29.excludedSlots);
  assert.equal(
    excludedAyah29.matchedSlots[0].some(it => it.wordIndex === muhammadItem.wordIndex),
    false,
    'Excluded word must not remain in matchedGroups'
  );
  const excludedMuhammad = excludedAyah29.excludedSlots[0].filter(
    it => it.wordIndex === muhammadItem.wordIndex
  );
  assert.equal(excludedMuhammad.length, 1, 'Excluded word should also merge into one WordOccurItem');
  assert.equal(excludedMuhammad[0].matchSpans?.length, 2);
  assert.ok(excludedMuhammad[0].isExcluded);

  // Verify Surah 1 "ل" in "لِلَّهِ" merges repeated lam into 1 WordOccurItem with 2 sorted spans while preserving totalMatches
  const fatihahCorpus = hafsCorpus.filter(s => s.number === 1);
  const lamReport = computeUnifiedWordComparison(
    fatihahCorpus,
    ['ل'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const ayah2 = lamReport.matchingAyahs.find(a => a.verseNumber === 2);
  assert.ok(ayah2 && ayah2.matchedSlots);
  const lillahItems = ayah2.matchedSlots[0].filter(it => it.tokenRaw.includes('لِلَّهِ'));
  assert.equal(lillahItems.length, 1);
  assert.equal(lillahItems[0].matchSpans?.length, 2);
  assert.ok(lillahItems[0].matchSpans![0].rawStart < lillahItems[0].matchSpans![1].rawStart);

  // Same-group multi-item touching the same word must still preserve distinct itemIndex entries
  const multiItemReport = computeUnifiedWordComparison(
    fatihahCorpus,
    ['الله / بسم الله الرحمن الرحيم / الرحمن'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const basmalah = multiItemReport.matchingAyahs.find(a => a.verseNumber === 1);
  assert.ok(basmalah && basmalah.matchedSlots);
  const word1Entries = basmalah.matchedSlots[0].filter(it => it.wordIndex === 1);
  assert.ok(
    word1Entries.some(it => it.itemIndex === 0) && word1Entries.some(it => it.itemIndex === 1),
    'Distinct itemIndex entries on the same wordIndex must stay distinct'
  );
});

test('Phase 3A Axis 2: Bidirectional verified ة <-> ت symmetry with Explorer/Relations parity, exact preservation, and radical-taa protection', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const warshRepo = getSharedOrthographicRepository('warsh', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  for (const [label, repo, riwayah, expRahmaOrtho, expNimaOrtho] of [
    ['hafs', hafsRepo, 'hafs', 113, 42],
    ['warsh', warshRepo, 'warsh', 115, 48],
  ] as const) {
    const relOrtho = buildWordFamilyGroups(repo, 'orthographic', 'affixes', DEFAULT_ORTHOGRAPHIC_RULES);
    const relRasm = buildWordFamilyGroups(repo, 'mushaf_rasm', 'affixes', undefined, DEFAULT_MUSHAF_RASM_RULES);

    // 1. رحمة / رحمت (bidirectional in orthographic & mushaf_rasm)
    const exRahmaMarbuta = executeGroupedComprehensiveSearch({
      query: 'رحمة',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const exRahmaOpen = executeGroupedComprehensiveSearch({
      query: 'رحمت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const relRahma = relOrtho.find(g => g.displayKey === 'رحمة');
    assert.equal(exRahmaMarbuta.scopedQueryItems[0]?.matchesCount, expRahmaOrtho, `${label} رحمة ortho`);
    assert.equal(exRahmaOpen.scopedQueryItems[0]?.matchesCount, expRahmaOrtho, `${label} رحمت ortho`);
    assert.equal(relRahma?.totalCount, expRahmaOrtho, `${label} Rel رحمة ortho`);

    const exRahmaRasmM = executeGroupedComprehensiveSearch({
      query: 'رحمة',
      riwayah,
      repository: repo,
      searchMode: 'mushaf_rasm',
      groupingMode: 'affixes',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    });
    const exRahmaRasmT = executeGroupedComprehensiveSearch({
      query: 'رحمت',
      riwayah,
      repository: repo,
      searchMode: 'mushaf_rasm',
      groupingMode: 'affixes',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    });
    const relRahmaRasm = relRasm.find(g => g.displayKey === 'رحمة');
    assert.equal(exRahmaRasmM.scopedQueryItems[0]?.matchesCount, 87, `${label} رحمة rasm`);
    assert.equal(exRahmaRasmT.scopedQueryItems[0]?.matchesCount, 87, `${label} رحمت rasm`);
    assert.equal(relRahmaRasm?.totalCount, 87, `${label} Rel رحمة rasm`);

    // 2. نعمة / نعمت (including compound proclitic وبنعمت)
    const exNimaM = executeGroupedComprehensiveSearch({
      query: 'نعمة',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const exNimaT = executeGroupedComprehensiveSearch({
      query: 'نعمت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    assert.equal(exNimaM.scopedQueryItems[0]?.matchesCount, expNimaOrtho);
    assert.equal(exNimaT.scopedQueryItems[0]?.matchesCount, expNimaOrtho);
    assert.equal(relOrtho.find(g => g.displayKey === 'نعمة')?.totalCount, expNimaOrtho);

    // 3. ملائكة / ملائكت (bidirectional construct-only open taa)
    const exMalaikaM = executeGroupedComprehensiveSearch({
      query: 'ملائكة',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const exMalaikaT = executeGroupedComprehensiveSearch({
      query: 'ملائكت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const relMalaika = relOrtho.find(g => g.displayKey === 'ملايكة');
    assert.equal(exMalaikaM.scopedQueryItems[0]?.matchesCount, 73);
    assert.equal(exMalaikaT.scopedQueryItems[0]?.matchesCount, 73);
    assert.equal(relMalaika?.totalCount, 73);

    // 4. exact (whole_word) must NOT expand due to ة <-> ت symmetry
    const wholeMalaika = executeGroupedComprehensiveSearch({
      query: 'ملائكة',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    });
    const wholeMalaikat = executeGroupedComprehensiveSearch({
      query: 'ملائكت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    });
    assert.equal(wholeMalaika.scopedQueryItems[0]?.matchesCount, 6);
    assert.equal(wholeMalaikat.scopedQueryItems[0]?.matchesCount, 0);

    // 5. partial mode preserves distinct non-expanded counts
    const partialMalaikat = executeGroupedComprehensiveSearch({
      query: 'ملائكت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'partial',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    assert.equal(partialMalaikat.scopedQueryItems[0]?.matchesCount, 5);

    // 6. Protect radical-taa words بيت and موت and standalone verbs like حسنت
    const exBayt = executeGroupedComprehensiveSearch({
      query: 'بيت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const exMawt = executeGroupedComprehensiveSearch({
      query: 'موت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const exHasunat = executeGroupedComprehensiveSearch({
      query: 'حسنت',
      riwayah,
      repository: repo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const expBayt = riwayah === 'hafs' ? 24 : 27;
    assert.equal(exBayt.scopedQueryItems[0]?.matchesCount, expBayt);
    assert.equal(relOrtho.find(g => g.displayKey === 'بيت')?.totalCount, expBayt);
    assert.equal(exMawt.scopedQueryItems[0]?.matchesCount, 49);
    assert.equal(relOrtho.find(g => g.displayKey === 'موت')?.totalCount, 49);
    assert.ok(
      exHasunat.scopedEntries.every(e => !e.key.endsWith('ة')),
      'Standalone verb حسنت must not pull in حسنة'
    );
  }
});

test('Phase 3A Axis 3: VerseEndingsLab normalized verse-ending search preserves numbers, Rawiy, and exact 6,236/6,214 counts', () => {
  // 1. Level 2 & Level 1 normalizedLastWord comes from canonical source and preserves exact corpus totals
  const hafsL2 = analyzeCorpusVerseEndings(hafsCorpus);
  const warshL2 = analyzeCorpusVerseEndings(warshCorpus);
  assert.equal(hafsL2.totalVerses, 6236);
  assert.equal(hafsL2.totalClassified, 6236);
  assert.equal(hafsL2.categories.length, 145);
  assert.equal(warshL2.totalVerses, 6214);
  assert.equal(warshL2.totalClassified, 6214);
  assert.equal(warshL2.categories.length, 140);

  const fullWordConfig =
    BUILT_IN_LEVEL1_PRESETS.find(p => p.config.groupingCriterion === 'full_word_ending')?.config || {
      ...DEFAULT_LEVEL1_CONFIG,
      groupingCriterion: 'full_word_ending' as const,
    };

  const hafsL1 = analyzeCorpusLevel1WithConfig(hafsCorpus, DEFAULT_LEVEL1_CONFIG);
  const warshL1 = analyzeCorpusLevel1WithConfig(warshCorpus, DEFAULT_LEVEL1_CONFIG);
  assert.equal(hafsL1.totalVerses, 6236);
  assert.equal(hafsL1.totalUnclassified, 0);
  assert.equal(warshL1.totalVerses, 6214);
  assert.equal(warshL1.totalUnclassified, 0);

  // 2. Un-diacritized queries "العالمين" and "الرحيم" match diacritized Surah 1 endings in both Level 2 and Level 1
  for (const [label, corpus, expAlamin, expRahim] of [
    ['Hafs', hafsCorpus, [2], [1, 3]],
    ['Warsh', warshCorpus, [1], [2]],
  ] as const) {
    const s1L2 = analyzeSurahVerseEndings(corpus[0]);
    const s1L1Rawiy = analyzeSurahLevel1WithConfig(corpus[0], DEFAULT_LEVEL1_CONFIG);
    const s1L1Full = analyzeSurahLevel1WithConfig(corpus[0], fullWordConfig);

    for (const items of [s1L2.verseEndings, s1L1Rawiy.items, s1L1Full.items]) {
      assert.ok(items.every(it => Boolean(it.normalizedLastWord)), `${label}: expected normalizedLastWord from canonical source`);
      assert.deepEqual(
        items.filter(it => matchesRibbonVerseItem(it, 'العالمين')).map(it => it.verseNumber),
        expAlamin,
        `${label}: العالمين search`
      );
      assert.deepEqual(
        items.filter(it => matchesRibbonVerseItem(it, 'الرحيم')).map(it => it.verseNumber),
        expRahim,
        `${label}: الرحيم search`
      );
      assert.deepEqual(
        items.filter(it => matchesRibbonVerseItem(it, '2')).map(it => it.verseNumber),
        [2],
        `${label}: verseNumber search`
      );
      assert.deepEqual(
        items.filter(it => matchesRibbonVerseItem(it, 'ن')).map(it => it.verseNumber).length > 0,
        true,
        `${label}: Rawiy letter search`
      );
    }
  }

  // Verify exact diacritized match on Hafs 1:2 and Warsh 1:1
  const hafsS1L2 = analyzeSurahVerseEndings(hafsCorpus[0]);
  const warshS1L2 = analyzeSurahVerseEndings(warshCorpus[0]);
  assert.deepEqual(
    hafsS1L2.verseEndings.filter(it => matchesRibbonVerseItem(it, 'ٱلْعَٰلَمِينَ')).map(it => it.verseNumber),
    [2]
  );
  assert.deepEqual(
    warshS1L2.verseEndings.filter(it => matchesRibbonVerseItem(it, 'اِلْعَٰلَمِينَ')).map(it => it.verseNumber),
    [1]
  );

  // 3. corpusSearch and atlasSearch normalized matching
  const catOon = hafsL2.categories.find(c => c.pattern === 'ـُون');
  assert.ok(catOon);
  assert.equal(matchesVerseEndingText(catOon.pattern, 'ون'), true);
  assert.equal(matchesVerseEndingText(catOon.pattern, 'ـُون'), true);

  const l1FullDiacritizedConfig = {
    ...DEFAULT_LEVEL1_CONFIG,
    groupingCriterion: 'full_word_ending' as const,
    diacritics: {
      ...DEFAULT_LEVEL1_CONFIG.diacritics,
      ignoreDiacritics: false,
      preserveShortVowels: true,
      preserveMadd: true,
    },
    normalization: {
      ...DEFAULT_LEVEL1_CONFIG.normalization,
      collapseMaddAndLeen: false,
    },
  };
  const l1FullCorpus = analyzeCorpusLevel1WithConfig(hafsCorpus, l1FullDiacritizedConfig);
  const catAlamin = l1FullCorpus.categories.find(c => matchesVerseEndingText(c.label, 'العالمين'));
  assert.ok(catAlamin, 'Expected Level 1 full_word_ending corpusSearch to match العالمين');
  assert.equal(matchesVerseEndingText(catAlamin.label, 'الرحيم'), false);

  const rawiyWithPrevCfg =
    BUILT_IN_LEVEL1_PRESETS.find(p => p.config.groupingCriterion === 'rawiy_with_prev')?.config || {
      ...DEFAULT_LEVEL1_CONFIG,
      groupingCriterion: 'rawiy_with_prev' as const,
    };
  const l1RawiyPrevCorpus = analyzeCorpusLevel1WithConfig(hafsCorpus, rawiyWithPrevCfg);
  const hasOonCat = l1RawiyPrevCorpus.categories.some(
    c => matchesVerseEndingText(c.label, 'ون') || c.subSegments.some(s => matchesVerseEndingText(s.subKey, 'ون'))
  );
  assert.equal(hasOonCat, true, 'Expected Level 1 rawiy_with_prev corpusSearch to match ون');
});
