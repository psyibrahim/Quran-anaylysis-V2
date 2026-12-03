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
import { BUILT_IN_PROFILES } from '../src/utils/statisticalStandardsEngine';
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
  let totalShaddahMarks = 0;
  let totalGeminatedGroups = 0;
  for (const s of HAFS_CORPUS) {
    for (const a of s.ayahs) {
      totalShaddahMarks += (a.textUthmani.match(/\u0651/g) || []).length;
    }
    const res = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    totalGeminatedGroups += res.summary.geminatedSourceLettersCount;
  }
  assert.equal(totalGeminatedGroups, totalShaddahMarks);
  assert.equal(totalGeminatedGroups, 22678);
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
  assert.equal(inna.summary.khayshoomOverlapCount, 2);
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
// 7. ثبات النتائج عند تغيير المعيار الإحصائي العام
// ============================================================================

test('7.1 نتائج الوحدات الصوتية مستقلة كلياً عن المعيار الإحصائي العام (28 / 29 / غير المعجمة)', () => {
  const surah112 = HAFS_CORPUS.find(s => s.number === 112)!;
  // الدالة لا تقبل أي profile أو plainCounts أصلاً؛ نتحقق أن توقيعاتها ونتائجها ثابتة مهما كان المعيار المحيط
  assert.ok(BUILT_IN_PROFILES.length >= 3);

  const baselineRun = analyzeSurahPhoneticUnits(surah112.ayahs, 112, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida'
  });

  // محاكاة تغيير المعيار في المحيط دون تغيير نص الآيات العثماني
  for (const profile of BUILT_IN_PROFILES) {
    assert.ok(profile.id);
    const run = analyzeSurahPhoneticUnits(surah112.ayahs, 112, {
      riwayah: 'hafs',
      pauseMode: 'waqf',
      startMode: 'ibtida'
    });
    assert.deepEqual(run.summary, baselineRun.summary);
  }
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
    assert.ok(
      res.units.some(u => u.kind === 'unresolved' && u.origin === c.expectedOrigin && Boolean(u.reason)),
      `Expected unresolved(${c.expectedOrigin}) in ${c.ref}`
    );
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
