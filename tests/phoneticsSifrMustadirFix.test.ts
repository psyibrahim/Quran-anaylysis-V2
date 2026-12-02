import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectMaddType,
  parseWordUnits
} from '../src/utils/phonetics';
import type { QuranSurahCorpus } from '../src/types';

function loadHafsCorpus(): QuranSurahCorpus[] {
  const fullPath = path.resolve(process.cwd(), 'src/data/quranCorpus.json');
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadHafsCorpus();

function getAyahText(surahNum: number, ayahNum: number): string {
  const surah = HAFS_CORPUS.find(s => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah.textUthmani || '';
}

function analyzeSingleAyah(
  surahNum: number,
  ayahNum: number,
  pauseMode: 'verse_endings' | 'continuous' = 'verse_endings'
) {
  return analyzeSurahTajweed(
    [{ numberInSurah: ayahNum, textUthmani: getAyahText(surahNum, ayahNum) }],
    surahNum,
    { pauseMode, riwayah: 'hafs' }
  );
}

// ============================================================================
// 1. الشواهد القرآنية السبعة المطلوبة للصفر المستدير (U+06DF) والحفاظ على المدود المجاورة
// ============================================================================

test('1. البقرة 2:5 (وَأُو۟لَٰٓئِكَ / أُو۟لَٰٓئِكَ): استبعاد الواو ذات الصفر المستدير وحفظ المد المتصل المجاور', () => {
  const b5 = analyzeSingleAyah(2, 5);
  const wulaika = getAyahText(2, 5).split(/\s+/).find(w => w.includes('أُو۟لَٰٓئِكَ'))!;
  assert.ok(wulaika, '2:5 must contain أُو۟لَٰٓئِكَ');

  const units = parseWordUnits(wulaika);
  const wawSifrIdx = units.findIndex(u => u.base === 'و' && u.hasSifrMustadir);
  assert.ok(wawSifrIdx >= 0, 'و۟ must carry hasSifrMustadir');
  assert.equal(detectMaddType(units[wawSifrIdx], wawSifrIdx, units, wulaika, false, 'verse_endings', []), null);
  assert.equal(detectMaddType(units[wawSifrIdx], wawSifrIdx, units, wulaika, false, 'continuous', []), null);

  // التحقق من عدم ظهور أي مد واو على أُو۟لَٰٓئِكَ / وَأُو۟لَٰٓئِكَ وبقاء المد المتصل على لَٰٓ وبقية مدود الآية
  const b5MaddOnUlaika = b5.allEvents.filter(e => e.category === 'madd' && e.word.includes('أُو۟لَٰٓئِكَ'));
  assert.deepEqual(
    b5MaddOnUlaika.map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا', 'madd_muttasil:ا'],
    '2:5: فقط المد المتصل بالألف الخنجرية (لَٰٓ) في الموضعين دون الواو الساقطة لفظاً'
  );
  // هُدًۭى ← 0، مِّن ← 0، رَّبِّهِمْ ← 0، ٱلْمُفْلِحُونَ ← عارض للسكون
  assert.ok(b5.madd.maddAarid.examples.some(e => e.word === 'ٱلْمُفْلِحُونَ' && e.letter === 'و'));
});

test('2. آل عمران 3:144 (أَفَإِي۟ن): استبعاد الياء ذات الصفر المستدير وحفظ المدود المجاورة', () => {
  const res = analyzeSingleAyah(3, 144);
  const units = parseWordUnits('أَفَإِي۟ن');
  const yaSifrIdx = units.findIndex(u => u.base === 'ي' && u.hasSifrMustadir);
  assert.ok(yaSifrIdx >= 0);
  assert.equal(detectMaddType(units[yaSifrIdx], yaSifrIdx, units, 'أَفَإِي۟ن', false, 'verse_endings', []), null);

  assert.equal(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'أَفَإِي۟ن').length,
    0,
    '3:144 أَفَإِي۟ن: لا يسجل أي حدث مد على الياء الحاملة للصفر المستدير'
  );
  // الحفاظ على المدود المجاورة الصحيحة في الآية 3:144: عَلَىٰٓ أَعْقَٰبِكُمْ، وَمَن يَنقَلِبْ ... ٱلشَّٰكِرِينَ
  assert.ok(res.madd.maddMunfasil.examples.some(e => e.word.includes('عَلَىٰٓ')));
  assert.ok(res.madd.maddTabii.examples.some(e => e.word.includes('أَعْقَٰبِكُمْ')));
  assert.ok(res.madd.maddAarid.examples.some(e => e.word === 'ٱلشَّٰكِرِينَ'));
});

test('3. يوسف 12:87 (تَا۟يْـَٔسُوا۟ و يَا۟يْـَٔسُ): لا مد لازماً ولا طبيعياً على ا۟، مع بقاء مد الواو في تَا۟يْـَٔسُوا۟', () => {
  const res = analyzeSingleAyah(12, 87);
  assert.equal(
    res.madd.maddLazim.count,
    0,
    '12:87: لا يجوز تصنيف الألف الصامتة ا۟ في تَا۟يْـَٔسُوا۟ أو يَا۟يْـَٔسُ مداً لازماً'
  );

  // الكلمة تَا۟يْـَٔسُوا۟ فيها ألف ساقطة ا۟ (null)، وواو مدية منطوقة (madd_tabii)، وألف فارقة ا۟ (null)
  const maddOnTayasu = res.allEvents.filter(e => e.category === 'madd' && e.word === 'تَا۟يْـَٔسُوا۟');
  assert.deepEqual(
    maddOnTayasu.map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:و'],
    '12:87 تَا۟يْـَٔسُوا۟: المد الوحيد الصحيح هو واو المد الطبيعي'
  );

  assert.equal(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'يَا۟يْـَٔسُ').length,
    0,
    '12:87 يَا۟يْـَٔسُ: لا مد على ا۟'
  );

  // بقية المدود المجاورة في 12:87 مثل ٱذْهَبُوا۟، يُوسُفَ، رَّوْحِ، ٱلْكَٰفِرُونَ
  assert.ok(res.madd.maddTabii.examples.some(e => e.word === 'يُوسُفَ'));
  assert.ok(res.madd.maddAarid.examples.some(e => e.word === 'ٱلْكَٰفِرُونَ'));
});

test('4. الرعد 13:31 (يَا۟يْـَٔسِ): لا مد لازماً ولا طبيعياً على ا۟ مع بقاء المدود المجاورة', () => {
  const res = analyzeSingleAyah(13, 31);
  assert.equal(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'يَا۟يْـَٔسِ').length,
    0,
    '13:31 يَا۟يْـَٔسِ: الألف الحاملة للصفر المستدير قبل الياء الساكنة لا تُحتسب مداً لازماً'
  );
  assert.equal(res.madd.maddLazim.count, 0, '13:31 لا تحتوي على مد لازم');
  // بقاء المدود المجاورة مثل قُرْءَانًۭا وءَامَنُوٓا۟ (بدل/منفصل) وبقاء قَارِعَةٌ في المد الطبيعي
  assert.ok(res.madd.maddBadal.examples.some(e => e.word === 'ءَامَنُوٓا۟'));
  assert.ok(res.allEvents.some(e => e.ruleType === 'madd_tabii' && e.word.includes('قَارِعَةٌ')));
});

test('5. الكهف 18:23 (لِشَا۟ىْءٍ): لا مد لازماً على ا۟ قبل الياء الساكنة مع بقاء المد في الآية', () => {
  const res = analyzeSingleAyah(18, 23);
  assert.equal(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'لِشَا۟ىْءٍ').length,
    0,
    '18:23 لِشَا۟ىْءٍ: ا۟ زائدة رسماً ساقطة لفظاً فلا تُحسب مداً لازماً قبل ىْ'
  );
  assert.equal(res.madd.maddLazim.count, 0);
  assert.ok(res.madd.maddTabii.examples.some(e => e.word === 'تَقُولَنَّ' || e.word === 'فَاعِلٌ'));
});

test('6. النمل 27:21 (لَأَا۟ذْبَحَنَّهُۥٓ): لا مد لازماً على ا۟ مع بقاء المدود المجاورة في الآية', () => {
  const res = analyzeSingleAyah(27, 21);
  assert.equal(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'لَأَا۟ذْبَحَنَّهُۥٓ').length,
    0,
    '27:21 لَأَا۟ذْبَحَنَّهُۥٓ: ا۟ قبل الذال الساكنة لا تُحسب مداً لازماً'
  );
  assert.equal(res.madd.maddLazim.count, 0);
  // بقاء المدود المجاورة مثل لَأُعَذِّبَنَّهُۥ ... عَذَابًۭا ... يَأْتِيَنِّى ... مُّبِينٍۢ
  assert.ok(res.madd.maddTabii.examples.some(e => e.word === 'بِسُلْطَٰنٍۢ'));
  assert.ok(res.madd.maddAarid.examples.some(e => e.word === 'مُّبِينٍۢ'));
});

test('7. محمد 47:31 (وَنَبْلُوَا۟ أَخْبَارَكُمْ): لا مد منفصلاً على الألف الزائدة ا۟ مع بقاء مد أَخْبَارَكُمْ', () => {
  const res = analyzeSingleAyah(47, 31);
  assert.equal(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'وَنَبْلُوَا۟').length,
    0,
    '47:31 وَنَبْلُوَا۟: الواو مفتوحة و ا۟ ساقطة فلا ينشأ مد منفصل قبل أَخْبَارَكُمْ'
  );
  assert.equal(res.madd.maddMunfasil.count, 0);
  assert.deepEqual(
    res.allEvents.filter(e => e.category === 'madd' && e.word === 'أَخْبَارَكُمْ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا'],
    '47:31 أَخْبَارَكُمْ تحافظ على المد الطبيعي بالألف'
  );
  assert.ok(res.madd.maddTabii.examples.some(e => e.word === 'ٱلْمُجَٰهِدِينَ'));
  assert.ok(res.madd.maddTabii.examples.some(e => e.word === 'وَٱلصَّٰبِرِينَ'));
});

// ============================================================================
// 2. معالجة السياق المجاور والوقف على ما قبل الصفر المستدير (متطلبات 2 و3)
// ============================================================================

test('8. عدم احتساب مد عارض للسكون عند الوقف على واوٍ متلوّة بألف الصفر المستدير (4:3، 20:92، 53:62)', () => {
  // 4:3 تَعُولُوا۟ (فيها واوان مديتان كلاهما طبيعي)، 53:62 وَٱعْبُدُوا۟ (واو مدية واحدة طبيعية): الوقف على الواو مد طبيعي حركتان لا عارض للسكون
  for (const [surah, ayah, word, expected] of [
    [4, 3, 'تَعُولُوا۟', ['madd_tabii:و', 'madd_tabii:و']],
    [53, 62, 'وَٱعْبُدُوا۟', ['madd_tabii:و']]
  ] as const) {
    const resPause = analyzeSingleAyah(surah, ayah, 'verse_endings');
    const maddOnEndWord = resPause.allEvents.filter(e => e.category === 'madd' && e.word === word);
    assert.deepEqual(
      maddOnEndWord.map(e => `${e.ruleType}:${e.letter}`),
      [...expected],
      `${surah}:${ayah} (${word}): ا۟ لا يُنطق وقفاً فآخر حرف منطوق هو الواو (مد طبيعي لا عارض)`
    );
  }

  // 20:92 ضَلُّوٓا۟ متبوعة في 20:93 بـ أَلَّا:
  // وقفاً = مد طبيعي على الواو (لا عارض)، وصلاً = مد منفصل على الواو
  const taha92_93 = [
    { numberInSurah: 92, textUthmani: getAyahText(20, 92) },
    { numberInSurah: 93, textUthmani: getAyahText(20, 93) }
  ];
  const pauseRes = analyzeSurahTajweed(taha92_93, 20, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  const contRes = analyzeSurahTajweed(taha92_93, 20, { pauseMode: 'continuous', riwayah: 'hafs' });

  assert.deepEqual(
    pauseRes.allEvents.filter(e => e.category === 'madd' && e.word === 'ضَلُّوٓا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:و'],
    '20:92 ضَلُّوٓا۟ وقفاً: مد طبيعي لا عارض'
  );
  assert.deepEqual(
    contRes.allEvents.filter(e => e.category === 'madd' && e.word === 'ضَلُّوٓا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_munfasil:و'],
    '20:92-93 ضَلُّوٓا۟ أَلَّا وصلاً: مد منفصل على الواو مع إهمال ا۟'
  );
});

test('9. تجاوز الحرف الحامل للصفر المستدير في فحص السابق والتالي: وَجِا۟ىٓءَ (39:69، 89:23) وٱلرِّبَوٰٓا۟ (2:278، 3:130)', () => {
  // وَجِا۟ىٓءَ: الجيم مكسورة ثم ا۟ زائدة ثم ياء مدية ىٓ ثم همزة ءَ -> مد متصل واجب للياء
  for (const [surah, ayah] of [[39, 69], [89, 23]] as const) {
    const res = analyzeSingleAyah(surah, ayah);
    const maddOnJee = res.allEvents.filter(e => e.category === 'madd' && e.word === 'وَجِا۟ىٓءَ');
    assert.deepEqual(
      maddOnJee.map(e => `${e.ruleType}:${e.letter}`),
      ['madd_muttasil:ي'],
      `${surah}:${ayah} وَجِا۟ىٓءَ: يجب تخطي ا۟ لترى الياء كسرة الجيم فتُصنَّف مداً متصلاً`
    );
  }

  // ٱلرِّبَوٰٓا۟ قبل همزة القطع في الكلمة التالية (2:278 إِن ، 3:130 أَضْعَٰفًا) -> الألف الخنجرية مد منفصل
  for (const [surah, ayah] of [[2, 278], [3, 130]] as const) {
    const res = analyzeSingleAyah(surah, ayah);
    const maddOnRiba = res.allEvents.filter(e => e.category === 'madd' && e.word === 'ٱلرِّبَوٰٓا۟');
    assert.deepEqual(
      maddOnRiba.map(e => `${e.ruleType}:${e.letter}`),
      ['madd_munfasil:ا'],
      `${surah}:${ayah} ٱلرِّبَوٰٓا۟: تخطي ا۟ يجعل الألف الخنجرية في طرف الكلمة المنطوق فتُصنَّف مداً منفصلاً`
    );
  }

  // سَلَٰسِلَا۟ (76:4) و قَوَارِيرَا۟ (76:16): ا۟ لا تُمد بينما الألف الخنجرية/الواو/الياء المجاورة تحتفظ بمدودها الطبيعية
  const insan4 = analyzeSingleAyah(76, 4);
  assert.deepEqual(
    insan4.allEvents.filter(e => e.category === 'madd' && e.word === 'سَلَٰسِلَا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا'],
    '76:4 سَلَٰسِلَا۟: الألف الخنجرية فقط لا الألف الأخيرة ذات الصفر المستدير'
  );
  const insan16 = analyzeSingleAyah(76, 16);
  assert.deepEqual(
    insan16.allEvents.filter(e => e.category === 'madd' && e.word === 'قَوَارِيرَا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا', 'madd_tabii:ي'],
    '76:16 قَوَارِيرَا۟: الواو (لا، الألف بعد الواو والياء بعد الراء) فقط، دون ا۟ الأخيرة'
  );
});

// ============================================================================
// 3. مسح شامل لمصحف حفص (114 سورة): صفر مدود على U+06DF والأعداد الدقيقة بعد الإصلاح
// ============================================================================

test('10. مسح شامل لمصحف حفص (114 سورة): صفر أحداث مد على U+06DF، وثبات بقية الأحكام، والأعداد الدقيقة', () => {
  let maddOnSifrMustadir = 0;
  const maddPause = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, total: 0 };
  const maddCont = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, total: 0 };
  let qalqalahTotal = 0;
  let noonTotal = 0;
  let leenTotal = 0;

  for (const surah of HAFS_CORPUS) {
    const resPause = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resCont = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    maddPause.tabii += resPause.madd.maddTabii.count;
    maddPause.muttasil += resPause.madd.maddMuttasil.count;
    maddPause.munfasil += resPause.madd.maddMunfasil.count;
    maddPause.lazim += resPause.madd.maddLazim.count;
    maddPause.aarid += resPause.madd.maddAarid.count;
    maddPause.iwad += resPause.madd.maddIwad.count;
    maddPause.total += resPause.madd.total;

    maddCont.tabii += resCont.madd.maddTabii.count;
    maddCont.muttasil += resCont.madd.maddMuttasil.count;
    maddCont.munfasil += resCont.madd.maddMunfasil.count;
    maddCont.lazim += resCont.madd.maddLazim.count;
    maddCont.aarid += resCont.madd.maddAarid.count;
    maddCont.total += resCont.madd.total;

    qalqalahTotal += resPause.qalqalah.total;
    noonTotal += resPause.noonTanween.total;
    leenTotal += resPause.leen.total;

    for (const ayah of surah.ayahs) {
      const text = (ayah.textUthmani || '').trim().replace(/[\uFEFF]/g, '');
      const words = text.split(/\s+/).filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        if (!w.includes('\u06DF')) continue;
        const units = parseWordUnits(w);
        const isLastWord = wi === words.length - 1;
        const nextUnits = !isLastWord && wi + 1 < words.length ? parseWordUnits(words[wi + 1]) : [];
        for (let ui = 0; ui < units.length; ui++) {
          if (units[ui].hasSifrMustadir) {
            if (detectMaddType(units[ui], ui, units, w, isLastWord, 'verse_endings', nextUnits) !== null) {
              maddOnSifrMustadir++;
            }
            if (detectMaddType(units[ui], ui, units, w, isLastWord, 'continuous', nextUnits) !== null) {
              maddOnSifrMustadir++;
            }
          }
        }
      }
    }
  }

  assert.equal(maddOnSifrMustadir, 0, 'يجب ألا ينتج أي حدث مد على أي حرف يحمل U+06DF في كامل المصحف');

  // الأعداد الدقيقة المتحققة في وضع الوقف على رؤوس الآي (بعد إضافة مد البدل 1853 ومد الفرق 4 وتصحيح الوقف ومد المتصل قبل همزة الكشيدة والمنفصل الحكمي)
  assert.deepEqual(maddPause, {
    tabii: 34191,
    muttasil: 1949,
    munfasil: 2913,
    lazim: 143,
    aarid: 4585,
    iwad: 903,
    total: 46537
  });

  // الأعداد الدقيقة المتحققة في وضع الوصل المستمر (مع 1897 مد بدل و143 مداً لازماً و1949 متصلاً و2969 منفصلاً)
  assert.deepEqual(maddCont, {
    tabii: 38656,
    muttasil: 1949,
    munfasil: 2969,
    lazim: 143,
    aarid: 0,
    total: 45614
  });

  // بقاء بقية الأقسام دون مساس (لا تغيير في القلقلة أو النون الساكنة والتنوين، وتحديث اللين إلى 5514 بعد إزالة 184 واو لين كاذبة على الواو الحاملة للألف الخنجرية)
  assert.equal(noonTotal, 14008);
  assert.equal(leenTotal, 5514);
  assert.ok(qalqalahTotal > 0);
});
