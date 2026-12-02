import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeSurahTajweed } from '../src/utils/phonetics';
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
// أ. موضع القيامة 75:27 («وَقِيلَ مَنْ ۜ رَاقٍۢ»): منع الإدغام بغير غنة دون استحداث إظهار بديل
// ============================================================================

test('أ. القيامة 75:27 (مَنْ ۜ رَاقٍ): اختفاء idgham_without_ghunnah وعدم إنشاء إظهار بديل، وبقاء أحكام «رَاقٍ» المستقلة', () => {
  // 1) في التحليل المباشر للآية 75:27 في الوضعين
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSingleAyah(75, 27, mode);
    const manNoonEvents = res.allEvents.filter(
      e => e.category === 'noon_tanween' && e.word === 'مَنْ' && e.letter === 'ن'
    );
    assert.equal(
      manNoonEvents.length,
      0,
      `75:27 مَنْ (${mode}): يجب ألا يُسجّل إدغام بغير غنة ولا إظهار بديل بسبب حاجز السكت`
    );

    const raqEvents = res.allEvents.filter(e => e.word === 'رَاقٍۢ');
    if (mode === 'verse_endings') {
      assert.deepEqual(
        raqEvents.map(e => e.ruleType).sort(),
        ['madd_aarid', 'qalqalah_kubra', 'ra_mufakhkhamah']
      );
    } else {
      assert.deepEqual(
        raqEvents.map(e => e.ruleType).sort(),
        ['madd_tabii', 'ra_mufakhkhamah']
      );
    }
  }

  // 2) في تحليل سورة القيامة كاملة في الوضعين (مع وصل 75:27 بـ 75:28 في continuous)
  const qiyamah = getSurah(75);
  const fullVE = analyzeSurahTajweed(qiyamah.ayahs, 75, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  const fullCont = analyzeSurahTajweed(qiyamah.ayahs, 75, { pauseMode: 'continuous', riwayah: 'hafs' });

  for (const [label, res] of [['verse_endings', fullVE], ['continuous', fullCont]] as const) {
    const v27Man = res.allEvents.filter(e => e.verseNumber === 27 && e.word === 'مَنْ');
    assert.equal(v27Man.length, 0, `سورة القيامة 75:27 (${label}): صفر أحداث على مَنْ`);
  }

  // في continuous، تنوين «رَاقٍۢ» آخر الآية 27 يدغم بغنة في واو «وَظَنَّ» أول الآية 28
  const v27RaqCont = fullCont.allEvents.filter(e => e.verseNumber === 27 && e.word === 'رَاقٍۢ');
  assert.deepEqual(
    v27RaqCont.map(e => e.ruleType).sort(),
    ['idgham_with_ghunnah', 'madd_tabii', 'ra_mufakhkhamah']
  );
});

// ============================================================================
// ب. مواضع السكت المستقل الأخرى (18:1، 36:52، 69:28، 83:14) ومنع العبور العام عبر السكت
// ============================================================================

test('ب. مواضع السكت المستقل الأخرى (18:1، 36:52، 69:28، 83:14) وثبات حاجز السكت أمام الأحكام العابرة للكلمتين', () => {
  // 1) الكهف 18:1-2 («عِوَجَا ۜ» -> «قَيِّمًۭا»)
  const kahf = getSurah(18);
  const kahfPair = kahf.ayahs.slice(0, 2);
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSurahTajweed(kahfPair, 18, { pauseMode: mode, riwayah: 'hafs' });
    const v1Ewaja = res.allEvents.filter(e => e.verseNumber === 1 && e.word === 'عِوَجَا');
    assert.deepEqual(v1Ewaja.map(e => e.ruleType), ['madd_tabii']);
  }

  // 2) يس 36:52 («مِن مَّرْقَدِنَا ۜ ۗ هَٰذَا»)
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSingleAyah(36, 52, mode);
    const marqadina = res.allEvents.filter(e => e.word === 'مَّرْقَدِنَا');
    assert.deepEqual(
      marqadina.map(e => e.ruleType).sort(),
      ['madd_tabii', 'meem_mushaddadah', 'ra_mufakhkhamah']
    );
    const hatha = res.allEvents.filter(e => e.word === 'هَٰذَا');
    assert.deepEqual(hatha.map(e => e.ruleType), ['madd_tabii', 'madd_tabii']);
  }

  // 3) الحاقة 69:28-29 («مَالِيَهْ ۜ» -> «هَلَكَ»)
  const haqqah = getSurah(69);
  const haqqahPair = haqqah.ayahs.filter(a => a.numberInSurah === 28 || a.numberInSurah === 29);
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSurahTajweed(haqqahPair, 69, { pauseMode: mode, riwayah: 'hafs' });
    const maliyah = res.allEvents.filter(e => e.verseNumber === 28 && e.word === 'مَالِيَهْ');
    assert.deepEqual(maliyah.map(e => e.ruleType), ['madd_tabii']);
  }

  // 4) المطففين 83:14 («كَلَّا ۖ بَلْ ۜ رَانَ»)
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSingleAyah(83, 14, mode);
    const rana = res.allEvents.filter(e => e.word === 'رَانَ');
    assert.deepEqual(rana.map(e => e.ruleType).sort(), ['madd_tabii', 'ra_mufakhkhamah']);
    const qulubihim = res.allEvents.filter(e => e.word === 'قُلُوبِهِم');
    assert.deepEqual(qulubihim.map(e => e.ruleType).sort(), ['idgham_shafawi', 'madd_tabii']);
  }

  // 5) تحقق وظيفي من منع أي عبور عبر السكت المستقل (النون، الميم، المد المنفصل، لام لفظ الجلالة) مع بقاء الأحكام دونه
  const syntheticWithSakt = analyzeSurahTajweed(
    [
      { numberInSurah: 1, textUthmani: 'مَنْ ۜ رَّبُّكُمْ لَهُم ۜ مَّثَلًا فِى ۜ أَنفُسِكُمْ عَلَى ۜ ٱللَّهِ' },
      { numberInSurah: 2, textUthmani: 'عِوَجًا ۜ' },
      { numberInSurah: 3, textUthmani: 'أَنزَلَ' }
    ],
    1,
    { pauseMode: 'continuous', riwayah: 'hafs' }
  );
  // لا نون ولا ميم ولا مد منفصل عبر السكت؛ ولام لفظ الجلالة بعد السكت لا تقرأ الكلمة السابقة كسرةً (عَلَى ۜ ٱللَّهِ لا تتأثر بالكسرة/الياء قبل السكت)
  assert.equal(syntheticWithSakt.allEvents.filter(e => e.verseNumber === 1 && e.word === 'مَنْ').length, 0);
  assert.equal(syntheticWithSakt.allEvents.filter(e => e.verseNumber === 1 && e.word === 'لَهُم').length, 0);
  assert.equal(
    syntheticWithSakt.allEvents.filter(e => e.verseNumber === 1 && e.word === 'فِى' && e.ruleType === 'madd_munfasil').length,
    0
  );
  // في الآية 2 -> 3 مع السكت في continuous: تنوين «عِوَجًا ۜ» لا يُظهر حلقياً قبل «أَنزَلَ»
  assert.equal(
    syntheticWithSakt.allEvents.filter(e => e.verseNumber === 2 && e.word === 'عِوَجًا' && e.category === 'noon_tanween').length,
    0
  );
});

// ============================================================================
// ج. مواضع U+06DC داخل الكلمات (2:245 وَيَبْصُۜطُ، 7:69 بَصْۜطَةًۭ) ليست سكتاً
// ============================================================================

test('ج. مواضع U+06DC داخل الكلمات (2:245 وَيَبْصُۜطُ و7:69 بَصْۜطَةًۭ) لا تُعامل كسكت وتبقي الأحكام سليمة', () => {
  for (const mode of ['verse_endings', 'continuous'] as const) {
    // البقرة 2:245
    const b245 = analyzeSingleAyah(2, 245, mode);
    const yabsutu = b245.allEvents.filter(e => e.word === 'وَيَبْصُۜطُ');
    assert.deepEqual(yabsutu.map(e => e.ruleType), ['qalqalah_sughra']);

    // الأعراف 7:69: «بَصْۜطَةًۭ ۖ فَٱذْكُرُوٓا۟» -> يجب بقاء إخفاء التنوين عند الفاء (فلا تُعد U+06DC داخل الكلمة سكتاً)
    const a69 = analyzeSingleAyah(7, 69, mode);
    const bastatanNoon = a69.allEvents.filter(
      e => e.word === 'بَصْۜطَةًۭ' && e.category === 'noon_tanween' && e.letter === 'تنوين'
    );
    assert.deepEqual(bastatanNoon.map(e => e.ruleType), ['ikhfa_haqiqi']);
  }
});

// ============================================================================
// د. اختبارات الحماية: استمرار الإدغام بغير غنة بلا سكت وثبات علامات الوقف U+06D6–U+06DB
// ============================================================================

test('د. استمرار الإدغام بغير غنة الصحيح دون سكت (راء ولام) وثبات علامات الوقف الاعتيادية U+06D6–U+06DB في الوصل', () => {
  // 1) الإدغام بغير غنة الصحيح قبل الراء واللام في مواضع قرآنية بلا سكت
  const b5 = analyzeSingleAyah(2, 5); // مِّن رَّبِّهِمْ
  assert.ok(b5.allEvents.some(e => e.word === 'مِّن' && e.ruleType === 'idgham_without_ghunnah'));

  const b2 = analyzeSingleAyah(2, 2); // هُدًۭى لِّلْمُتَّقِينَ
  assert.ok(b2.allEvents.some(e => e.word === 'هُدًۭى' && e.ruleType === 'idgham_without_ghunnah'));

  const k2 = analyzeSingleAyah(18, 2); // مِّن لَّدُنْهُ + قَيِّمًۭا لِّيُنذِرَ
  assert.ok(k2.allEvents.some(e => e.word === 'مِّن' && e.ruleType === 'idgham_without_ghunnah'));
  assert.ok(k2.allEvents.some(e => e.word === 'قَيِّمًۭا' && e.ruleType === 'idgham_without_ghunnah'));

  // 2) علامات الوقف الاعتيادية (ۖ ۗ ۘ ۙ ۚ ۛ) لا تمنع أحكام الوصل
  const syntheticWaqfMarks = analyzeSurahTajweed(
    [
      {
        numberInSurah: 1,
        textUthmani: 'مَن ۖ رَّبِّهِمْ مَن ۗ رَّبِّهِمْ مَن ۘ رَّبِّهِمْ مَن ۙ رَّبِّهِمْ مَن ۚ رَّبِّهِمْ مَن ۛ رَّبِّهِمْ'
      }
    ],
    1,
    { pauseMode: 'verse_endings', riwayah: 'hafs' }
  );
  const waqfIdghams = syntheticWaqfMarks.allEvents.filter(
    e => e.word === 'مَن' && e.ruleType === 'idgham_without_ghunnah'
  );
  assert.equal(waqfIdghams.length, 6, 'جميع علامات الوقف الست (U+06D6–U+06DB) لا تمنع الإدغام بغير غنة');

  // ومواضع قرآنية فعلية لعلامات الوقف المعتادة بين كلمتين في المصحف:
  assert.ok(analyzeSingleAyah(2, 10).allEvents.some(e => e.word === 'مَرَضًۭا' && e.ruleType === 'idgham_with_ghunnah')); // ۖ U+06D6
  assert.ok(analyzeSingleAyah(2, 116).allEvents.some(e => e.word === 'وَلَدًۭا' && e.ruleType === 'ikhfa_haqiqi')); // ۗ U+06D7
  assert.ok(analyzeSingleAyah(2, 26).allEvents.some(e => e.word === 'مَثَلًۭا' && e.ruleType === 'idgham_with_ghunnah')); // ۘ U+06D8
  assert.ok(analyzeSingleAyah(2, 25).allEvents.some(e => e.word === 'رِّزْقًۭا' && e.ruleType === 'ikhfa_haqiqi')); // ۙ U+06D9
  assert.ok(analyzeSingleAyah(2, 29).allEvents.some(e => e.word === 'سَمَٰوَٰتٍۢ' && e.ruleType === 'idgham_with_ghunnah')); // ۚ U+06DA
});

// ============================================================================
// هـ. المسح الشامل للسور الـ114: انحصار التغيير في موضع السكت 75:27 وثبات باقي الكواشف
// ============================================================================

test('هـ. المسح الشامل (114 سورة) في الوضعين: نقصان موضع واحد فقط (75:27) من الإدغام بغير غنة وثبات سائر الكواشف', () => {
  const noonPause = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const noonCont = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const othersPause = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0 };
  const othersCont = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0 };

  let total06DCInCorpus = 0;
  let standalone06DC = 0;
  let intraWord06DC = 0;

  for (const surah of HAFS_CORPUS) {
    for (const ayah of surah.ayahs) {
      const tokens = (ayah.textUthmani || '').trim().split(/\s+/);
      for (const tok of tokens) {
        if (!tok.includes('\u06DC')) continue;
        total06DCInCorpus++;
        if (/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(tok)) standalone06DC++;
        else intraWord06DC++;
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

    othersCont.qalqalah += resC.qalqalah.total;
    othersCont.meem += resC.meemSakinah.total;
    othersCont.mushaddad += resC.mushaddadGhunnah.total;
    othersCont.madd += resC.madd.total;
    othersCont.leen += resC.leen.total;
  }

  assert.equal(total06DCInCorpus, 7);
  assert.equal(standalone06DC, 5);
  assert.equal(intraWord06DC, 2);

  // قبل: idghamWithoutGhunnah 1036 و total 13965 -> بعد: 1035 و 13964 (استبعاد 75:27 مَنْ ۜ رَاقٍ)
  assert.deepEqual(noonPause, {
    izharHalqi: 3133,
    idghamWithGhunnah: 3934,
    idghamWithoutGhunnah: 1035,
    iqlab: 562,
    ikhfaHaqiqi: 5300,
    total: 13964
  });

  // قبل: idghamWithoutGhunnah 1151 و total 15876 -> بعد: 1150 و 15875 (استبعاد 75:27 مَنْ ۜ رَاقٍ)
  assert.deepEqual(noonCont, {
    izharHalqi: 3518,
    idghamWithGhunnah: 4869,
    idghamWithoutGhunnah: 1150,
    iqlab: 573,
    ikhfaHaqiqi: 5765,
    total: 15875
  });

  assert.deepEqual(othersPause, {
    qalqalah: 3834,
    meem: 7484,
    mushaddad: 7342,
    madd: 46537,
    leen: 5514
  });
  assert.deepEqual(othersCont, {
    qalqalah: 3415,
    meem: 7542,
    mushaddad: 7342,
    madd: 45614,
    leen: 5514
  });
});
