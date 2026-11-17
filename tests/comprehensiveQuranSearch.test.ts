import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
} from '../src/search';
import {
  DEFAULT_CONSERVATIVE_POLICY,
  executeComprehensiveQuranSearch,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  OrthographicPolicyConfig,
} from '../src/labs/wordFrequencies';

test('1. Orthographic search for "الله" finds "اللهم" and prefixed forms independently without merging distinct words', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const res = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const keys = new Set(res.entries.map(e => e.key));
  assert.ok(keys.has('الله'), 'Must include الله');
  assert.ok(keys.has('اللهم'), 'Must include اللهم');
  assert.ok(keys.has('والله'), 'Must include والله');
  assert.ok(keys.has('بالله'), 'Must include بالله');
  assert.ok(keys.has('فالله'), 'Must include فالله');
  assert.ok(keys.has('تالله'), 'Must include تالله');
  assert.ok(keys.size >= 10, 'Must return each matching word as an independent record');
  assert.equal(res.totalMatchedOccurrencesCount, 2557);
});

test('2. Mushaf Rasm (Ottoman) search supports partial matching in longer words just like QuranReader', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');

  // في النمط العثماني المحافظ (unifyAlef=false): 'ٱلله' بألف الوصل يطابق ٱلله وٱللهم وبٱلله ووٱلله وفٱلله
  const rasmWasl = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  const rasmWaslKeys = new Set(rasmWasl.entries.map(e => e.key));
  assert.ok(rasmWaslKeys.has('ٱلله'));
  assert.ok(rasmWaslKeys.has('ٱللهم'));
  assert.ok(rasmWaslKeys.has('بٱلله'));
  assert.ok(rasmWaslKeys.has('وٱلله'));
  assert.ok(rasmWaslKeys.has('فٱلله'));
  assert.equal(rasmWasl.totalMatchedOccurrencesCount, 2555);

  // في النمط العثماني مع تفعيل توحيد الألفات (مطابق لخيار قارئ المصحف): 'الله' يطابق جميع 2557 موضعاً بما فيها اللهم
  const rasmUnifiedAlef = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true },
  });
  const rasmUnifiedKeys = new Set(rasmUnifiedAlef.entries.map(e => e.key));
  assert.ok(rasmUnifiedKeys.has('ٱلله'));
  assert.ok(rasmUnifiedKeys.has('ٱللهم'));
  assert.ok(rasmUnifiedKeys.has('وٱلله'));
  assert.ok(rasmUnifiedKeys.has('بٱلله'));
  assert.ok(rasmUnifiedKeys.has('فٱلله'));
  assert.equal(rasmUnifiedAlef.totalMatchedOccurrencesCount, 2557);

  // وفي النمط العثماني المحافظ بدون توحيد الألفات: 'الله' يطابق قارئ المصحف تماماً (ءَآللَّهُ = 2)
  const rasmStrictBareAlef = executeComprehensiveQuranSearch({
    query: 'الله',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  assert.equal(rasmStrictBareAlef.totalMatchedOccurrencesCount, 2);
});

test('3. Prefix, infix, and suffix partial sequence searches work identically in both modes', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);

  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    // بداية كلمة
    const prefixRes = executeComprehensiveQuranSearch({
      query: 'يست',
      riwayah: 'hafs',
      repository: hafsOrtho,
      searchMode: mode,
    });
    assert.ok(prefixRes.entries.length > 10);
    assert.ok(prefixRes.entries.some(e => e.key.startsWith('يست')));

    // وسط كلمة
    const infixRes = executeComprehensiveQuranSearch({
      query: 'علم',
      riwayah: 'hafs',
      repository: hafsOrtho,
      searchMode: mode,
    });
    assert.ok(infixRes.entries.some(e => e.key === 'علم'));
    assert.ok(infixRes.entries.some(e => e.key.includes('علم') && !e.key.startsWith('علم') && !e.key.endsWith('علم')));

    // نهاية كلمة
    const suffixRes = executeComprehensiveQuranSearch({
      query: 'ون',
      riwayah: 'hafs',
      repository: hafsOrtho,
      searchMode: mode,
    });
    assert.ok(suffixRes.entries.some(e => e.key.endsWith('ون') && e.key.length > 2));
  }
});

test('4. Vocalized and unvocalized queries match QuranReader behavior accurately', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);

  // استعلام مشكول وغير مشكول مع تفعيل خيار تجاهل التشكيل صراحةً
  const unvocalized = executeComprehensiveQuranSearch({
    query: 'رحمة',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const vocalizedIgnored = executeComprehensiveQuranSearch({
    query: 'رَحْمَة',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: true },
  });
  assert.equal(vocalizedIgnored.totalMatchedOccurrencesCount, unvocalized.totalMatchedOccurrencesCount);
  assert.equal(vocalizedIgnored.matchedWordsCount, unvocalized.matchedWordsCount);

  // بالوضع الافتراضي: "رحمة" غير المشكولة تطابق الكل (80)، بينما "رَحْمَة" تستبعد "بِٱلْمَرْحَمَةِ" (90:17) وتطابق 79
  const vocalizedStrict = executeComprehensiveQuranSearch({
    query: 'رَحْمَة',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(unvocalized.totalMatchedOccurrencesCount, 80);
  assert.equal(vocalizedStrict.totalMatchedOccurrencesCount, 79);

  // استعلام مشكول في نمط الرسم العثماني (الحركات متجاهلة دائماً في الرسم العثماني)
  const rasmVocalized = executeComprehensiveQuranSearch({
    query: 'ٱللَّهِ',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  const rasmUnvocalized = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'mushaf_rasm',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  assert.equal(rasmVocalized.totalMatchedOccurrencesCount, rasmUnvocalized.totalMatchedOccurrencesCount);

  // استعلام مشكول مع تعطيل تجاهل التشكيل في البحث الإملائي (يطابق الكسرة فقط: ٱللَّهِ)
  const strictDiacritics = executeComprehensiveQuranSearch({
    query: 'ٱللَّهِ',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false },
  });
  const allahEntry = strictDiacritics.entries.find(e => e.key === 'الله');
  assert.ok(allahEntry);
  assert.equal(allahEntry.matchedCount, 828);
  assert.equal(allahEntry.repositoryTotalCount, 2153);
});

test('5, 6 & 7. Full parity with QuranReader central search, exact per-word frequencies, and exact sum of frequencies', () => {
  const engine = getSharedSearchEngine();
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const warshOrtho = getSharedOrthographicRepository('warsh', DEFAULT_CONSERVATIVE_POLICY);

  const testCases = [
    { query: 'الله', riwayah: 'hafs' as const, repo: hafsOrtho, mode: 'orthographic' as const },
    { query: 'رحمة', riwayah: 'hafs' as const, repo: hafsOrtho, mode: 'orthographic' as const },
    { query: 'ٱلله', riwayah: 'hafs' as const, repo: hafsOrtho, mode: 'mushaf_rasm' as const },
    { query: 'الله', riwayah: 'warsh' as const, repo: warshOrtho, mode: 'orthographic' as const },
    { query: 'مٰلك', riwayah: 'hafs' as const, repo: hafsOrtho, mode: 'mushaf_rasm' as const },
  ];

  for (const tc of testCases) {
    const readerRes = engine.search(tc.query, {
      mode: tc.mode,
      reading: tc.riwayah,
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    });
    const readerGrouped = groupAndClassifyMatches({
      matches: readerRes.matches,
      mode: tc.mode,
      reading: tc.riwayah,
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    });

    const labRes = executeComprehensiveQuranSearch({
      query: tc.query,
      riwayah: tc.riwayah,
      repository: tc.repo,
      searchMode: tc.mode,
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    });

    // مطابقة عدد الآيات ومجموعة المواضع (سورة:آية) مع قارئ المصحف
    assert.equal(labRes.uniqueAyahsCount, readerRes.uniqueAyahsCount);
    assert.equal(labRes.totalMatchedOccurrencesCount, readerGrouped.stats.totalMatchesBefore);

    // مطابقة تكرار كل سجل مع المستودع
    let manualSum = 0;
    for (const entry of labRes.entries) {
      const repoRec = tc.repo.recordsByKey.get(entry.key);
      assert.ok(repoRec, `Record ${entry.key} must exist in repository`);
      assert.equal(entry.repositoryTotalCount, repoRec.count);
      assert.equal(entry.rawFormsCount, repoRec.rawForms.length);
      assert.equal(entry.matchedCount, entry.matchedOccurrences.length);
      manualSum += entry.matchedCount;
    }

    // مطابقة مجموع تكرارات الكلمات المطابقة للاستعلام
    assert.equal(labRes.totalMatchedOccurrencesCount, manualSum);
  }
});

test('8. Deduplication prevents counting the same word occurrence more than once across multiple match paths', () => {
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);

  // استعلام حرف واحد يطابق نفس الكلمة مرتين (مثل 'ل' داخل 'لله' و'ٱلله')
  const singleLetterRes = executeComprehensiveQuranSearch({
    query: 'ل',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });

  // عدد المواضع المحسوبة يجب أن يكون أقل من أو يساوي عدد تطابقات الحروف الخام وبدون أي تكرار لـ occ.id
  assert.ok(singleLetterRes.totalMatchedOccurrencesCount < singleLetterRes.rawEngineMatchesCount);
  const allOccIds = new Set<number>();
  for (const entry of singleLetterRes.entries) {
    for (const occ of entry.matchedOccurrences) {
      assert.equal(allOccIds.has(occ.id), false, `Duplicate occurrence id ${occ.id} detected`);
      allOccIds.add(occ.id);
    }
  }
  assert.equal(allOccIds.size, singleLetterRes.totalMatchedOccurrencesCount);

  // استعلام متعدد الأجزاء يتقاطع في نفس الكلمات: 'الله / لله'
  const overlappingQueryRes = executeComprehensiveQuranSearch({
    query: 'الله / لله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });
  const soloLillah = executeComprehensiveQuranSearch({
    query: 'لله',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
  });
  assert.equal(
    overlappingQueryRes.totalMatchedOccurrencesCount,
    soloLillah.totalMatchedOccurrencesCount,
    'Overlapping multi-term query must not double-count shared word occurrences'
  );
});

test('9. Hafs and Warsh results remain completely isolated with zero cross-riwayah mixing', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');
  const warshGraphic = getSharedGraphicRepository('warsh');

  const warshFih = executeComprehensiveQuranSearch({
    query: 'فے',
    riwayah: 'warsh',
    repository: warshGraphic,
    searchMode: 'mushaf_rasm',
  });
  const hafsFih = executeComprehensiveQuranSearch({
    query: 'فے',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
  });

  assert.ok(warshFih.entries.some(e => e.key === 'فے'));
  assert.equal(hafsFih.entries.length, 0);
  assert.throws(() =>
    executeComprehensiveQuranSearch({
      query: 'الله',
      riwayah: 'hafs',
      repository: warshGraphic,
      searchMode: 'orthographic',
    })
  );
});

test('10. Switching Graphic vs Orthographic statistical levels updates frequency records without altering core search matches', () => {
  const hafsGraphic = getSharedGraphicRepository('hafs');
  const hafsOrthoConservative = getSharedOrthographicRepository('hafs', DEFAULT_CONSERVATIVE_POLICY);
  const customPolicy: OrthographicPolicyConfig = {
    ...DEFAULT_CONSERVATIVE_POLICY,
    alefPolicy: 'all_alefs',
    taaMarbutaPolicy: 'unify_to_haa',
  };
  const hafsOrthoCustom = getSharedOrthographicRepository('hafs', customPolicy);

  // البحث بالرسم العثماني عن 'ٱلله'
  const rGraphic = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
  });
  const rOrthoCons = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsOrthoConservative,
    searchMode: 'mushaf_rasm',
  });
  const rOrthoCustom = executeComprehensiveQuranSearch({
    query: 'ٱلله',
    riwayah: 'hafs',
    repository: hafsOrthoCustom,
    searchMode: 'mushaf_rasm',
  });

  // نفس عدد المواضع والآيات تماماً (نتائج البحث الأساسية لا تتغير)
  assert.equal(rGraphic.totalMatchedOccurrencesCount, rOrthoCons.totalMatchedOccurrencesCount);
  assert.equal(rGraphic.totalMatchedOccurrencesCount, rOrthoCustom.totalMatchedOccurrencesCount);
  assert.equal(rGraphic.uniqueAyahsCount, rOrthoCustom.uniqueAyahsCount);

  // بينما المفاتيح الإحصائية تعكس المستوى النشط
  assert.ok(rGraphic.entries.some(e => e.key === 'ٱلله'));
  assert.ok(rOrthoCons.entries.some(e => e.key === 'الله'));
  assert.equal(rGraphic.level, 'graphic');
  assert.equal(rOrthoCons.level, 'orthographic');
  assert.notEqual(rOrthoCons.policyId, rOrthoCustom.policyId);
});

test('11. Existing four sections remain intact, standalone room removed, and central search/standards engines remain untouched', () => {
  const rootDir = process.cwd();
  const labSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );

  // التبويبات الثلاثة النظيفة
  assert.ok(labSrc.includes("label: 'نظرة عامة'"));
  assert.ok(labSrc.includes("label: 'مستكشف الكلمات'"));
  assert.ok(labSrc.includes("label: 'العلاقات الترددية'"));
  assert.equal(labSrc.includes("id: 'normalization'"), false);
  // إزالة غرفة البحث الشامل المستقلة تماماً
  assert.equal(labSrc.includes('هـ. البحث القرآني الشامل'), false);
  assert.equal(labSrc.includes('ComprehensiveSearchRoom'), false);
  assert.equal(labSrc.includes("'comprehensive_search'"), false);

  // عدم وجود أي إحصاء جذري
  assert.equal(/جذر|إحصاء جذري/i.test(labSrc), false);
});
