import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  DEFAULT_RELATION_REGISTRY,
  executeComprehensiveQuranSearch,
  findFrequencyRelationsForCount,
  getSharedOrthographicRepository,
  verifyRepositoryIntegrity,
} from '../src/labs/wordFrequencies';
import { DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';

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

test('3. WordFrequenciesLab wires unifiedSearch and query between Relations and ComprehensiveSearchRoom with simple UI', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const roomSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/ComprehensiveSearchRoom.tsx'),
    'utf8'
  );

  // مشاركة حالة البحث الموحد والسياسة الافتراضية الجديدة
  assert.ok(labSrc.includes('DEFAULT_LAB_ORTHOGRAPHIC_POLICY'));
  assert.ok(labSrc.includes('const unifiedSearch = useUnifiedSearchState'));
  assert.ok(labSrc.includes('unifiedSearch={unifiedSearch}'));
  assert.ok(roomSrc.includes('unifiedSearch?: UnifiedSearchController'));

  // استخدام البحث الشامل والتصفية السريعة والشريط المدمج في تبويب العلاقات الترددية
  assert.ok(labSrc.includes('executeComprehensiveQuranSearch'));
  assert.ok(labSrc.includes('findFrequencyRelationsForCount'));
  assert.ok(labSrc.includes('data-testid="relations-quick-filter"'));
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
});
