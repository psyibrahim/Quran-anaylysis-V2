import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildTopWordsDisplayRows,
  CustomDisplayFormGroup,
  DEFAULT_CONSERVATIVE_POLICY,
  executeComprehensiveQuranSearch,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  OrthographicPolicyConfig,
  previewCustomFormGroup,
} from '../src/labs/wordFrequencies';

test('1. Independent forms display (merging disabled) matches true counts for repository keys and unmerged raw Quranic forms', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);

  // أ. عرض المفاتيح الإحصائية مستقلة عند تعطيل الدمج
  const independentRows = buildTopWordsDisplayRows(hafsOrtho, {
    limit: 50,
    groupingEnabled: false,
    customGroups: [],
    breakdownMode: 'repository_keys',
  });

  assert.equal(independentRows.length, 50);
  for (let i = 0; i < 50; i++) {
    assert.equal(independentRows[i].isCustomGroup, false);
    assert.equal(independentRows[i].displayKey, hafsOrtho.sortedByCountDesc[i].key);
    assert.equal(independentRows[i].count, hafsOrtho.sortedByCountDesc[i].count);
  }

  // ب. عرض الصيغ القرآنية الأصلية منفصلة (مثل التفريق بين ٱللَّهُ و ٱللَّهِ و ٱللَّهَ)
  const rawFormRows = buildTopWordsDisplayRows(hafsOrtho, {
    limit: 100,
    groupingEnabled: false,
    customGroups: [],
    breakdownMode: 'raw_forms',
  });

  assert.equal(rawFormRows.length, 100);
  const allahRecord = hafsOrtho.recordsByKey.get('الله');
  assert.ok(allahRecord);
  assert.ok(allahRecord.rawForms.length >= 3);

  const topRawAllahForms = rawFormRows.filter(r => r.sourceRecordKey === 'الله');
  assert.ok(
    topRawAllahForms.length >= 3,
    'Raw forms breakdown must expose multiple unmerged Quranic vocalized/rasm forms separately'
  );
  for (const rfRow of topRawAllahForms) {
    const original = allahRecord.rawForms.find(rf => rf.rawText === rfRow.displayKey);
    assert.ok(original, `Expected raw form ${rfRow.displayKey} in original record`);
    assert.equal(rfRow.count, original.count);
  }
});

test('2. Pre-commit preview calculates exact individual and combined counts without duplicates or repository mutation', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const fiveKeys = ['الله', 'بالله', 'فالله', 'والله', 'اللهم'];

  // تكرار مفتاح عن قصد للتحقق من عدم مضاعفة العد
  const preview = previewCustomFormGroup(hafsOrtho, 'صيغ لفظ الجلالة المختارة', [
    ...fiveKeys,
    'الله',
    'غير_موجود',
  ]);

  assert.equal(preview.label, 'صيغ لفظ الجلالة المختارة');
  assert.equal(preview.membersCount, 5);
  assert.equal(preview.totalCount, 2153 + 139 + 6 + 240 + 5); // 2543
  assert.equal(preview.members.find(m => m.key === 'الله')?.count, 2153);
  assert.equal(preview.members.find(m => m.key === 'والله')?.count, 240);
  assert.equal(preview.members.find(m => m.key === 'بالله')?.count, 139);
  assert.equal(preview.members.find(m => m.key === 'فالله')?.count, 6);
  assert.equal(preview.members.find(m => m.key === 'اللهم')?.count, 5);
});

test('3. Optional merging combines selected forms into a single temporary row and disabling/unmerging restores original rows', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const beforeTotalWords = hafsOrtho.totalWords;
  const beforeUniqueKeys = hafsOrtho.uniqueKeysCount;
  const beforeCountsSnapshot = {
    allah: hafsOrtho.recordsByKey.get('الله')?.count,
    wallah: hafsOrtho.recordsByKey.get('والله')?.count,
    billah: hafsOrtho.recordsByKey.get('بالله')?.count,
    fallah: hafsOrtho.recordsByKey.get('فالله')?.count,
    allahumma: hafsOrtho.recordsByKey.get('اللهم')?.count,
  };

  const fiveKeys = ['الله', 'بالله', 'فالله', 'والله', 'اللهم'];
  const customGroup: CustomDisplayFormGroup = {
    id: 'grp_allah',
    label: 'مجموعة: الله وما اتصل بها (5 صيغ)',
    memberKeys: fiveKeys,
  };

  // تفعيل الدمج
  const mergedRows = buildTopWordsDisplayRows(hafsOrtho, {
    limit: 50,
    groupingEnabled: true,
    customGroups: [customGroup],
    breakdownMode: 'repository_keys',
  });

  // من (2763) في المرتبة 1، ثم المجموعة المدمجة (2543) في المرتبة 2 قبل "في" و"إن" و"على"
  assert.equal(mergedRows[0].displayKey, 'من');
  assert.equal(mergedRows[0].count, 2763);
  assert.equal(mergedRows[1].isCustomGroup, true);
  assert.equal(mergedRows[1].displayKey, customGroup.label);
  assert.equal(mergedRows[1].count, 2543);
  assert.equal(mergedRows[1].members.length, 5);

  // الصيغ الخمس الأصلية لا تظهر مكررة كصفوف مستقلة أثناء تفعيل الدمج
  for (const k of fiveKeys) {
    assert.equal(
      mergedRows.some(r => !r.isCustomGroup && r.sourceRecordKey === k),
      false,
      `Key ${k} should be represented inside its merged row while grouping is active`
    );
  }

  // تعديل المجموعة باستبعاد صيغتين (إبقاء الله + والله فقط = 2393)
  const editedGroup: CustomDisplayFormGroup = {
    ...customGroup,
    memberKeys: ['الله', 'والله'],
  };
  const editedRows = buildTopWordsDisplayRows(hafsOrtho, {
    limit: 100,
    groupingEnabled: true,
    customGroups: [editedGroup],
    breakdownMode: 'repository_keys',
  });
  const editedMergedRow = editedRows.find(r => r.isCustomGroup);
  assert.ok(editedMergedRow);
  assert.equal(editedMergedRow.count, 2153 + 240); // 2393
  assert.equal(editedMergedRow.members.length, 2);
  // بالله (139) يعود للظهور مستقلاً بعد استبعاده من المجموعة
  const billahIndependent = editedRows.find(r => !r.isCustomGroup && r.displayKey === 'بالله');
  assert.ok(billahIndependent);
  assert.equal(billahIndependent.count, 139);

  // تعطيل الدمج يعيد الصيغ مستقلة تماماً كما كانت
  const unmergedRows = buildTopWordsDisplayRows(hafsOrtho, {
    limit: 50,
    groupingEnabled: false,
    customGroups: [editedGroup],
    breakdownMode: 'repository_keys',
  });
  assert.equal(unmergedRows.some(r => r.isCustomGroup), false);
  assert.equal(unmergedRows[1].displayKey, 'الله');
  assert.equal(unmergedRows[1].count, 2153);

  // التحقق من بقاء المستودع والقيم الأصلية سليمة 100% دون أي تعديل
  assert.equal(hafsOrtho.totalWords, beforeTotalWords);
  assert.equal(hafsOrtho.uniqueKeysCount, beforeUniqueKeys);
  assert.equal(hafsOrtho.recordsByKey.get('الله')?.count, beforeCountsSnapshot.allah);
  assert.equal(hafsOrtho.recordsByKey.get('والله')?.count, beforeCountsSnapshot.wallah);
  assert.equal(hafsOrtho.recordsByKey.get('بالله')?.count, beforeCountsSnapshot.billah);
  assert.equal(hafsOrtho.recordsByKey.get('فالله')?.count, beforeCountsSnapshot.fallah);
  assert.equal(hafsOrtho.recordsByKey.get('اللهم')?.count, beforeCountsSnapshot.allahumma);
});

test('4. Form selection search, riwayah isolation (Hafs vs Warsh), and normalization policy changes are strictly respected', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');
  const hafsConservative = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const warshConservative = getSharedOrthographicRepository('warsh', DEFAULT_CONSERVATIVE_POLICY);

  const customAllAlefsPolicy: OrthographicPolicyConfig = {
    ...DEFAULT_CONSERVATIVE_POLICY,
    alefPolicy: 'all_alefs',
  };
  const hafsAllAlefs = getSharedOrthographicRepository('hafs', customAllAlefsPolicy);

  // البحث داخل اللوحة يستخدم محرك البحث المركزي (الإملائي والعثماني) على المستودع النشط
  const orthoSearch = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsConservative,
    searchMode: 'orthographic',
  });
  assert.ok(orthoSearch.entries.some(e => e.key === 'الله'));
  assert.ok(orthoSearch.entries.some(e => e.key === 'اللهم'));

  const rasmSearch = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
  });
  assert.ok(rasmSearch.entries.length > 0);

  // عزل حفص عن ورش عند الدمج
  const groupSpec: CustomDisplayFormGroup = {
    id: 'grp_riwayah',
    label: 'اختبار العزل',
    memberKeys: ['الله', 'والله', 'بالله'],
  };
  const hafsPreview = previewCustomFormGroup(hafsConservative, groupSpec.label, groupSpec.memberKeys);
  const warshPreview = previewCustomFormGroup(warshConservative, groupSpec.label, groupSpec.memberKeys);
  assert.notEqual(hafsPreview.totalCount, warshPreview.totalCount);

  // احترام تغيير سياسة التطبيع النشطة في المستودع
  const conservativeRows = buildTopWordsDisplayRows(hafsConservative, {
    limit: 25,
    groupingEnabled: false,
    customGroups: [],
    breakdownMode: 'repository_keys',
  });
  const allAlefsRows = buildTopWordsDisplayRows(hafsAllAlefs, {
    limit: 25,
    groupingEnabled: false,
    customGroups: [],
    breakdownMode: 'repository_keys',
  });
  assert.notDeepEqual(
    conservativeRows.map(r => `${r.displayKey}:${r.count}`),
    allAlefsRows.map(r => `${r.displayKey}:${r.count}`)
  );
});

test('5. Overview page preserves all original sections/tabs and TopWordsRankingCard keeps zero root-based statistics', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const cardSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/TopWordsRankingCard.tsx'),
    'utf8'
  );
  const analyticsSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/labAnalytics.ts'),
    'utf8'
  );

  // الحفاظ على تبويبات المختبر الخمسة دون إضافة أو حذف
  const tabIds = Array.from(
    labSrc.matchAll(/id:\s*'(overview|explorer|relations|normalization|comprehensive_search)'/g)
  );
  assert.equal(tabIds.length, 5);

  // الحفاظ على بقية عناصر صفحة نظرة عامة كما هي تماماً
  assert.ok(labSrc.includes('إجمالي الكلمات'));
  assert.ok(labSrc.includes('عدد المفردات الإحصائية'));
  assert.ok(labSrc.includes('أكثر كلمة تكراراً'));
  assert.ok(labSrc.includes('مجموعات الدمج الإملائي'));
  assert.ok(labSrc.includes('ملخص التوزيع الترددي للمفردات'));
  assert.ok(labSrc.includes('<TopWordsRankingCard'));

  // التحقق من وجود ضوابط العرض المستقل والدمج الاختياري والمعاينة وإعادة الاستخدام داخل TopWordsRankingCard
  assert.ok(cardSrc.includes('عرض مستقل (تعطيل الدمج)'));
  assert.ok(cardSrc.includes('الصيغ القرآنية الأصلية منفصلة'));
  assert.ok(cardSrc.includes('دمج صيغ مخصص'));
  assert.ok(cardSrc.includes('data-testid="top-words-group-preview"'));
  assert.ok(cardSrc.includes('SearchModeControl'));
  assert.ok(cardSrc.includes('NormalizationOptionsControl'));

  // عدم وجود أي إحصاء أو تجميع جذري
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(cardSrc), false);
  assert.equal(/جذر|إحصاء جذري/i.test(analyticsSrc), false);
});
