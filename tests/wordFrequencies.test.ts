import test from 'node:test';
import assert from 'node:assert/strict';

import { tokenizeAyah } from '../src/search/tokenizer';
import {
  auditCorpusUnicodeCoverage,
  buildGraphicKey,
  buildGraphicRepository,
  buildOccurrenceRegistry,
  buildOrthographicRepository,
  buildPolicyId,
  comparePolicies,
  createDefaultRelationRegistry,
  DEFAULT_CONSERVATIVE_POLICY,
  DISABLED_LEXICAL_LEMMA_PROVIDER,
  findByKey,
  findFrequencyRelations,
  getCollisionReport,
  getOccurrencesForKey,
  getRawCorpusForRiwayah,
  getRawFormsForKey,
  getSharedGraphicRepository,
  getSharedOccurrenceRegistry,
  getSortedByFrequency,
  measureCorePerformance,
  normalizePolicyConfig,
  previewOrthographicCollisions,
  verifyRepositoryIntegrity,
  WordFrequencyRepositoryCache,
} from '../src/labs/wordFrequencies';

const hafsRaw = getRawCorpusForRiwayah('hafs');
const warshRaw = getRawCorpusForRiwayah('warsh');

const hafsRegistry = getSharedOccurrenceRegistry('hafs');
const warshRegistry = getSharedOccurrenceRegistry('warsh');

const hafsGraphic = getSharedGraphicRepository('hafs');
const warshGraphic = getSharedGraphicRepository('warsh');

test('1 & 2 & 3. Corpus reference totals, zero lost occurrences, and exact rawText parity with textUthmani', () => {
  assert.equal(hafsRaw.length, 114);
  assert.equal(warshRaw.length, 114);
  assert.equal(hafsRegistry.totalAyahs, 6236);
  assert.equal(warshRegistry.totalAyahs, 6214);
  assert.equal(hafsRegistry.totalWords, 77430);
  assert.equal(warshRegistry.totalWords, 77425);

  const hafsIntegrity = verifyRepositoryIntegrity(hafsGraphic);
  const warshIntegrity = verifyRepositoryIntegrity(warshGraphic);

  assert.equal(hafsIntegrity.isValid, true, hafsIntegrity.errors.join('; '));
  assert.equal(warshIntegrity.isValid, true, warshIntegrity.errors.join('; '));
  assert.equal(hafsIntegrity.sumOfRecordCounts, 77430);
  assert.equal(warshIntegrity.sumOfRecordCounts, 77425);

  // التحقق من تطابق كل rawText مع المقتطع الفعلي من textUthmani لآيات مرجعية في حفص وورش
  const checkFirstAyah = (riwayah: 'hafs' | 'warsh', surahNum: number, ayahNum: number) => {
    const surahs = riwayah === 'hafs' ? hafsRaw : warshRaw;
    const reg = riwayah === 'hafs' ? hafsRegistry : warshRegistry;
    const surah = surahs.find(s => s.number === surahNum)!;
    const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum)!;
    const expectedWords = tokenizeAyah(ayah.textUthmani, surahNum, ayahNum).filter(
      t => t.type === 'word'
    );
    const actualWords = reg.occurrences.filter(
      o => o.surah === surahNum && o.ayah === ayahNum
    );
    assert.deepEqual(
      actualWords.map(w => ({ wordIndex: w.wordIndex, rawText: w.rawText })),
      expectedWords.map(w => ({ wordIndex: w.wordIndex, rawText: w.rawText }))
    );
  };

  checkFirstAyah('hafs', 1, 1);
  checkFirstAyah('hafs', 2, 21);
  checkFirstAyah('hafs', 114, 6);
  checkFirstAyah('warsh', 1, 1);
  checkFirstAyah('warsh', 2, 20);
  checkFirstAyah('warsh', 114, 6);
});

test('14. Complete Unicode policy coverage across 100% of Hafs & Warsh word tokens', () => {
  const hafsAudit = auditCorpusUnicodeCoverage(
    'hafs',
    hafsRegistry.occurrences.map(o => o.rawText)
  );
  const warshAudit = auditCorpusUnicodeCoverage(
    'warsh',
    warshRegistry.occurrences.map(o => o.rawText)
  );

  assert.equal(
    hafsAudit.isComplete,
    true,
    `Unclassified codepoints in Hafs: ${JSON.stringify(hafsAudit.unclassifiedCodepoints)}`
  );
  assert.equal(
    warshAudit.isComplete,
    true,
    `Unclassified codepoints in Warsh: ${JSON.stringify(warshAudit.unclassifiedCodepoints)}`
  );
});

test('4 & 5 & 18. Graphic repository immutability, Orthographic independence, and single shared OccurrenceRegistry', () => {
  const snapshotBefore = {
    uniqueKeysCount: hafsGraphic.uniqueKeysCount,
    totalWords: hafsGraphic.totalWords,
    top10: getSortedByFrequency(hafsGraphic, 10).map(r => [r.key, r.count]),
  };

  const aggressivePolicy = normalizePolicyConfig({
    alefPolicy: 'all_alefs',
    hamzaSeatPolicy: 'merge_to_carrier_unsafe',
    taaMarbutaPolicy: 'unify_to_haa',
    yaaPolicy: 'unify_all',
    daggerAlifPolicy: 'contextual_alif',
    smallLettersPolicy: 'strip_terminal_sila_keep_medial',
  });

  const orthoDefault = buildOrthographicRepository(hafsGraphic, DEFAULT_CONSERVATIVE_POLICY);
  const orthoAggressive = buildOrthographicRepository(hafsGraphic, aggressivePolicy);

  // المستودع الرسومي ثابت تماماً
  assert.equal(hafsGraphic.uniqueKeysCount, snapshotBefore.uniqueKeysCount);
  assert.equal(hafsGraphic.totalWords, snapshotBefore.totalWords);
  assert.deepEqual(
    getSortedByFrequency(hafsGraphic, 10).map(r => [r.key, r.count]),
    snapshotBefore.top10
  );

  // لا تكرار لتخزين المواضع: نفس المرجع المركزي في الذاكرة لكل المستودعات
  assert.strictEqual(orthoDefault.registry, hafsGraphic.registry);
  assert.strictEqual(orthoAggressive.registry, hafsGraphic.registry);

  // سلامة الحساب الكلي في الإملائي
  assert.equal(verifyRepositoryIntegrity(orthoDefault).isValid, true);
  assert.equal(verifyRepositoryIntegrity(orthoAggressive).isValid, true);
  assert.notEqual(orthoDefault.policyId, orthoAggressive.policyId);
  assert.ok(orthoAggressive.uniqueKeysCount < orthoDefault.uniqueKeysCount);
});

test('6 & 7. No clitic splitting in Surface levels and zero root-based statistics or relations', () => {
  const orthoDefault = buildOrthographicRepository(hafsGraphic, DEFAULT_CONSERVATIVE_POLICY);

  for (const repo of [hafsGraphic, orthoDefault]) {
    const kitab = findByKey(repo, 'كتٰب');
    const alKitab = findByKey(repo, 'الكتٰب');
    const walKitab = findByKey(repo, 'والكتٰب');
    const biKitab = findByKey(repo, 'بكتٰب');
    const kitabuh = findByKey(repo, 'كتٰبه');

    // إذا وُجدت الكلمات تبقى مفاتيحها مستقلة تماماً
    assert.ok(alKitab || findByKey(repo, 'ٱلكتٰب'));
    assert.ok(kitab);
    assert.notEqual(kitab?.key, (alKitab ?? findByKey(repo, 'ٱلكتٰب'))?.key);
    if (walKitab) assert.notEqual(kitab?.key, walKitab.key);
    if (biKitab) assert.notEqual(kitab?.key, biKitab.key);
    if (kitabuh) assert.notEqual(kitab?.key, kitabuh.key);
  }

  // التأكد من تعطل المزوّد المعجمي وعدم تخمينه
  assert.equal(DISABLED_LEXICAL_LEMMA_PROVIDER.isAvailable(), false);
  assert.equal(DISABLED_LEXICAL_LEMMA_PROVIDER.status, 'disabled_requires_verified_lexicon');
  const sampleLookup = DISABLED_LEXICAL_LEMMA_PROVIDER.getLemmaForOccurrence(
    hafsRegistry.occurrences[0]
  );
  assert.equal(sampleLookup.status, 'unavailable');
  assert.equal(sampleLookup.lemma, null);

  // منع تسجيل أي علاقة جذرية في محرك العلاقات
  const relationRegistry = createDefaultRelationRegistry();
  assert.throws(() => {
    relationRegistry.register({
      type: 'root_family',
      labelAr: 'تساوي الجذور',
      descriptionAr: 'محظور',
      matches: () => false,
    });
  });
});

test('8 & 9. Hamza/Alef policies: default wasl_only has 0 collisions; all_alefs detects إن/أن and إيمان/أيمان', () => {
  const hafsDefault = buildOrthographicRepository(hafsGraphic, DEFAULT_CONSERVATIVE_POLICY);
  const warshDefault = buildOrthographicRepository(warshGraphic, DEFAULT_CONSERVATIVE_POLICY);

  // الافتراضي المحافظ بلا أي تصادم داخلي في حفص وورش
  assert.equal(getCollisionReport(hafsDefault).length, 0);
  assert.equal(getCollisionReport(warshDefault).length, 0);

  // إبقاء إن وأن منفصلتين في الافتراضي
  assert.equal(findByKey(hafsDefault, 'إن')?.count, 966);
  assert.equal(findByKey(hafsDefault, 'أن')?.count, 638);
  assert.equal(findByKey(hafsDefault, 'إيمٰنكم')?.count, 6);
  assert.equal(findByKey(hafsDefault, 'أيمٰنكم')?.count, 15);

  // كشف تصادم إن/أن وإيمان/أيمان عند تفعيل توحيد الألفات
  const allAlefsPolicy = normalizePolicyConfig({ alefPolicy: 'all_alefs' });
  const preview = previewOrthographicCollisions(
    hafsGraphic,
    DEFAULT_CONSERVATIVE_POLICY,
    allAlefsPolicy
  );
  assert.equal(preview.hasPotentialCollisions, true);
  assert.equal(preview.totalAffectedGroups, 80);

  const inAnGroup = preview.groups.find(g => g.normalizedKey === 'ان');
  assert.ok(inAnGroup);
  assert.equal(inAnGroup.mergedCount, 1604);
  assert.deepEqual(
    inAnGroup.variants.map(v => [v.graphicKey, v.count]),
    [
      ['إن', 966],
      ['أن', 638],
    ]
  );

  const imanGroup = preview.groups.find(g => g.normalizedKey === 'ايمٰنكم');
  assert.ok(imanGroup);
  assert.equal(imanGroup.mergedCount, 21);

  // فحص ورش مع توحيد الألفات أيضاً (أكل/اكل وغيرها)
  const warshPreview = previewOrthographicCollisions(
    warshGraphic,
    DEFAULT_CONSERVATIVE_POLICY,
    allAlefsPolicy
  );
  assert.equal(warshPreview.totalAffectedGroups, 319);
  const warshAklGroup = warshPreview.groups.find(g => g.normalizedKey === 'اكل');
  assert.ok(warshAklGroup);
  assert.equal(warshAklGroup.mergedCount, 2);
});

test('10. Taa Marbuta & Haa (ة/ه) collisions detection', () => {
  const taaPolicy = normalizePolicyConfig({ taaMarbutaPolicy: 'unify_to_haa' });
  const hafsPreview = previewOrthographicCollisions(
    hafsGraphic,
    DEFAULT_CONSERVATIVE_POLICY,
    taaPolicy
  );
  const warshPreview = previewOrthographicCollisions(
    warshGraphic,
    DEFAULT_CONSERVATIVE_POLICY,
    taaPolicy
  );

  assert.equal(hafsPreview.totalAffectedGroups, 6);
  assert.equal(warshPreview.totalAffectedGroups, 7);

  const karhGroup = hafsPreview.groups.find(g => g.normalizedKey === 'كره');
  assert.ok(karhGroup);
  assert.equal(karhGroup.mergedCount, 13); // كره (9) + كرة (4)
});

test('11. Yaa, Alif Maqsura, and Warsh Yeh Barree (ى / ي / ے) policy & collisions', () => {
  const warshDefault = buildOrthographicRepository(warshGraphic, DEFAULT_CONSERVATIVE_POLICY);
  // ے تبقى منفصلة افتراضياً لأن توحيدها يدمج وَلِيّ/وَلِے واَيُّ/اِے
  assert.ok(findByKey(warshDefault, 'فے'));
  assert.equal(findByKey(warshDefault, 'فے')?.count, 1185);

  const warshYehBarreePolicy = normalizePolicyConfig({ yaaPolicy: 'warsh_yeh_barree_only' });
  const barreePreview = previewOrthographicCollisions(
    warshGraphic,
    DEFAULT_CONSERVATIVE_POLICY,
    warshYehBarreePolicy
  );
  assert.equal(barreePreview.totalAffectedGroups, 49);
  assert.ok(barreePreview.groups.some(g => g.normalizedKey === 'اي'));
  assert.ok(barreePreview.groups.some(g => g.normalizedKey === 'ولي'));

  // التوحيد الشامل ى، ے -> ي (يدمج ى مع ي ومع ما كان ے مثل هدى/هدے، على/عليّ)
  const fullYaaPolicy = normalizePolicyConfig({ yaaPolicy: 'unify_all' });
  const warshFullYaaPreview = previewOrthographicCollisions(
    warshGraphic,
    warshYehBarreePolicy,
    fullYaaPolicy
  );
  assert.equal(warshFullYaaPreview.totalAffectedGroups, 21);
  assert.ok(warshFullYaaPreview.groups.some(g => g.normalizedKey === 'علي'));
});

test('12. Dagger Alif (U+0670) preservation in Graphic & safe contextual conversion in Orthographic', () => {
  const hafsDefault = buildOrthographicRepository(hafsGraphic, DEFAULT_CONSERVATIVE_POLICY);
  // مَٰلِك (1:4، 3:26) منفصلة عن مَلِك
  assert.equal(findByKey(hafsGraphic, 'مٰلك')?.count, 2);
  assert.equal(findByKey(hafsDefault, 'مٰلك')?.count, 2);
  assert.ok(findByKey(hafsDefault, 'ملك'));

  const contextualDaggerPolicy = normalizePolicyConfig({ daggerAlifPolicy: 'contextual_alif' });
  const hafsContextual = buildOrthographicRepository(hafsGraphic, contextualDaggerPolicy);
  assert.equal(verifyRepositoryIntegrity(hafsContextual).isValid, true);

  // التحقق من عدم ظهور أخطاء الدوال القديمة (لا "جناة"، لا "علىا"، لا "الصلواة"، لا "ذالك"، لا "بهاذا")
  assert.equal(findByKey(hafsContextual, 'جناة'), undefined);
  assert.equal(findByKey(hafsContextual, 'علىا'), undefined);
  assert.equal(findByKey(hafsContextual, 'الصلواة'), undefined);
  assert.equal(findByKey(hafsContextual, 'ذالك'), undefined);
  assert.equal(findByKey(hafsContextual, 'بهاذا'), undefined);
  assert.equal(findByKey(hafsContextual, 'ولاكن'), undefined);

  assert.ok(findByKey(hafsContextual, 'جنٰت') === undefined && findByKey(hafsContextual, 'جنات'));
  assert.ok(findByKey(hafsContextual, 'على'));
  assert.ok(findByKey(hafsContextual, 'الصلاة'));
  assert.ok(findByKey(hafsContextual, 'ذلك'));
  assert.ok(findByKey(hafsContextual, 'بهذا'));
  assert.ok(findByKey(hafsContextual, 'ولكن'));
});

test('13. Small Waw (U+06E5), Small Yeh (U+06E6/U+06E7), and Small Noon (U+06E8) integrity', () => {
  const silaPolicy = normalizePolicyConfig({
    smallLettersPolicy: 'strip_terminal_sila_keep_medial',
  });
  const hafsSila = buildOrthographicRepository(hafsGraphic, silaPolicy);
  const warshSila = buildOrthographicRepository(warshGraphic, silaPolicy);

  // المتوسطة الأصلية لا تُحذف أبداً في الرسومي ولا في الإملائي
  assert.ok(findByKey(hafsGraphic, 'داوۥد'));
  assert.ok(findByKey(hafsSila, 'داوۥد'));
  assert.equal(findByKey(hafsSila, 'داود'), undefined);

  assert.ok(findByKey(hafsSila, 'يستوۥن'));
  assert.equal(findByKey(hafsSila, 'يستون'), undefined);

  assert.ok(findByKey(hafsSila, 'النبيۦن'));
  assert.ok(findByKey(warshSila, 'النبيٕۧن'));
  assert.ok(findByKey(hafsSila, 'نۨجى'));

  // الصلة المتطرفة فقط تُجرّد في هذه السياسة (لَهُۥ ← له، عَلَيْهِمُۥٓ ← عليهم)
  assert.ok(findByKey(hafsSila, 'له'));
  assert.equal(findByKey(hafsSila, 'لهۥ'), undefined);
  assert.ok(findByKey(warshSila, 'عليهم'));
  assert.equal(findByKey(warshSila, 'عليهمۥ'), undefined);
  assert.equal(findByKey(warshSila, 'عليهمو'), undefined);

  // الياء الصغيرة المتطرفة غير الصلة (يستحىۦ، الداعۦ) محفوظة
  assert.ok(findByKey(hafsSila, 'يستحىۦ'));
  assert.ok(findByKey(warshSila, 'الداعۦ'));
});

test('15. FrequencyRelationMatcher: equal, strict integer half (no rounding), double, and extensibility', () => {
  const hafsDefault = buildOrthographicRepository(hafsGraphic, DEFAULT_CONSERVATIVE_POLICY);

  // اختيار كلمة بتكرار فردي للتأكد من عدم التقريب في علاقة النصف
  const oddRecord = hafsDefault.sortedByCountDesc.find(r => r.count === 7);
  assert.ok(oddRecord, 'Expected at least one word with frequency 7');
  const oddHalf = findFrequencyRelations(hafsDefault, oddRecord.key, 'half');
  assert.equal(oddHalf.expectedCount, null);
  assert.equal(oddHalf.matches.length, 0);

  // اختيار كلمة بتكرار زوجي (مثل 10 أو 12 أو 20)
  const evenRecord = hafsDefault.sortedByCountDesc.find(r => r.count === 20);
  assert.ok(evenRecord, 'Expected at least one word with frequency 20');
  const eqRes = findFrequencyRelations(hafsDefault, evenRecord.key, 'equal');
  const halfRes = findFrequencyRelations(hafsDefault, evenRecord.key, 'half');
  const doubleRes = findFrequencyRelations(hafsDefault, evenRecord.key, 'double');

  assert.ok(eqRes.matches.every(m => m.count === 20 && m.key !== evenRecord.key));
  assert.equal(halfRes.expectedCount, 10);
  assert.ok(halfRes.matches.every(m => m.count === 10));
  assert.equal(doubleRes.expectedCount, 40);
  assert.ok(doubleRes.matches.every(m => m.count === 40));

  // اختبار قابلية التوسع عبر Registry (مثل علاقة ثلاثي التردد ×3)
  const customRegistry = createDefaultRelationRegistry();
  customRegistry.register({
    type: 'triple',
    labelAr: 'ثلاثة أضعاف (×3)',
    descriptionAr: 'تردد يساوي ثلاثة أمثال الكلمة المرجعية',
    matches: (t, c) => c === t * 3,
  });
  const tripleRes = findFrequencyRelations(hafsDefault, evenRecord.key, 'triple', customRegistry);
  assert.ok(tripleRes.matches.every(m => m.count === 60));

  // التحقق من استرجاع المواضع والصيغ الأصلية
  const occs = getOccurrencesForKey(hafsDefault, evenRecord.key);
  assert.equal(occs.length, evenRecord.count);
  assert.ok(getRawFormsForKey(hafsDefault, evenRecord.key).length >= 1);
});

test('16 & 19 & 20. Cache invalidation by policyId, pre/post collision preview parity, and policy comparison', () => {
  const cache = new WordFrequencyRepositoryCache();
  const repoA = cache.getOrthographic('hafs', DEFAULT_CONSERVATIVE_POLICY, () => hafsGraphic);
  assert.equal(cache.misses, 1);
  assert.equal(cache.hits, 0);

  // تكرار نفس الطلب يصيب الكاش
  const repoA2 = cache.getOrthographic('hafs', DEFAULT_CONSERVATIVE_POLICY, () => hafsGraphic);
  assert.strictEqual(repoA2, repoA);
  assert.equal(cache.hits, 1);

  // تغيير السياسة يولّد policyId مختلفاً ولا يُرجع الكاش القديم
  const taaPolicy = normalizePolicyConfig({ taaMarbutaPolicy: 'unify_to_haa' });
  const preview = previewOrthographicCollisions(hafsGraphic, DEFAULT_CONSERVATIVE_POLICY, taaPolicy);
  const repoB = cache.getOrthographic('hafs', taaPolicy, () => hafsGraphic);

  assert.notEqual(repoB.policyId, repoA.policyId);
  assert.equal(cache.misses, 2);

  // تطابق نتائج المعاينة المسبقة تماماً مع التصادمات الفعلية في المستودع المبني
  assert.equal(preview.totalAffectedGroups, repoB.collisionGroups.length);
  assert.deepEqual(
    preview.groups.map(g => [g.normalizedKey, g.mergedCount]),
    repoB.collisionGroups.map(g => [g.normalizedKey, g.mergedCount])
  );

  // إبطال سياسة واحدة ثم إعادة بنائها
  assert.equal(cache.invalidateOrthographicPolicy('hafs', buildPolicyId(taaPolicy)), true);
  assert.equal(cache.has('hafs', 'orthographic', buildPolicyId(taaPolicy)), false);

  // مقارنة سياستين لنفس الرواية، ومنع مقارنة روايتين مختلفتين
  const cmp = comparePolicies(repoA, repoB);
  assert.equal(cmp.totalWordsA, cmp.totalWordsB);
  assert.ok(cmp.uniqueKeysCountA > cmp.uniqueKeysCountB);

  const warshRepoA = buildOrthographicRepository(warshGraphic, DEFAULT_CONSERVATIVE_POLICY);
  assert.throws(() => comparePolicies(repoA, warshRepoA));
});

test('5 (Benchmark). Actual corpus performance measurement produces finite real timings', () => {
  const hafsPerf = measureCorePerformance('hafs');
  const warshPerf = measureCorePerformance('warsh');

  assert.equal(hafsPerf.totalWords, 77430);
  assert.equal(warshPerf.totalWords, 77425);
  assert.ok(hafsPerf.graphicBuildMs >= 0 && Number.isFinite(hafsPerf.graphicBuildMs));
  assert.ok(hafsPerf.orthographicRecomputeMs >= 0 && Number.isFinite(hafsPerf.orthographicRecomputeMs));
  assert.ok(warshPerf.collisionPreviewMs >= 0 && Number.isFinite(warshPerf.collisionPreviewMs));
  assert.ok(buildGraphicKey('دَاوُۥدَ') === 'داوۥد');
});
