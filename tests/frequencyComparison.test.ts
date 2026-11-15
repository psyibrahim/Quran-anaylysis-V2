import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  aggregateResearchGroup,
  analyzeComparisonGroup,
  analyzeFrequencyPair,
  classifyExactNumericalRelation,
  compareAggregatedGroups,
  ComparisonWordInput,
  computeGcd,
  DEFAULT_CONSERVATIVE_POLICY,
  executeComprehensiveQuranSearch,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  makeComparisonPairKey,
  matchesExactIntegerRatio,
  ResearchFormEntry,
} from '../src/labs/wordFrequencies';

function toComparisonInputs(
  entries: ReturnType<typeof executeComprehensiveQuranSearch>['entries'],
  selectedKeys: readonly string[]
): ComparisonWordInput[] {
  const keySet = new Set(selectedKeys);
  return entries
    .filter(e => keySet.has(e.key))
    .map(e => ({
      key: e.key,
      originalForm: e.primaryOriginalForm,
      count: e.matchedCount,
      repositoryCount: e.repositoryTotalCount,
    }));
}

test('1 & 3. Selecting multiple words from search results keeps search results intact', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const searchRes = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });

  const originalKeysSnapshot = searchRes.entries.map(e => `${e.key}:${e.matchedCount}`);
  const pickedKeys = ['الله', 'والله', 'بالله', 'تالله'];
  const inputs = toComparisonInputs(searchRes.entries, pickedKeys);
  const group = analyzeComparisonGroup(inputs);

  assert.equal(group.count, 4);
  // نتائج البحث الأصلية لم تتغير إطلاقاً
  assert.deepEqual(
    searchRes.entries.map(e => `${e.key}:${e.matchedCount}`),
    originalKeysSnapshot
  );

  // تحديد جميع النتائج ثم إلغاء التحديد
  const allInputs = toComparisonInputs(
    searchRes.entries,
    searchRes.entries.map(e => e.key)
  );
  const fullGroup = analyzeComparisonGroup(allInputs);
  assert.equal(fullGroup.count, searchRes.entries.length);
  assert.equal(fullGroup.totalGroupFrequency, searchRes.totalMatchedOccurrencesCount);

  const clearedGroup = analyzeComparisonGroup([]);
  assert.equal(clearedGroup.count, 0);
  assert.equal(clearedGroup.totalGroupFrequency, 0);
});

test('2 & 3. Excluding a word and restoring it does not remove it from search results or mutate repository', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const searchRes = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });

  const initialCount = searchRes.entries.length;
  const allKeys = searchRes.entries.map(e => e.key);
  const excludedKey = 'والله';

  // إقصاء كلمة من مجموعة المقارنة
  const afterExcludeKeys = allKeys.filter(k => k !== excludedKey);
  const afterExcludeGroup = analyzeComparisonGroup(
    toComparisonInputs(searchRes.entries, afterExcludeKeys)
  );

  assert.equal(afterExcludeGroup.count, initialCount - 1);
  assert.equal(
    afterExcludeGroup.items.some(i => i.key === excludedKey),
    false
  );
  // بقاء الكلمة المستبعدة في نتائج البحث الأصلية
  assert.equal(searchRes.entries.length, initialCount);
  assert.ok(searchRes.entries.some(e => e.key === excludedKey));

  // إعادة الكلمة المستبعدة
  const restoredKeys = [...afterExcludeKeys, excludedKey];
  const restoredGroup = analyzeComparisonGroup(
    toComparisonInputs(searchRes.entries, restoredKeys)
  );
  assert.equal(restoredGroup.count, initialCount);
  assert.ok(restoredGroup.items.some(i => i.key === excludedKey));
});

test('4 & 5. Descending ranking, tie handling, differences, range, multiplier factors, and percentages', () => {
  const sample: ComparisonWordInput[] = [
    { key: 'ج', originalForm: 'ج', count: 10, repositoryCount: 10 },
    { key: 'أ', originalForm: 'أ', count: 60, repositoryCount: 60 },
    { key: 'ب1', originalForm: 'ب1', count: 15, repositoryCount: 15 },
    { key: 'ب2', originalForm: 'ب2', count: 15, repositoryCount: 15 },
  ];

  const group = analyzeComparisonGroup(sample);
  assert.equal(group.count, 4);
  assert.equal(group.totalGroupFrequency, 100);
  assert.equal(group.maxItem?.key, 'أ');
  assert.equal(group.minItem?.key, 'ج');
  assert.equal(group.rangeDifference, 50);

  // التحقق من الترتيب التنازلي والرتب المتساوية (1, 2, 2, 4)
  assert.deepEqual(
    group.items.map(i => ({ key: i.key, count: i.count, rank: i.rank })),
    [
      { key: 'أ', count: 60, rank: 1 },
      { key: 'ب1', count: 15, rank: 2 },
      { key: 'ب2', count: 15, rank: 2 },
      { key: 'ج', count: 10, rank: 4 },
    ]
  );

  const itemA = group.items[0];
  assert.equal(itemA.shareOfGroupPercent, 60);
  assert.equal(itemA.diffFromMax, 0);
  assert.equal(itemA.diffFromMin, 50);
  assert.equal(itemA.factorRelativeToMin, 6);

  const itemB1 = group.items[1];
  assert.equal(itemB1.shareOfGroupPercent, 15);
  assert.equal(itemB1.diffFromMax, 45);
  assert.equal(itemB1.diffFromMin, 5);
  assert.equal(itemB1.factorRelativeToMin, 1.5);
});

test('6. General arithmetic engine discovers equal, half/double, third/triple, quarter, fifth, higher multiples, and simple exact rational ratios', () => {
  assert.equal(computeGcd(240, 120), 120);
  assert.equal(matchesExactIntegerRatio(240, 120, 2, 1), true);

  // التساوي
  const eq = classifyExactNumericalRelation(115, 115);
  assert.equal(eq.isExact, true);
  assert.equal(eq.kind, 'equal');
  assert.equal(eq.shortBadge, '=');

  // النصف والضعف
  const half = classifyExactNumericalRelation(120, 240);
  assert.equal(half.isExact, true);
  assert.equal(half.kind, 'unit_fraction');
  assert.equal(half.shortBadge, '1/2');

  const dbl = classifyExactNumericalRelation(240, 120);
  assert.equal(dbl.isExact, true);
  assert.equal(dbl.kind, 'multiple');
  assert.equal(dbl.shortBadge, '×2');

  // الثلث وثلاثة أضعاف
  const third = classifyExactNumericalRelation(15, 45);
  assert.equal(third.isExact, true);
  assert.equal(third.kind, 'unit_fraction');
  assert.equal(third.shortBadge, '1/3');

  const triple = classifyExactNumericalRelation(45, 15);
  assert.equal(triple.isExact, true);
  assert.equal(triple.kind, 'multiple');
  assert.equal(triple.shortBadge, '×3');

  // الربع وأربعة أضعاف
  assert.equal(classifyExactNumericalRelation(25, 100).shortBadge, '1/4');
  assert.equal(classifyExactNumericalRelation(100, 25).shortBadge, '×4');

  // الخُمس وخمسة أضعاف
  assert.equal(classifyExactNumericalRelation(12, 60).shortBadge, '1/5');
  assert.equal(classifyExactNumericalRelation(60, 12).shortBadge, '×5');

  // مضاعفات وكسور أعلى (قائمة غير مغلقة: ×6، ×7، 1/7، ×12)
  const sixX = classifyExactNumericalRelation(60, 10);
  assert.equal(sixX.isExact, true);
  assert.equal(sixX.kind, 'multiple');
  assert.equal(sixX.shortBadge, '×6');

  const seventh = classifyExactNumericalRelation(7, 49);
  assert.equal(seventh.isExact, true);
  assert.equal(seventh.kind, 'unit_fraction');
  assert.equal(seventh.shortBadge, '1/7');

  const twelveX = classifyExactNumericalRelation(144, 12);
  assert.equal(twelveX.isExact, true);
  assert.equal(twelveX.kind, 'multiple');
  assert.equal(twelveX.shortBadge, '×12');

  // نسب كسرية بسيطة دقيقة (2:3 و 3:4)
  const twoThirds = classifyExactNumericalRelation(20, 30);
  assert.equal(twoThirds.isExact, true);
  assert.equal(twoThirds.kind, 'rational_ratio');
  assert.equal(twoThirds.shortBadge, '2:3');

  const threeQuarters = classifyExactNumericalRelation(24, 32);
  assert.equal(threeQuarters.isExact, true);
  assert.equal(threeQuarters.kind, 'rational_ratio');
  assert.equal(threeQuarters.shortBadge, '3:4');
});

test('7. Never marks approximate, odd-half, or large formal ratios as exact numerical relations', () => {
  // 2153 vs 1076: قريب جداً من الضعف (2152) ولكنه غير دقيق
  const pairNearDouble = analyzeFrequencyPair(
    { key: 'الله', originalForm: 'ٱللَّهُ', count: 2153, repositoryCount: 2153 },
    { key: 'نصف_تقريبي', originalForm: 'نصف_تقريبي', count: 1076, repositoryCount: 1076 }
  );
  assert.equal(pairNearDouble.exactRelation.isExact, false);
  assert.equal(pairNearDouble.exactRelation.kind, 'none');
  assert.ok(pairNearDouble.proximity);
  assert.equal(pairNearDouble.proximity.isApproximate, true);
  assert.equal(pairNearDouble.proximity.factor, 2);
  assert.equal(pairNearDouble.proximity.discrepancy, 1);

  // 7 vs 3: قسمة فردية لا تنتج نصفاً صحيحاً
  assert.equal(matchesExactIntegerRatio(3, 7, 1, 2), false);
  const oddHalf = classifyExactNumericalRelation(3, 7);
  assert.equal(oddHalf.isExact, false);
  assert.equal(oddHalf.kind, 'none');

  // 301 vs 603: لا نصف ولا ضعف صحيح
  assert.equal(matchesExactIntegerRatio(301, 603, 1, 2), false);
  assert.equal(classifyExactNumericalRelation(301, 603).isExact, false);

  // 2153 vs 240: لا علاقة عددية دقيقة
  const allahVsWallah = classifyExactNumericalRelation(2153, 240);
  assert.equal(allahVsWallah.isExact, false);
  assert.equal(allahVsWallah.kind, 'none');

  // نسب شكلية كبيرة مثل 139 : 240 تُرفض كعلاقة ذات دلالة حسابية بسيطة
  const formalLarge = classifyExactNumericalRelation(139, 240);
  assert.equal(formalLarge.isExact, false);
  assert.equal(formalLarge.kind, 'none');
  assert.equal(formalLarge.numerator, 139);
  assert.equal(formalLarge.denominator, 240);
});

test('8. Group matrix pairLookup and pairwise drill-down match bidirectionally and discover exact group relations', () => {
  const items: ComparisonWordInput[] = [
    { key: 'كلمة_1', originalForm: 'كلمة_1', count: 120, repositoryCount: 120 },
    { key: 'كلمة_2', originalForm: 'كلمة_2', count: 40, repositoryCount: 40 },
    { key: 'كلمة_3', originalForm: 'كلمة_3', count: 20, repositoryCount: 20 },
    { key: 'كلمة_4', originalForm: 'كلمة_4', count: 41, repositoryCount: 41 },
  ];
  const group = analyzeComparisonGroup(items);

  // العلاقات الدقيقة المكتشفة بين (120,40 -> ×3) و (120,20 -> ×6) و (40,20 -> ×2)
  assert.equal(group.discoveredExactRelations.length, 3);

  const pair12 = group.pairLookup.get(makeComparisonPairKey('كلمة_1', 'كلمة_2'));
  const pair21 = group.pairLookup.get(makeComparisonPairKey('كلمة_2', 'كلمة_1'));
  assert.ok(pair12 && pair21);
  assert.equal(pair12.absoluteDifference, 80);
  assert.equal(pair21.absoluteDifference, 80);
  assert.equal(pair12.exactRelation.shortBadge, '×3');
  assert.equal(pair21.exactRelation.shortBadge, '1/3');

  const pair34 = group.pairLookup.get(makeComparisonPairKey('كلمة_4', 'كلمة_3'));
  assert.ok(pair34);
  assert.equal(pair34.exactRelation.isExact, false);
  assert.equal(pair34.proximity?.isApproximate, true);
  assert.equal(pair34.proximity?.factor, 2);
});

test('9. Hafs and Warsh comparison groups remain strictly isolated', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const warshOrtho = getSharedOrthographicRepository('warsh', DEFAULT_CONSERVATIVE_POLICY);

  const hafsSearch = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });
  const warshSearch = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'warsh',
    repository: warshOrtho,
    searchMode: 'orthographic',
  });

  const hafsGroup = analyzeComparisonGroup(
    toComparisonInputs(hafsSearch.entries, ['الله', 'والله', 'بالله'])
  );
  const warshGroup = analyzeComparisonGroup(
    toComparisonInputs(warshSearch.entries, ['الله', 'والله', 'بالله'])
  );

  // التحقق من تطابق التكرارات مع كل رواية على حدة دون خلط
  assert.equal(
    hafsGroup.items.find(i => i.key === 'الله')?.count,
    hafsOrtho.recordsByKey.get('الله')?.count
  );
  assert.equal(
    warshGroup.items.find(i => i.key === 'الله')?.count,
    warshOrtho.recordsByKey.get('الله')?.count
  );
  assert.notEqual(
    hafsGroup.totalGroupFrequency,
    warshGroup.totalGroupFrequency,
    'Hafs vs Warsh comparison totals reflect isolated corpus frequencies'
  );
});

test('10. Comparison operations do not mutate repositories, levels, or policyId, and UI stays cleanly integrated without extra tabs or root statistics', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);

  const beforeGraphicTotal = hafsGraphic.totalWords;
  const beforeGraphicKeys = hafsGraphic.uniqueKeysCount;
  const beforeOrthoPolicy = hafsOrtho.policyId;
  const beforeAllahCount = hafsOrtho.recordsByKey.get('الله')?.count;

  const searchGraphic = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
  });
  analyzeComparisonGroup(
    toComparisonInputs(
      searchGraphic.entries,
      searchGraphic.entries.slice(0, 4).map(e => e.key)
    )
  );

  assert.equal(hafsGraphic.totalWords, beforeGraphicTotal);
  assert.equal(hafsGraphic.uniqueKeysCount, beforeGraphicKeys);
  assert.equal(hafsOrtho.policyId, beforeOrthoPolicy);
  assert.equal(hafsOrtho.recordsByKey.get('الله')?.count, beforeAllahCount);

  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const roomSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/ComprehensiveSearchRoom.tsx'),
    'utf8'
  );
  const compSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/frequencyComparison.ts'),
    'utf8'
  );

  // عدم إضافة تبويب جديد في WordFrequenciesLab (التبويبات الخمسة نفسها فقط)
  const tabIds = Array.from(labSrc.matchAll(/id:\s*'(overview|explorer|relations|normalization|comprehensive_search)'/g));
  assert.equal(tabIds.length, 5);

  // التحقق من البنية المصححة: طرفان/مجموعات مستقلة + بطاقات صغيرة + مقارنة المجموعات دون مصفوفة نتائج البحث الأول
  assert.ok(roomSrc.includes('data-testid="search-results-cards"'));
  assert.ok(roomSrc.includes('data-testid="group-comparison-results"'));
  assert.ok(roomSrc.includes('المجموعة أ'));
  assert.ok(roomSrc.includes('المجموعة ب (الطرف الثاني)'));
  assert.ok(roomSrc.includes('إضافة طرف مقارنة'));
  assert.ok(roomSrc.includes('تحديد الكل'));
  assert.ok(roomSrc.includes('إلغاء التحديد'));
  assert.ok(roomSrc.includes('إقصاء'));
  assert.ok(roomSrc.includes('مجموع المجموعة:'));
  assert.equal(
    roomSrc.includes('مصفوفة المقارنة الجماعية'),
    false,
    'Intra-search-results comparison matrix must not be the primary room function'
  );

  // عدم استخدام جدول داخل بطاقات نتائج البحث
  const cardsBlockStart = roomSrc.indexOf('data-testid="search-results-cards"');
  const groupSummaryStart = roomSrc.indexOf('الصيغ المكوّنة لـ');
  assert.ok(cardsBlockStart !== -1 && groupSummaryStart > cardsBlockStart);
  assert.equal(
    roomSrc.slice(cardsBlockStart, groupSummaryStart).includes('<table'),
    false,
    'Search results must use compact cards, not a table'
  );

  // عدم وجود أي إحصاء جذري
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(roomSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(compSrc), false);
});

test('11. Real Quranic workflow: 5-form Group A ("الله") compared against whole-Quran Side B ("الرحمن") and multi-group comparisons without mutating repository', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const beforeTotalWords = hafsOrtho.totalWords;
  const beforeUniqueKeys = hafsOrtho.uniqueKeysCount;

  // 1) البحث عن "الله" واختيار خمس صيغ مستقلة لبناء "المجموعة أ"
  const searchAllah = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });

  const fiveKeys = ['الله', 'بالله', 'فالله', 'والله', 'اللهم'];
  const groupAForms: ResearchFormEntry[] = fiveKeys.map(key => {
    const found = searchAllah.entries.find(e => e.key === key);
    assert.ok(found, `Expected entry ${key} in search results`);
    return {
      key: found.key,
      originalForm: found.primaryOriginalForm,
      matchedCount: found.matchedCount,
      repositoryTotalCount: found.repositoryTotalCount,
      rawFormsCount: found.rawFormsCount,
      matchedOccurrences: found.matchedOccurrences,
    };
  });

  const groupA = aggregateResearchGroup('group_a', 'المجموعة أ', groupAForms);
  assert.equal(groupA.formsCount, 5);
  assert.equal(groupA.totalCount, 2153 + 139 + 6 + 240 + 5); // 2543
  assert.equal(groupA.combinedOccurrences.length, 2543);

  // التحقق من عدم دمج المفاتيح الأصلية في المستودع إطلاقاً
  for (const key of fiveKeys) {
    assert.ok(hafsOrtho.recordsByKey.has(key), `Repository key ${key} must remain separate`);
  }
  assert.equal(hafsOrtho.recordsByKey.get('الله')?.count, 2153);
  assert.equal(hafsOrtho.recordsByKey.get('بالله')?.count, 139);
  assert.equal(hafsOrtho.recordsByKey.get('فالله')?.count, 6);
  assert.equal(hafsOrtho.recordsByKey.get('والله')?.count, 240);
  assert.equal(hafsOrtho.recordsByKey.get('اللهم')?.count, 5);
  assert.equal(hafsOrtho.totalWords, beforeTotalWords);
  assert.equal(hafsOrtho.uniqueKeysCount, beforeUniqueKeys);

  // 2) البحث في كامل المصحف عن "الرحمن" لتكوين الطرف الثاني (تُحفظ الألف الخنجرية في المفتاح الإحصائي: الرحمٰن)
  const searchRahman = executeComprehensiveQuranSearch({
    query: 'الرحمن',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });
  const rahmanEntry = searchRahman.entries.find(e => e.key === 'الرحمٰن');
  assert.ok(rahmanEntry, 'Expected الرحمٰن in whole-Quran search');
  assert.equal(rahmanEntry.matchedCount, 45);

  const sideB = aggregateResearchGroup('group_b', 'الطرف الثاني (الرحمٰن)', [
    {
      key: rahmanEntry.key,
      originalForm: rahmanEntry.primaryOriginalForm,
      matchedCount: rahmanEntry.matchedCount,
      repositoryTotalCount: rahmanEntry.repositoryTotalCount,
      rawFormsCount: rahmanEntry.rawFormsCount,
      matchedOccurrences: rahmanEntry.matchedOccurrences,
    },
  ]);
  assert.equal(sideB.formsCount, 1);
  assert.equal(sideB.totalCount, 45);

  // 3) مقارنة مجموع المجموعة أ (2543) بتكرار "الرحمٰن" (45)
  const comparison = compareAggregatedGroups([groupA, sideB]);
  assert.equal(comparison.activeGroups.length, 2);
  assert.ok(comparison.pairAnalysis);
  assert.equal(comparison.pairAnalysis.wordA.count, 2543);
  assert.equal(comparison.pairAnalysis.wordB.count, 45);
  assert.equal(comparison.pairAnalysis.absoluteDifference, 2543 - 45); // 2498
  assert.equal(comparison.pairAnalysis.exactRelation.isExact, false);
  assert.equal(comparison.pairAnalysis.exactRelation.kind, 'none');

  // 4) اختبار مقارنة مجموعة بأخرى + طرف ثالث دون فرض حد ثابت للأطراف
  const rahimEntry = executeComprehensiveQuranSearch({
    query: 'الرحيم',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  }).entries.find(e => e.key === 'الرحيم');
  assert.ok(rahimEntry);
  assert.equal(rahimEntry.matchedCount, 34);

  const groupC = aggregateResearchGroup('group_c', 'المجموعة ج (الرحمٰن + الرحيم)', [
    sideB.forms[0],
    {
      key: rahimEntry.key,
      originalForm: rahimEntry.primaryOriginalForm,
      matchedCount: rahimEntry.matchedCount,
      repositoryTotalCount: rahimEntry.repositoryTotalCount,
      rawFormsCount: rahimEntry.rawFormsCount,
      matchedOccurrences: rahimEntry.matchedOccurrences,
    },
  ]);
  assert.equal(groupC.formsCount, 2);
  assert.equal(groupC.totalCount, 79);

  const threeWay = compareAggregatedGroups([groupA, sideB, groupC]);
  assert.equal(threeWay.activeGroups.length, 3);
  assert.equal(threeWay.groupAnalysis.items[0].key, 'group_a');
});

