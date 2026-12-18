import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeFrequencyDistributionSummary,
  DEFAULT_CONSERVATIVE_POLICY,
  describePolicyInArabic,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  OrthographicPolicyConfig,
  searchRepositoryRecords,
} from '../src/labs/wordFrequencies';

test('1. computeFrequencyDistributionSummary sums exactly to totalWords and uniqueKeysCount for Hafs & Warsh', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');
  const warshGraphic = getSharedGraphicRepository('warsh');
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const warshOrtho = getSharedOrthographicRepository('warsh', DEFAULT_CONSERVATIVE_POLICY);

  for (const repo of [hafsGraphic, warshGraphic, hafsOrtho, warshOrtho]) {
    const summary = computeFrequencyDistributionSummary(repo);
    assert.equal(summary.length, 5);

    const uniqueSum = summary.reduce((acc, b) => acc + b.uniqueWordsCount, 0);
    const totalSum = summary.reduce((acc, b) => acc + b.totalOccurrencesCount, 0);

    assert.equal(uniqueSum, repo.uniqueKeysCount);
    assert.equal(totalSum, repo.totalWords);
  }

  const hafsTotal = computeFrequencyDistributionSummary(hafsOrtho).reduce(
    (acc, b) => acc + b.totalOccurrencesCount,
    0
  );
  const warshTotal = computeFrequencyDistributionSummary(warshOrtho).reduce(
    (acc, b) => acc + b.totalOccurrencesCount,
    0
  );

  assert.equal(hafsTotal, 77430);
  assert.equal(warshTotal, 77425);
});

test('2. searchRepositoryRecords finds exact, stripped, and fallback forms without altering keys or mixing riwayat', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');
  const warshGraphic = getSharedGraphicRepository('warsh');
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const warshOrtho = getSharedOrthographicRepository('warsh', DEFAULT_CONSERVATIVE_POLICY);

  // بحث بمفتاح ورشي خاص (فے) لا يظهر في حفص الرسومي/الافتراضي
  const warshFih = searchRepositoryRecords(warshGraphic, 'فے', 20);
  assert.ok(warshFih.some(r => r.key === 'فے'), 'Warsh graphic repo must find فے');

  const hafsFih = searchRepositoryRecords(hafsGraphic, 'فے', 20);
  assert.equal(
    hafsFih.some(r => r.key === 'فے'),
    false,
    'Hafs graphic repo must never contain Warsh key فے'
  );

  // بحث بتشكيل كامل يطابق الصيغ الأصلية
  const malikResults = searchRepositoryRecords(hafsOrtho, 'مَٰلِكِ', 20);
  assert.ok(malikResults.length > 0, 'Must match raw vocalized input');
  assert.ok(
    malikResults.some(r => r.key === 'مٰلك'),
    'Must resolve مَٰلِكِ to its statistical key مٰلك'
  );

  // استعلام فارغ يرجع الأكثر تكراراً دون تعديل الترتيب
  const emptyQuery = searchRepositoryRecords(warshOrtho, '   ', 10);
  assert.equal(emptyQuery.length, 10);
  assert.equal(emptyQuery[0].key, warshOrtho.sortedByCountDesc[0].key);
});

test('3. describePolicyInArabic returns complete descriptions for all 6 axes including custom policies', () => {
  const conservativeItems = describePolicyInArabic(DEFAULT_CONSERVATIVE_POLICY);
  assert.equal(conservativeItems.length, 6);
  for (const item of conservativeItems) {
    assert.ok(item.axisAr.length > 0);
    assert.ok(item.valueAr.length > 0);
  }

  const customPolicy: OrthographicPolicyConfig = {
    alefPolicy: 'all_alefs',
    hamzaSeatPolicy: 'unify_to_standalone_hamza',
    taaMarbutaPolicy: 'unify_to_haa',
    yaaPolicy: 'warsh_yeh_barree_only',
    daggerAlifPolicy: 'contextual_alif',
    smallLettersPolicy: 'strip_terminal_sila_keep_medial',
  };
  const customItems = describePolicyInArabic(customPolicy);
  assert.equal(customItems.length, 6);
  assert.ok(customItems.some(i => i.valueAr.includes('توحيد جميع الألفات')));
  assert.ok(customItems.some(i => i.valueAr.includes('ة ← ه')));
});

test('4. WordFrequenciesLab is wired into ActiveTab, Navbar similarity group, and App.tsx routing', () => {
  const rootDir = process.cwd();
  const typesSrc = fs.readFileSync(path.resolve(rootDir, 'src/types.ts'), 'utf8');
  const navbarSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/Navbar.tsx'), 'utf8');
  const catalogSrc = fs.readFileSync(path.resolve(rootDir, 'src/data/labCatalog.ts'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );

  assert.ok(typesSrc.includes("| 'word-frequencies'"), 'ActiveTab must include word-frequencies');
  assert.ok(navbarSrc.includes('const navGroups = LAB_GROUPS;'), 'Navbar must consume centralized LAB_GROUPS');

  const linguisticsSection = catalogSrc.slice(
    catalogSrc.indexOf("id: 'linguistics'"),
    catalogSrc.indexOf("id: 'similarity'")
  );
  const similaritySection = catalogSrc.slice(catalogSrc.indexOf("id: 'similarity'"));
  assert.equal(
    linguisticsSection.includes("id: 'word-frequencies'"),
    false,
    'LAB_GROUPS linguistics group must not contain word-frequencies after relocation'
  );
  assert.ok(
    similaritySection.includes("id: 'word-frequencies'"),
    'LAB_GROUPS similarity group (التشابه والتنقيب) must register word-frequencies'
  );
  assert.ok(
    similaritySection.includes("label: 'مختبر الترددات القرآنية'"),
    'LAB_GROUPS must expose Arabic lab label inside similarity group'
  );

  assert.ok(appSrc.includes("'word-frequencies'"), 'App.tsx must register word-frequencies family');
  assert.ok(
    appSrc.includes("activeTab === 'word-frequencies'"),
    'App.tsx must conditionally display WordFrequenciesLab'
  );
  assert.ok(
    appSrc.includes('<WordFrequenciesLab onOpenInReader={handleOpenInReader} />'),
    'App.tsx must render WordFrequenciesLab with onOpenInReader'
  );

  // التحقق من التبويبات الثلاثة النظيفة وإزالة العناصر المشتتة والإحصاء الجذري
  assert.ok(labSrc.includes("label: 'نظرة عامة'"));
  assert.ok(labSrc.includes("label: 'مستكشف الكلمات'"));
  assert.ok(labSrc.includes("label: 'العلاقات الترددية'"));
  assert.equal(labSrc.includes("id: 'normalization'"), false);
  assert.equal(labSrc.includes('DISABLED_LEXICAL_LEMMA_PROVIDER'), false);
  assert.equal(labSrc.includes('معرّف السياسة'), false);
  assert.ok(labSrc.includes('data-testid="shared-grouping-toggle"'));
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false, 'Must never include root-based statistics');
});
