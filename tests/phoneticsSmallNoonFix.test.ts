import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectMeemSakinahType,
  detectNoonTanweenType,
  isQuranicDiacritic,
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
// أ. الأنبياء 21:88 («نُۨجِى»): تفكيك إلى 4 وحدات ورصد الإخفاء الحقيقي على النون الصغيرة
// ============================================================================

test('أ. الأنبياء 21:88 (نُۨجِى): تفكيك إلى 4 وحدات، وبقاء النون الأولى مضمومة بلا حكم، وتسجيل ikhfa_haqiqi على النون الصغيرة', () => {
  assert.equal(isQuranicDiacritic('\u06E8'), true, 'تبقى isQuranicDiacritic دون تغيير');

  const units = parseWordUnits('نُۨجِى');
  assert.equal(units.length, 4, 'يجب تفكيك نُۨجِى إلى 4 وحدات: نُ + ۨ + جِ + ى');

  // الوحدة 0: النون الأصلية المضمومة
  assert.equal(units[0].base, 'ن');
  assert.equal(units[0].hasDammah, true);
  assert.equal(units[0].hasSukun, false);
  assert.equal(Boolean(units[0].isSmallNoon), false);
  assert.equal(units[0].diacritics, 'ُ');

  // الوحدة 1: النون الصغيرة U+06E8 بوصفها وحدة مستقلة ساكنة
  assert.equal(units[1].base, 'ن');
  assert.equal(units[1].isSmallNoon, true);
  assert.equal(units[1].hasSukun, true);
  assert.equal(units[1].hasVowel, false);
  assert.equal(units[1].hasShaddah, false);
  assert.equal(units[1].diacritics, '\u06E8');

  // الوحدة 2 و 3: الجيم والألف المقصورة
  assert.equal(units[2].base, 'ج');
  assert.equal(units[2].hasKasrah, true);
  assert.equal(units[3].base, 'ى');

  // فحص الكاشف المباشر: الوحدة 0 بلا حكم، والوحدة 1 إخفاء حقيقي
  assert.equal(detectNoonTanweenType(units[0], 0, units, 'نُۨجِى', []), null);
  assert.equal(detectNoonTanweenType(units[1], 1, units, 'نُۨجِى', [])?.ruleType, 'ikhfa_haqiqi');

  // فحص analyzeSurahTajweed في وضعي الوقف والوصل
  for (const mode of ['verse_endings', 'continuous'] as const) {
    const res = analyzeSingleAyah(21, 88, mode);
    const nunjeeEvents = res.allEvents.filter(e => e.word === 'نُۨجِى');
    assert.equal(nunjeeEvents.length, 1, `21:88 نُۨجِى (${mode}): حدث واحد فقط (إخفاء النون الصغيرة)`);
    assert.equal(nunjeeEvents[0].category, 'noon_tanween');
    assert.equal(nunjeeEvents[0].ruleType, 'ikhfa_haqiqi');
    assert.equal(nunjeeEvents[0].letter, 'ن');
  }
});

// ============================================================================
// ب. اختبارات عامة للنون الصغيرة أمام حروف الأحكام الأربعة، وبقاء النون الأصلية سليمة
// ============================================================================

test('ب. النون الصغيرة تتبع قواعد النون الساكنة العامة (إظهار، إدغام، إقلاب، إخفاء) دون تغيير النون الأصلية', () => {
  const cases: Array<{ word: string; expectedRule: string }> = [
    { word: 'مَۨعَمِلَ', expectedRule: 'izhar_halqi' }, // عين -> إظهار حلقي
    { word: 'نُۨيَسِّرُ', expectedRule: 'idgham_with_ghunnah' }, // ياء -> إدغام بغنة
    { word: 'نُۨرْسِلُ', expectedRule: 'idgham_without_ghunnah' }, // راء -> إدغام بغير غنة
    { word: 'يَۨبُتُ', expectedRule: 'iqlab' }, // باء -> إقلاب
    { word: 'نُۨفِقُ', expectedRule: 'ikhfa_haqiqi' } // فاء -> إخفاء حقيقي
  ];

  for (const c of cases) {
    const units = parseWordUnits(c.word);
    const smallIdx = units.findIndex(u => u.isSmallNoon === true);
    assert.ok(smallIdx >= 0, `${c.word} يجب أن تحتوي وحدة isSmallNoon`);
    assert.equal(
      detectNoonTanweenType(units[smallIdx], smallIdx, units, c.word, [])?.ruleType,
      c.expectedRule,
      `${c.word} يجب أن تصنف ${c.expectedRule}`
    );
    // التحقق من عدم تأثر كاشف الميم بالوحدة المستقلة
    assert.equal(detectMeemSakinahType(units[smallIdx], smallIdx, units, []), null);
  }

  // حالات النون الأصلية العادية لا تتغير
  const a1 = analyzeSingleAyah(1, 7); // أَنْعَمْتَ
  assert.ok(a1.allEvents.some(e => e.word === 'أَنْعَمْتَ' && e.ruleType === 'izhar_halqi'));

  const a2_3 = analyzeSingleAyah(2, 3); // يُنفِقُونَ
  assert.ok(a2_3.allEvents.some(e => e.word === 'يُنفِقُونَ' && e.ruleType === 'ikhfa_haqiqi'));

  const normalNoon = parseWordUnits('نُجِى');
  assert.equal(normalNoon.length, 3);
  assert.equal(Boolean(normalNoon[0].isSmallNoon), false);
});

// ============================================================================
// ج. اختبارات الحماية: بقاء علامات الضبط الأخرى (06E2/06ED/06E5/06E6/06DF/06DC/0670) دون تحوّل لوحدات حروف
// ============================================================================

test('ج. حماية علامات الضبط الأخرى (U+06E2، U+06ED، U+06E5، U+06E6، U+06DF، U+06DC الداخلية، U+0670) من التحول إلى وحدات مستقلة', () => {
  const checks: Array<{ word: string; expectedUnitCount: number; desc: string }> = [
    { word: 'مَنۢ', expectedUnitCount: 2, desc: 'U+06E2 (الميم الصغيرة العلوية) لا تتحول لوحدة مستقلة' },
    { word: 'شَىْءٍۢ', expectedUnitCount: 3, desc: 'U+06ED/U+06E2 على التنوين لا تتحول لوحدة مستقلة' },
    { word: 'ٱلْمَوْءُۥدَةُ', expectedUnitCount: 7, desc: 'U+06E5 (الواو الصغيرة) لا تتحول لوحدة مستقلة' },
    { word: 'إِۦلَٰفِهِمْ', expectedUnitCount: 5, desc: 'U+06E6 (الياء الصغيرة) وU+0670 (الألف الخنجرية) لا تتحول لوحدات مستقلة' },
    { word: 'أُو۟لَٰٓئِكَ', expectedUnitCount: 5, desc: 'U+06DF (الصفر المستدير) لا يتحول لوحدة زائدة ولا تنقسم الألف الخنجرية' },
    { word: 'وَيَبْصُۜطُ', expectedUnitCount: 5, desc: 'U+06DC المتصلة داخل الكلمة لا تتحول لوحدة مستقلة' },
    { word: 'بَصْۜطَةًۭ', expectedUnitCount: 4, desc: 'U+06DC وU+06ED في بَصْۜطَةًۭ تبقي الكلمة 4 وحدات فقط' },
    { word: 'بُنْيَٰنًۭا', expectedUnitCount: 5, desc: 'U+0670 وU+06ED في بُنْيَٰنًۭا تبقي الكلمة 5 وحدات فقط' }
  ];

  for (const ch of checks) {
    const u = parseWordUnits(ch.word);
    assert.equal(u.length, ch.expectedUnitCount, ch.desc);
    assert.equal(u.some(x => x.isSmallNoon === true), false, `${ch.word} لا يجوز أن تحوي isSmallNoon`);
  }

  // تحقق من بقاء أحكامها العملية سليمة
  assert.ok(analyzeSingleAyah(2, 27).allEvents.some(e => e.word === 'مِنۢ' && e.ruleType === 'iqlab'));
  assert.ok(analyzeSingleAyah(7, 69).allEvents.some(e => e.word === 'بَصْۜطَةًۭ' && e.ruleType === 'ikhfa_haqiqi'));
  assert.ok(analyzeSingleAyah(81, 8).allEvents.some(e => e.word === 'ٱلْمَوْءُۥدَةُ' && e.ruleType === 'madd_badal'));
  assert.ok(analyzeSingleAyah(106, 2).allEvents.some(e => e.word === 'إِۦلَٰفِهِمْ' && e.ruleType === 'madd_badal'));
});

// ============================================================================
// د. المسح الشامل للسور الـ114: زيادة +1 فقط في الإخفاء الحقيقي (21:88 نُۨجِى) وثبات سائر الكواشف
// ============================================================================

test('د. المسح الشامل (114 سورة) في الوضعين: +1 فقط لـ ikhfaHaqiqi وnoonTanween.total وghunnahHierarchy.kamilah في 21:88', () => {
  const noonPause = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const noonCont = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const othersPause = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0, ghKamilah: 0, ghTot: 0 };
  const othersCont = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0, ghKamilah: 0, ghTot: 0 };

  let smallNoonCorpusCount = 0;

  for (const surah of HAFS_CORPUS) {
    for (const ayah of surah.ayahs) {
      if ((ayah.textUthmani || '').includes('\u06E8')) {
        smallNoonCorpusCount++;
        assert.equal(surah.number, 21);
        assert.equal(ayah.numberInSurah, 88);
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
    othersPause.ghKamilah += resP.ghunnahHierarchy.kamilah;
    othersPause.ghTot += resP.ghunnahHierarchy.totalEvents;

    othersCont.qalqalah += resC.qalqalah.total;
    othersCont.meem += resC.meemSakinah.total;
    othersCont.mushaddad += resC.mushaddadGhunnah.total;
    othersCont.madd += resC.madd.total;
    othersCont.leen += resC.leen.total;
    othersCont.ghKamilah += resC.ghunnahHierarchy.kamilah;
    othersCont.ghTot += resC.ghunnahHierarchy.totalEvents;
  }

  assert.equal(smallNoonCorpusCount, 1);

  // قبل: ikhfaHaqiqi 5300 و total 13964 -> بعد: 5301 و 13965 (+1 في 21:88 نُۨجِى)
  assert.deepEqual(noonPause, {
    izharHalqi: 3133,
    idghamWithGhunnah: 3934,
    idghamWithoutGhunnah: 1035,
    iqlab: 562,
    ikhfaHaqiqi: 5301,
    total: 13965
  });

  // قبل: ikhfaHaqiqi 5765 و total 15875 -> بعد: 5766 و 15876 (+1 في 21:88 نُۨجِى)
  assert.deepEqual(noonCont, {
    izharHalqi: 3518,
    idghamWithGhunnah: 4869,
    idghamWithoutGhunnah: 1150,
    iqlab: 573,
    ikhfaHaqiqi: 5766,
    total: 15876
  });

  assert.deepEqual(othersPause, {
    qalqalah: 3834,
    meem: 7484,
    mushaddad: 7342,
    madd: 46537,
    leen: 5514,
    ghKamilah: 10293,
    ghTot: 27756
  });
  assert.deepEqual(othersCont, {
    qalqalah: 3415,
    meem: 7542,
    mushaddad: 7342,
    madd: 45614,
    leen: 5514,
    ghKamilah: 11704,
    ghTot: 29610
  });
});
