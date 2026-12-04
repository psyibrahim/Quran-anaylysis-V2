import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeAyahPhoneticUnits,
  analyzeSurahPhoneticUnits,
  analyzeWordPhoneticUnits,
  checkPhoneticUnitRiwayahSupport
} from '../src/utils/phoneticUnits';
import {
  analyzeTextWithStandard,
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE
} from '../src/utils/statisticalStandardsEngine';
import type { QuranSurahCorpus } from '../src/types';

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const fullPath = path.resolve(process.cwd(), relPath);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as QuranSurahCorpus[] | { surahs: QuranSurahCorpus[] };
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const WARSH_CORPUS = loadCorpus('src/data/madani/quranCorpus_madani.json');

function getAyahText(corpus: QuranSurahCorpus[], surahNum: number, ayahNum: number): string {
  const surah = corpus.find(s => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah.textUthmani;
}

// ============================================================================
// 1. عدم العدّ المزدوج (No Double-Counting)
// ============================================================================

test('1.1 الألف الخنجرية والألف المقصورة والمدود لا تُعدّ مرتين ولا تُكرر الحركة المجانسة', () => {
  // عَلَىٰ: ع + َ + ل + ا(مدية على ىٰ) — وحدة طويلة واحدة رغم اجتماع الفتحة والياء المقصورة والخنجرية
  const ala = analyzeWordPhoneticUnits('عَلَىٰ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(ala.summary.byKind.consonant, 2);
  assert.equal(ala.summary.byKind.short_vowel, 1); // فتحة العين فقط
  assert.equal(ala.summary.byKind.long_vowel, 1);
  assert.equal(ala.summary.longVowelCounts['ا'], 1);

  // مَٰلِكِ (1:4): م + ا(خنجرية) + ل + ِ + ك + ِ -> مد واحد لا فتحة + ألف
  const maliki = analyzeWordPhoneticUnits('مَٰلِكِ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(maliki.summary.byKind.long_vowel, 1);
  assert.equal(maliki.summary.shortVowelCounts['َ'], 0);
  assert.equal(maliki.summary.shortVowelCounts['ِ'], 2);

  // قَالَ / يَقُولُ / قِيلَ: الحركة المجانسة قبل حرف المد تُستوعب في وحدة المد الطويل
  const qala = analyzeWordPhoneticUnits('قَالَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(qala.summary.byKind.long_vowel, 1);
  assert.equal(qala.summary.shortVowelCounts['َ'], 1); // فتحة اللام فقط

  const qila = analyzeWordPhoneticUnits('قِيلَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(qila.summary.byKind.long_vowel, 1);
  assert.equal(qila.summary.longVowelCounts['ي'], 1);
  assert.equal(qila.summary.shortVowelCounts['ِ'], 0);
});

test('1.2 اللام الشمسية والإدغام الكامل في المشدد التالي لا يُسببان عدّاً ثلاثياً', () => {
  const rahman = analyzeWordPhoneticUnits('ٱلرَّحْمَٰنِ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  // رّ = وحدتان (ساكن + متحرك)، واللام الشمسية صامتة مدغمة في رّ (0 ل، 2 ر)
  assert.equal(rahman.summary.consonantCounts['ل'] || 0, 0);
  assert.equal(rahman.summary.consonantCounts['ر'], 2);
  assert.equal(rahman.units.filter(u => u.kind === 'silent' && u.origin === 'total_idgham_into_next_shaddah').length, 1);

  // غَفُورٌ رَّحِيمٌ (إدغام التنوين الكامل بلا غنة في الراء المشددة)
  const ghafurRahim = analyzeAyahPhoneticUnits('غَفُورٌ رَّحِيمٌ', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'wasl'
  });
  assert.equal(ghafurRahim.summary.consonantCounts['ر'], 3); // راء غفور + راءا رحيم المشددتان، دون نون زائدة
  assert.equal(ghafurRahim.summary.consonantCounts['ن'] || 0, 0);
});

// ============================================================================
// 2. عدم إسقاط الوحدات دون تفسير (الصفر المستدير/المستطيل والمقطعات)
// ============================================================================

test('2.1 الصفر المستدير والمستطيل يُعالجان صراحةً دون إسقاط صامت', () => {
  // 2:14 قَالُوٓا۟: الواو مدية، والألف تحمل الصفر المستدير (silent صريح)
  const qalu = analyzeWordPhoneticUnits('قَالُوٓا۟', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(qalu.summary.longVowelCounts['و'], 1);
  assert.equal(qalu.summary.longVowelCounts['ا'], 1); // ألف قَـ فقط
  assert.equal(qalu.units.filter(u => u.origin === 'sifr_mustadir' && u.kind === 'silent').length, 1);

  // أُو۟لَٰٓئِكَ: أ = همزة على كرسي الألف، ُ تبقى قصيرة لأن و۟ ساقطة بالصفر المستدير!
  const ulaika = analyzeWordPhoneticUnits('أُو۟لَٰٓئِكَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(ulaika.summary.consonantCounts['ء'], 2);
  assert.equal(ulaika.summary.consonantCounts['و'] || 0, 0);
  assert.equal(ulaika.summary.longVowelCounts['و'], 0);
  assert.equal(ulaika.summary.shortVowelCounts['ُ'], 1);
  assert.equal(ulaika.summary.longVowelCounts['ا'], 1);

  // 76:15 قَوَارِيرَا۠ (صفر مستطيل) مقابل 76:16 قَوَارِيرَا۟ (صفر مستدير)
  const w76_15 = getAyahText(HAFS_CORPUS, 76, 15).trim().split(/\s+/).pop()!;
  const w76_16 = getAyahText(HAFS_CORPUS, 76, 16).trim().split(/\s+/)[0]!;

  const waqf76_15 = analyzeWordPhoneticUnits(w76_15, { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  const wasl76_15 = analyzeWordPhoneticUnits(w76_15, { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  const waqf76_16 = analyzeWordPhoneticUnits(w76_16, { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });

  assert.equal(waqf76_15.units.filter(u => u.origin === 'sifr_mustateel_waqf' && u.kind === 'long_vowel').length, 1);
  assert.equal(wasl76_15.units.filter(u => u.origin === 'sifr_mustateel_wasl' && u.kind === 'silent').length, 1);
  assert.equal(waqf76_16.units.filter(u => u.origin === 'sifr_mustadir' && u.kind === 'silent').length, 1);
});

test('2.2 الحروف المقطعة تُستثنى من الإحصاء الأساسي وتُحفظ كوحدات excluded مع السجل', () => {
  const fatihaAndBaqara1 = getAyahText(HAFS_CORPUS, 2, 1); // الٓمٓ
  const res2_1 = analyzeAyahPhoneticUnits(fatihaAndBaqara1, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 1
  });
  assert.equal(res2_1.summary.byKind.excluded, 1);
  assert.equal(res2_1.summary.realizedUnitsCount, 0);
  assert.equal(res2_1.units[0].origin, 'muqattaat_opening');
  assert.equal(res2_1.units[0].rawSegment, 'الٓمٓ');

  // سورة الشورى: الآية 1 (حمٓ) والآية 2 (عٓسٓقٓ)
  const surah42 = HAFS_CORPUS.find(s => s.number === 42)!;
  const res42 = analyzeSurahPhoneticUnits(surah42.ayahs.slice(0, 2), 42, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  assert.equal(res42.summary.byKind.excluded, 2);
});

// ============================================================================
// 3. صحة تفكيك الشدة (Gemination Splitting)
// ============================================================================

test('3.1 تفكيك الشدة إلى وحدتين مرتبطتين بأصل واحد ومطابقة جميع شدات مصحف حفص (22,678)', () => {
  const hayyu = analyzeWordPhoneticUnits('ٱلْحَىُّ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  const gemUnits = hayyu.units.filter(u => u.geminationRole !== 'none');
  assert.equal(gemUnits.length, 2);
  assert.equal(gemUnits[0].phoneme, 'ي'); // ى المشددة هي ياء صوتياً
  assert.equal(gemUnits[1].phoneme, 'ي');
  assert.equal(gemUnits[0].geminationRole, 'first_sakin');
  assert.equal(gemUnits[1].geminationRole, 'second_mutaharrik');
  assert.equal(gemUnits[0].sourceLetterIndex, gemUnits[1].sourceLetterIndex);
  assert.equal(gemUnits[0].geminationGroupId, gemUnits[1].geminationGroupId);

  // تحقق شامل على جميع سور مصحف حفص (114 سورة / 6,236 آية)
  // في وضع الوصل المتصل تتحقق جميع الشدات ما عدا شدة الإشمام/الروم غير المحسومة في 12:11 (22,678 - 1 = 22,677)،
  // وفي وضع الوقف والابتداء تسقط أيضاً شدات الابتداء الوصلية الموثقة في أول الآية (176) فيكون المجموع 22,501
  let totalShaddahMarks = 0;
  let totalGeminatedGroupsWaqfIbtida = 0;
  let totalInitialDropped = 0;
  let totalGeminatedGroupsWasl = 0;
  let totalUnresolvedIshmamShaddah = 0;
  for (const s of HAFS_CORPUS) {
    for (const a of s.ayahs) {
      totalShaddahMarks += (a.textUthmani.match(/\u0651/g) || []).length;
    }
    const resWaqf = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    totalGeminatedGroupsWaqfIbtida += resWaqf.summary.geminatedSourceLettersCount;
    totalInitialDropped += resWaqf.units.filter(u => u.origin === 'initial_wasl_shaddah_dropped_in_ibtida').length;

    const resWasl = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'wasl',
      startMode: 'ibtida'
    });
    totalGeminatedGroupsWasl += resWasl.summary.geminatedSourceLettersCount;
    totalUnresolvedIshmamShaddah += resWasl.units.filter(
      u => u.origin === 'ishmam_rawm' && u.originalMarks.includes('\u0651')
    ).length;
  }
  assert.equal(totalShaddahMarks, 22678);
  assert.equal(totalInitialDropped, 176);
  assert.equal(totalUnresolvedIshmamShaddah, 1);
  assert.equal(totalGeminatedGroupsWaqfIbtida, totalShaddahMarks - totalInitialDropped - totalUnresolvedIshmamShaddah);
  assert.equal(totalGeminatedGroupsWaqfIbtida, 22501);
  assert.equal(totalGeminatedGroupsWasl, totalShaddahMarks - totalUnresolvedIshmamShaddah);
  assert.equal(totalGeminatedGroupsWasl, 22677);
});

// ============================================================================
// 4. فصل الصامت عن المد واللين ومعالجة الهمزات والكراسي
// ============================================================================

test('4.1 فصل الواو والياء في حالات الصامت والمد واللين وكرسي الألف الخنجرية', () => {
  // ٱلصَّلَوٰةَ: وٰ هي ألف مدية على كرسي الواو (صفر واوات)، وة = ت في الوصل و ه في الوقف
  const salahWasl = analyzeWordPhoneticUnits('ٱلصَّلَوٰةَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'ibtida' });
  const salahWaqf = analyzeWordPhoneticUnits('ٱلصَّلَوٰةَ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'ibtida' });

  assert.equal(salahWasl.summary.consonantCounts['و'] || 0, 0);
  assert.equal(salahWasl.summary.longVowelCounts['و'], 0);
  assert.equal(salahWasl.summary.longVowelCounts['ا'], 1);
  assert.equal(salahWasl.summary.consonantCounts['ت'], 1);
  assert.equal(salahWaqf.summary.consonantCounts['ه'], 1);

  // خَوْفٍ / شَىْءٍ: واو وياء لينتان مستقلتان مع بقاء الفتحة كصائت قصير
  const khawf = analyzeWordPhoneticUnits('خَوْفٍ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(khawf.summary.byKind.leen, 1);
  assert.equal(khawf.summary.leenCounts['و'], 1);
  assert.equal(khawf.summary.consonantCounts['و'] || 0, 0);
  assert.equal(khawf.summary.shortVowelCounts['َ'], 1);

  const shay = analyzeWordPhoneticUnits('شَىْءٍ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(shay.summary.byKind.leen, 1);
  assert.equal(shay.summary.leenCounts['ي'], 1);
  assert.equal(shay.summary.consonantCounts['ء'], 1);

  // لِّنُحْۦِىَ (25:49) و وَلِۦِّىَ (7:196): ۦ مكسورة/مشددة تُصنف صامتة لا مدّية
  const nuhyiya = analyzeWordPhoneticUnits(getAyahText(HAFS_CORPUS, 25, 49).split(/\s+/).find(w => w.includes('نُحْ'))!, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(nuhyiya.summary.consonantCounts['ي'], 2);
  assert.equal(nuhyiya.summary.longVowelCounts['ي'], 0);

  // وَجِا۟ىٓءَ (39:69): ا۟ ساقطة بالصفر المستدير فترتبط ىٓ بكسرة الجيم قبلها مدّاً يائياً
  const wajia = analyzeWordPhoneticUnits('وَجِا۟ىٓءَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(wajia.summary.longVowelCounts['ي'], 1);
  assert.equal(wajia.summary.consonantCounts['ء'], 1);
});

test('4.2 تفكيك الهمزات بأنواعها مع فصل كراسيها (ء، أ، إ، ؤ، ئ، ـٔ، ءَآلْـَٰٔنَ، فَٱدَّٰرَْٰٔتُمْ)', () => {
  // 10:51 ءَآلْـَٰٔنَ -> همزتان + مدان ألفيان + لام + نون + فتحة
  const alana = analyzeWordPhoneticUnits('ءَآلْـَٰٔنَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(alana.summary.consonantCounts['ء'], 2);
  assert.equal(alana.summary.longVowelCounts['ا'], 2);
  assert.equal(alana.summary.consonantCounts['ل'], 1);
  assert.equal(alana.summary.consonantCounts['ن'], 1);

  // 2:72 فَٱدَّٰرَْٰٔتُمْ -> همزة تركيبية فوق الحرف السابق بدون كشيدة
  const faddara = analyzeWordPhoneticUnits('فَٱدَّٰرَْٰٔتُمْ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(faddara.summary.consonantCounts['ء'], 1);
  assert.equal(faddara.summary.consonantCounts['د'], 2);
  assert.equal(faddara.summary.longVowelCounts['ا'], 2);

  // ؤ و ئ لا تُحسبان واواً ولا ياءً
  const muminun = analyzeWordPhoneticUnits('مُّؤْمِنُونَ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(muminun.summary.consonantCounts['ء'], 1);
  assert.equal(muminun.summary.consonantCounts['و'] || 0, 0);
  assert.equal(muminun.summary.longVowelCounts['و'], 1);
});

// ============================================================================
// 5. همزة الوصل والتقاء الساكنين في وضعي الابتداء والوصل
// ============================================================================

test('5.1 همزة الوصل تُنطق في الابتداء وتسقط في الوصل، وتنضبط في وسط الآية ومجموع المصحف (13,483)', () => {
  const fatiha1 = getAyahText(HAFS_CORPUS, 1, 1); // بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
  const fatiha6 = getAyahText(HAFS_CORPUS, 1, 6); // ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ

  const f6Ibtida = analyzeAyahPhoneticUnits(fatiha6, { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'ibtida' });
  const f6Wasl = analyzeAyahPhoneticUnits(fatiha6, { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });

  // في الابتداء: ٱ الأولى في ٱهْدِنَا منطوقة، واللتان في وسط الآية ساقطتان
  assert.equal(f6Ibtida.summary.byKind.hamzat_wasl_realized, 1);
  assert.equal(f6Ibtida.summary.byKind.hamzat_wasl_dropped, 2);

  // في الوصل: الثلاث كلها ساقطة + ألف ٱهْدِنَا تسقط لالتقاء الساكنين مع ٱلصِّرَٰطَ
  assert.equal(f6Wasl.summary.byKind.hamzat_wasl_realized, 0);
  assert.equal(f6Wasl.summary.byKind.hamzat_wasl_dropped, 3);
  assert.ok(f6Wasl.units.some(u => u.origin === 'madd_dropped_before_wasl'));

  // تحقق من التوافق الكلي مع عدد ٱ في مصحف حفص (13,483)
  let totalWaslInCorpus = 0;
  let totalWaslUnits = 0;
  for (const s of HAFS_CORPUS) {
    for (const a of s.ayahs) {
      totalWaslInCorpus += (a.textUthmani.match(/\u0671/g) || []).length;
    }
    const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    totalWaslUnits += res.summary.byKind.hamzat_wasl_realized + res.summary.byKind.hamzat_wasl_dropped;
  }
  assert.equal(totalWaslUnits, totalWaslInCorpus);
  assert.equal(totalWaslUnits, 13483);

  // تأكد من بِسْمِ ٱللَّهِ: ٱللَّهِ ثاني كلمة فلا تتحقق همزة وصلها حتى لو startMode='ibtida'
  const f1 = analyzeAyahPhoneticUnits(fatiha1, { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'ibtida' });
  assert.equal(f1.summary.byKind.hamzat_wasl_realized, 0);
  assert.equal(f1.summary.byKind.hamzat_wasl_dropped, 3);
});

// ============================================================================
// 6. الخيشوم والغنة، التنوين، وعزل رواية ورش
// ============================================================================

test('6.1 الخيشوم مؤشر متداخل لا يقتطع النون والميم ولا يزيد عدد الحروف، والتنوين لا يُحوّل آلياً إلى نون', () => {
  const inna = analyzeWordPhoneticUnits('إِنَّ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  // إِ (همزة + كسرة) + نَّ (2 نون + فتحة) = 5 وحدات محققة، ولا تضاف وحدة سادسة للخيشوم
  assert.equal(inna.summary.consonantCounts['ن'], 2);
  assert.equal(inna.summary.realizedKhayshoomOverlapCount, 2);
  assert.equal(inna.summary.pendingGhunnahContextCount, 0);
  assert.equal(inna.summary.ghunnahEventsCount, 1);
  assert.equal(inna.summary.realizedUnitsCount, 5);

  // التنوين: في الوقف مد عوض أو سقوط، وفي الإظهار نون، وفي الإخفاء unresolved
  const izhar = analyzeAyahPhoneticUnits('عَلِيمٌ حَكِيمٌ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(izhar.summary.consonantCounts['ن'], 1);

  const ikhfaTanween = analyzeAyahPhoneticUnits('عَذَابًۭا شَدِيدًا', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(ikhfaTanween.summary.consonantCounts['ن'] || 0, 0);
  assert.ok(ikhfaTanween.units.some(u => u.kind === 'unresolved' && u.origin === 'tanween_ikhfa'));
  assert.ok(ikhfaTanween.units.some(u => u.kind === 'long_vowel' && u.origin === 'madd_iwad_waqf'));

  // التقاء الساكنين: تنوين متبوع بهمزة وصل (خَيْرًا ٱلْوَصِيَّةُ 2:180) -> نون مكسورة وصلاً
  const tanweenBeforeWasl = analyzeAyahPhoneticUnits('خَيْرًا ٱلْوَصِيَّةُ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.ok(tanweenBeforeWasl.units.some(u => u.kind === 'consonant' && u.phoneme === 'ن' && u.origin === 'tanween_iltiqa_sakinayn'));
  assert.ok(tanweenBeforeWasl.units.some(u => u.kind === 'short_vowel' && u.phoneme === 'ِ' && u.origin === 'iltiqa_sakinayn_kasrah'));
});

test('6.2 لا تُطبَّق قواعد حفص على ورش أو الرواية غير المحددة', () => {
  const warshSupport = checkPhoneticUnitRiwayahSupport('warsh');
  assert.equal(warshSupport.supported, false);

  const warshSurah1 = WARSH_CORPUS.find(s => s.number === 1)!;
  const warshRes = analyzeSurahPhoneticUnits(warshSurah1.ayahs, 1, {
    riwayah: 'warsh',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  assert.equal(warshRes.isSupported, false);
  assert.equal(warshRes.units.length, 0);
  assert.ok(warshRes.unsupportedReason && warshRes.unsupportedReason.includes('ورش'));

  const unspecRes = analyzeWordPhoneticUnits('بِسْمِ', {
    riwayah: 'unspecified',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(unspecRes.isSupported, false);
});

// ============================================================================
// 7. استقلال التحليل الصوتي عن معايير الرسم الإحصائية
// ============================================================================

test('7.1 التحليل الصوتي مستقل عن تصنيفات معايير الرسم (28 / الخاصة) ويعطي لكل مدخل مخرجاته الصوتية المتوقعة مستقلةً', () => {
  // 1) التحقق البنيوي أن المحرك الصوتي لا يستورد محرك المعايير ولا يقرأ منه
  const engineSource = fs.readFileSync(path.resolve(process.cwd(), 'src/utils/phoneticUnits.ts'), 'utf8');
  assert.equal(/import\b[^;]*statisticalStandardsEngine/.test(engineSource), false);
  assert.equal(/import\b[^;]*\b(plainCounts|analyzeTextWithStandard)\b/.test(engineSource), false);
  assert.equal(engineSource.includes('analyzeSurahTajweed'), false);

  // 2) تباين معايير الرسم على النص نفسه ('ٱلصَّلَوٰةَ') مقابل ثبات وتمايز التحليل الصوتي بين مدخلات مختلفة
  const std28 = analyzeTextWithStandard('ٱلصَّلَوٰةَ', BASELINE_STANDARD_PROFILE);
  const stdSpecial = analyzeTextWithStandard('ٱلصَّلَوٰةَ', INDEPENDENT_SPECIAL_CATEGORIES_PROFILE);
  // معايير الرسم تعدّ وٰ واواً، وتفصل التاء المربوطة عن التاء فقط في المعيار الخاص
  assert.equal(std28.categoryCounts['waw'], 1);
  assert.equal(std28.categoryCounts['taa'], 1);
  assert.equal(stdSpecial.categoryCounts['taa'], 0);
  assert.equal(stdSpecial.categoryCounts['taa_marbuta'], 1);

  // بينما في المحرك الصوتي: صَّ=2 ص، وٰ=0 واو + 1 مد ألف، وة=ت (وصلاً) أو ه (وقفاً)
  const salahPhonetic = analyzeWordPhoneticUnits('ٱلصَّلَوٰةَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'ibtida' });
  assert.equal(salahPhonetic.summary.consonantCounts['و'] || 0, 0);
  assert.equal(salahPhonetic.summary.consonantCounts['ص'], 2);
  assert.equal(salahPhonetic.summary.consonantCounts['ت'], 1);
  assert.equal(salahPhonetic.summary.longVowelCounts['ا'], 1);

  // 3) مدخلات مختلفة كلياً بتوقعات صوتية مستقلة محسوبة يدوياً: مَٰلِكِ (مع مد) مقابل مَلِكِ (بلا مد)
  const malikiLong = analyzeWordPhoneticUnits('مَٰلِكِ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  const malikiShort = analyzeWordPhoneticUnits('مَلِكِ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(malikiLong.summary.longVowelCounts['ا'], 1);
  assert.equal(malikiLong.summary.shortVowelCounts['َ'], 0);
  assert.equal(malikiShort.summary.longVowelCounts['ا'], 0);
  assert.equal(malikiShort.summary.shortVowelCounts['َ'], 1);
});

// ============================================================================
// 8. عدم إصدار تصنيفات مؤكدة للحالات غير المحسومة علمياً
// ============================================================================

test('8.1 الحالات القرآنية غير المحسومة تُعاد صراحةً كـ unresolved دون تخمين صامت', () => {
  const cases: Array<{ ref: string; expectedOrigin: string }> = [
    { ref: '11:41', expectedOrigin: 'imalah_kubra' },         // مَجْر۪ىٰهَا
    { ref: '12:11', expectedOrigin: 'ishmam_rawm' },          // تَأْمَ۫نَّا
    { ref: '41:44', expectedOrigin: 'tasheel_hamza' },        // ءَا۬عْجَمِىٌّۭ
    { ref: '52:37', expectedOrigin: 'sad_seen_dual_reading' },// ٱلْمُصَۣيْطِرُونَ
    { ref: '5:28', expectedOrigin: 'idgham_naqis_ta_taa' },   // بَسَطتَ
    { ref: '68:6', expectedOrigin: 'bare_letter_unclassified' } // بِأَييِّكُمُ
  ];

  for (const c of cases) {
    const [sn, an] = c.ref.split(':').map(Number);
    const txt = getAyahText(HAFS_CORPUS, sn, an);
    const res = analyzeAyahPhoneticUnits(txt, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida',
      surahNumber: sn,
      verseNumber: an
    });
    const unresolvedMatches = res.units.filter(u => u.kind === 'unresolved' && u.origin === c.expectedOrigin);
    assert.ok(unresolvedMatches.length >= 1, `Expected unresolved(${c.expectedOrigin}) in ${c.ref}`);
    for (const u of unresolvedMatches) {
      assert.equal(u.isRealized, false);
      assert.equal(u.phoneme, null);
      assert.ok(Boolean(u.reason));
    }
  }

  // صۜ في 2:245 وَيَبْصُۜطُ محسومة سيناً في حفص (مقابل صۣ 52:37 غير المحسومة)
  const yabsutu = analyzeWordPhoneticUnits('وَيَبْصُۜطُ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(yabsutu.summary.consonantCounts['س'], 1);
  assert.equal(yabsutu.summary.consonantCounts['ص'] || 0, 0);
  assert.equal(yabsutu.summary.byKind.unresolved, 0);
});

// ============================================================================
// 9. منع الوحدات غير المحسومة من الدخول في العدادات المحققة
// ============================================================================

test('9.1 جميع أصناف unresolved لا تملك phoneme ولا تدخل realizedUnitsCount ولا العدادات الصوتية، والخيشوم محصور بموضعه المثبت', () => {
  const unresolvedSamples: Array<{ text: string; options: { pauseMode: 'wasl' | 'waqf'; startMode: 'wasl' | 'ibtida' }; expectedOrigin: string; expectKhayshoom: boolean }> = [
    { text: 'مِن سِجِّيلٍ', options: { pauseMode: 'waqf', startMode: 'wasl' }, expectedOrigin: 'noon_ikhfa', expectKhayshoom: true },
    { text: 'مَن يَقُولُ', options: { pauseMode: 'waqf', startMode: 'wasl' }, expectedOrigin: 'noon_idgham_naqis', expectKhayshoom: true },
    { text: 'عَذَابًۭا شَدِيدًا', options: { pauseMode: 'waqf', startMode: 'wasl' }, expectedOrigin: 'tanween_ikhfa', expectKhayshoom: true },
    { text: 'يَوْمَئِذٍ يَصْدُرُ', options: { pauseMode: 'waqf', startMode: 'wasl' }, expectedOrigin: 'tanween_idgham_naqis', expectKhayshoom: true },
    { text: 'أَحَدٌ', options: { pauseMode: 'wasl', startMode: 'wasl' }, expectedOrigin: 'tanween_end_without_context', expectKhayshoom: false },
    { text: 'بَسَطتَ', options: { pauseMode: 'wasl', startMode: 'wasl' }, expectedOrigin: 'idgham_naqis_ta_taa', expectKhayshoom: false },
    { text: 'نَخْلُقكُّم', options: { pauseMode: 'wasl', startMode: 'wasl' }, expectedOrigin: 'idgham_qaf_kaf', expectKhayshoom: false },
    { text: 'سَّالِمٌ', options: { pauseMode: 'wasl', startMode: 'ibtida' }, expectedOrigin: 'shaddah_at_ibtida_unresolved', expectKhayshoom: false },
    { text: getAyahText(HAFS_CORPUS, 11, 41), options: { pauseMode: 'waqf', startMode: 'ibtida' }, expectedOrigin: 'imalah_kubra', expectKhayshoom: false },
    { text: getAyahText(HAFS_CORPUS, 12, 11), options: { pauseMode: 'waqf', startMode: 'ibtida' }, expectedOrigin: 'ishmam_rawm', expectKhayshoom: false },
    { text: getAyahText(HAFS_CORPUS, 41, 44), options: { pauseMode: 'waqf', startMode: 'ibtida' }, expectedOrigin: 'tasheel_hamza', expectKhayshoom: false },
    { text: getAyahText(HAFS_CORPUS, 52, 37), options: { pauseMode: 'waqf', startMode: 'ibtida' }, expectedOrigin: 'sad_seen_dual_reading', expectKhayshoom: false },
    { text: getAyahText(HAFS_CORPUS, 68, 6), options: { pauseMode: 'waqf', startMode: 'ibtida' }, expectedOrigin: 'bare_letter_unclassified', expectKhayshoom: false }
  ];

  for (const sample of unresolvedSamples) {
    const res = analyzeAyahPhoneticUnits(sample.text, {
      riwayah: 'hafs',
      pauseMode: sample.options.pauseMode,
      startMode: sample.options.startMode
    });
    const unresolved = res.units.filter(u => u.kind === 'unresolved');
    const target = unresolved.find(u => u.origin === sample.expectedOrigin);
    assert.ok(target, `Expected unresolved origin ${sample.expectedOrigin} in ${sample.text}`);
    assert.equal(target.isRealized, false);
    assert.equal(target.phoneme, null);
    assert.equal(target.nasalOverlay.hasKhayshoomOverlap, sample.expectKhayshoom);
    assert.ok(Boolean(target.reason));

    const realizedFromFlags = res.units.filter(
      u => u.isRealized && u.kind !== 'unresolved' && u.kind !== 'excluded' && u.kind !== 'silent'
    ).length;
    assert.equal(res.summary.realizedUnitsCount, realizedFromFlags);
    assert.equal(
      res.summary.byKind.consonant +
        res.summary.byKind.long_vowel +
        res.summary.byKind.short_vowel +
        res.summary.byKind.leen +
        res.summary.byKind.hamzat_wasl_realized,
      res.summary.realizedUnitsCount
    );

    // الفصل التام بين التداخل الخيشومي المحقق وسياق الغنة غير المحسوم
    const expectedRealizedKh = res.units.filter(
      u => u.isRealized && u.kind !== 'unresolved' && u.kind !== 'silent' && u.kind !== 'excluded' && u.nasalOverlay.hasKhayshoomOverlap
    ).length;
    const expectedPendingGh = res.units.filter(
      u => u.kind === 'unresolved' && u.nasalOverlay.hasKhayshoomOverlap
    ).length;
    assert.equal(res.summary.realizedKhayshoomOverlapCount, expectedRealizedKh);
    assert.equal(res.summary.pendingGhunnahContextCount, expectedPendingGh);
    assert.equal(
      res.summary.pendingGhunnahContextCount >= (sample.expectKhayshoom ? 1 : 0),
      true,
      `Expected pendingGhunnahContextCount consistency in ${sample.text}`
    );
  }

  // ختام أَحَدٌ وصلاً بلا كلمة تالية: الدال + فتحة/ضمة التنوين فقط محققتان، أما نهاية التنوين فـ unresolved دون خيشوم
  const ahadunWasl = analyzeWordPhoneticUnits('أَحَدٌ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.deepEqual(
    ahadunWasl.units.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, isRealized: u.isRealized, kh: u.nasalOverlay.hasKhayshoomOverlap })),
    [
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_on_chair', isRealized: true, kh: false },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true, kh: false },
      { kind: 'consonant', phoneme: 'ح', origin: 'base_consonant', isRealized: true, kh: false },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true, kh: false },
      { kind: 'consonant', phoneme: 'د', origin: 'base_consonant', isRealized: true, kh: false },
      { kind: 'short_vowel', phoneme: 'ُ', origin: 'tanween_short_vowel', isRealized: true, kh: false },
      { kind: 'unresolved', phoneme: null, origin: 'tanween_end_without_context', isRealized: false, kh: false }
    ]
  );
  assert.equal(ahadunWasl.summary.realizedUnitsCount, 6);
  assert.equal(ahadunWasl.summary.realizedKhayshoomOverlapCount, 0);
  assert.equal(ahadunWasl.summary.pendingGhunnahContextCount, 0);
  assert.equal(ahadunWasl.summary.ghunnahEventsCount, 0);

  // منع تكرار الغنة عند الإدغام في نون أو ميم مشددتين: مِن مَّالٍ
  const minMal = analyzeAyahPhoneticUnits('مِن مَّالٍ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  const silentIdghamNoon = minMal.units.find(u => u.origin === 'total_idgham_into_next_shaddah')!;
  assert.equal(silentIdghamNoon.kind, 'silent');
  assert.equal(silentIdghamNoon.isRealized, false);
  assert.equal(silentIdghamNoon.nasalOverlay.hasKhayshoomOverlap, false);
  assert.equal(silentIdghamNoon.nasalOverlay.ghunnahSource, 'noon_sakinah_idgham_ghunnah');
  assert.equal(minMal.summary.realizedKhayshoomOverlapCount, 3); // مِ (1) + مَّ (2 وحدتان محققتان)
  assert.equal(minMal.summary.pendingGhunnahContextCount, 0);
  assert.equal(minMal.summary.ghunnahEventsCount, 2); // مِ (1) + مَّ المدغم فيها (1) دون تكرار على ن الصامتة

  // إخفاء النون الساكنة: النون تبقى غير محققة (realizedKh=1 للميم فقط، pendingGh=1 للنون المخفاة)
  const minSijjil = analyzeAyahPhoneticUnits('مِن سِجِّيلٍ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(minSijjil.summary.realizedKhayshoomOverlapCount, 1); // مِ فقط
  assert.equal(minSijjil.summary.pendingGhunnahContextCount, 1); // نْ المخفاة
  assert.equal(minSijjil.summary.ghunnahEventsCount, 1); // مِ المحققة فقط

  // الحروف المقطعة (excluded) وsilent لا تدخل في realizedKhayshoomOverlapCount
  const alifLamMeem = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 2, 1), {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 1
  });
  assert.equal(alifLamMeem.summary.byKind.excluded, 1);
  assert.equal(alifLamMeem.summary.realizedKhayshoomOverlapCount, 0);
  assert.equal(alifLamMeem.summary.pendingGhunnahContextCount, 0);
  assert.equal(alifLamMeem.summary.ghunnahEventsCount, 0);
});

// ============================================================================
// 10. عدم تكرار الحركات قبل المد الساقط (الفتحة والضمة والكسرة)
// ============================================================================

test('10.1 الحركة قبل المد الساقط لالتقاء الساكنين تصدر مرة واحدة كـ shortened_before_wasl مع حفظ مصدرها الكتابي', () => {
  // 1) الفتحة: ٱهْدِنَا ٱلصِّرَٰطَ
  const ihdinaSirat = analyzeAyahPhoneticUnits('ٱهْدِنَا ٱلصِّرَٰطَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  const ihdinaUnits = ihdinaSirat.units.filter(u => u.position.wordIndex === 0);
  assert.deepEqual(
    ihdinaUnits.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, carrier: u.orthographicCarrier, raw: u.rawSegment })),
    [
      { kind: 'hamzat_wasl', phoneme: 'ء', origin: 'hamzat_wasl_ibtida', carrier: undefined, raw: 'ٱ' },
      { kind: 'consonant', phoneme: 'ه', origin: 'base_consonant', carrier: undefined, raw: 'هْ' },
      { kind: 'consonant', phoneme: 'د', origin: 'base_consonant', carrier: undefined, raw: 'دِ' },
      { kind: 'short_vowel', phoneme: 'ِ', origin: 'short_kasrah', carrier: undefined, raw: 'ِ' },
      { kind: 'consonant', phoneme: 'ن', origin: 'base_consonant', carrier: undefined, raw: 'نَ' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'shortened_before_wasl', carrier: 'ن', raw: 'نَ' },
      { kind: 'silent', phoneme: null, origin: 'madd_dropped_before_wasl', carrier: undefined, raw: 'ا' }
    ]
  );
  assert.equal(ihdinaUnits.filter(u => u.kind === 'short_vowel' && u.phoneme === 'َ').length, 1);

  // 2) الفتحة على الألف المقصورة: عَلَى ٱللَّهِ
  const alaAllah = analyzeAyahPhoneticUnits('عَلَى ٱللَّهِ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  const alaUnits = alaAllah.units.filter(u => u.position.wordIndex === 0);
  assert.deepEqual(
    alaUnits.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, carrier: u.orthographicCarrier })),
    [
      { kind: 'consonant', phoneme: 'ع', origin: 'base_consonant', carrier: undefined },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', carrier: undefined },
      { kind: 'consonant', phoneme: 'ل', origin: 'base_consonant', carrier: undefined },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'shortened_before_wasl', carrier: 'ل' },
      { kind: 'silent', phoneme: null, origin: 'madd_dropped_before_wasl', carrier: undefined }
    ]
  );
  assert.equal(alaUnits.filter(u => u.kind === 'short_vowel' && u.phoneme === 'َ').length, 2);

  // 3) الكسرة: فِى ٱلْأَرْضِ
  const fiAlArd = analyzeAyahPhoneticUnits('فِى ٱلْأَرْضِ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  const fiUnits = fiAlArd.units.filter(u => u.position.wordIndex === 0);
  assert.deepEqual(
    fiUnits.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, carrier: u.orthographicCarrier, raw: u.rawSegment })),
    [
      { kind: 'consonant', phoneme: 'ف', origin: 'base_consonant', carrier: undefined, raw: 'فِ' },
      { kind: 'short_vowel', phoneme: 'ِ', origin: 'shortened_before_wasl', carrier: 'ف', raw: 'فِ' },
      { kind: 'silent', phoneme: null, origin: 'madd_dropped_before_wasl', carrier: undefined, raw: 'ى' }
    ]
  );

  // 4) الضمة: ذُو ٱلْفَضْلِ
  const dhuAlFadl = analyzeAyahPhoneticUnits('ذُو ٱلْفَضْلِ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  const dhuUnits = dhuAlFadl.units.filter(u => u.position.wordIndex === 0);
  assert.deepEqual(
    dhuUnits.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, carrier: u.orthographicCarrier, raw: u.rawSegment })),
    [
      { kind: 'consonant', phoneme: 'ذ', origin: 'base_consonant', carrier: undefined, raw: 'ذُ' },
      { kind: 'short_vowel', phoneme: 'ُ', origin: 'shortened_before_wasl', carrier: 'ذ', raw: 'ذُ' },
      { kind: 'silent', phoneme: null, origin: 'madd_dropped_before_wasl', carrier: undefined, raw: 'و' }
    ]
  );
});

// ============================================================================
// 11. الواو المدية مع ألف الصفر المستدير قبل همزة الوصل
// ============================================================================

test('11.1 الواو المدية المتبوعة بألف الصفر المستدير (و۟ / وا۟) تسقط قبل همزة الوصل وتبقى مدّاً عند الوقف', () => {
  // 2:14 لَقُوا۟ ٱلَّذِينَ
  const laqu = analyzeAyahPhoneticUnits('لَقُوا۟ ٱلَّذِينَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  const laquFirstWord = laqu.units.filter(u => u.position.wordIndex === 0);
  assert.deepEqual(
    laquFirstWord.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin })),
    [
      { kind: 'consonant', phoneme: 'ل', origin: 'base_consonant' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah' },
      { kind: 'consonant', phoneme: 'ق', origin: 'base_consonant' },
      { kind: 'short_vowel', phoneme: 'ُ', origin: 'shortened_before_wasl' },
      { kind: 'silent', phoneme: null, origin: 'madd_dropped_before_wasl' },
      { kind: 'silent', phoneme: null, origin: 'sifr_mustadir' }
    ]
  );
  assert.equal(laquFirstWord.filter(u => u.kind === 'long_vowel').length, 0);

  // 2:24 فَٱتَّقُوا۟ ٱلنَّارَ
  const fattaqu = analyzeAyahPhoneticUnits('فَٱتَّقُوا۟ ٱلنَّارَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  assert.equal(fattaqu.summary.longVowelCounts['و'], 0);
  assert.equal(fattaqu.summary.shortVowelCounts['ُ'], 1);
  assert.equal(fattaqu.units.filter(u => u.origin === 'madd_dropped_before_wasl').length, 1);

  // عند الوقف على لَقُوا۟ تبقى الواو المدية محققة
  const laquWaqf = analyzeWordPhoneticUnits('لَقُوا۟', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'wasl'
  });
  assert.equal(laquWaqf.summary.longVowelCounts['و'], 1);
  assert.equal(laquWaqf.summary.shortVowelCounts['ُ'], 0);
});

// ============================================================================
// 12. الشدة في بداية الآية والتمييز بين الابتداء والوصل
// ============================================================================

test('12.1 إسقاط الشدة عند الابتداء مشروط بسياق إدغام وصلي موثق فعلياً؛ والكلمات المستقلة بلا سياق تُعاد unresolved', () => {
  // 1) كلمات منفردة تبدأ بحروف مشددة بدون أي سياق سابق -> لا يجوز إسقاط شدتها افتراضاً، بل تعاد unresolved
  for (const isolated of ['فِّى', 'عَّلَيْهِ', 'تَّوَّابُ', 'صَّالِحٌ', 'سَّالِمٌ', 'لِّلَّهِ', 'مَّا']) {
    const res = analyzeWordPhoneticUnits(isolated, {
      riwayah: 'hafs',
      pauseMode: 'wasl',
      startMode: 'ibtida'
    });
    assert.equal(res.units[0].kind, 'unresolved', `Expected unresolved on contextless ${isolated}`);
    assert.equal(res.units[0].origin, 'shaddah_at_ibtida_unresolved');
    assert.equal(res.units[0].isRealized, false);
    assert.equal(res.units[0].phoneme, null);
    assert.ok(res.units[0].originalMarks.includes('\u0651'));
  }

  // 2) داخل السورة الكاملة (مع وجود الآية السابقة المثبتة للإدغام الوصلي) تسقط الشدة عند الابتداء وتتحقق تضعيفاً عند الوصل
  for (const [sn, an, expectedLetter, hasNasal] of [
    [2, 105, 'م', true],
    [2, 284, 'ل', false],
    [3, 193, 'ر', false],
    [17, 47, 'ن', true],
    [47, 15, 'م', true]
  ] as const) {
    const surah = HAFS_CORPUS.find(s => s.number === sn)!;
    const twoAyahs = surah.ayahs.slice(an - 2, an); // الآية السابقة + الآية المستهدفة
    const ibtidaRes = analyzeSurahPhoneticUnits(twoAyahs, sn, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    const firstUnit = ibtidaRes.units.find(u => u.position.verseNumber === an && u.position.wordIndex === 0)!;
    assert.equal(firstUnit.kind, 'consonant');
    assert.equal(firstUnit.phoneme, expectedLetter);
    assert.equal(firstUnit.origin, 'initial_wasl_shaddah_dropped_in_ibtida');
    assert.equal(firstUnit.geminationRole, 'none');
    assert.ok(firstUnit.originalMarks.includes('\u0651'));
    assert.equal(firstUnit.nasalOverlay.hasKhayshoomOverlap, hasNasal);
    if (hasNasal) {
      assert.notEqual(firstUnit.nasalOverlay.ghunnahSource, 'noon_mushaddadah');
      assert.notEqual(firstUnit.nasalOverlay.ghunnahSource, 'meem_mushaddadah');
    }

    // في الوصل مع الآية السابقة تتحقق وحدتان مشددتان
    const waslRes = analyzeSurahPhoneticUnits(twoAyahs, sn, {
      riwayah: 'hafs',
      pauseMode: 'wasl',
      startMode: 'ibtida'
    });
    const firstInWasl = waslRes.units.filter(u => u.position.verseNumber === an && u.position.wordIndex === 0 && u.phoneme === expectedLetter);
    assert.deepEqual(
      firstInWasl.slice(0, 2).map(u => ({ origin: u.origin, gem: u.geminationRole })),
      [
        { origin: 'geminated_consonant', gem: 'first_sakin' },
        { origin: 'geminated_consonant', gem: 'second_mutaharrik' }
      ]
    );
  }

  // 3) التحقق من جميع الحالات الـ 176 في مصحف حفص بأن لكل حالة آية سابقة مبررة فعلياً لإدغامها (تنوين أو ميم ساكنة)
  let verifiedCount = 0;
  for (const s of HAFS_CORPUS) {
    const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    const droppedHere = res.units.filter(u => u.origin === 'initial_wasl_shaddah_dropped_in_ibtida');
    for (const u of droppedHere) {
      verifiedCount++;
      const verseNum = u.position.verseNumber!;
      assert.ok(verseNum > 1, `Expected verse > 1 for ${s.number}:${verseNum}`);
      const prevAyah = s.ayahs.find(a => a.numberInSurah === verseNum - 1)!.textUthmani;
      const prevLastWord = prevAyah.trim().split(/\s+/).filter(t => !/^[\uFEFF\u06D6-\u06DC\u06DE\u06E9]+$/.test(t)).pop()!;
      const hasPrevTanween = /[\u064B\u064C\u064D\u065E]/.test(prevLastWord);
      const prevPlain = prevLastWord.replace(/[\uFEFF\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
      const isMeemBeforeMeem = u.phoneme === 'م' && prevPlain.endsWith('م');
      assert.ok(hasPrevTanween || isMeemBeforeMeem, `Missing preceding assimilation context before ${s.number}:${verseNum}`);
    }
    assert.equal(res.units.filter(u => u.origin === 'shaddah_at_ibtida_unresolved').length, 0);
  }
  assert.equal(verifiedCount, 176);
});

// ============================================================================
// 13. الإدغام الكامل والناقص والمتماثلين والمتجانسين
// ============================================================================

test('13.1 الإدغام الكامل في المتماثلين والمتجانسين لا يُنتج ثلاثة صوامت، وإدغام نَخْلُقكُّم وبَسَطتَ يُفصلان كـ unresolved', () => {
  const totalCases: Array<{ label: string; text: string; targetConsonant: string; expectedCount: number; expectedGhunnah: boolean }> = [
    { label: '17:33 يُسْرِف فِّى', text: 'يُسْرِف فِّى', targetConsonant: 'ف', expectedCount: 2, expectedGhunnah: false },
    { label: '18:78 تَسْتَطِع عَّلَيْهِ', text: 'تَسْتَطِع عَّلَيْهِ', targetConsonant: 'ع', expectedCount: 2, expectedGhunnah: false },
    { label: '18:82 تَسْطِع عَّلَيْهِ', text: 'تَسْطِع عَّلَيْهِ', targetConsonant: 'ع', expectedCount: 2, expectedGhunnah: false },
    { label: '16:76 يُوَجِّههُّ', text: 'يُوَجِّههُّ', targetConsonant: 'ه', expectedCount: 2, expectedGhunnah: false },
    { label: '24:33 يُكْرِههُّنَّ', text: 'يُكْرِههُّنَّ', targetConsonant: 'ه', expectedCount: 2, expectedGhunnah: false },
    { label: '7:176 يَلْهَث ذَّٰلِكَ', text: 'يَلْهَث ذَّٰلِكَ', targetConsonant: 'ذ', expectedCount: 2, expectedGhunnah: false },
    { label: '83:3 أَو وَّزَنُوهُمْ', text: 'أَو وَّزَنُوهُمْ', targetConsonant: 'و', expectedCount: 2, expectedGhunnah: false },
    { label: '2:88 بَل لَّعَنَهُمُ', text: 'بَل لَّعَنَهُمُ', targetConsonant: 'ل', expectedCount: 2, expectedGhunnah: false },
    { label: '3:122 وَدَّت طَّآئِفَةٌ', text: 'وَدَّت طَّآئِفَةٌ', targetConsonant: 'ط', expectedCount: 2, expectedGhunnah: false }
  ];

  for (const c of totalCases) {
    const res = analyzeAyahPhoneticUnits(c.text, { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
    assert.equal(
      res.summary.consonantCounts[c.targetConsonant],
      c.expectedCount,
      `${c.label}: expected exactly ${c.expectedCount} of ${c.targetConsonant}`
    );
    const idghamSilent = res.units.filter(u => u.kind === 'silent' && u.origin === 'total_idgham_into_next_shaddah');
    assert.equal(idghamSilent.length, 1, `${c.label}: expected 1 silent total_idgham_into_next_shaddah`);
    assert.equal(idghamSilent[0].nasalOverlay.hasKhayshoomOverlap, c.expectedGhunnah);
  }

  // 77:20 أَلَمْ نَخْلُقكُّم: لا تُحذف ق صامتة ولا تُحتسب ثلاثة صوامت، بل ق = unresolved(idgham_qaf_kaf) وكّ = 2
  const nakhluqkum = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 77, 20), {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 77,
    verseNumber: 20
  });
  const nakhlWords = nakhluqkum.units.filter(u => u.position.wordText.includes('نَخْلُق'));
  assert.equal(nakhlWords.filter(u => u.origin === 'idgham_qaf_kaf' && u.kind === 'unresolved' && !u.isRealized).length, 1);
  assert.equal(nakhlWords.filter(u => u.phoneme === 'ك' && u.isRealized).length, 2);
  assert.equal(nakhlWords.filter(u => u.phoneme === 'ق').length, 0);

  // الإدغام الناقص مفصول عن الكامل: 5:28 بَسَطتَ ومَن يَقُولُ
  const basatta = analyzeWordPhoneticUnits('بَسَطتَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(basatta.units.filter(u => u.origin === 'idgham_naqis_ta_taa' && u.kind === 'unresolved').length, 1);
  assert.equal(basatta.summary.consonantCounts['ت'], 1);

  const manYaqul = analyzeAyahPhoneticUnits('مَن يَقُولُ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(manYaqul.units.filter(u => u.origin === 'noon_idgham_naqis' && u.kind === 'unresolved').length, 1);

  // صامت مجرد قبل مشدد لا يطابق قاعدة إدغام موثقة -> unresolved لا تعميم
  const arbitraryBeforeShaddah = analyzeAyahPhoneticUnits('ج كَّتَبَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(arbitraryBeforeShaddah.units[0].kind, 'unresolved');
  assert.equal(arbitraryBeforeShaddah.units[0].origin, 'bare_letter_unclassified');
});

// ============================================================================
// 14. الياء الصغيرة المفتوحة والمكسورة والمتحركة
// ============================================================================

test('14.1 الياء الصغيرة المتحركة (27:36 ءَاتَىٰنِۦَ، 25:49، 7:196، وۦُ) تصنف صامتاً يائياً مع حفظ الحركات', () => {
  // 27:36 ءَاتَىٰنِۦَ وصلاً: كسرة النون + ياء صامتة + فتحة الياء، وصفر مد ياء
  const aataniWasl = analyzeWordPhoneticUnits('ءَاتَىٰنِۦَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.deepEqual(
    aataniWasl.units.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin })),
    [
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_standalone' },
      { kind: 'long_vowel', phoneme: 'ا', origin: 'madd_alif' },
      { kind: 'consonant', phoneme: 'ت', origin: 'base_consonant' },
      { kind: 'long_vowel', phoneme: 'ا', origin: 'madd_alif_maqsura' },
      { kind: 'consonant', phoneme: 'ن', origin: 'base_consonant' },
      { kind: 'short_vowel', phoneme: 'ِ', origin: 'short_kasrah' },
      { kind: 'consonant', phoneme: 'ي', origin: 'small_yaa_consonant' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah' }
    ]
  );
  assert.equal(aataniWasl.summary.longVowelCounts['ي'], 0);

  // 27:36 ءَاتَىٰنِۦَ وقفاً: تسقط الفتحة الأخيرة فقط بينما تبقى كسرة النون وصامت الياء
  const aataniWaqf = analyzeWordPhoneticUnits('ءَاتَىٰنِۦَ', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'wasl'
  });
  assert.equal(aataniWaqf.summary.shortVowelCounts['ِ'], 1);
  assert.equal(aataniWaqf.summary.consonantCounts['ي'], 1);
  assert.equal(aataniWaqf.summary.longVowelCounts['ي'], 0);
  assert.equal(aataniWaqf.units[aataniWaqf.units.length - 1].origin, 'short_vowel_dropped_in_waqf');

  // 7:196 وَلِۦِّىَ: الياء الصغيرة المشددة تتفكك ياءين وتبقى كسرة اللام
  const waliyyiya = analyzeWordPhoneticUnits(
    getAyahText(HAFS_CORPUS, 7, 196).split(/\s+/).find(w => w.includes('\u06E6'))!,
    { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' }
  );
  assert.equal(waliyyiya.summary.consonantCounts['ي'], 3); // ۦّ (2) + ىَ (1)
  assert.equal(waliyyiya.summary.longVowelCounts['ي'], 0);
  assert.equal(waliyyiya.summary.shortVowelCounts['ِ'], 2); // لِ + ۦِّ

  // حالة اصطناعية بياء صغيرة مضمومة (ۦُ) مقابل ياء صلة مدية غير مشكولة (بِهِۦ)
  const smallYaaDammah = analyzeWordPhoneticUnits('نِۦُ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.deepEqual(
    smallYaaDammah.units.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin })),
    [
      { kind: 'consonant', phoneme: 'ن', origin: 'base_consonant' },
      { kind: 'short_vowel', phoneme: 'ِ', origin: 'short_kasrah' },
      { kind: 'consonant', phoneme: 'ي', origin: 'small_yaa_consonant' },
      { kind: 'short_vowel', phoneme: 'ُ', origin: 'short_dammah' }
    ]
  );

  const bihi = analyzeWordPhoneticUnits('بِهِۦ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(bihi.summary.longVowelCounts['ي'], 1);
  assert.equal(bihi.summary.consonantCounts['ي'] || 0, 0);
});

// ============================================================================
// 15. تحليل الوصل عبر حدود الآيات وعقد pauseMode / startMode
// ============================================================================

test('15.1 الوصل على مستوى السورة يصل نهاية الآية ببداية الآية التالية ويرفض الوضع المتناقض waqf+wasl', () => {
  // سورة الإخلاص (112) في الوصل المتصل:
  // أَحَدٌ (112:1) + ٱللَّهُ (112:2) -> التقاء الساكنين (ن مكسورة)، همزات وصل 112:2 و 112:3 ساقطة، وأَحَدٌ (112:4) فقط end_without_context
  const s112 = HAFS_CORPUS.find(s => s.number === 112)!;
  const res112Wasl = analyzeSurahPhoneticUnits(s112.ayahs, 112, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  assert.equal(res112Wasl.isSupported, true);
  assert.equal(res112Wasl.summary.byKind.hamzat_wasl_realized, 0);
  assert.equal(res112Wasl.summary.byKind.hamzat_wasl_dropped, 3);
  assert.equal(res112Wasl.units.filter(u => u.origin === 'tanween_iltiqa_sakinayn' && u.position.verseNumber === 1).length, 1);
  assert.equal(res112Wasl.units.filter(u => u.origin === 'tanween_end_without_context').length, 1);
  assert.equal(res112Wasl.units.find(u => u.origin === 'tanween_end_without_context')!.position.verseNumber, 4);

  // 2:104 -> 2:105: عَذَابٌ أَلِيمٌ (104) + مَّا (105) -> إدغام تنوين (104) في ميم (105) المشددة، ولا تُسقط شدة مَّا في الوصل
  const s2 = HAFS_CORPUS.find(s => s.number === 2)!;
  const res2Boundary = analyzeSurahPhoneticUnits(s2.ayahs.slice(103, 105), 2, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  assert.equal(
    res2Boundary.units.filter(u => u.position.verseNumber === 104 && u.origin === 'tanween_idgham_total').length,
    1
  );
  assert.equal(
    res2Boundary.units.filter(u => u.position.verseNumber === 105 && u.position.wordIndex === 0 && u.origin === 'geminated_consonant').length,
    2
  );
  assert.equal(res2Boundary.units.filter(u => u.origin === 'tanween_end_without_context').length, 0);

  // عبر حدود الآيات في سورة طه (20:4 ٱلْعُلَى -> 20:5 ٱلرَّحْمَٰنُ): سقوط مد الألف المقصورة أمام همزة الوصل في الآية التالية
  const s20 = HAFS_CORPUS.find(s => s.number === 20)!;
  const res20Boundary = analyzeSurahPhoneticUnits(s20.ayahs.slice(3, 5), 20, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  const alUlaUnits = res20Boundary.units.filter(u => u.position.verseNumber === 4 && u.position.isAyahEnd);
  assert.equal(alUlaUnits.filter(u => u.origin === 'shortened_before_wasl' && u.phoneme === 'َ').length, 1);
  assert.equal(alUlaUnits.filter(u => u.origin === 'madd_dropped_before_wasl').length, 1);
  assert.equal(alUlaUnits.filter(u => u.kind === 'long_vowel').length, 0);

  // على مستوى المصحف كله في الوصل المتصل: فقط 36 تنويناً في أواخر السور تبقى tanween_end_without_context (لا 2,008)
  let surahFinalUnresolvedTanween = 0;
  for (const s of HAFS_CORPUS) {
    const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'wasl',
      startMode: 'ibtida'
    });
    surahFinalUnresolvedTanween += res.units.filter(u => u.origin === 'tanween_end_without_context').length;
  }
  assert.equal(surahFinalUnresolvedTanween, 36);

  // الجمع المتناقض pauseMode: 'waqf' + startMode: 'wasl' عبر أكثر من آية مرفوض صراحةً
  const incoherent = analyzeSurahPhoneticUnits(s112.ayahs, 112, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'wasl'
  });
  assert.equal(incoherent.isSupported, false);
  assert.equal(incoherent.units.length, 0);
  assert.ok(incoherent.unsupportedReason && incoherent.unsupportedReason.includes('متعارض'));
});

// ============================================================================
// 16. المحرف القياسي آ (U+0622)
// ============================================================================

test('16.1 دعم المحرف القياسي آ (U+0622) في المدخلات غير العثمانية مع فصل الهمزة عن كرسيها دون التأثير في النص العثماني', () => {
  const amana = analyzeWordPhoneticUnits('آمَنَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  assert.deepEqual(
    amana.units.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, carrier: u.orthographicCarrier, base: u.orthographicBase })),
    [
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_on_chair', carrier: 'ا', base: '\u0622' },
      { kind: 'long_vowel', phoneme: 'ا', origin: 'madd_alif', carrier: '\u0622', base: 'ا' },
      { kind: 'consonant', phoneme: 'م', origin: 'base_consonant', carrier: undefined, base: 'م' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', carrier: undefined, base: 'َ' },
      { kind: 'consonant', phoneme: 'ن', origin: 'base_consonant', carrier: undefined, base: 'ن' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', carrier: undefined, base: 'َ' }
    ]
  );

  // آ في وسط الكلمة (مَآبٍ) وقبل همزة الوصل (قَرَآ ٱلْكِتَابَ) وعند تنوين سابق (عَلِيمٌ آمَنَ)
  const maabin = analyzeWordPhoneticUnits('مَآبٍ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'wasl' });
  assert.equal(maabin.summary.consonantCounts['ء'], 1);
  assert.equal(maabin.summary.longVowelCounts['ا'], 1);
  assert.equal(maabin.summary.consonantCounts['م'], 1);
  assert.equal(maabin.summary.consonantCounts['ب'], 1);

  const qaraaWasl = analyzeAyahPhoneticUnits('قَرَآ ٱلْكِتَابَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  const qaraaWord = qaraaWasl.units.filter(u => u.position.wordIndex === 0);
  assert.deepEqual(
    qaraaWord.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin })),
    [
      { kind: 'consonant', phoneme: 'ق', origin: 'base_consonant' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah' },
      { kind: 'consonant', phoneme: 'ر', origin: 'base_consonant' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah' },
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_on_chair' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'shortened_before_wasl' },
      { kind: 'silent', phoneme: null, origin: 'madd_dropped_before_wasl' }
    ]
  );

  const tanweenBeforeMadda = analyzeAyahPhoneticUnits('عَلِيمٌ آمَنَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(tanweenBeforeMadda.units.filter(u => u.origin === 'tanween_izhar').length, 1);

  // التأكد أن النص العثماني في مصحف حفص لا يحتوي على U+0622 وأن عدده لا يتأثر
  let uthmaniAlefMaddaCount = 0;
  for (const s of HAFS_CORPUS) {
    for (const a of s.ayahs) {
      uthmaniAlefMaddaCount += (a.textUthmani.match(/\u0622/g) || []).length;
    }
  }
  assert.equal(uthmaniAlefMaddaCount, 0);
});

// ============================================================================
// 17. ثوابت الإغلاق الشاملة على كامل مصحف حفص (6,236 آية)
// ============================================================================

test('17.1 ثوابت كامل مصحف حفص في الوقف والوصل: عدم تحقق unresolved/silent/excluded وفصل العدادات الثلاثة للخيشوم والغنة', () => {
  for (const mode of [
    {
      pauseMode: 'waqf' as const,
      startMode: 'ibtida' as const,
      expectedRealizedKh: 57049,
      expectedPendingGh: 7731,
      expectedGhEvents: 49769,
      expectedTotalUnits: 531539,
      expectedRealizedUnits: 487776,
      expectedConsonant: 271595,
      expectedShortVowel: 161612
    },
    {
      pauseMode: 'wasl' as const,
      startMode: 'ibtida' as const,
      expectedRealizedKh: 57564,
      expectedPendingGh: 9071,
      expectedGhEvents: 50223,
      expectedTotalUnits: 534682,
      expectedRealizedUnits: 493123,
      expectedConsonant: 272225,
      expectedShortVowel: 167448
    }
  ]) {
    let totalRealizedKh = 0;
    let totalPendingGh = 0;
    let totalGhEvents = 0;
    let totalUnitsEmitted = 0;
    let totalRealizedUnits = 0;
    let totalConsonant = 0;
    let totalShortVowel = 0;

    for (const s of HAFS_CORPUS) {
      const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
        riwayah: 'hafs',
        pauseMode: mode.pauseMode,
        startMode: mode.startMode
      });
      for (const u of res.units) {
        if (u.kind === 'unresolved' || u.kind === 'silent' || u.kind === 'excluded') {
          assert.equal(u.isRealized, false, `Non-realized kind ${u.kind} marked realized in ${s.number}:${u.position.verseNumber}`);
          assert.equal(u.phoneme, null, `Non-realized kind ${u.kind} has non-null phoneme in ${s.number}:${u.position.verseNumber}`);
        }
        if (u.kind === 'silent') {
          assert.equal(u.nasalOverlay.hasKhayshoomOverlap, false, `Silent unit should not claim khayshoom overlap in ${s.number}:${u.position.verseNumber}`);
        }
      }
      totalRealizedKh += res.summary.realizedKhayshoomOverlapCount;
      totalPendingGh += res.summary.pendingGhunnahContextCount;
      totalGhEvents += res.summary.ghunnahEventsCount;
      totalUnitsEmitted += res.summary.totalUnitsEmitted;
      totalRealizedUnits += res.summary.realizedUnitsCount;
      totalConsonant += res.summary.byKind.consonant;
      totalShortVowel += res.summary.byKind.short_vowel;
    }

    assert.equal(totalRealizedKh, mode.expectedRealizedKh);
    assert.equal(totalPendingGh, mode.expectedPendingGh);
    assert.equal(totalGhEvents, mode.expectedGhEvents);
    assert.equal(totalUnitsEmitted, mode.expectedTotalUnits);
    assert.equal(totalRealizedUnits, mode.expectedRealizedUnits);
    assert.equal(totalConsonant, mode.expectedConsonant);
    assert.equal(totalShortVowel, mode.expectedShortVowel);
  }
});

// ============================================================================
// 18. الحفاظ على الوحدات المحققة داخل المواضع غير المحسومة (41:44، 52:37، 12:11)
// ============================================================================

test('18.1 41:44 (ءَا۬عْجَمِىٌّۭ): بقاء فتحة الهمزة الأولى محققةً مع إبقاء موضع التسهيل unresolved دون ابتلاع', () => {
  const ayah41_44 = getAyahText(HAFS_CORPUS, 41, 44);
  const res = analyzeAyahPhoneticUnits(ayah41_44, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 41,
    verseNumber: 44
  });

  const targetUnits = res.units.filter(u => u.position.wordText.includes('\u06EC'));
  assert.deepEqual(
    targetUnits.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, isRealized: u.isRealized })),
    [
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_standalone', isRealized: true },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true },
      { kind: 'unresolved', phoneme: null, origin: 'tasheel_hamza', isRealized: false },
      { kind: 'consonant', phoneme: 'ع', origin: 'base_consonant', isRealized: true },
      { kind: 'consonant', phoneme: 'ج', origin: 'base_consonant', isRealized: true },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true },
      { kind: 'consonant', phoneme: 'م', origin: 'base_consonant', isRealized: true },
      { kind: 'short_vowel', phoneme: 'ِ', origin: 'short_kasrah', isRealized: true },
      { kind: 'consonant', phoneme: 'ي', origin: 'geminated_consonant', isRealized: true },
      { kind: 'consonant', phoneme: 'ي', origin: 'geminated_consonant', isRealized: true },
      { kind: 'short_vowel', phoneme: 'ُ', origin: 'tanween_short_vowel', isRealized: true },
      { kind: 'unresolved', phoneme: null, origin: 'tanween_idgham_naqis', isRealized: false }
    ]
  );

  // تحقق من الكلمة منفردة واتساق العدادات في الملخص
  const wordOnly = analyzeWordPhoneticUnits(targetUnits[0].position.wordText, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'wasl'
  });
  assert.equal(wordOnly.summary.consonantCounts['ء'], 1);
  assert.equal(wordOnly.summary.shortVowelCounts['َ'], 2); // فتحة ءَ + فتحة جَ
  assert.equal(wordOnly.summary.longVowelCounts['ا'], 0);
  assert.equal(wordOnly.summary.byKind.unresolved, 1);
  assert.equal(wordOnly.summary.realizedUnitsCount, 9);
});

test('18.2 52:37 (ٱلْمُصَۣيْطِرُونَ): بقاء الفتحة المحققة على صَۣ مرةً واحدةً مع إبقاء الصاد/السين unresolved', () => {
  const ayah52_37 = getAyahText(HAFS_CORPUS, 52, 37);

  for (const pauseMode of ['waqf', 'wasl'] as const) {
    const res = analyzeAyahPhoneticUnits(ayah52_37, {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'ibtida',
      surahNumber: 52,
      verseNumber: 37
    });

    const musaytirUnits = res.units.filter(u => u.position.wordText.includes('\u06E3'));
    const sadSeenUnit = musaytirUnits.find(u => u.origin === 'sad_seen_dual_reading')!;
    assert.equal(sadSeenUnit.kind, 'unresolved');
    assert.equal(sadSeenUnit.isRealized, false);
    assert.equal(sadSeenUnit.phoneme, null);

    // الفتحة على صَۣ تصدر مرة واحدة مباشرة بعد وحدة صَۣ، وقبل ياء اللين
    const sadIdx = musaytirUnits.indexOf(sadSeenUnit);
    assert.deepEqual(
      musaytirUnits.slice(sadIdx, sadIdx + 3).map(u => ({
        kind: u.kind,
        phoneme: u.phoneme,
        origin: u.origin,
        isRealized: u.isRealized
      })),
      [
        { kind: 'unresolved', phoneme: null, origin: 'sad_seen_dual_reading', isRealized: false },
        { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true },
        { kind: 'leen', phoneme: 'ي', origin: 'leen_yaa', isRealized: true }
      ]
    );

    const fathahCountInWord = musaytirUnits.filter(u => u.kind === 'short_vowel' && u.phoneme === 'َ').length;
    assert.equal(fathahCountInWord, pauseMode === 'waqf' ? 1 : 2);
  }

  // اتساق عدادات الكلمة كاملة
  const wordWasl = analyzeWordPhoneticUnits('ٱلْمُصَۣيْطِرُونَ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  assert.equal(wordWasl.summary.shortVowelCounts['َ'], 2);
  assert.equal(wordWasl.summary.leenCounts['ي'], 1);
  assert.equal(wordWasl.summary.byKind.unresolved, 1);
  assert.equal(wordWasl.summary.realizedUnitsCount, 12);
});

test('18.3 12:11 (تَأْمَ۫نَّا): بقاء الميم وفتحتها محققتين ووضع تضعيف النون في unresolved (ishmam_rawm)', () => {
  const ayah12_11 = getAyahText(HAFS_CORPUS, 12, 11);
  const res = analyzeAyahPhoneticUnits(ayah12_11, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 12,
    verseNumber: 11
  });

  const tamannaUnits = res.units.filter(u => u.position.wordText.includes('\u06EB'));
  assert.deepEqual(
    tamannaUnits.map(u => ({
      kind: u.kind,
      phoneme: u.phoneme,
      origin: u.origin,
      isRealized: u.isRealized,
      gem: u.geminationRole,
      kh: u.nasalOverlay.hasKhayshoomOverlap
    })),
    [
      { kind: 'consonant', phoneme: 'ت', origin: 'base_consonant', isRealized: true, gem: 'none', kh: false },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true, gem: 'none', kh: false },
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_on_chair', isRealized: true, gem: 'none', kh: false },
      { kind: 'consonant', phoneme: 'م', origin: 'base_consonant', isRealized: true, gem: 'none', kh: true },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', isRealized: true, gem: 'none', kh: false },
      { kind: 'unresolved', phoneme: null, origin: 'ishmam_rawm', isRealized: false, gem: 'none', kh: false },
      { kind: 'long_vowel', phoneme: 'ا', origin: 'madd_alif', isRealized: true, gem: 'none', kh: false }
    ]
  );

  const ishmamUnit = tamannaUnits.find(u => u.origin === 'ishmam_rawm')!;
  assert.equal(ishmamUnit.orthographicBase, 'ن');
  assert.ok(ishmamUnit.originalMarks.includes('\u06EB'));
  assert.ok(ishmamUnit.originalMarks.includes('\u0651'));

  const wordRes = analyzeWordPhoneticUnits(tamannaUnits[0].position.wordText, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  assert.equal(wordRes.summary.consonantCounts['م'], 1);
  assert.equal(wordRes.summary.consonantCounts['ن'] || 0, 0);
  assert.equal(wordRes.summary.shortVowelCounts['َ'], 2);
  assert.equal(wordRes.summary.longVowelCounts['ا'], 1);
  assert.equal(wordRes.summary.geminatedSourceLettersCount, 0);
  assert.equal(wordRes.summary.byKind.unresolved, 1);
  assert.equal(wordRes.summary.realizedUnitsCount, 6);
  assert.equal(wordRes.summary.realizedKhayshoomOverlapCount, 1);
  assert.equal(wordRes.summary.ghunnahEventsCount, 1);
});

test('18.4 اتساق أعداد الوحدات والإحصاءات وعدم التراجع على بقية المدود والحالات غير المحسومة في كامل المصحف', () => {
  for (const pauseMode of ['waqf', 'wasl'] as const) {
    for (const s of HAFS_CORPUS) {
      const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
        riwayah: 'hafs',
        pauseMode,
        startMode: 'ibtida'
      });

      const byKindSum =
        res.summary.byKind.consonant +
        res.summary.byKind.long_vowel +
        res.summary.byKind.short_vowel +
        res.summary.byKind.leen +
        res.summary.byKind.hamzat_wasl_realized +
        res.summary.byKind.hamzat_wasl_dropped +
        res.summary.byKind.silent +
        res.summary.byKind.unresolved +
        res.summary.byKind.excluded;

      assert.equal(byKindSum, res.summary.totalUnitsEmitted);
      assert.equal(res.summary.totalUnitsEmitted, res.units.length);
      assert.equal(
        res.summary.byKind.consonant +
          res.summary.byKind.long_vowel +
          res.summary.byKind.short_vowel +
          res.summary.byKind.leen +
          res.summary.byKind.hamzat_wasl_realized,
        res.summary.realizedUnitsCount
      );

      const consSum = Object.values(res.summary.consonantCounts).reduce((a, b) => a + b, 0);
      const longSum = res.summary.longVowelCounts['ا'] + res.summary.longVowelCounts['و'] + res.summary.longVowelCounts['ي'];
      const shortSum = res.summary.shortVowelCounts['َ'] + res.summary.shortVowelCounts['ُ'] + res.summary.shortVowelCounts['ِ'];
      const leenSum = res.summary.leenCounts['و'] + res.summary.leenCounts['ي'];

      assert.equal(consSum, res.summary.byKind.consonant);
      assert.equal(longSum, res.summary.byKind.long_vowel);
      assert.equal(shortSum, res.summary.byKind.short_vowel);
      assert.equal(leenSum, res.summary.byKind.leen);
    }
  }
});

// ============================================================================
// 19. توحيد التمثيل الصوتي للإخفاء والإقلاب والإخفاء الشفوي (المرحلة 2B-2)
// ============================================================================

test('19.1 الإقلاب في النون الساكنة والتنوين يتحقق صامتاً ميمياً مع حفظ الأصل الكتابي ومصدر الغنة', () => {
  // 2:27 مِنْ بَعْدِ (مِنۢ بَعْدِ)
  const ayah2_27 = getAyahText(HAFS_CORPUS, 2, 27);
  const res2_27 = analyzeAyahPhoneticUnits(ayah2_27, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 27
  });
  const noonIqlab2_27 = res2_27.units.find(u => u.position.wordText === 'مِنۢ' && u.orthographicBase === 'ن')!;
  assert.ok(noonIqlab2_27, 'Expected مِنۢ in 2:27');
  assert.equal(noonIqlab2_27.kind, 'consonant');
  assert.equal(noonIqlab2_27.phoneme, 'م');
  assert.equal(noonIqlab2_27.orthographicBase, 'ن');
  assert.ok(noonIqlab2_27.originalMarks.includes('\u06E2'));
  assert.equal(noonIqlab2_27.origin, 'noon_iqlab');
  assert.equal(noonIqlab2_27.isRealized, true);
  assert.equal(noonIqlab2_27.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(noonIqlab2_27.nasalOverlay.ghunnahSource, 'noon_sakinah_iqlab');

  // 2:33 أَنۢبِئْهُم (إقلاب داخل الكلمة الواحدة)
  const ayah2_33 = getAyahText(HAFS_CORPUS, 2, 33);
  const res2_33 = analyzeAyahPhoneticUnits(ayah2_33, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 33
  });
  const anbihum = res2_33.units.filter(u => u.position.wordText === 'أَنۢبِئْهُم');
  const anbihumIqlab = anbihum.find(u => u.origin === 'noon_iqlab')!;
  assert.equal(anbihumIqlab.kind, 'consonant');
  assert.equal(anbihumIqlab.phoneme, 'م');
  assert.equal(anbihumIqlab.orthographicBase, 'ن');
  assert.equal(anbihumIqlab.isRealized, true);
  assert.equal(anbihumIqlab.nasalOverlay.ghunnahSource, 'noon_sakinah_iqlab');

  // 2:10 أَلِيمٌۢ بِمَا (تنوين ضم بالإقلاب) و 2:95 أَبَدًۢا بِمَا (تنوين فتح بالإقلاب مع كرسي الألف)
  const ayah2_10 = getAyahText(HAFS_CORPUS, 2, 10);
  const res2_10 = analyzeAyahPhoneticUnits(ayah2_10, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 10
  });
  const tanweenIqlab2_10 = res2_10.units.find(u => u.position.wordText === 'أَلِيمٌۢ' && u.origin === 'tanween_iqlab')!;
  assert.equal(tanweenIqlab2_10.kind, 'consonant');
  assert.equal(tanweenIqlab2_10.phoneme, 'م');
  assert.equal(tanweenIqlab2_10.orthographicBase, '\u064C');
  assert.equal(tanweenIqlab2_10.isRealized, true);
  assert.equal(tanweenIqlab2_10.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(tanweenIqlab2_10.nasalOverlay.ghunnahSource, 'tanween_iqlab');

  const ayah2_95 = getAyahText(HAFS_CORPUS, 2, 95);
  const res2_95 = analyzeAyahPhoneticUnits(ayah2_95, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 95
  });
  const abadanUnits = res2_95.units.filter(u => u.position.wordText === 'أَبَدًۢا');
  assert.deepEqual(
    abadanUnits.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin, base: u.orthographicBase, kh: u.nasalOverlay.hasKhayshoomOverlap, gh: u.nasalOverlay.ghunnahSource })),
    [
      { kind: 'consonant', phoneme: 'ء', origin: 'hamza_on_chair', base: 'أ', kh: false, gh: 'none' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', base: 'َ', kh: false, gh: 'none' },
      { kind: 'consonant', phoneme: 'ب', origin: 'base_consonant', base: 'ب', kh: false, gh: 'none' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'short_fathah', base: 'َ', kh: false, gh: 'none' },
      { kind: 'consonant', phoneme: 'د', origin: 'base_consonant', base: 'د', kh: false, gh: 'none' },
      { kind: 'short_vowel', phoneme: 'َ', origin: 'tanween_short_vowel', base: 'ً', kh: false, gh: 'none' },
      { kind: 'consonant', phoneme: 'م', origin: 'tanween_iqlab', base: 'ً', kh: true, gh: 'tanween_iqlab' },
      { kind: 'silent', phoneme: null, origin: 'tanween_fath_alif_seat_in_wasl', base: 'ا', kh: false, gh: 'none' }
    ]
  );

  // تحقق أن مِنۢ بَعْدِ تعد ميمين (مِ + م القلبية) وصفر نونات، وحدثي غنة (مِ + الإقلاب)
  const minBadi = analyzeAyahPhoneticUnits('مِنۢ بَعْدِ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(minBadi.summary.consonantCounts['م'], 2);
  assert.equal(minBadi.summary.consonantCounts['ن'] || 0, 0);
  assert.equal(minBadi.summary.realizedKhayshoomOverlapCount, 2);
  assert.equal(minBadi.summary.pendingGhunnahContextCount, 0);
  assert.equal(minBadi.summary.ghunnahEventsCount, 2);
});

test('19.2 الإخفاء الشفوي يتوحد بين التمثيل العثماني المجرد والسكون الصريح دون تغيير سياقات الميم الأخرى', () => {
  // 2:8 وَمَا هُم بِمُؤْمِنِينَ (ميم عارية في الرسم العثماني)
  const ayah2_8 = getAyahText(HAFS_CORPUS, 2, 8);
  const res2_8 = analyzeAyahPhoneticUnits(ayah2_8, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 8
  });
  const humMeem = res2_8.units.find(u => u.position.wordText === 'هُم' && u.orthographicBase === 'م')!;
  assert.equal(humMeem.kind, 'consonant');
  assert.equal(humMeem.phoneme, 'م');
  assert.equal(humMeem.origin, 'base_consonant');
  assert.equal(humMeem.isRealized, true);
  assert.equal(humMeem.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(humMeem.nasalOverlay.ghunnahSource, 'meem_sakinah_ikhfa');

  // التمثيل بالسكون الصريح (U+0652 و U+06E1) قبل الباء يعطي الإخفاء الشفوي نفسه لا الإظهار الشفوي
  for (const variant of ['هُمْ بِمُؤْمِنِينَ', 'هُمۡ بِمُؤْمِنِينَ']) {
    const resVar = analyzeAyahPhoneticUnits(variant, { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
    const firstWordMeem = resVar.units.find(u => u.position.wordIndex === 0 && u.orthographicBase === 'م')!;
    assert.equal(firstWordMeem.kind, 'consonant');
    assert.equal(firstWordMeem.phoneme, 'م');
    assert.equal(firstWordMeem.origin, 'base_consonant');
    assert.equal(firstWordMeem.isRealized, true);
    assert.equal(firstWordMeem.nasalOverlay.hasKhayshoomOverlap, true);
    assert.equal(firstWordMeem.nasalOverlay.ghunnahSource, 'meem_sakinah_ikhfa');
  }

  // الإظهار الشفوي (2:25 لَهُمْ فِيهَا) والإدغام الشفوي (2:10 قُلُوبِهِم مَّرَضٌۭ) لا يتأثران
  const izharShafawi = analyzeAyahPhoneticUnits('لَهُمْ فِيهَا', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  const izharMeem = izharShafawi.units.find(u => u.position.wordIndex === 0 && u.orthographicBase === 'م')!;
  assert.equal(izharMeem.nasalOverlay.ghunnahSource, 'meem_sakinah_izhar');

  const idghamShafawi = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 2, 10), {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 10
  });
  const qulubihimMeem = idghamShafawi.units.find(u => u.position.wordText === 'قُلُوبِهِم' && u.position.slotIndex === 5)!;
  assert.equal(qulubihimMeem.kind, 'silent');
  assert.equal(qulubihimMeem.isRealized, false);
  assert.equal(qulubihimMeem.nasalOverlay.hasKhayshoomOverlap, false);
  assert.equal(qulubihimMeem.nasalOverlay.ghunnahSource, 'meem_sakinah_idgham');
});

test('19.3 الإخفاء الحقيقي والإدغام الناقص تبقيان unresolved، والإدغام الكامل بغنة وبغير غنة تبقيان silent دون تكرار غنة', () => {
  // 1) الإخفاء الحقيقي: 2:3 يُنفِقُونَ و 2:17 نَارًۭا فَلَمَّآ
  const ayah2_3 = getAyahText(HAFS_CORPUS, 2, 3);
  const res2_3 = analyzeAyahPhoneticUnits(ayah2_3, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 3
  });
  const yunfiqunNoon = res2_3.units.find(u => u.position.wordText === 'يُنفِقُونَ' && u.orthographicBase === 'ن')!;
  assert.equal(yunfiqunNoon.kind, 'unresolved');
  assert.equal(yunfiqunNoon.phoneme, null);
  assert.equal(yunfiqunNoon.isRealized, false);
  assert.equal(yunfiqunNoon.origin, 'noon_ikhfa');
  assert.equal(yunfiqunNoon.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(yunfiqunNoon.nasalOverlay.ghunnahSource, 'noon_sakinah_ikhfa');

  const ayah2_17 = getAyahText(HAFS_CORPUS, 2, 17);
  const res2_17 = analyzeAyahPhoneticUnits(ayah2_17, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 17
  });
  const naranIkhfa = res2_17.units.find(u => u.position.wordText === 'نَارًۭا' && u.origin === 'tanween_ikhfa')!;
  assert.equal(naranIkhfa.kind, 'unresolved');
  assert.equal(naranIkhfa.phoneme, null);
  assert.equal(naranIkhfa.isRealized, false);
  assert.equal(naranIkhfa.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(naranIkhfa.nasalOverlay.ghunnahSource, 'tanween_ikhfa');

  // 2) الإدغام الناقص بغنة: 2:8 مَن يَقُولُ و 2:19 ظُلُمَٰتٌۭ وَرَعْدٌۭ
  const ayah2_8 = getAyahText(HAFS_CORPUS, 2, 8);
  const res2_8 = analyzeAyahPhoneticUnits(ayah2_8, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 8
  });
  const manYaqulNoon = res2_8.units.find(u => u.position.wordText === 'مَن' && u.orthographicBase === 'ن')!;
  assert.equal(manYaqulNoon.kind, 'unresolved');
  assert.equal(manYaqulNoon.phoneme, null);
  assert.equal(manYaqulNoon.isRealized, false);
  assert.equal(manYaqulNoon.origin, 'noon_idgham_naqis');
  assert.equal(manYaqulNoon.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(manYaqulNoon.nasalOverlay.ghunnahSource, 'noon_sakinah_idgham_ghunnah');

  const ayah2_19 = getAyahText(HAFS_CORPUS, 2, 19);
  const res2_19 = analyzeAyahPhoneticUnits(ayah2_19, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 19
  });
  const zulumatIdgham = res2_19.units.find(u => u.position.wordText === 'ظُلُمَٰتٌۭ' && u.origin === 'tanween_idgham_naqis')!;
  assert.equal(zulumatIdgham.kind, 'unresolved');
  assert.equal(zulumatIdgham.phoneme, null);
  assert.equal(zulumatIdgham.isRealized, false);
  assert.equal(zulumatIdgham.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(zulumatIdgham.nasalOverlay.ghunnahSource, 'tanween_idgham_ghunnah');

  // 3) الإدغام الكامل بغنة (2:19 كَصَيِّبٍۢ مِّنَ و 2:23 مِّن مِّثْلِهِۦ) — صامت ساكن بلا خيشوم والغنة مرة واحدة في المشدد التالي
  const kasayyibTanween = res2_19.units.find(u => u.position.wordText === 'كَصَيِّبٍۢ' && u.origin === 'tanween_idgham_total')!;
  assert.equal(kasayyibTanween.kind, 'silent');
  assert.equal(kasayyibTanween.phoneme, null);
  assert.equal(kasayyibTanween.isRealized, false);
  assert.equal(kasayyibTanween.nasalOverlay.hasKhayshoomOverlap, false);
  assert.equal(kasayyibTanween.nasalOverlay.ghunnahSource, 'tanween_idgham_ghunnah');

  const kasayyibMina = analyzeAyahPhoneticUnits('كَصَيِّبٍۢ مِّنَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  assert.equal(kasayyibMina.summary.consonantCounts['م'], 2); // مِّ المشددة فقط
  assert.equal(kasayyibMina.summary.consonantCounts['ن'], 1); // نَ فقط
  assert.equal(kasayyibMina.summary.ghunnahEventsCount, 2); // مِّ (حدث واحد) + نَ (حدث واحد) دون تكرار على التنوين المدغم

  // 4) الإدغام بغير غنة: 2:5 مِّن رَّبِّهِمْ و 2:2 هُدًۭى لِّلْمُتَّقِينَ
  const ayah2_5 = getAyahText(HAFS_CORPUS, 2, 5);
  const res2_5 = analyzeAyahPhoneticUnits(ayah2_5, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 5
  });
  const minRabb = res2_5.units.find(u => u.position.wordText === 'مِّن' && u.orthographicBase === 'ن')!;
  assert.equal(minRabb.kind, 'silent');
  assert.equal(minRabb.phoneme, null);
  assert.equal(minRabb.isRealized, false);
  assert.equal(minRabb.origin, 'total_idgham_into_next_shaddah');
  assert.equal(minRabb.nasalOverlay.hasKhayshoomOverlap, false);
  assert.equal(minRabb.nasalOverlay.ghunnahSource, 'none');

  const ayah2_2 = getAyahText(HAFS_CORPUS, 2, 2);
  const res2_2 = analyzeAyahPhoneticUnits(ayah2_2, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 2
  });
  const hudanLilMuttaqin = res2_2.units.find(u => u.position.wordText === 'هُدًۭى' && u.origin === 'tanween_idgham_total')!;
  assert.equal(hudanLilMuttaqin.kind, 'silent');
  assert.equal(hudanLilMuttaqin.phoneme, null);
  assert.equal(hudanLilMuttaqin.isRealized, false);
  assert.equal(hudanLilMuttaqin.nasalOverlay.hasKhayshoomOverlap, false);
  assert.equal(hudanLilMuttaqin.nasalOverlay.ghunnahSource, 'none');
});

test('19.4 النون المنفردة ذات علامة الإقلاب واللام والراء غير المشددتين تعودان unresolved ولا تدخلان الإخفاء ولا الإدغام', () => {
  // 1) مِنۢ منفردة (دون باء تالية): لا تفترض إقلاباً ولا تُصنف نوناً محققة، وتحتفظ بالعلامة الأصلية
  for (const pauseMode of ['wasl', 'waqf'] as const) {
    const isolatedIqlab = analyzeWordPhoneticUnits('مِنۢ', {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'wasl'
    });
    const noonUnit = isolatedIqlab.units.find(u => u.orthographicBase === 'ن')!;
    assert.equal(noonUnit.kind, 'unresolved');
    assert.equal(noonUnit.phoneme, null);
    assert.equal(noonUnit.isRealized, false);
    assert.ok(noonUnit.originalMarks.includes('\u06E2'));
    assert.equal(noonUnit.nasalOverlay.hasKhayshoomOverlap, false);
    assert.equal(noonUnit.nasalOverlay.ghunnahSource, 'none');
    assert.equal(isolatedIqlab.summary.consonantCounts['ن'] || 0, 0);
    assert.equal(isolatedIqlab.summary.consonantCounts['م'], 1); // الميم الأولى فقط
  }

  // 2) اللام والراء غير المشددتين بعد نون عارية أو تنوين: لا تُصنف ikhfa ولا idgham_total ولا غنة لها
  for (const sample of ['مِن رَبِّهِمْ', 'مِن لَدُنْهُ', 'غَفُورٌ رَحِيمٌ', 'هُدًى لِلْمُتَّقِينَ']) {
    const res = analyzeAyahPhoneticUnits(sample, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'wasl'
    });
    const unres = res.units.filter(u => u.position.wordIndex === 0 && u.kind === 'unresolved');
    assert.equal(unres.length, 1, `Expected 1 unresolved unit for unshaddah lam/ra in ${sample}`);
    assert.equal(unres[0].origin, 'bare_letter_unclassified');
    assert.equal(unres[0].phoneme, null);
    assert.equal(unres[0].isRealized, false);
    assert.notEqual(unres[0].origin, 'noon_ikhfa');
    assert.notEqual(unres[0].origin, 'tanween_ikhfa');
    assert.equal(unres[0].nasalOverlay.hasKhayshoomOverlap, false);
    assert.equal(unres[0].nasalOverlay.ghunnahSource, 'none');
    assert.equal(res.units.filter(u => u.origin === 'total_idgham_into_next_shaddah' || u.origin === 'tanween_idgham_total').length, 0);
  }
});

test('19.5 اتساق nasalOverlay عبر كامل مصحف حفص: مطابقة صارمة بين hasKhayshoomOverlap وghunnahSource وisRealized', () => {
  for (const pauseMode of ['waqf', 'wasl'] as const) {
    for (const s of HAFS_CORPUS) {
      const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
        riwayah: 'hafs',
        pauseMode,
        startMode: 'ibtida'
      });
      for (const u of res.units) {
        if (u.nasalOverlay.hasKhayshoomOverlap) {
          assert.notEqual(
            u.nasalOverlay.ghunnahSource,
            'none',
            `hasKhayshoomOverlap=true must carry non-none ghunnahSource in ${s.number}:${u.position.verseNumber}`
          );
          if (u.isRealized) {
            assert.equal(u.kind, 'consonant');
            assert.ok(u.phoneme === 'ن' || u.phoneme === 'م');
          } else {
            assert.equal(u.kind, 'unresolved');
            assert.equal(u.phoneme, null);
          }
        }
        if (u.origin === 'noon_iqlab' || u.origin === 'tanween_iqlab') {
          assert.equal(u.kind, 'consonant');
          assert.equal(u.phoneme, 'م');
          assert.equal(u.isRealized, true);
          assert.equal(u.nasalOverlay.hasKhayshoomOverlap, true);
        }
        if (u.origin === 'noon_ikhfa' || u.origin === 'tanween_ikhfa') {
          assert.equal(u.kind, 'unresolved');
          assert.equal(u.phoneme, null);
          assert.equal(u.isRealized, false);
          assert.equal(u.nasalOverlay.hasKhayshoomOverlap, true);
        }
      }
    }
  }
});

// ============================================================================
// 20. توحيد تصنيف الميم الساكنة عند غياب السياق اللاحق (المرحلة 2B-3)
// ============================================================================

test('20.1 الميم العارية في نهاية الآية والسورة بوضع الوقف تصبح meem_sakinah_izhar محققة', () => {
  const s47 = HAFS_CORPUS.find(s => s.number === 47)!;
  const s88 = HAFS_CORPUS.find(s => s.number === 88)!;

  const res47Waqf = analyzeSurahPhoneticUnits(s47.ayahs, 47, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  const res88Waqf = analyzeSurahPhoneticUnits(s88.ayahs, 88, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });

  // 47:14 أَهْوَآءَهُم (نهاية آية وسط سورة، تليها مَّثَلُ في 47:15، لكن الوقف يمنع الوصل)
  const a47_14Meem = res47Waqf.units
    .filter(u => u.position.verseNumber === 14 && u.position.wordText === 'أَهْوَآءَهُم' && u.orthographicBase === 'م')
    .slice(-1)[0];
  assert.ok(a47_14Meem);
  assert.equal(a47_14Meem.kind, 'consonant');
  assert.equal(a47_14Meem.phoneme, 'م');
  assert.equal(a47_14Meem.origin, 'base_consonant');
  assert.equal(a47_14Meem.isRealized, true);
  assert.equal(a47_14Meem.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(a47_14Meem.nasalOverlay.ghunnahSource, 'meem_sakinah_izhar');

  // 47:38 أَمْثَٰلَكُم و 88:26 حِسَابَهُم (نهاية سورة في وضع الوقف)
  const a47_38Meem = res47Waqf.units
    .filter(u => u.position.verseNumber === 38 && u.position.wordText === 'أَمْثَٰلَكُم' && u.orthographicBase === 'م')
    .slice(-1)[0];
  const a88_26Meem = res88Waqf.units
    .filter(u => u.position.verseNumber === 26 && u.position.wordText === 'حِسَابَهُم' && u.orthographicBase === 'م')
    .slice(-1)[0];

  for (const unit of [a47_38Meem, a88_26Meem]) {
    assert.ok(unit);
    assert.equal(unit.kind, 'consonant');
    assert.equal(unit.phoneme, 'م');
    assert.equal(unit.origin, 'base_consonant');
    assert.equal(unit.isRealized, true);
    assert.equal(unit.nasalOverlay.hasKhayshoomOverlap, true);
    assert.equal(unit.nasalOverlay.ghunnahSource, 'meem_sakinah_izhar');
  }
});

test('20.2 الميم العارية في وضع الوصل دون حرف تالٍ (نهاية سورة، كلمة منفردة، آية مقتطعة) تصبح unresolved بلا خيشوم، وتُحسم عند تمرير البسملة أو السياق', () => {
  const s47 = HAFS_CORPUS.find(s => s.number === 47)!;
  const s88 = HAFS_CORPUS.find(s => s.number === 88)!;

  const res47Wasl = analyzeSurahPhoneticUnits(s47.ayahs, 47, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });
  const res88Wasl = analyzeSurahPhoneticUnits(s88.ayahs, 88, {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida'
  });

  // 1) 47:14 في السورة وصلاً تحسم إدغاماً شفوياً في 47:15 مَّثَلُ
  const a47_14SurahWasl = res47Wasl.units
    .filter(u => u.position.verseNumber === 14 && u.position.wordText === 'أَهْوَآءَهُم' && u.orthographicBase === 'م')
    .slice(-1)[0];
  assert.equal(a47_14SurahWasl.kind, 'silent');
  assert.equal(a47_14SurahWasl.phoneme, null);
  assert.equal(a47_14SurahWasl.origin, 'total_idgham_into_next_shaddah');
  assert.equal(a47_14SurahWasl.isRealized, false);
  assert.equal(a47_14SurahWasl.nasalOverlay.hasKhayshoomOverlap, false);
  assert.equal(a47_14SurahWasl.nasalOverlay.ghunnahSource, 'meem_sakinah_idgham');

  // 2) نهاية السورة في وضع الوصل دون بسملة تالية (47:38 و 88:26)
  const a47_38Wasl = res47Wasl.units
    .filter(u => u.position.verseNumber === 38 && u.position.wordText === 'أَمْثَٰلَكُم' && u.orthographicBase === 'م')
    .slice(-1)[0];
  const a88_26Wasl = res88Wasl.units
    .filter(u => u.position.verseNumber === 26 && u.position.wordText === 'حِسَابَهُم' && u.orthographicBase === 'م')
    .slice(-1)[0];

  // 3) آية 47:14 مقتطعةً وحدها في وضع الوصل
  const a47_14Truncated = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 47, 14), {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'ibtida',
    surahNumber: 47,
    verseNumber: 14
  });
  const a47_14TruncMeem = a47_14Truncated.units
    .filter(u => u.position.wordText === 'أَهْوَآءَهُم' && u.orthographicBase === 'م')
    .slice(-1)[0];

  // 4) كلمة منفردة عارية في وضع الوصل
  const isolatedHumWasl = analyzeWordPhoneticUnits('هُم', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  const humWaslMeem = isolatedHumWasl.units.filter(u => u.orthographicBase === 'م').slice(-1)[0];

  for (const unit of [a47_38Wasl, a88_26Wasl, a47_14TruncMeem, humWaslMeem]) {
    assert.ok(unit);
    assert.equal(unit.kind, 'unresolved');
    assert.equal(unit.phoneme, null);
    assert.equal(unit.orthographicBase, 'م');
    assert.deepEqual(unit.originalMarks, []);
    assert.equal(unit.origin, 'bare_letter_unclassified');
    assert.equal(unit.isRealized, false);
    assert.equal(unit.nasalOverlay.hasKhayshoomOverlap, false);
    assert.equal(unit.nasalOverlay.ghunnahSource, 'none');
    assert.ok(Boolean(unit.reason) && unit.reason!.includes('دون حرف لاحق'));
  }

  // الكلمة المنفردة العارية في وضع الوقف تصنف meem_sakinah_izhar لا unresolved
  const isolatedHumWaqf = analyzeWordPhoneticUnits('هُم', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  const humWaqfMeem = isolatedHumWaqf.units.filter(u => u.orthographicBase === 'م').slice(-1)[0];
  assert.equal(humWaqfMeem.kind, 'consonant');
  assert.equal(humWaqfMeem.phoneme, 'م');
  assert.equal(humWaqfMeem.isRealized, true);
  assert.equal(humWaqfMeem.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(humWaqfMeem.nasalOverlay.ghunnahSource, 'meem_sakinah_izhar');

  // عند تمرير البسملة التالية فعلياً في الوصل مع 47:38، يُحسم الإخفاء الشفوي
  const withBasmalah = analyzeAyahPhoneticUnits('أَمْثَٰلَكُم بِسْمِ ٱللَّهِ', {
    riwayah: 'hafs',
    pauseMode: 'wasl',
    startMode: 'wasl'
  });
  const meemBeforeBasmalah = withBasmalah.units.filter(u => u.position.wordIndex === 0 && u.orthographicBase === 'م').slice(-1)[0];
  assert.equal(meemBeforeBasmalah.kind, 'consonant');
  assert.equal(meemBeforeBasmalah.phoneme, 'م');
  assert.equal(meemBeforeBasmalah.isRealized, true);
  assert.equal(meemBeforeBasmalah.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(meemBeforeBasmalah.nasalOverlay.ghunnahSource, 'meem_sakinah_ikhfa');
});

test('20.3 التمييز بين السكون الأصلي الصريح والسكون العارض للوقف وغياب السياق في الوصل', () => {
  // 1) السكون الأصلي الصريح دون سياق تالٍ (20:78 غَشِيَهُمْ وقفاً ووصلاً، و لَهُمْ منفردة)
  const s20 = HAFS_CORPUS.find(s => s.number === 20)!;
  for (const pauseMode of ['waqf', 'wasl'] as const) {
    const res20 = analyzeSurahPhoneticUnits(s20.ayahs, 20, {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'ibtida'
    });
    const meem20_78 = res20.units
      .filter(u => u.position.verseNumber === 78 && u.position.wordText === 'غَشِيَهُمْ' && u.orthographicBase === 'م')
      .slice(-1)[0];
    assert.equal(meem20_78.kind, 'consonant');
    assert.equal(meem20_78.phoneme, 'م');
    assert.equal(meem20_78.isRealized, true);
    assert.equal(meem20_78.nasalOverlay.hasKhayshoomOverlap, true);
    assert.equal(meem20_78.nasalOverlay.ghunnahSource, 'meem_sakinah_izhar');
  }

  const lahumWasl = analyzeWordPhoneticUnits('لَهُمْ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'wasl' });
  const lahumMeem = lahumWasl.units.filter(u => u.orthographicBase === 'م').slice(-1)[0];
  assert.equal(lahumMeem.kind, 'consonant');
  assert.equal(lahumMeem.phoneme, 'م');
  assert.equal(lahumMeem.isRealized, true);
  assert.equal(lahumMeem.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(lahumMeem.nasalOverlay.ghunnahSource, 'meem_sakinah_izhar');

  // 2) الميم المتحركة الموقوف عليها بالسكون العارض (1:1 ٱلرَّحِيمِ) تبقى meem_inherent مع سقوط الحركة
  const a1_1Waqf = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 1, 1), {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 1,
    verseNumber: 1
  });
  const rahimMeem = a1_1Waqf.units.filter(u => u.position.wordText === 'ٱلرَّحِيمِ' && u.orthographicBase === 'م').slice(-1)[0];
  const rahimDroppedKasrah = a1_1Waqf.units.slice(-1)[0];
  assert.equal(rahimMeem.kind, 'consonant');
  assert.equal(rahimMeem.phoneme, 'م');
  assert.equal(rahimMeem.isRealized, true);
  assert.equal(rahimMeem.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(rahimMeem.nasalOverlay.ghunnahSource, 'meem_inherent');
  assert.equal(rahimDroppedKasrah.kind, 'silent');
  assert.equal(rahimDroppedKasrah.origin, 'short_vowel_dropped_in_waqf');

  // 3) الميم المنونة الموقوف عليها (2:7 عَظِيمٌۭ) تبقى meem_inherent مع سقوط التنوين
  const a2_7Waqf = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 2, 7), {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    surahNumber: 2,
    verseNumber: 7
  });
  const azimMeem = a2_7Waqf.units.filter(u => u.position.wordText === 'عَظِيمٌۭ' && u.orthographicBase === 'م').slice(-1)[0];
  const azimDroppedTanween = a2_7Waqf.units.slice(-1)[0];
  assert.equal(azimMeem.kind, 'consonant');
  assert.equal(azimMeem.phoneme, 'م');
  assert.equal(azimMeem.isRealized, true);
  assert.equal(azimMeem.nasalOverlay.hasKhayshoomOverlap, true);
  assert.equal(azimMeem.nasalOverlay.ghunnahSource, 'meem_inherent');
  assert.equal(azimDroppedTanween.kind, 'silent');
  assert.equal(azimDroppedTanween.origin, 'tanween_dropped_in_waqf');
});

// ============================================================================
// 21. حفظ الحركات والعلامات التابعة للشدة الأولية غير المحسومة (المرحلة 2B-4)
// ============================================================================

test('21.1 حفظ الحركة القصيرة التابعة لصامت shaddah_at_ibtida_unresolved في الكلمة والآية المفردة دون إسقاط أو تكرار', () => {
  const cases: Array<{
    sn: number;
    an: number;
    word: string;
    expectedBase: string;
    expectedVowel: 'َ' | 'ُ' | 'ِ';
    expectedVowelOrigin: 'short_fathah' | 'short_dammah' | 'short_kasrah';
    expectedWordGhunnah: number;
  }> = [
    { sn: 2, an: 245, word: 'مَّن', expectedBase: 'م', expectedVowel: 'َ', expectedVowelOrigin: 'short_fathah', expectedWordGhunnah: 1 },
    { sn: 2, an: 261, word: 'مَّثَلُ', expectedBase: 'م', expectedVowel: 'َ', expectedVowelOrigin: 'short_fathah', expectedWordGhunnah: 0 },
    { sn: 17, an: 47, word: 'نَّحْنُ', expectedBase: 'ن', expectedVowel: 'َ', expectedVowelOrigin: 'short_fathah', expectedWordGhunnah: 1 },
    { sn: 2, an: 177, word: 'لَّيْسَ', expectedBase: 'ل', expectedVowel: 'َ', expectedVowelOrigin: 'short_fathah', expectedWordGhunnah: 0 },
    { sn: 2, an: 284, word: 'لِّلَّهِ', expectedBase: 'ل', expectedVowel: 'ِ', expectedVowelOrigin: 'short_kasrah', expectedWordGhunnah: 0 },
    { sn: 3, an: 193, word: 'رَّبَّنَآ', expectedBase: 'ر', expectedVowel: 'َ', expectedVowelOrigin: 'short_fathah', expectedWordGhunnah: 1 }
  ];

  for (const c of cases) {
    // 1) تحليل الكلمة منفردة في وضع الابتداء
    const wordRes = analyzeWordPhoneticUnits(c.word, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    assert.equal(wordRes.units[0].kind, 'unresolved');
    assert.equal(wordRes.units[0].phoneme, null);
    assert.equal(wordRes.units[0].orthographicBase, c.expectedBase);
    assert.equal(wordRes.units[0].origin, 'shaddah_at_ibtida_unresolved');
    assert.equal(wordRes.units[0].isRealized, false);
    assert.equal(wordRes.units[0].nasalOverlay.hasKhayshoomOverlap, false);
    assert.equal(wordRes.units[0].nasalOverlay.ghunnahSource, 'none');

    assert.equal(wordRes.units[1].kind, 'short_vowel');
    assert.equal(wordRes.units[1].phoneme, c.expectedVowel);
    assert.equal(wordRes.units[1].origin, c.expectedVowelOrigin);
    assert.equal(wordRes.units[1].isRealized, true);
    assert.equal(wordRes.units[1].position.slotIndex, 0);

    // عدم تكرار الصامت غير المحسوم أو الحركة في الموضع الأول (slotIndex === 0)
    const slot0UnitsWord = wordRes.units.filter(u => u.position.wordIndex === 0 && u.position.slotIndex === 0);
    assert.equal(slot0UnitsWord.length, 2);
    assert.equal(wordRes.summary.ghunnahEventsCount, c.expectedWordGhunnah);
    assert.equal(wordRes.summary.realizedKhayshoomOverlapCount, c.expectedWordGhunnah);

    // 2) تحليل الآية منفردة في وضع الابتداء
    const ayahRes = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, c.sn, c.an), {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida',
      surahNumber: c.sn,
      verseNumber: c.an
    });
    const w0 = ayahRes.units.filter(u => u.position.wordIndex === 0);
    assert.equal(w0[0].kind, 'unresolved');
    assert.equal(w0[0].phoneme, null);
    assert.equal(w0[0].origin, 'shaddah_at_ibtida_unresolved');
    assert.equal(w0[0].isRealized, false);
    assert.equal(w0[0].nasalOverlay.hasKhayshoomOverlap, false);
    assert.equal(w0[0].nasalOverlay.ghunnahSource, 'none');

    assert.equal(w0[1].kind, 'short_vowel');
    assert.equal(w0[1].phoneme, c.expectedVowel);
    assert.equal(w0[1].origin, c.expectedVowelOrigin);
    assert.equal(w0[1].isRealized, true);
    assert.equal(w0[1].position.slotIndex, 0);

    const slot0UnitsAyah = w0.filter(u => u.position.slotIndex === 0);
    assert.equal(slot0UnitsAyah.length, 2);
    assert.equal(
      w0.filter(u => u.kind === 'consonant' && u.phoneme === c.expectedBase && u.position.slotIndex === 0).length,
      0
    );
  }
});

test('21.2 شدة أولية بلا حركة تابعة لا تُصدر وحدة زائدة، والألف الخنجرية/المد المجانس لا يسقطان ولا يتكرران', () => {
  // 1) شدة أولية دون حركة (حالة تركيبية) -> وحدة unresolved واحدة فقط ولا وحدة صائت زائدة
  const bareShaddahWord = analyzeWordPhoneticUnits('مّ', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  assert.equal(bareShaddahWord.units.length, 1);
  assert.equal(bareShaddahWord.units[0].kind, 'unresolved');
  assert.equal(bareShaddahWord.units[0].origin, 'shaddah_at_ibtida_unresolved');
  assert.equal(bareShaddahWord.summary.realizedUnitsCount, 0);

  // 2) شدة أولية مع فتحة متلوة بألف مدية (مَّا): تبقى unresolved + long_vowel 'ا' فقط دون تكرار فتحة قصيرة
  const maWord = analyzeWordPhoneticUnits('مَّا', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  assert.deepEqual(
    maWord.units.map(u => ({ kind: u.kind, phoneme: u.phoneme, origin: u.origin })),
    [
      { kind: 'unresolved', phoneme: null, origin: 'shaddah_at_ibtida_unresolved' },
      { kind: 'long_vowel', phoneme: 'ا', origin: 'madd_alif' }
    ]
  );

  // 3) شدة أولية مع ألف خنجرية (مَّٰلِكِ): تبقى unresolved + madd_alif_dagger دون إسقاط الخنجرية
  const daggerInitial = analyzeWordPhoneticUnits('مَّٰلِكِ', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  assert.equal(daggerInitial.units[0].kind, 'unresolved');
  assert.equal(daggerInitial.units[0].origin, 'shaddah_at_ibtida_unresolved');
  assert.equal(daggerInitial.units[1].kind, 'long_vowel');
  assert.equal(daggerInitial.units[1].phoneme, 'ا');
  assert.equal(daggerInitial.units[1].origin, 'madd_alif_dagger');
});

test('21.3 مسح الحالات الـ 176 للشدة الأولية في الآيات المفردة: تطابق الصوائت مع تحليل السورة الكاملة مع بقاء الصامت unresolved', () => {
  let verifiedSingleAyahs = 0;

  for (const s of HAFS_CORPUS) {
    const surahRes = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });

    for (const a of s.ayahs) {
      const singleRes = analyzeAyahPhoneticUnits(a.textUthmani, {
        riwayah: 'hafs',
        pauseMode: 'waqf',
        startMode: 'ibtida',
        surahNumber: s.number,
        verseNumber: a.numberInSurah
      });

      const unres = singleRes.units.find(u => u.origin === 'shaddah_at_ibtida_unresolved');
      if (!unres) continue;

      verifiedSingleAyahs++;
      assert.equal(unres.kind, 'unresolved');
      assert.equal(unres.phoneme, null);
      assert.equal(unres.isRealized, false);
      assert.equal(unres.nasalOverlay.hasKhayshoomOverlap, false);

      const singleW0Vowels = singleRes.units
        .filter(u => u.position.wordIndex === 0 && (u.kind === 'short_vowel' || u.kind === 'long_vowel'))
        .map(u => `${u.kind}:${u.phoneme}:${u.origin}`);
      const surahW0Vowels = surahRes.units
        .filter(
          u =>
            u.position.verseNumber === a.numberInSurah &&
            u.position.wordIndex === 0 &&
            (u.kind === 'short_vowel' || u.kind === 'long_vowel')
        )
        .map(u => `${u.kind}:${u.phoneme}:${u.origin}`);

      assert.deepEqual(
        singleW0Vowels,
        surahW0Vowels,
        `Vowel mismatch on ${s.number}:${a.numberInSurah} (${unres.position.wordText})`
      );
    }
  }

  assert.equal(verifiedSingleAyahs, 176);
});

// ============================================================================
// 22. دقة مواقع الخانات (slotIndex) والحفاظ على الخانات المتجاورة المتطابقة (المرحلة 2C-5)
// ============================================================================

test('22.1 الكلمات الـ 28 المتأثرة بحرفي اللين: استعادة الخانات المسقطة وثبات slotIndex لكل خانة', () => {
  const cases28: Array<{
    sn: number;
    an: number;
    wordIndex: number;
    wordText: string;
    expectedLeenPhoneme: 'و' | 'ي';
    expectedLeenSlot: number;
    expectedDistinctSlots: Array<{ slotIndex: number; rawSegment: string }>;
  }> = [
    { sn: 2, an: 79, wordIndex: 20, wordText: 'وَوَيْلٌۭ', expectedLeenPhoneme: 'ي', expectedLeenSlot: 2, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'وَ' }, { slotIndex: 1, rawSegment: 'وَ' }, { slotIndex: 2, rawSegment: 'يْ' }, { slotIndex: 3, rawSegment: 'لٌۭ' }] },
    { sn: 3, an: 64, wordIndex: 7, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 4, an: 32, wordIndex: 1, wordText: 'تَتَمَنَّوْا۟', expectedLeenPhoneme: 'و', expectedLeenSlot: 4, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'تَ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'مَ' }, { slotIndex: 3, rawSegment: 'نَّ' }, { slotIndex: 4, rawSegment: 'وْ' }, { slotIndex: 5, rawSegment: 'ا۟' }] },
    { sn: 4, an: 92, wordIndex: 52, wordText: 'مُتَتَابِعَيْنِ', expectedLeenPhoneme: 'ي', expectedLeenSlot: 6, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'مُ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'تَ' }, { slotIndex: 3, rawSegment: 'ا' }, { slotIndex: 4, rawSegment: 'بِ' }, { slotIndex: 5, rawSegment: 'عَ' }, { slotIndex: 6, rawSegment: 'يْ' }, { slotIndex: 7, rawSegment: 'نِ' }] },
    { sn: 5, an: 25, wordIndex: 9, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 7, an: 87, wordIndex: 15, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 7, an: 89, wordIndex: 35, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 10, an: 29, wordIndex: 3, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 11, an: 52, wordIndex: 15, wordText: 'تَتَوَلَّوْا۟', expectedLeenPhoneme: 'و', expectedLeenSlot: 4, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'تَ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'وَ' }, { slotIndex: 3, rawSegment: 'لَّ' }, { slotIndex: 4, rawSegment: 'وْ' }, { slotIndex: 5, rawSegment: 'ا۟' }] },
    { sn: 14, an: 2, wordIndex: 9, wordText: 'وَوَيْلٌۭ', expectedLeenPhoneme: 'ي', expectedLeenSlot: 2, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'وَ' }, { slotIndex: 1, rawSegment: 'وَ' }, { slotIndex: 2, rawSegment: 'يْ' }, { slotIndex: 3, rawSegment: 'لٌۭ' }] },
    { sn: 18, an: 94, wordIndex: 16, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 20, an: 58, wordIndex: 4, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 29, an: 8, wordIndex: 0, wordText: 'وَوَصَّيْنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 3, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'وَ' }, { slotIndex: 1, rawSegment: 'وَ' }, { slotIndex: 2, rawSegment: 'صَّ' }, { slotIndex: 3, rawSegment: 'يْ' }, { slotIndex: 4, rawSegment: 'نَ' }, { slotIndex: 5, rawSegment: 'ا' }] },
    { sn: 31, an: 14, wordIndex: 0, wordText: 'وَوَصَّيْنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 3, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'وَ' }, { slotIndex: 1, rawSegment: 'وَ' }, { slotIndex: 2, rawSegment: 'صَّ' }, { slotIndex: 3, rawSegment: 'يْ' }, { slotIndex: 4, rawSegment: 'نَ' }, { slotIndex: 5, rawSegment: 'ا' }] },
    { sn: 34, an: 26, wordIndex: 2, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 34, an: 26, wordIndex: 6, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 37, an: 59, wordIndex: 1, wordText: 'مَوْتَتَنَا', expectedLeenPhoneme: 'و', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'مَ' }, { slotIndex: 1, rawSegment: 'وْ' }, { slotIndex: 2, rawSegment: 'تَ' }, { slotIndex: 3, rawSegment: 'تَ' }, { slotIndex: 4, rawSegment: 'نَ' }, { slotIndex: 5, rawSegment: 'ا' }] },
    { sn: 38, an: 22, wordIndex: 15, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 41, an: 6, wordIndex: 14, wordText: 'وَوَيْلٌۭ', expectedLeenPhoneme: 'ي', expectedLeenSlot: 2, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'وَ' }, { slotIndex: 1, rawSegment: 'وَ' }, { slotIndex: 2, rawSegment: 'يْ' }, { slotIndex: 3, rawSegment: 'لٌۭ' }] },
    { sn: 42, an: 15, wordIndex: 27, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 42, an: 15, wordIndex: 31, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 46, an: 15, wordIndex: 0, wordText: 'وَوَصَّيْنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 3, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'وَ' }, { slotIndex: 1, rawSegment: 'وَ' }, { slotIndex: 2, rawSegment: 'صَّ' }, { slotIndex: 3, rawSegment: 'يْ' }, { slotIndex: 4, rawSegment: 'نَ' }, { slotIndex: 5, rawSegment: 'ا' }] },
    { sn: 47, an: 38, wordIndex: 21, wordText: 'تَتَوَلَّوْا۟', expectedLeenPhoneme: 'و', expectedLeenSlot: 4, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'تَ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'وَ' }, { slotIndex: 3, rawSegment: 'لَّ' }, { slotIndex: 4, rawSegment: 'وْ' }, { slotIndex: 5, rawSegment: 'ا۟' }] },
    { sn: 48, an: 16, wordIndex: 20, wordText: 'تَتَوَلَّوْا۟', expectedLeenPhoneme: 'و', expectedLeenSlot: 4, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'تَ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'وَ' }, { slotIndex: 3, rawSegment: 'لَّ' }, { slotIndex: 4, rawSegment: 'وْ' }, { slotIndex: 5, rawSegment: 'ا۟' }] },
    { sn: 58, an: 4, wordIndex: 5, wordText: 'مُتَتَابِعَيْنِ', expectedLeenPhoneme: 'ي', expectedLeenSlot: 6, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'مُ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'تَ' }, { slotIndex: 3, rawSegment: 'ا' }, { slotIndex: 4, rawSegment: 'بِ' }, { slotIndex: 5, rawSegment: 'عَ' }, { slotIndex: 6, rawSegment: 'يْ' }, { slotIndex: 7, rawSegment: 'نِ' }] },
    { sn: 58, an: 9, wordIndex: 6, wordText: 'تَتَنَٰجَوْا۟', expectedLeenPhoneme: 'و', expectedLeenSlot: 4, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'تَ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'نَٰ' }, { slotIndex: 3, rawSegment: 'جَ' }, { slotIndex: 4, rawSegment: 'وْ' }, { slotIndex: 5, rawSegment: 'ا۟' }] },
    { sn: 60, an: 4, wordIndex: 23, wordText: 'بَيْنَنَا', expectedLeenPhoneme: 'ي', expectedLeenSlot: 1, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'بَ' }, { slotIndex: 1, rawSegment: 'يْ' }, { slotIndex: 2, rawSegment: 'نَ' }, { slotIndex: 3, rawSegment: 'نَ' }, { slotIndex: 4, rawSegment: 'ا' }] },
    { sn: 60, an: 13, wordIndex: 4, wordText: 'تَتَوَلَّوْا۟', expectedLeenPhoneme: 'و', expectedLeenSlot: 4, expectedDistinctSlots: [{ slotIndex: 0, rawSegment: 'تَ' }, { slotIndex: 1, rawSegment: 'تَ' }, { slotIndex: 2, rawSegment: 'وَ' }, { slotIndex: 3, rawSegment: 'لَّ' }, { slotIndex: 4, rawSegment: 'وْ' }, { slotIndex: 5, rawSegment: 'ا۟' }] }
  ];

  assert.equal(cases28.length, 28);

  for (const c of cases28) {
    const ayahText = getAyahText(HAFS_CORPUS, c.sn, c.an);
    const res = analyzeAyahPhoneticUnits(ayahText, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida',
      surahNumber: c.sn,
      verseNumber: c.an
    });
    const wordUnits = res.units.filter(u => u.position.wordIndex === c.wordIndex);
    assert.ok(wordUnits.length > 0, `Expected units for ${c.sn}:${c.an}#${c.wordIndex}`);
    assert.equal(wordUnits[0].position.wordText, c.wordText);

    const leenUnits = wordUnits.filter(u => u.kind === 'leen');
    assert.equal(leenUnits.length, 1);
    assert.equal(leenUnits[0].phoneme, c.expectedLeenPhoneme);
    assert.equal(leenUnits[0].position.slotIndex, c.expectedLeenSlot);

    const uniqueSlotIndices = Array.from(new Set(wordUnits.map(u => u.position.slotIndex))).sort((a, b) => a - b);
    assert.deepEqual(
      uniqueSlotIndices,
      c.expectedDistinctSlots.map(s => s.slotIndex),
      `Expected contiguous restored slots in ${c.sn}:${c.an} ${c.wordText}`
    );

    const primaryBySlot = uniqueSlotIndices.map(idx => {
      const u =
        wordUnits.find(x => x.position.slotIndex === idx && x.kind !== 'short_vowel') ??
        wordUnits.find(x => x.position.slotIndex === idx)!;
      return { slotIndex: idx, rawSegment: u.rawSegment };
    });
    assert.deepEqual(
      primaryBySlot,
      c.expectedDistinctSlots,
      `Expected exact rawSegment alignment per slot in ${c.sn}:${c.an} ${c.wordText}`
    );
  }
});

test('22.2 عدم إسقاط الحروف المتجاورة المتطابقة متى مثلت خانات كتابية مستقلة واستقرار slotIndex للخانات التالية', () => {
  const nan = analyzeWordPhoneticUnits('سُنَنَ', { riwayah: 'hafs', pauseMode: 'wasl', startMode: 'ibtida' });
  assert.deepEqual(
    nan.units.map(u => ({ slot: u.position.slotIndex, kind: u.kind, phoneme: u.phoneme })),
    [
      { slot: 0, kind: 'consonant', phoneme: 'س' },
      { slot: 0, kind: 'short_vowel', phoneme: 'ُ' },
      { slot: 1, kind: 'consonant', phoneme: 'ن' },
      { slot: 1, kind: 'short_vowel', phoneme: 'َ' },
      { slot: 2, kind: 'consonant', phoneme: 'ن' },
      { slot: 2, kind: 'short_vowel', phoneme: 'َ' }
    ]
  );

  const wujuhuhum = analyzeWordPhoneticUnits('وُجُوهُهُمْ', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'ibtida' });
  const hSlots = wujuhuhum.units.filter(u => u.kind === 'consonant' && u.phoneme === 'ه').map(u => u.position.slotIndex);
  assert.deepEqual(hSlots, [3, 4]);
  assert.equal(wujuhuhum.units.find(u => u.kind === 'consonant' && u.phoneme === 'م')?.position.slotIndex, 5);

  const twoBareLetters = analyzeWordPhoneticUnits('نن', { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'ibtida' });
  const bareSlots = twoBareLetters.units.filter(u => u.orthographicBase === 'ن').map(u => u.position.slotIndex);
  assert.deepEqual(bareSlots, [0, 1]);
});

test('22.3 ثبات تصنيفات اللين في الحالات المرجعية الأربعة (68:6، 83:3، 12:87، 18:23) وقفاً ووصلاً', () => {
  for (const pauseMode of ['waqf', 'wasl'] as const) {
    // 1) 68:6 — بِأَييِّكُمُ (الياء الأولى unresolved، الثانية مشددة مكسورة، لا لين)
    const a68_6 = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 68, 6), {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'ibtida',
      surahNumber: 68,
      verseNumber: 6
    });
    const biayyikum = a68_6.units.filter(u => u.position.wordText.includes('بِأَيي'));
    assert.equal(biayyikum.filter(u => u.kind === 'leen').length, 0);
    assert.equal(biayyikum.find(u => u.position.slotIndex === 2)?.origin, 'bare_letter_unclassified');
    assert.equal(biayyikum.filter(u => u.position.slotIndex === 3 && u.kind === 'consonant').length, 2);

    // 2) 83:3 — أَو وَّزَنُوهُمْ (الواو الأولى ساكنة مدغمة في الواو الثانية المشددة، لا لين)
    const a83_3 = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 83, 3), {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'ibtida',
      surahNumber: 83,
      verseNumber: 3
    });
    assert.equal(a83_3.units.filter(u => u.kind === 'leen').length, 0);

    // 3) 12:87 — تَا۟يْـَٔسُوا۟ و يَا۟يْـَٔسُ
    const a12_87 = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 12, 87), {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'ibtida',
      surahNumber: 12,
      verseNumber: 87
    });
    const leen12_87 = a12_87.units.filter(u => u.kind === 'leen').map(u => `${u.position.wordText}@${u.position.slotIndex}:${u.origin}`);
    assert.deepEqual(leen12_87, [
      'تَا۟يْـَٔسُوا۟@2:leen_yaa',
      'رَّوْحِ@1:leen_waw',
      'يَا۟يْـَٔسُ@2:leen_yaa',
      'رَّوْحِ@1:leen_waw',
      'ٱلْقَوْمُ@3:leen_waw'
    ]);

    // 4) 18:23 — لِشَا۟ىْءٍ
    const a18_23 = analyzeAyahPhoneticUnits(getAyahText(HAFS_CORPUS, 18, 23), {
      riwayah: 'hafs',
      pauseMode,
      startMode: 'ibtida',
      surahNumber: 18,
      verseNumber: 23
    });
    const leen18_23 = a18_23.units.filter(u => u.kind === 'leen').map(u => `${u.position.wordText}@${u.position.slotIndex}:${u.origin}`);
    assert.deepEqual(leen18_23, ['لِشَا۟ىْءٍ@3:leen_yaa']);
  }
});

test('22.4 ثبات إجمالي وحدات اللين وتوزيع الواو والياء في مصحف حفص كاملاً (5,712 = 2,423 و + 3,289 ي) وقفاً ووصلاً', () => {
  for (const pauseMode of ['waqf', 'wasl'] as const) {
    let totalLeen = 0;
    let totalLeenWaw = 0;
    let totalLeenYaa = 0;
    let prevSlotOrderViolations = 0;

    for (const s of HAFS_CORPUS) {
      const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
        riwayah: 'hafs',
        pauseMode,
        startMode: 'ibtida'
      });
      totalLeen += res.summary.byKind.leen;
      totalLeenWaw += res.summary.leenCounts['و'];
      totalLeenYaa += res.summary.leenCounts['ي'];

      // التحقق من تزايد slotIndex بترتيب رتيب غير متراجع داخل كل كلمة في المصحف
      let prevKey = '';
      let prevSlot = -1;
      for (const u of res.units) {
        const key = `${u.position.verseNumber}:${u.position.wordIndex}`;
        if (key !== prevKey) {
          prevKey = key;
          prevSlot = u.position.slotIndex;
        } else {
          if (u.position.slotIndex < prevSlot) prevSlotOrderViolations++;
          prevSlot = u.position.slotIndex;
        }
      }
    }

    assert.equal(totalLeen, 5712);
    assert.equal(totalLeenWaw, 2423);
    assert.equal(totalLeenYaa, 3289);
    assert.equal(prevSlotOrderViolations, 0);
  }
});

test('22.5 المرحلة 2C-5: اتساق المواضع الـ22 المدغمة قبل ألف الصفر المستدير مع 83:3 ومنع العدّ المزدوج للواو', () => {
  const expected23: Array<{ sn: number; an: number; word1: string; word2: string }> = [
    { sn: 2, an: 61, word1: 'عَصَوا۟', word2: 'وَّكَانُوا۟' },
    { sn: 2, an: 137, word1: 'ٱهْتَدَوا۟', word2: 'وَّإِن' },
    { sn: 3, an: 20, word1: 'ٱهْتَدَوا۟', word2: 'وَّإِن' },
    { sn: 3, an: 112, word1: 'عَصَوا۟', word2: 'وَّكَانُوا۟' },
    { sn: 3, an: 188, word1: 'أَتَوا۟', word2: 'وَّيُحِبُّونَ' },
    { sn: 5, an: 78, word1: 'عَصَوا۟', word2: 'وَّكَانُوا۟' },
    { sn: 5, an: 93, word1: 'ٱتَّقَوا۟', word2: 'وَّءَامَنُوا۟' },
    { sn: 5, an: 93, word1: 'ٱتَّقَوا۟', word2: 'وَّءَامَنُوا۟' },
    { sn: 5, an: 93, word1: 'ٱتَّقَوا۟', word2: 'وَّأَحْسَنُوا۟' },
    { sn: 7, an: 95, word1: 'عَفَوا۟', word2: 'وَّقَالُوا۟' },
    { sn: 8, an: 23, word1: 'لَتَوَلَّوا۟', word2: 'وَّهُم' },
    { sn: 8, an: 72, word1: 'ءَاوَوا۟', word2: 'وَّنَصَرُوٓا۟' },
    { sn: 8, an: 74, word1: 'ءَاوَوا۟', word2: 'وَّنَصَرُوٓا۟' },
    { sn: 9, an: 50, word1: 'وَيَتَوَلَّوا۟', word2: 'وَّهُمْ' },
    { sn: 9, an: 76, word1: 'وَتَوَلَّوا۟', word2: 'وَّهُم' },
    { sn: 9, an: 92, word1: 'تَوَلَّوا۟', word2: 'وَّأَعْيُنُهُمْ' },
    { sn: 13, an: 35, word1: 'ٱتَّقَوا۟', word2: 'وَّعُقْبَى' },
    { sn: 16, an: 128, word1: 'ٱتَّقَوا۟', word2: 'وَّٱلَّذِينَ' },
    { sn: 19, an: 72, word1: 'ٱتَّقَوا۟', word2: 'وَّنَذَرُ' },
    { sn: 23, an: 60, word1: 'ءَاتَوا۟', word2: 'وَّقُلُوبُهُمْ' },
    { sn: 38, an: 3, word1: 'فَنَادَوا۟', word2: 'وَّلَاتَ' },
    { sn: 64, an: 6, word1: 'وَتَوَلَّوا۟', word2: 'وَّٱسْتَغْنَى' },
    { sn: 83, an: 3, word1: 'أَو', word2: 'وَّزَنُوهُمْ' }
  ];

  assert.equal(expected23.length, 23);

  for (const pauseMode of ['wasl', 'waqf'] as const) {
    let totalWawIdgham = 0;
    let misclassifiedLeenBeforeWawShaddah = 0;
    let sukunWawBeforeSifrLeenCount = 0;
    const observed23: Array<{ sn: number; an: number; word1: string; word2: string }> = [];

    for (const s of HAFS_CORPUS) {
      const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
        riwayah: 'hafs',
        pauseMode,
        startMode: 'ibtida'
      });

      for (let i = 0; i < res.units.length; i++) {
        const u = res.units[i];
        if (u.origin === 'leen_waw') {
          const hasExplicitSukun = u.originalMarks.includes('\u0652') || u.originalMarks.includes('\u06E1');
          if (hasExplicitSukun && res.units[i + 1]?.origin === 'sifr_mustadir') {
            sukunWawBeforeSifrLeenCount++;
          }
          const nextSpoken = res.units.slice(i + 1).find(x => x.kind !== 'short_vowel' && x.kind !== 'silent');
          if (nextSpoken && nextSpoken.orthographicBase === 'و' && nextSpoken.originalMarks.includes('\u0651')) {
            misclassifiedLeenBeforeWawShaddah++;
          }
        }

        if (u.origin === 'total_idgham_into_next_shaddah' && u.orthographicBase === 'و') {
          totalWawIdgham++;
          assert.equal(u.kind, 'silent');
          assert.equal(u.phoneme, null);
          assert.equal(u.isRealized, false);

          const nextSpoken = res.units.slice(i + 1).find(x => x.kind !== 'short_vowel' && x.kind !== 'silent')!;
          assert.ok(nextSpoken);
          assert.equal(nextSpoken.orthographicBase, 'و');
          assert.equal(nextSpoken.origin, 'geminated_consonant');

          // التحقق من عدم وجود أي واو محققة في الكلمة الأولى بهذا الموضع ومن وجود وحدتي تشديد فقط في بداية الكلمة الثانية
          const w1WawAtSlot = res.units.filter(
            x =>
              x.position.verseNumber === u.position.verseNumber &&
              x.position.wordIndex === u.position.wordIndex &&
              x.position.slotIndex === u.position.slotIndex &&
              x.isRealized
          );
          assert.equal(w1WawAtSlot.length, 0);

          const w2GeminatedWaw = res.units.filter(
            x =>
              x.position.verseNumber === nextSpoken.position.verseNumber &&
              x.position.wordIndex === nextSpoken.position.wordIndex &&
              x.position.slotIndex === nextSpoken.position.slotIndex &&
              x.kind === 'consonant' &&
              x.phoneme === 'و' &&
              x.isRealized
          );
          assert.equal(w2GeminatedWaw.length, 2);

          observed23.push({
            sn: s.number,
            an: u.position.verseNumber!,
            word1: u.position.wordText,
            word2: nextSpoken.position.wordText
          });
        }
      }
    }

    assert.equal(totalWawIdgham, 23);
    assert.equal(misclassifiedLeenBeforeWawShaddah, 0);
    assert.equal(sukunWawBeforeSifrLeenCount, 171);
    assert.deepEqual(observed23, expected23);
  }
});

test('22.6 عدم التخمين على الواو العارية عند غياب سياق الإدغام أو عند وجود وقف فعلي (2C-5)', () => {
  // 1) كلمة مفردة بواو عارية قبل ألف الصفر المستدير (عَصَوا۟) أو بدونها (أَو) في الوصل والوقف:
  // لا تُصنّف leen_waw بالتخمين بل تبقى unresolved / bare_letter_unclassified
  for (const pauseMode of ['wasl', 'waqf'] as const) {
    for (const word of ['عَصَوا۟', 'أَو']) {
      const res = analyzeWordPhoneticUnits(word, {
        riwayah: 'hafs',
        pauseMode,
        startMode: 'ibtida'
      });
      assert.equal(res.summary.leenCounts['و'], 0, `${word} (${pauseMode}) must not guess leen_waw`);
      const bareWaw = res.units.find(u => u.orthographicBase === 'و');
      assert.ok(bareWaw);
      assert.equal(bareWaw.kind, 'unresolved');
      assert.equal(bareWaw.origin, 'bare_letter_unclassified');
      assert.equal(bareWaw.isRealized, false);
    }
  }

  // 2) عبر حد وقف فعلي (نهاية آية في وضع waqf حتى لو تلتها آية تبدأ بواو مشددة): لا يطبق الإدغام
  const pausedBoundary = analyzeSurahPhoneticUnits(
    [
      { numberInSurah: 1, textUthmani: 'عَصَوا۟' },
      { numberInSurah: 2, textUthmani: 'وَّكَانُوا۟' }
    ],
    999,
    { riwayah: 'hafs', pauseMode: 'waqf', startMode: 'ibtida' }
  );
  const ayah1Waw = pausedBoundary.units.find(u => u.position.verseNumber === 1 && u.orthographicBase === 'و')!;
  assert.equal(ayah1Waw.kind, 'unresolved');
  assert.equal(ayah1Waw.origin, 'bare_letter_unclassified');
  assert.equal(pausedBoundary.summary.leenCounts['و'], 0);

  // 3) الكلمة ذات السكون الصريح (ـَوْا۟) تبقى leen_waw حتى منفردة
  const explicitSukun = analyzeWordPhoneticUnits('تَتَوَلَّوْا۟', {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });
  assert.equal(explicitSukun.summary.leenCounts['و'], 1);
  assert.equal(explicitSukun.units.find(u => u.origin === 'leen_waw')?.isRealized, true);
});
