import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectMaddType,
  detectMeemSakinahType,
  detectNoonTanweenType,
  parseWordUnits
} from '../src/utils/phonetics';
import type { QuranSurahCorpus } from '../src/types';

function loadHafsCorpus(): QuranSurahCorpus[] {
  const fullPath = path.resolve(process.cwd(), 'src/data/quranCorpus.json');
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadHafsCorpus();

function getSurah(surahNum: number): QuranSurahCorpus {
  const surah = HAFS_CORPUS.find(s => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  return surah;
}

function getAyahText(surahNum: number, ayahNum: number): string {
  const surah = getSurah(surahNum);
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
// أ. النون الساكنة قبل همزة الكشيدة — الأنعام 6:26 («وَيَنْـَٔوْنَ»)
// ============================================================================

test('أ. الأنعام 6:26 (وَيَنْـَٔوْنَ): تسجيل الإظهار الحلقي عند الهمزة (ء) في الوضعين مع بقاء واو اللين', () => {
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSingleAyah(6, 26, mode);
    const noonEvents = res.allEvents.filter(
      e => e.category === 'noon_tanween' && e.word === 'وَيَنْـَٔوْنَ'
    );
    assert.equal(noonEvents.length, 1, `6:26 وَيَنْـَٔوْنَ (${mode}) يجب أن يسجل حدث نون واحد`);
    assert.equal(noonEvents[0].ruleType, 'izhar_halqi');
    assert.equal(noonEvents[0].letter, 'ن');
    assert.ok(
      noonEvents[0].description.includes('(ء)'),
      `الوصف يجب أن يشير إلى الهمزة (ء)، الفعلي: ${noonEvents[0].description}`
    );

    const leenEvents = res.allEvents.filter(
      e => e.category === 'leen' && e.word === 'وَيَنْـَٔوْنَ'
    );
    assert.equal(leenEvents.length, 1, `6:26 وَيَنْـَٔوْنَ (${mode}) يجب أن يحافظ على واو اللين`);
    assert.equal(leenEvents[0].ruleType, 'waw_leen');
    assert.equal(leenEvents[0].letter, 'و');
  }
});

// ============================================================================
// ب. الميم الساكنة قبل همزة الكشيدة — النور 24:39 («ٱلظَّمْـَٔانُ»)
// ============================================================================

test('ب. النور 24:39 (ٱلظَّمْـَٔانُ): بقاء الإظهار الشفوي وتصحيح وصف الحرف المستهدف إلى (ء) دون تكرار', () => {
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSingleAyah(24, 39, mode);
    const meemEvents = res.allEvents.filter(
      e => e.category === 'meem_sakinah' && e.word === 'ٱلظَّمْـَٔانُ'
    );
    assert.equal(meemEvents.length, 1, `24:39 ٱلظَّمْـَٔانُ (${mode}) يجب ألا يتكرر الحدث`);
    assert.equal(meemEvents[0].ruleType, 'izhar_shafawi');
    assert.equal(meemEvents[0].letter, 'م');
    assert.equal(meemEvents[0].description, 'ميم ساكنة تظهر نطقاً عند (ء)');
    assert.ok(!meemEvents[0].description.includes('(ـ)'));

    const maddEvents = res.allEvents.filter(
      e => e.category === 'madd' && e.word === 'ٱلظَّمْـَٔانُ'
    );
    assert.deepEqual(
      maddEvents.map(e => `${e.ruleType}:${e.letter}`),
      ['madd_badal:ا']
    );
  }
});

// ============================================================================
// ج1. حالات الحماية من بيانات القرآن الفعلية (الهمزات القياسية ومواضع الكشيدة الأخرى)
// ============================================================================

test('ج1. النون والميم الساكنتان قبل الهمزات القياسية دون كشيدة في المصحف تعملان بانتظام', () => {
  // 2:245 مَّن ذَا ... / 2:38 مِنْهُمْ ... / 2:4 أُنزِلَ إلخ: فحص شواهد قرآنية حقيقية للهمزات (أ، إ، ء، ؤ)
  // 1:7 أَنْعَمْتَ غير همزة؛ 2:6 عَلَيْهِمْ أَأَنذَرْتَهُمْ (م + أ)؛ 2:106 نَأْتِ؛ 112:4 كُفُوًا أَحَدٌ (تنوين + أ)؛ 2:20 شَىْءٍ قَدِيرٌ / 2:29 شَىْءٍ عَلِيمٌ
  // نون ساكنة + أ: 2:62 مَنْ ءَامَنَ (ء)، 3:110 مِنْهُمُ؛ 2:26 أَن يَضْرِبَ؛ 2:33 أَنبِئْهُم؛ 2:4 أُنْزِلَ؛ 2:143 مَنْ يَتَّبِعُ
  // أمثلة قياسية صريحة عبر كلمتين:
  const baqarah6 = analyzeSingleAyah(2, 6, 'continuous'); // عَلَيْهِمْ ءَأَنذَرْتَهُمْ -> ميم ساكنة + ء
  const meemBeforeHamza = baqarah6.allEvents.find(
    e => e.category === 'meem_sakinah' && e.word === 'عَلَيْهِمْ'
  );
  assert.ok(meemBeforeHamza);
  assert.equal(meemBeforeHamza.ruleType, 'izhar_shafawi');
  assert.equal(meemBeforeHamza.description, 'ميم ساكنة تظهر نطقاً عند (ء)');

  const baqarah62 = analyzeSingleAyah(2, 62, 'continuous'); // مَنْ ءَامَنَ -> نون ساكنة + ء
  const noonBeforeHamza = baqarah62.allEvents.find(
    e => e.category === 'noon_tanween' && e.word === 'مَنْ'
  );
  assert.ok(noonBeforeHamza);
  assert.equal(noonBeforeHamza.ruleType, 'izhar_halqi');
  assert.ok(noonBeforeHamza.description.includes('(ء)'));

  const baqarah112 = analyzeSingleAyah(2, 112, 'continuous'); // مَنْ أَسْلَمَ -> نون ساكنة + أ
  const noonBeforeAlifHamza = baqarah112.allEvents.find(
    e => e.category === 'noon_tanween' && e.word === 'مَنْ'
  );
  assert.ok(noonBeforeAlifHamza);
  assert.equal(noonBeforeAlifHamza.ruleType, 'izhar_halqi');
  assert.ok(noonBeforeAlifHamza.description.includes('(أ)'));

  const ikhlas4 = analyzeSingleAyah(112, 4, 'continuous'); // كُفُوًا أَحَدٌ -> تنوين + أ
  const tanweenBeforeAlifHamza = ikhlas4.allEvents.find(
    e => e.category === 'noon_tanween' && e.word === 'كُفُوًا'
  );
  assert.ok(tanweenBeforeAlifHamza);
  assert.equal(tanweenBeforeAlifHamza.ruleType, 'izhar_halqi');
  assert.ok(tanweenBeforeAlifHamza.description.includes('(أ)'));
});

test('ج2. مواضع الكشيدة المتنوعة في المصحف التي لا تسبقها نون أو ميم ساكنة تبقى سليمة مع بقاء المد واللين والقلقلة', () => {
  // 5:2 شَنَـَٔانُ (نون مفتوحة قبل ـٔ -> لا حكم نون)
  const maidah2 = analyzeSingleAyah(5, 2, 'continuous');
  assert.equal(
    maidah2.allEvents.filter(e => e.category === 'noon_tanween' && e.word === 'شَنَـَٔانُ').length,
    0
  );

  // 3:14 ٱلْمَـَٔابِ (ميم مفتوحة قبل ـٔ -> لا حكم ميم، وبقاء مد البدل وصلاً والعارض والقلقلة الكبرى وقفاً لأنه رأس آية)
  const imran14Pause = analyzeSingleAyah(3, 14, 'verse_endings');
  const imran14Cont = analyzeSingleAyah(3, 14, 'continuous');
  assert.equal(
    imran14Cont.allEvents.filter(e => e.category === 'meem_sakinah' && e.word === 'ٱلْمَـَٔابِ').length,
    0
  );
  assert.deepEqual(
    imran14Pause.allEvents.filter(e => e.word === 'ٱلْمَـَٔابِ').map(e => `${e.category}:${e.ruleType}`),
    ['qalqalah:qalqalah_kubra', 'madd:madd_aarid']
  );
  assert.deepEqual(
    imran14Cont.allEvents.filter(e => e.word === 'ٱلْمَـَٔابِ').map(e => `${e.category}:${e.ruleType}`),
    ['madd:madd_badal']
  );

  // 4:4 هَنِيٓـًۭٔا و مَّرِيٓـًۭٔا (مد متصل، ومد عوض وقفاً، وإدغام/إخفاء التنوين وصلاً)
  const nisa4Pause = analyzeSingleAyah(4, 4, 'verse_endings');
  assert.deepEqual(
    nisa4Pause.allEvents
      .filter(e => e.category === 'madd' && e.word === 'مَّرِيٓـًۭٔا')
      .map(e => e.ruleType),
    ['madd_muttasil', 'madd_iwad']
  );

  // 2:33 يَٰٓـَٔادَمُ (مد منفصل حكمي + مد بدل)
  const baqarah33 = analyzeSingleAyah(2, 33, 'continuous');
  assert.deepEqual(
    baqarah33.allEvents
      .filter(e => e.category === 'madd' && e.word === 'يَٰٓـَٔادَمُ')
      .map(e => e.ruleType),
    ['madd_munfasil', 'madd_badal']
  );

  // 16:53 تَجْـَٔرُونَ (قلقلة صغرى على الجيم + راء مفخمة + مد طبيعي بالواو، لا تغيير)
  const nahl53 = analyzeSingleAyah(16, 53, 'continuous');
  assert.deepEqual(
    nahl53.allEvents
      .filter(e => e.word === 'تَجْـَٔرُونَ')
      .map(e => `${e.category}:${e.ruleType}`)
      .sort(),
    ['madd:madd_tabii', 'qalqalah:qalqalah_sughra', 'tafkheem_tarqeeq:ra_mufakhkhamah']
  );

  // 2:72 فَٱدَّٰرَْٰٔتُمْ (U+0654 على الراء دون كشيدة -> مدان طبيعيان، راء مفخمة، إظهار شفوي عند الفاء في النص)
  const baqarah72 = analyzeSingleAyah(2, 72, 'verse_endings');
  assert.deepEqual(
    baqarah72.allEvents
      .filter(e => e.category === 'madd' && e.word === 'فَٱدَّٰرَْٰٔتُمْ')
      .map(e => e.ruleType),
    ['madd_tabii', 'madd_tabii']
  );
});

// ============================================================================
// ج3. اختبارات منطق اصطناعية معزولة (التطويل العادي، U+0654/U+0655، وحواجز الوقف والوصل)
// ============================================================================

test('ج3. اختبارات منطق اصطناعية: تجاوز التطويل العادي دون همزة، ومعالجة صيغتي U+0654 وU+0655، واحترام الحواجز', () => {
  // 1) التطويل العادي (بلا U+0654 / U+0655) يتم تجاوزه دون اختراع حرف ودون تخطي ٱ أو حدود الكلمة الفارغة
  const noonPlainIntra = parseWordUnits('مِنْـهُ');
  const resNoonPlainIntra = detectNoonTanweenType(noonPlainIntra[1], 1, noonPlainIntra, 'مِنْـهُ', []);
  assert.equal(resNoonPlainIntra?.ruleType, 'izhar_halqi');
  assert.ok(resNoonPlainIntra?.description.includes('(ه)'));

  const noonPlainCross = parseWordUnits('مِنْـ');
  const resNoonPlainCross = detectNoonTanweenType(
    noonPlainCross[1],
    1,
    noonPlainCross,
    'مِنْـ',
    parseWordUnits('أَحَدٍ')
  );
  assert.equal(resNoonPlainCross?.ruleType, 'izhar_halqi');
  assert.ok(resNoonPlainCross?.description.includes('(أ)'));

  // لا يجوز تجاوز همزة الوصل ٱ في كاشف النون حتى مع تطويل عادي قبلها
  assert.equal(
    detectNoonTanweenType(noonPlainCross[1], 1, noonPlainCross, 'مِنْـ', parseWordUnits('ٱللَّهِ')),
    null
  );
  // عند الوقف أو السكت (nextWordUnits فارغة) لا يُخترع حرف
  assert.equal(
    detectNoonTanweenType(noonPlainCross[1], 1, noonPlainCross, 'مِنْـ', []),
    null
  );

  // الميم الساكنة مع التطويل العادي
  const meemPlainBaa = parseWordUnits('لَهُمْـبِهِ');
  assert.equal(
    detectMeemSakinahType(meemPlainBaa[2], 2, meemPlainBaa, [])?.ruleType,
    'ikhfa_shafawi'
  );
  const meemPlainMeem = parseWordUnits('لَهُمْـمَا');
  assert.equal(
    detectMeemSakinahType(meemPlainMeem[2], 2, meemPlainMeem, [])?.ruleType,
    'idgham_shafawi'
  );
  const meemPlainEnd = parseWordUnits('لَهُمْـ');
  assert.equal(detectMeemSakinahType(meemPlainEnd[2], 2, meemPlainEnd, []), null);
  assert.equal(
    detectMeemSakinahType(meemPlainEnd[2], 2, meemPlainEnd, parseWordUnits('ٱلْحَقُّ')),
    null
  );

  // الحالة القرآنية الحاسمة: آل عمران 3:1–3:2 (الٓمٓ ٱللَّهُ) — لا يتجاوز كاشف الميم همزة الوصل ولا يسجل إظهاراً شفوياً في الوضعين
  const alImran1_2 = [1, 2].map(n => ({ numberInSurah: n, textUthmani: getAyahText(3, n) }));
  const almUnits = parseWordUnits('الٓمٓ');
  assert.equal(
    detectMeemSakinahType(almUnits[2], 2, almUnits, parseWordUnits('ٱللَّهُ')),
    null
  );
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSurahTajweed(alImran1_2, 3, { pauseMode: mode, riwayah: 'hafs' });
    const v1Meem = res.allEvents.filter(e => e.verseNumber === 1 && e.category === 'meem_sakinah');
    assert.equal(v1Meem.length, 0, `3:1 الٓمٓ (${mode}) يجب ألا يسجل حدث ميم ساكنة قبل همزة الوصل`);
  }

  // بقاء التطويل العادي في المد الطبيعي (قِيـلَ)
  const plainMaddUnits = parseWordUnits('قِيـلَ');
  const plainYaIdx = plainMaddUnits.findIndex(u => u.base === 'ي');
  assert.equal(
    detectMaddType(plainMaddUnits[plainYaIdx], plainYaIdx, plainMaddUnits, 'قِيـلَ', false, 'continuous', [])?.ruleType,
    'madd_tabii'
  );

  // 2) صيغتا U+0654 وU+0655 على الكشيدة للنون والتنوين والميم (داخل الكلمة وعبر كلمتين)
  for (const mark of ['\u0654', '\u0655'] as const) {
    const noonWord = `يَنْ\u0640${mark}َ`;
    const noonUnits = parseWordUnits(noonWord);
    const noonRes = detectNoonTanweenType(noonUnits[1], 1, noonUnits, noonWord, []);
    assert.equal(noonRes?.ruleType, 'izhar_halqi');
    assert.ok(noonRes?.description.includes('(ء)'));

    const tanweenWord = 'شَيْئً';
    const tanweenUnits = parseWordUnits(tanweenWord);
    const nextHamzaWord = `\u0640${mark}َا`;
    const tanweenRes = detectNoonTanweenType(
      tanweenUnits[2],
      2,
      tanweenUnits,
      tanweenWord,
      parseWordUnits(nextHamzaWord)
    );
    assert.equal(tanweenRes?.ruleType, 'izhar_halqi');
    assert.ok(tanweenRes?.description.includes('(ء)'));

    const meemWord = `ظَمْ\u0640${mark}َا`;
    const meemUnits = parseWordUnits(meemWord);
    const meemRes = detectMeemSakinahType(meemUnits[1], 1, meemUnits, []);
    assert.equal(meemRes?.ruleType, 'izhar_shafawi');
    assert.equal(meemRes?.description, 'ميم ساكنة تظهر نطقاً عند (ء)');

    const meemEndUnits = parseWordUnits('لَهُمْ');
    const meemCrossRes = detectMeemSakinahType(
      meemEndUnits[2],
      2,
      meemEndUnits,
      parseWordUnits(nextHamzaWord)
    );
    assert.equal(meemCrossRes?.ruleType, 'izhar_shafawi');
    assert.equal(meemCrossRes?.description, 'ميم ساكنة تظهر نطقاً عند (ء)');
  }
});

// ============================================================================
// د. المسح الشامل لمصحف حفص كاملاً (114 سورة) في الوضعين والتحقق من الأعداد المرجعية
// ============================================================================

test('د. المسح الشامل لمصحف حفص (114 سورة): زيادة الإظهار الحلقي (+1 في 6:26)، وتصحيح وصف 24:39، وثبات بقية الكواشف', () => {
  let tatweelTokens = 0;
  let tatweelWith0654 = 0;
  let tatweelWithout0654 = 0;

  const noonPause = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const noonCont = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const othersPause = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0, ghNaqisah: 0, ghTot: 0 };
  const othersCont = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0, ghNaqisah: 0, ghTot: 0 };

  for (const surah of HAFS_CORPUS) {
    for (const ayah of surah.ayahs) {
      const text = (ayah.textUthmani || '').trim().replace(/[\uFEFF]/g, '');
      for (const tok of text.split(/\s+/).filter(Boolean)) {
        if (tok.includes('\u0640')) {
          tatweelTokens++;
          if (/\u0640[\u064B-\u065F\u0670\u06D6-\u06ED]*\u0654/.test(tok)) {
            tatweelWith0654++;
          } else {
            tatweelWithout0654++;
          }
        }
      }
    }

    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    noonPause.izharHalqi += resP.noonTanween.izharHalqi.count;
    noonPause.idghamWithGhunnah += resP.noonTanween.idghamWithGhunnah.count;
    noonPause.idghamWithoutGhunnah += resP.noonTanween.idghamWithoutGhunnah.count;
    noonPause.iqlab += resP.noonTanween.iqlab.count;
    noonPause.ikhfaHaqiqi += resP.noonTanween.ikhfaHaqiqi.count;
    noonPause.total += resP.noonTanween.total;

    noonCont.izharHalqi += resC.noonTanween.izharHalqi.count;
    noonCont.idghamWithGhunnah += resC.noonTanween.idghamWithGhunnah.count;
    noonCont.idghamWithoutGhunnah += resC.noonTanween.idghamWithoutGhunnah.count;
    noonCont.iqlab += resC.noonTanween.iqlab.count;
    noonCont.ikhfaHaqiqi += resC.noonTanween.ikhfaHaqiqi.count;
    noonCont.total += resC.noonTanween.total;

    othersPause.qalqalah += resP.qalqalah.total;
    othersPause.meem += resP.meemSakinah.total;
    othersPause.mushaddad += resP.mushaddadGhunnah.total;
    othersPause.madd += resP.madd.total;
    othersPause.leen += resP.leen.total;
    othersPause.ghNaqisah += resP.ghunnahHierarchy.naqisah;
    othersPause.ghTot += resP.ghunnahHierarchy.totalEvents;

    othersCont.qalqalah += resC.qalqalah.total;
    othersCont.meem += resC.meemSakinah.total;
    othersCont.mushaddad += resC.mushaddadGhunnah.total;
    othersCont.madd += resC.madd.total;
    othersCont.leen += resC.leen.total;
    othersCont.ghNaqisah += resC.ghunnahHierarchy.naqisah;
    othersCont.ghTot += resC.ghunnahHierarchy.totalEvents;
  }

  assert.equal(tatweelTokens, 495);
  assert.equal(tatweelWith0654, 495);
  assert.equal(tatweelWithout0654, 0);

  // قبل: izharHalqi 3133 و total 13965 -> بعد: 3134 و 13966 (+1 في 6:26 وَيَنْـَٔوْنَ)
  assert.deepEqual(noonPause, {
    izharHalqi: 3134,
    idghamWithGhunnah: 3934,
    idghamWithoutGhunnah: 1035,
    iqlab: 562,
    ikhfaHaqiqi: 5301,
    total: 13966
  });

  // قبل: izharHalqi 3518 و total 15876 -> بعد: 3519 و 15877 (+1 في 6:26 وَيَنْـَٔوْنَ)
  assert.deepEqual(noonCont, {
    izharHalqi: 3519,
    idghamWithGhunnah: 4869,
    idghamWithoutGhunnah: 1150,
    iqlab: 573,
    ikhfaHaqiqi: 5766,
    total: 15877
  });

  // ثبات الميم الساكنة في الوقف (7484) وانخفاض الوصل (-1 في 3:1 الٓمٓ ٱللَّهُ: 7542 -> 7541)، مع انخفاض ghNaqisah وghTot في الوصل بـ -1
  assert.deepEqual(othersPause, {
    qalqalah: 3834,
    meem: 7484,
    mushaddad: 7342,
    madd: 46537,
    leen: 5514,
    ghNaqisah: 9290,
    ghTot: 27757
  });
  assert.deepEqual(othersCont, {
    qalqalah: 3415,
    meem: 7541,
    mushaddad: 7342,
    madd: 45614,
    leen: 5514,
    ghNaqisah: 9731,
    ghTot: 29610
  });
});
