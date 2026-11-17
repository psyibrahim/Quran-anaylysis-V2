import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  resolveComparisonTargetVerses,
} from '../src/search';
import {
  buildEffectiveRepositoryWithExclusions,
  buildModalFormBreakdown,
  buildTopWordsDisplayRows,
  buildWordFamilyGroups,
  compareTwoWordSelections,
  computeGroupedFrequencyDistributionSummary,
  createEmptySessionExclusions,
  DEFAULT_CONSERVATIVE_POLICY,
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  executeGroupedComprehensiveSearch,
  familyGroupToExplorerFormItems,
  findGroupedAyahCooccurrences,
  findGroupedFrequencyRelationsForCount,
  getOccurrencesForKey,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  mergeExplorerFormItems,
  restoreScopeInSessionExclusions,
  toggleExcludedKeyInSession,
  toggleExcludedRawFormInSession,
} from '../src/labs/wordFrequencies';

const engine = getSharedSearchEngine();
const hafsCorpus = engine.getCorpus('hafs') as any;
const warshCorpus = engine.getCorpus('warsh') as any;

test('1. WordComparatorLab direct verses: single variant opens ONLY matching verses for that variant, not the whole group', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب / كتب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );

  const item0Variants = report.singleStats[0].items![0].variants;
  const targetVariant = item0Variants[0];
  assert.ok(targetVariant && targetVariant.count > 0);

  const variantVerses = resolveComparisonTargetVerses(report, {
    kind: 'variant',
    groupIndex: 0,
    itemIndex: 0,
    surfaceClean: targetVariant.surfaceClean,
    queryText: 'كتاب',
  });

  assert.equal(variantVerses.totalMatches, targetVariant.count);
  assert.ok(variantVerses.totalAyahs > 0);
  assert.ok(
    variantVerses.totalMatches < report.singleStats[0].totalMatches!,
    'Clicking a single variant must NOT return the entire group matches'
  );

  for (const entry of variantVerses.verses) {
    assert.ok(entry.ayah.surahName.length > 0);
    assert.ok(entry.ayah.verseNumber > 0);
    assert.ok(entry.ayah.textUthmani.length > 0);
    assert.ok(entry.highlightSpans.length >= 1);
    for (const occ of entry.occurrences) {
      assert.equal(occ.groupIndex, 0);
      assert.equal(occ.itemIndex, 0);
      assert.equal(occ.tokenClean, targetVariant.surfaceClean);
    }
  }

  // Clicking sub-item (itemIndex: 1 = 'كتب') returns strictly item 1's 23 matches
  const item1Verses = resolveComparisonTargetVerses(report, {
    kind: 'item',
    groupIndex: 0,
    itemIndex: 1,
    queryText: 'كتب',
  });
  assert.equal(item1Verses.totalMatches, 23);
  assert.equal(item1Verses.totalAyahs, 21);

  // Clicking the group itself returns the group's full 70 matches across 67 ayahs
  const groupVerses = resolveComparisonTargetVerses(report, {
    kind: 'group',
    groupIndex: 0,
    queryText: 'كتاب / كتب',
  });
  assert.equal(groupVerses.totalMatches, 70);
  assert.equal(groupVerses.totalAyahs, 67);
});

test('2. WordComparatorLab direct verses: multi-word phrase matches ONLY consecutive complete phrases with full phrase highlight span', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله / بسم الله الرحمن الرحيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );

  const phraseItemRes = resolveComparisonTargetVerses(report, {
    kind: 'item',
    groupIndex: 0,
    itemIndex: 1,
    queryText: 'بسم الله الرحمن الرحيم',
  });

  assert.equal(phraseItemRes.hasPhraseMatches, true);
  assert.equal(phraseItemRes.totalMatches, 2);
  assert.deepEqual(
    phraseItemRes.verses.map(v => `${v.ayah.surahNumber}:${v.ayah.verseNumber}`),
    ['1:1', '27:30']
  );

  for (const v of phraseItemRes.verses) {
    assert.equal(v.matchCount, 1);
    assert.equal(v.highlightSpans.length, 1);
    const span = v.highlightSpans[0];
    const highlightedSlice = v.ayah.textUthmani.slice(span.rawStart, span.rawEnd);
    assert.ok(
      highlightedSlice.includes('بِسْمِ') && highlightedSlice.includes('ٱلرَّحِيمِ'),
      `Phrase highlight span must cover the entire contiguous phrase, got: "${highlightedSlice}"`
    );
  }
});

test('3. WordComparatorLab direct verses: multiple occurrences in the same ayah are ALL preserved and highlighted', () => {
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الله'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );

  const variantRes = resolveComparisonTargetVerses(report, {
    kind: 'variant',
    groupIndex: 0,
    itemIndex: 0,
    surfaceClean: report.singleStats[0].variants![0].surfaceClean,
  });

  const multiInOneAyah = variantRes.verses.filter(v => v.matchCount > 1);
  assert.ok(
    multiInOneAyah.length > 10,
    'Should find ayahs with multiple occurrences of الله in the same ayah'
  );
  for (const entry of multiInOneAyah) {
    assert.equal(
      entry.highlightSpans.length,
      entry.matchCount,
      'Every occurrence in the same ayah must produce a distinct highlight span'
    );
    const totalMatchesCheck = variantRes.verses.reduce((s, v) => s + v.matchCount, 0);
    assert.equal(totalMatchesCheck, variantRes.totalMatches);
  }
});

test('4. WordComparatorLab direct verses: respects active reading (Hafs vs Warsh), match scope, and exclusions', () => {
  const hafsPhrase = computeUnifiedWordComparison(
    hafsCorpus,
    ['بسم الله الرحمن الرحيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const warshPhrase = computeUnifiedWordComparison(
    warshCorpus,
    ['بسم الله الرحمن الرحيم'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'warsh'
  );

  const hafsDirect = resolveComparisonTargetVerses(hafsPhrase, {
    kind: 'group',
    groupIndex: 0,
    queryText: 'بسم الله الرحمن الرحيم',
  });
  const warshDirect = resolveComparisonTargetVerses(warshPhrase, {
    kind: 'group',
    groupIndex: 0,
    queryText: 'بسم الله الرحمن الرحيم',
  });
  assert.equal(hafsDirect.totalMatches, 2);
  assert.equal(warshDirect.totalMatches, 1);

  // Respects variant exclusions in active report
  const baseKitab = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs'
  );
  const firstVariant = baseKitab.singleStats[0].variants![0];
  const excludedReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['كتاب'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [`group:0:item:0::${firstVariant.surfaceClean}`],
    []
  );
  const excludedVariantRes = resolveComparisonTargetVerses(excludedReport, {
    kind: 'variant',
    groupIndex: 0,
    itemIndex: 0,
    surfaceClean: firstVariant.surfaceClean,
  });
  assert.equal(excludedVariantRes.totalMatches, 0);
  const remainingGroupRes = resolveComparisonTargetVerses(excludedReport, {
    kind: 'group',
    groupIndex: 0,
    queryText: 'كتاب',
  });
  assert.equal(remainingGroupRes.totalMatches, 47 - firstVariant.count);
});

test('5. WordFrequenciesLab session exclusions: single-word exclusion inside a multi-word form & family group updates ALL metrics and preserves sibling words', () => {
  const baseRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const baseWordsSnapshot = baseRepo.totalWords;
  const baseKeysSnapshot = baseRepo.uniqueKeysCount;

  // Test A: Excluding one exact Quranic rawText inside a single statistical key with multiple distinct rawForms
  const multiRawRecord = baseRepo.sortedByCountDesc.find(
    r => r.rawForms.length >= 2 && r.count >= 10 && r.count <= 200
  )!;
  assert.ok(multiRawRecord, 'Expected a record with multiple distinct Quranic rawText words');
  const malikOccs = getOccurrencesForKey(baseRepo, multiRawRecord.key);
  assert.ok(malikOccs.length > 0);
  const initialBreakdown = buildModalFormBreakdown(baseRepo, malikOccs);
  assert.equal(initialBreakdown.forms.length, 1);
  assert.ok(initialBreakdown.forms[0].words.length >= 2, 'Key must contain multiple exact Quranic rawText words');

  const excludedSingleRawWord = initialBreakdown.forms[0].words[0];
  const siblingRawWord = initialBreakdown.forms[0].words[1];

  let exclusions = toggleExcludedRawFormInSession(
    createEmptySessionExclusions(),
    excludedSingleRawWord.rawText
  );

  // Check modal breakdown reflects exclusion of ONLY that exact rawText word
  const afterRawBreakdown = buildModalFormBreakdown(baseRepo, malikOccs, exclusions);
  assert.equal(
    afterRawBreakdown.activeOccurrencesCount,
    initialBreakdown.totalOccurrencesCount - excludedSingleRawWord.totalCount
  );
  const updatedFormRow = afterRawBreakdown.forms[0];
  const excludedWordRow = updatedFormRow.words.find(w => w.rawText === excludedSingleRawWord.rawText)!;
  const siblingWordRow = updatedFormRow.words.find(w => w.rawText === siblingRawWord.rawText)!;
  assert.equal(excludedWordRow.isExcluded, true);
  assert.equal(excludedWordRow.activeCount, 0);
  assert.equal(siblingWordRow.isExcluded, false);
  assert.equal(siblingWordRow.activeCount, siblingRawWord.totalCount, 'Sibling rawText inside the same form must stay untouched');

  // Check effective repository updated globally
  const effectiveAfterRaw = buildEffectiveRepositoryWithExclusions(baseRepo, exclusions);
  assert.equal(
    effectiveAfterRaw.totalWords,
    baseWordsSnapshot - excludedSingleRawWord.totalCount
  );
  const effectiveMalikRecord = effectiveAfterRaw.recordsByKey.get(multiRawRecord.key)!;
  assert.equal(
    effectiveMalikRecord.count,
    malikOccs.length - excludedSingleRawWord.totalCount
  );
  assert.equal(
    effectiveMalikRecord.rawForms.some(rf => rf.rawText === excludedSingleRawWord.rawText),
    false,
    'Excluded single word must disappear completely from repository record rawForms'
  );
  assert.equal(
    effectiveMalikRecord.rawForms.find(rf => rf.rawText === siblingRawWord.rawText)?.count,
    siblingRawWord.totalCount
  );

  // Test B: Excluding ONE form key from a multi-form family group ('عيسى' / 'آدم' / 'الله')
  const baseFamilies = buildWordFamilyGroups(baseRepo, 'orthographic', 'affixes', DEFAULT_ORTHOGRAPHIC_RULES);
  const multiFormFamily = baseFamilies.find(g => g.forms.length >= 3 && g.totalCount >= 20 && g.totalCount <= 200)!;
  assert.ok(multiFormFamily, 'Expected a multi-form family group with >= 3 forms');

  const targetFormToExclude = multiFormFamily.forms[multiFormFamily.forms.length - 1];
  const keptSiblingForm = multiFormFamily.forms[0];
  assert.notEqual(targetFormToExclude.key, keptSiblingForm.key);

  const keyExclusions = toggleExcludedKeyInSession(
    createEmptySessionExclusions(),
    targetFormToExclude.key
  );
  const effectiveRepoAfterKey = buildEffectiveRepositoryWithExclusions(baseRepo, keyExclusions);

  // Dependent computations recalculate immediately from effectiveRepoAfterKey:
  const effectiveFamilies = buildWordFamilyGroups(
    effectiveRepoAfterKey,
    'orthographic',
    'affixes',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const effectiveSummary = computeGroupedFrequencyDistributionSummary(
    effectiveFamilies,
    effectiveRepoAfterKey.totalWords
  );
  assert.equal(
    effectiveSummary.reduce((s, b) => s + b.totalOccurrencesCount, 0),
    effectiveRepoAfterKey.totalWords
  );

  // TopWords display rows across ALL 3 modes recalculate accurately
  for (const mode of ['grouped_families', 'repository_keys', 'raw_forms'] as const) {
    const rows = buildTopWordsDisplayRows(effectiveRepoAfterKey, {
      limit: 100,
      groupingEnabled: false,
      customGroups: [],
      breakdownMode: mode,
      familyGroups: effectiveFamilies,
    });
    assert.ok(rows.length > 0);
    if (mode === 'repository_keys') {
      assert.equal(
        rows.some(r => r.sourceRecordKey === targetFormToExclude.key),
        false,
        'Excluded key must never appear in repository_keys TopWords'
      );
    }
  }

  // Explorer search & merged summary exclude the single form while keeping sibling forms
  const explorerSearch = executeGroupedComprehensiveSearch({
    query: multiFormFamily.displayKey,
    riwayah: 'hafs',
    repository: effectiveRepoAfterKey,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(
    explorerSearch.scopedEntries.some(e => e.key === targetFormToExclude.key),
    false,
    'Excluded form must disappear from Explorer comprehensive search'
  );
  assert.equal(
    explorerSearch.scopedEntries.some(e => e.key === keptSiblingForm.key),
    true,
    'Sibling forms must remain intact in Explorer comprehensive search'
  );

  const matchingEffectiveFamily = effectiveFamilies.find(g => g.id === multiFormFamily.id)!;
  assert.equal(
    matchingEffectiveFamily.totalCount,
    multiFormFamily.totalCount - targetFormToExclude.count
  );
  const mergedExplorer = mergeExplorerFormItems(
    familyGroupToExplorerFormItems(matchingEffectiveFamily, effectiveRepoAfterKey),
    new Set<string>()
  );
  assert.equal(mergedExplorer.activeCount, multiFormFamily.totalCount - targetFormToExclude.count);

  // Relations (numeric equal + cooccurrence + two-word compare) reflect the exclusion immediately
  const relNumeric = findGroupedFrequencyRelationsForCount({
    repository: effectiveRepoAfterKey,
    targetCount: matchingEffectiveFamily.totalCount,
    relationType: 'equal',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.ok(
    relNumeric.matches.some(g => g.id === matchingEffectiveFamily.id),
    'Relations numeric results must reflect updated family count immediately'
  );

  const coocc = findGroupedAyahCooccurrences({
    repository: effectiveRepoAfterKey,
    targetOccurrences: getOccurrencesForKey(effectiveRepoAfterKey, keptSiblingForm.key),
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: new Set([keptSiblingForm.key]),
  });
  assert.equal(
    coocc.matches.some(m => m.group.forms.some(f => f.key === targetFormToExclude.key)),
    false,
    'Excluded single word/form must not appear in co-occurrence matches'
  );

  const twoWord = compareTwoWordSelections(
    getOccurrencesForKey(effectiveRepoAfterKey, keptSiblingForm.key),
    getOccurrencesForKey(effectiveRepoAfterKey, targetFormToExclude.key)
  );
  assert.equal(twoWord.countB, 0);

  // Restoration restores EVERY metric identically & canonical baseRepo never mutated
  const restoredExclusions = restoreScopeInSessionExclusions(
    keyExclusions,
    [targetFormToExclude.key],
    [],
    []
  );
  const restoredRepo = buildEffectiveRepositoryWithExclusions(baseRepo, restoredExclusions);
  assert.equal(restoredRepo.totalWords, baseWordsSnapshot);
  assert.equal(restoredRepo.uniqueKeysCount, baseKeysSnapshot);
  assert.equal(baseRepo.totalWords, baseWordsSnapshot);
  assert.equal(baseRepo.uniqueKeysCount, baseKeysSnapshot);

  const restoredFamilies = buildWordFamilyGroups(
    restoredRepo,
    'orthographic',
    'affixes',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const restoredFamily = restoredFamilies.find(g => g.id === multiFormFamily.id)!;
  assert.equal(restoredFamily.totalCount, multiFormFamily.totalCount);
  assert.equal(restoredFamily.forms.length, multiFormFamily.forms.length);
});

test('6. Exact identity isolation: excluding one word does NOT exclude partial substring matches or other readings', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const warshGraphic = getSharedGraphicRepository('warsh');
  const warshBeforeTotal = warshGraphic.totalWords;

  // Exclude exact raw word 'آدَمُ' (if present) or 'ءَادَمَ' — verify partial-similar word 'ءَادَمُ' or 'ءَادَمِ' is NOT excluded
  const adamRecord = hafsRepo.recordsByKey.get('ءادم');
  assert.ok(adamRecord && adamRecord.rawForms.length >= 2);
  const firstRaw = adamRecord.rawForms[0].rawText;
  const secondRaw = adamRecord.rawForms[1].rawText;
  assert.notEqual(firstRaw, secondRaw);

  const exclusions = toggleExcludedRawFormInSession(createEmptySessionExclusions(), firstRaw);
  const effective = buildEffectiveRepositoryWithExclusions(hafsRepo, exclusions);

  const updatedAdam = effective.recordsByKey.get('ءادم')!;
  assert.equal(updatedAdam.count, adamRecord.count - adamRecord.rawForms[0].count);
  assert.equal(updatedAdam.rawForms.some(rf => rf.rawText === firstRaw), false);
  assert.equal(updatedAdam.rawForms.find(rf => rf.rawText === secondRaw)?.count, adamRecord.rawForms[1].count);

  // Other reading (Warsh) and canonical Hafs repo stay untouched
  assert.equal(hafsRepo.recordsByKey.get('ءادم')?.count, adamRecord.count);
  assert.equal(warshGraphic.totalWords, warshBeforeTotal);
});

test('7. UI wiring assertions for direct verses modal in WordComparatorLab and single-word session exclusions in WordFrequenciesLab', () => {
  const rootDir = process.cwd();
  const comparatorSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/components/WordComparatorLab.tsx'),
    'utf8'
  );
  const modalSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/FormOccurrencesModal.tsx'),
    'utf8'
  );
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const cardSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/TopWordsRankingCard.tsx'),
    'utf8'
  );

  // WordComparatorLab direct modal checks
  assert.ok(comparatorSrc.includes('resolveComparisonTargetVerses'));
  assert.ok(comparatorSrc.includes('data-testid="word-comparator-direct-verses-modal"'));
  assert.ok(comparatorSrc.includes('data-testid="word-comparator-direct-verses-body"'));
  assert.ok(comparatorSrc.includes("kind: 'variant'"));
  assert.ok(comparatorSrc.includes("kind: 'item'"));
  assert.ok(comparatorSrc.includes("kind: 'group'"));

  // WordFrequenciesLab session exclusions checks
  assert.ok(modalSrc.includes('data-testid="modal-forms-table"'));
  assert.ok(modalSrc.includes('onToggleExcludeKey'));
  assert.ok(modalSrc.includes('onToggleExcludeRawForm'));
  assert.ok(labSrc.includes('buildEffectiveRepositoryWithExclusions'));
  assert.ok(labSrc.includes('data-testid="session-exclusions-bar"'));
  assert.ok(cardSrc.includes('baseRepository'));
  assert.ok(cardSrc.includes('baseFamilyGroups'));
});
