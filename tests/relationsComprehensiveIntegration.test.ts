import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  DEFAULT_RELATION_REGISTRY,
  executeComprehensiveQuranSearch,
  executeGroupedComprehensiveSearch,
  filterComprehensiveEntriesByGroupingMode,
  findFrequencyRelationsForCount,
  findGroupedFrequencyRelationsForCount,
  getSharedOrthographicRepository,
  verifyRepositoryIntegrity,
} from '../src/labs/wordFrequencies';
import { DEFAULT_MUSHAF_RASM_RULES, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';

test('1. DEFAULT_LAB_ORTHOGRAPHIC_POLICY matches the exact 6-axis default specification and produces valid Hafs & Warsh repositories', () => {
  assert.deepEqual(DEFAULT_LAB_ORTHOGRAPHIC_POLICY, {
    alefPolicy: 'all_alefs',
    hamzaSeatPolicy: 'merge_to_carrier_unsafe',
    taaMarbutaPolicy: 'separate',
    yaaPolicy: 'warsh_yeh_barree_only',
    daggerAlifPolicy: 'contextual_alif',
    smallLettersPolicy: 'strip_terminal_sila_keep_medial',
  });

  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const warshRepo = getSharedOrthographicRepository('warsh', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  assert.equal(verifyRepositoryIntegrity(hafsRepo).isValid, true);
  assert.equal(verifyRepositoryIntegrity(warshRepo).isValid, true);
  assert.equal(hafsRepo.totalWords, 77430);
  assert.equal(warshRepo.totalWords, 77425);
});

test('2. Frequency relations compute strictly from comprehensive search totals and update accurately under quick form filtering', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const searchRes = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  assert.ok(searchRes.entries.length > 1);
  const totalFromEntries = searchRes.entries.reduce((sum, e) => sum + e.matchedCount, 0);
  assert.equal(totalFromEntries, searchRes.totalMatchedOccurrencesCount);

  // التحقق من علاقة النصف على مجموع فردي (2557 فردي -> null بلا تقريب)
  const oddHalf = findFrequencyRelationsForCount(
    hafsRepo,
    totalFromEntries,
    'half',
    new Set(searchRes.entries.map(e => e.key)),
    DEFAULT_RELATION_REGISTRY
  );
  if (totalFromEntries % 2 !== 0) {
    assert.equal(oddHalf.expectedCount, null);
    assert.equal(oddHalf.matches.length, 0);
  }

  // تصفية سريعة: اختيار صيغ محددة ذات مجموع زوجي والتحقق من دقة التساوي والنصف والضعف
  const pairEntries = searchRes.entries.filter(e => e.matchedCount % 2 === 0).slice(0, 2);
  assert.ok(pairEntries.length >= 1);
  const filteredTotal = pairEntries.reduce((sum, e) => sum + e.matchedCount, 0);
  const excludedSet = new Set(pairEntries.map(e => e.key));

  const eqRes = findFrequencyRelationsForCount(hafsRepo, filteredTotal, 'equal', excludedSet);
  const halfRes = findFrequencyRelationsForCount(hafsRepo, filteredTotal, 'half', excludedSet);
  const doubleRes = findFrequencyRelationsForCount(hafsRepo, filteredTotal, 'double', excludedSet);

  assert.equal(eqRes.expectedCount, filteredTotal);
  assert.ok(eqRes.matches.every(m => m.count === filteredTotal && !excludedSet.has(m.key)));
  assert.equal(halfRes.expectedCount, filteredTotal / 2);
  assert.ok(halfRes.matches.every(m => m.count === filteredTotal / 2));
  assert.equal(doubleRes.expectedCount, filteredTotal * 2);
  assert.ok(doubleRes.matches.every(m => m.count === filteredTotal * 2));
});

test('3. WordFrequenciesLab integrates unifiedSearch, grouping toggle, and inline forms table in Relations with ComprehensiveSearchRoom removed', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const groupingSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/wordFamilyGrouping.ts'),
    'utf8'
  );

  // مشاركة حالة البحث الموحد والسياسة الافتراضية الجديدة والتحقق من محو الغرفة المستقلة تماماً
  assert.ok(labSrc.includes('DEFAULT_LAB_ORTHOGRAPHIC_POLICY'));
  assert.ok(labSrc.includes('const unifiedSearch = useUnifiedSearchState'));
  assert.equal(
    fs.existsSync(
      path.resolve(rootDir, 'src/labs/wordFrequencies/components/ComprehensiveSearchRoom.tsx')
    ),
    false
  );
  assert.equal(labSrc.includes('ComprehensiveSearchRoom'), false);
  assert.equal(labSrc.includes('comprehensive_search'), false);

  // استخدام البحث الشامل وتجميع اللواصق والضمائر والمبدل السريع والجدول البسيط
  assert.ok(labSrc.includes('executeGroupedComprehensiveSearch'));
  assert.ok(labSrc.includes('findGroupedFrequencyRelationsForCount'));
  assert.ok(labSrc.includes('data-testid="relations-quick-filter"'));
  assert.ok(labSrc.includes('data-testid="relations-grouping-toggle"'));
  assert.ok(labSrc.includes('data-testid="relations-results-table"'));
  assert.ok(labSrc.includes('الكلمة بلواصقها وضمائرها'));
  assert.ok(labSrc.includes('الاحتواء الجزئي'));
  assert.ok(labSrc.includes('<SearchModeControl'));

  // الحفاظ على بساطة قسم العلاقات دون نقل أطراف المقارنة المتعددة
  const relationsStart = labSrc.indexOf('data-testid="relations-section"');
  const normalizationStart = labSrc.indexOf("{activeSection === 'normalization'");
  assert.ok(relationsStart !== -1 && normalizationStart > relationsStart);
  const relationsBlock = labSrc.slice(relationsStart, normalizationStart);
  assert.equal(relationsBlock.includes('إضافة طرف مقارنة'), false);
  assert.equal(relationsBlock.includes('المجموعة ب'), false);

  // الحفاظ على حظر الإحصاء الجذري
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(groupingSrc), false);
});

test('4. Bidirectional word-family symmetry: آدم <-> عيسى (25) & دنيا <-> آخرة (115) in affixes mode without partial bleed', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const initialKeysCount = hafsRepo.uniqueKeysCount;
  const initialTotalWords = hafsRepo.totalWords;

  // البحث عن «آدم» بمنهج اللواصق والضمائر
  const adamRaw = executeComprehensiveQuranSearch({
    query: 'آدم',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const adamAffixEntries = filterComprehensiveEntriesByGroupingMode(
    adamRaw.entries,
    'آدم',
    'affixes',
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const adamPartialEntries = filterComprehensiveEntriesByGroupingMode(
    adamRaw.entries,
    'آدم',
    'partial',
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );

  // في اللواصق: ٢٥ فقط (استبعاد نادمين/النادمين)، وفي الاحتواء الجزئي: ٣٠
  const adamAffixTotal = adamAffixEntries.reduce((s, e) => s + e.matchedCount, 0);
  const adamPartialTotal = adamPartialEntries.reduce((s, e) => s + e.matchedCount, 0);
  assert.equal(adamAffixTotal, 25);
  assert.equal(adamPartialTotal, 30);
  assert.equal(adamAffixEntries.some(e => e.key === 'نادمين' || e.key === 'النادمين'), false);

  // مطابقة ترددية من «آدم» يجب أن تُظهر «عيسى» بتردد ٢٥ وصيغه الأربع
  const adamMatches = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: adamAffixTotal,
    relationType: 'equal',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: new Set(adamAffixEntries.map(e => e.key)),
  });
  const isaGroup = adamMatches.matches.find(m => m.displayKey === 'عيسى');
  assert.ok(isaGroup, 'عيسى must appear when searching آدم');
  assert.equal(isaGroup.totalCount, 25);
  assert.deepEqual(
    isaGroup.forms.map(f => [f.key, f.count]),
    [
      ['عيسى', 12],
      ['وعيسى', 7],
      ['ياعيسى', 4],
      ['بعيسى', 2],
    ]
  );

  // التناظر العكسي: البحث عن «عيسى» يجب أن يُظهر «آدم» بتردد ٢٥ وصيغه الأربع
  const isaRaw = executeComprehensiveQuranSearch({
    query: 'عيسى',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const isaAffixEntries = filterComprehensiveEntriesByGroupingMode(
    isaRaw.entries,
    'عيسى',
    'affixes',
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const isaTotal = isaAffixEntries.reduce((s, e) => s + e.matchedCount, 0);
  assert.equal(isaTotal, 25);

  const isaMatches = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: isaTotal,
    relationType: 'equal',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: new Set(isaAffixEntries.map(e => e.key)),
  });
  const adamGroup = isaMatches.matches.find(
    m => m.displayKey === 'ءادم' || m.baseStem === 'ادم'
  );
  assert.ok(adamGroup, 'آدم (ءادم) must appear when searching عيسى');
  assert.equal(adamGroup.totalCount, 25);
  assert.deepEqual(
    adamGroup.forms.map(f => [f.key, f.count]),
    [
      ['ءادم', 15],
      ['لءادم', 5],
      ['ياادم', 4],
      ['وياادم', 1],
    ]
  );

  // التحقق من عمومية المنهجية: دنيا (115) <-> آخرة (115)
  const dunyaRaw = executeComprehensiveQuranSearch({
    query: 'دنيا',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  const dunyaAffix = filterComprehensiveEntriesByGroupingMode(
    dunyaRaw.entries,
    'دنيا',
    'affixes',
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const dunyaTotal = dunyaAffix.reduce((s, e) => s + e.matchedCount, 0);
  assert.equal(dunyaTotal, 115);

  const dunyaMatches = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: dunyaTotal,
    relationType: 'equal',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: new Set(dunyaAffix.map(e => e.key)),
  });
  const akhiraGroup = dunyaMatches.matches.find(m => m.baseStem === 'اخرة');
  assert.ok(akhiraGroup, 'آخرة must appear when searching دنيا at 115');
  assert.equal(akhiraGroup.totalCount, 115);

  // ضمان عدم تعديل المستودع الأصلي إطلاقاً
  assert.equal(hafsRepo.uniqueKeysCount, initialKeysCount);
  assert.equal(hafsRepo.totalWords, initialTotalWords);
});

test('5. Word-family grouping handles ة->ت connected pronouns, strict half/double arithmetic, and Warsh/mushaf_rasm isolation', () => {
  const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const warshRepo = getSharedOrthographicRepository('warsh', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);

  // ملائكة (73 = 38+14+9+6+5+1 بما فيها وملايكته)
  const malaikaSearch = executeGroupedComprehensiveSearch({
    query: 'ملائكة',
    riwayah: 'hafs',
    repository: hafsRepo,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const malaikaAffix = malaikaSearch.scopedEntries;
  const malaikaTotal = malaikaAffix.reduce((s, e) => s + e.matchedCount, 0);
  assert.equal(malaikaTotal, 73);

  // رفض النصف العددي للعدد الفردي (73 -> null بلا تقريب)
  const oddHalf = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: malaikaTotal,
    relationType: 'half',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    excludedKeys: new Set(malaikaAffix.map(e => e.key)),
  });
  assert.equal(oddHalf.expectedCount, null);
  assert.equal(oddHalf.matches.length, 0);

  // التحقق من الضعف على عدد زوجي (18 -> 36)
  const doubleRes = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: 18,
    relationType: 'double',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(doubleRes.expectedCount, 36);
  assert.ok(doubleRes.matches.every(g => g.totalCount === 36));

  // التحقق من دعم وضع رسم المصحف الحقيقي وعزل ورش عن حفص
  const warshRasmRes = findGroupedFrequencyRelationsForCount({
    repository: warshRepo,
    targetCount: 25,
    relationType: 'equal',
    searchMode: 'mushaf_rasm',
    groupingMode: 'affixes',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  assert.equal(warshRasmRes.riwayah, 'warsh');
  assert.equal(warshRasmRes.searchMode, 'mushaf_rasm');
  assert.ok(warshRasmRes.matches.every(m => m.forms.every(f => f.record.riwayah === 'warsh')));
});
