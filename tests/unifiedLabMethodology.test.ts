import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildGroupedFamilyTopWordsRows,
  buildWordFamilyGroups,
  compareTwoWordSelections,
  computeGroupedFrequencyDistributionSummary,
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  executeGroupedComprehensiveSearch,
  familyGroupToExplorerFormItems,
  findExtendedGroupedFrequencyRelations,
  findGroupedAyahCooccurrences,
  findGroupedFrequencyRelationsForCount,
  getSharedOrthographicRepository,
  greatestCommonDivisor,
  mergeExplorerFormItems,
  parseRelationNumericInput,
  resolveCooccurrenceOccurrences,
} from '../src/labs/wordFrequencies';
import { DEFAULT_MUSHAF_RASM_RULES, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';

test('1. Grouped distribution summary in affixes mode partitions 100% of Hafs & Warsh words without overlap', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const warshRepo = getSharedOrthographicRepository('warsh', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  for (const repo of [hafsRepo, warshRepo]) {
    const affixGroups = buildWordFamilyGroups(
      repo,
      'orthographic',
      'affixes',
      DEFAULT_ORTHOGRAPHIC_RULES
    );
    const summary = computeGroupedFrequencyDistributionSummary(affixGroups, repo.totalWords);

    const groupsSum = summary.reduce((acc, b) => acc + b.uniqueWordsCount, 0);
    const occsSum = summary.reduce((acc, b) => acc + b.totalOccurrencesCount, 0);

    assert.equal(groupsSum, affixGroups.length);
    assert.equal(occsSum, repo.totalWords);

    const topRows = buildGroupedFamilyTopWordsRows(affixGroups, repo.totalWords, 25);
    assert.equal(topRows.length, 25);
    assert.equal(topRows[0].displayKey, affixGroups[0].displayKey);
    assert.equal(topRows[0].count, affixGroups[0].totalCount);
  }
});

test('2. Explorer merged counts, raw forms, and occurrences match Relations totals identically in affixes and partial modes', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  for (const [query, expectedAffixCount, expectedPartialCount] of [
    ['آدم', 25, 30],
    ['عيسى', 25, 25],
    ['دنيا', 115, 115],
    ['ملائكة', 73, 68],
  ] as const) {
    const affixSearch = executeGroupedComprehensiveSearch({
      query,
      riwayah: 'hafs',
      repository: hafsRepo,
      searchMode: 'orthographic',
      groupingMode: 'affixes',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const affixExplorer = mergeExplorerFormItems(
      affixSearch.scopedEntries.map(entry => ({
        key: entry.key,
        count: entry.matchedCount,
        primaryRawForm: entry.primaryOriginalForm,
        record: entry.record,
        matchedOccurrences: entry.matchedOccurrences,
        matchedRawForms: entry.matchedRawForms,
      })),
      new Set()
    );

    const affixRelationsTotal = affixSearch.scopedEntries.reduce(
      (sum, e) => sum + e.matchedCount,
      0
    );
    assert.equal(affixExplorer.activeCount, affixRelationsTotal);
    assert.equal(affixExplorer.activeCount, expectedAffixCount);
    assert.equal(affixExplorer.mergedOccurrences.length, expectedAffixCount);
    assert.equal(
      affixExplorer.mergedRawForms.reduce((s, rf) => s + rf.count, 0),
      expectedAffixCount
    );

    const partialSearch = executeGroupedComprehensiveSearch({
      query,
      riwayah: 'hafs',
      repository: hafsRepo,
      searchMode: 'orthographic',
      groupingMode: 'partial',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const partialExplorer = mergeExplorerFormItems(
      partialSearch.scopedEntries.map(entry => ({
        key: entry.key,
        count: entry.matchedCount,
        primaryRawForm: entry.primaryOriginalForm,
        record: entry.record,
        matchedOccurrences: entry.matchedOccurrences,
        matchedRawForms: entry.matchedRawForms,
      })),
      new Set()
    );

    const partialRelationsTotal = partialSearch.scopedEntries.reduce(
      (sum, e) => sum + e.matchedCount,
      0
    );
    assert.equal(partialExplorer.activeCount, partialRelationsTotal);
    assert.equal(partialExplorer.activeCount, expectedPartialCount);
  }
});

test('3. Explorer form exclusion updates combined count and occurrences accurately without double counting, including mushaf_rasm & family browsing', () => {
  const warshRepo = getSharedOrthographicRepository('warsh', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const warshGroups = buildWordFamilyGroups(
    warshRepo,
    'mushaf_rasm',
    'affixes',
    undefined,
    DEFAULT_MUSHAF_RASM_RULES
  );
  const multiFormGroup = warshGroups.find(g => g.forms.length >= 2);
  assert.ok(multiFormGroup, 'Expected a multi-form group in Warsh mushaf_rasm');

  const items = familyGroupToExplorerFormItems(multiFormGroup, warshRepo);
  const fullMerged = mergeExplorerFormItems(items, new Set());
  assert.equal(fullMerged.activeCount, multiFormGroup.totalCount);

  // التحقق من ترتيب المواضع تصاعدياً في المصحف بلا تكرار
  for (let i = 1; i < fullMerged.mergedOccurrences.length; i++) {
    assert.ok(
      fullMerged.mergedOccurrences[i].id > fullMerged.mergedOccurrences[i - 1].id,
      'Occurrences must be strictly ascending and unique'
    );
  }

  // استبعاد الصيغة الأولى والتحقق من الطرح الدقيق
  const firstForm = multiFormGroup.forms[0];
  const filteredMerged = mergeExplorerFormItems(items, new Set([firstForm.key]));
  assert.equal(filteredMerged.activeCount, multiFormGroup.totalCount - firstForm.count);
  assert.equal(filteredMerged.activeFormsCount, multiFormGroup.forms.length - 1);
});

test('4. Overview, Word Explorer, and Relations share one synchronized search & grouping state in WordFrequenciesLab and TopWordsRankingCard', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const cardSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/TopWordsRankingCard.tsx'),
    'utf8'
  );

  // وجود شريط المنهجية الموحد الواحد و SearchModeControl في الأعلى ومشاركة الحالة بين الغرف الثلاث
  assert.ok(labSrc.includes('data-testid="shared-grouping-toggle"'));
  assert.ok(labSrc.includes('data-testid="explorer-quick-filter"'));
  assert.ok(labSrc.includes('data-testid="explorer-occurrences-table"'));
  assert.ok(labSrc.includes('data-testid="relations-quick-filter"'));
  assert.ok(labSrc.includes('computeGroupedFrequencyDistributionSummary'));
  assert.ok(labSrc.includes('unifiedSearch={unifiedSearch}'));
  assert.ok(labSrc.includes('groupingMode={groupingMode}'));

  // استخدام البحث المجمع الموحد داخل TopWordsRankingCard
  assert.ok(cardSrc.includes('executeGroupedComprehensiveSearch'));
  assert.ok(cardSrc.includes('التجميع الموحد'));

  // الحفاظ على حظر الإحصاء الجذري
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(cardSrc), false);
});

test('5. Forms expose sibling X exclusion controls and word-click Quran occurrences popup modal across all rooms', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const cardSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/TopWordsRankingCard.tsx'),
    'utf8'
  );
  const modalSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/FormOccurrencesModal.tsx'),
    'utf8'
  );

  // ربط النافذة المنبثقة لعرض الآيات والمواضع دون مغادرة المختبر
  assert.ok(labSrc.includes('<FormOccurrencesModal'));
  assert.ok(labSrc.includes('openFormOccurrencesModal('));
  assert.ok(labSrc.includes('onOpenFormOccurrences={openFormOccurrencesModal}'));
  assert.ok(cardSrc.includes('onOpenFormOccurrences('));

  // وجود علامة X لإقصاء كل صيغة بجانب زر عرض المواضع (دون تداخل button داخل button)
  assert.ok(labSrc.includes('aria-label={included ? `إقصاء ${item.key}` : `استعادة ${item.key}`}'));
  assert.ok(labSrc.includes('aria-label={included ? `إقصاء ${entry.key}` : `استعادة ${entry.key}`}'));
  assert.ok(labSrc.includes('<X className="w-3.5 h-3.5" />'));
  assert.ok(labSrc.includes('<X className="w-3 h-3" />'));

  // تحقق من مكونات نافذة المواضع وتظليل الآيات القرآنية الحقيقية
  assert.ok(modalSrc.includes('getRawCorpusForRiwayah(riwayah)'));
  assert.ok(modalSrc.includes('tokenizeAyah('));
  assert.ok(modalSrc.includes('data-testid="form-occurrences-modal-body"'));
  assert.equal(/جذر|إحصاء جذري/i.test(modalSrc), false);
});

test('6. Extended frequency criteria: multipliers/divisors, optional tolerance, complement sum, ayah co-occurrence, and two-word GCD ratio', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  // أ. المضاعفات والأجزاء الصحيحة + التقريب الاختياري
  const tripleRes = findExtendedGroupedFrequencyRelations({
    repository: hafsRepo,
    targetCount: 25,
    criterion: 'ratio',
    ratioDirection: 'multiply',
    ratioFactor: 3,
    tolerance: 0,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(tripleRes.expectedCount, 75);
  assert.ok(tripleRes.matches.every(m => m.group.totalCount === 75 && m.delta === 0));

  const strictThirdFail = findExtendedGroupedFrequencyRelations({
    repository: hafsRepo,
    targetCount: 25,
    criterion: 'ratio',
    ratioDirection: 'divide',
    ratioFactor: 3,
    tolerance: 0,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(strictThirdFail.expectedCount, null);
  assert.equal(strictThirdFail.matches.length, 0);

  const tolerantThird = findExtendedGroupedFrequencyRelations({
    repository: hafsRepo,
    targetCount: 25,
    criterion: 'ratio',
    ratioDirection: 'divide',
    ratioFactor: 3,
    tolerance: 1,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(tolerantThird.expectedCount, 8);
  assert.ok(tolerantThird.matches.length > 0);
  assert.ok(
    tolerantThird.matches.every(
      m => Math.abs(m.group.totalCount - 25 / 3) <= 1
    )
  );

  // ب. التكامل الترددي (25 + 89 = 114)
  const complementRes = findExtendedGroupedFrequencyRelations({
    repository: hafsRepo,
    targetCount: 25,
    criterion: 'complement',
    complementTarget: 114,
    tolerance: 0,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(complementRes.expectedCount, 89);
  assert.ok(complementRes.matches.every(m => m.group.totalCount === 89));

  // ج. التقارب الترددي بهامش محدود (±2 حول 25)
  const nearRes = findExtendedGroupedFrequencyRelations({
    repository: hafsRepo,
    targetCount: 25,
    criterion: 'near',
    tolerance: 2,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.ok(nearRes.matches.length > 0);
  assert.ok(nearRes.matches.every(m => Math.abs(m.group.totalCount - 25) <= 2));
  assert.equal(Math.abs(nearRes.matches[0].delta), 0);

  // د. الاقتران في الآيات المشتركة ومقارنة كلمتين (آدم 25 <-> عيسى 25، مشتركان في آل عمران 59)
  const adamSearch = executeGroupedComprehensiveSearch({
    query: 'آدم',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const isaSearch = executeGroupedComprehensiveSearch({
    query: 'عيسى',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const adamOccs = adamSearch.scopedEntries.flatMap(e => e.matchedOccurrences);
  const isaOccs = isaSearch.scopedEntries.flatMap(e => e.matchedOccurrences);

  const cooc = findGroupedAyahCooccurrences({
    repository: hafsRepo,
    targetOccurrences: adamOccs,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: new Set(adamSearch.scopedEntries.map(e => e.key)),
    excludeCommonParticles: true,
    sortBy: 'shared_count',
  });
  assert.ok(cooc.targetAyahsCount >= 24);
  const isaCooc = cooc.matches.find(m => m.group.displayKey === 'عيسى');
  assert.ok(isaCooc && isaCooc.sharedAyahsCount >= 1);

  const sharedModalOccs = resolveCooccurrenceOccurrences(
    hafsRepo,
    adamOccs,
    isaCooc.group,
    isaCooc.sharedAyahKeys
  );
  assert.ok(
    sharedModalOccs.some(o => o.surah === 3 && o.ayah === 59),
    'Shared ayahs must highlight occurrences in 3:59'
  );

  // هـ. مقارنة كلمتين وحساب القاسم المشترك الأعظم والنسبة المختزلة
  const comparison = compareTwoWordSelections(adamOccs, isaOccs);
  assert.equal(comparison.countA, 25);
  assert.equal(comparison.countB, 25);
  assert.equal(comparison.ratioA, 1);
  assert.equal(comparison.ratioB, 1);
  assert.equal(comparison.difference, 0);
  assert.ok(comparison.sharedAyahsCount >= 1);
  assert.equal(greatestCommonDivisor(50, 75), 25);
});

test('7. WordFrequenciesLab exposes expanded relation criteria controls cleanly without root statistics', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const groupingSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/wordFamilyGrouping.ts'),
    'utf8'
  );

  const infoModalSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/CooccurrenceRatioInfoModal.tsx'),
    'utf8'
  );

  assert.ok(labSrc.includes('data-testid="relations-criterion-bar"'));
  assert.ok(labSrc.includes('data-testid="relations-parameter-strip"'));
  assert.ok(labSrc.includes('data-testid="relations-cooccurrence-table"'));
  assert.ok(labSrc.includes('data-testid="relations-compare-panel"'));
  assert.ok(labSrc.includes('data-testid="cooccurrence-ratio-info-trigger"'));
  assert.ok(labSrc.includes('<CooccurrenceRatioInfoModal'));
  assert.ok(infoModalSrc.includes('ما معنى أن نسبة التلازم هناك نسبتين؟ ولماذا ليس هناك نسبة واحدة؟'));
  assert.ok(infoModalSrc.includes('data-testid="cooccurrence-ratio-info-modal-body"'));
  assert.ok(labSrc.includes('مضاعف / جزء'));
  assert.ok(labSrc.includes('تكامل (+)'));
  assert.ok(labSrc.includes('تقارب (±)'));
  assert.ok(labSrc.includes('اقتران الآيات'));
  assert.ok(labSrc.includes('مقارنة كلمتين'));
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(groupingSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(infoModalSrc), false);
});

test('8. Frequency Relations supports direct numeric input (ASCII & Arabic-Indic digits) to list matching words', () => {
  assert.equal(parseRelationNumericInput('25'), 25);
  assert.equal(parseRelationNumericInput('  114 '), 114);
  assert.equal(parseRelationNumericInput('٢٥'), 25);
  assert.equal(parseRelationNumericInput('٠'), 0);
  assert.equal(parseRelationNumericInput('آدم'), null);
  assert.equal(parseRelationNumericInput('25آدم'), null);
  assert.equal(parseRelationNumericInput(''), null);

  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const direct25 = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: 25,
    relationType: 'equal',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: undefined,
  });

  assert.equal(direct25.expectedCount, 25);
  assert.ok(direct25.matches.length >= 2);
  assert.ok(direct25.matches.every(g => g.totalCount === 25));
  assert.ok(direct25.matches.some(g => g.displayKey === 'ءادم' || g.displayKey === 'آدم'));
  assert.ok(direct25.matches.some(g => g.displayKey === 'عيسى'));

  const labSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  assert.ok(labSrc.includes('parseRelationNumericInput'));
  assert.ok(labSrc.includes('isNumericRelationMode'));
  assert.ok(labSrc.includes('relations-numeric-banner'));
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
});

test('9. Relations form modal supports excluding and restoring individual occurrence results inside clicked forms', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const modalSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/FormOccurrencesModal.tsx'),
    'utf8'
  );

  assert.ok(labSrc.includes('excludedRelationOccurrenceIds'));
  assert.ok(labSrc.includes('excludedCompareOccurrenceIds'));
  assert.ok(labSrc.includes('onToggleExcludeOccurrences={'));
  assert.ok(labSrc.includes('onClearExcludedOccurrences={'));
  assert.ok(modalSrc.includes('onToggleExcludeOccurrences'));
  assert.ok(modalSrc.includes('إقصاء هذه النتيجة'));
  assert.ok(modalSrc.includes('استعادة هذه النتيجة'));
  assert.ok(modalSrc.includes('استعادة الكل'));
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(modalSrc), false);
});
