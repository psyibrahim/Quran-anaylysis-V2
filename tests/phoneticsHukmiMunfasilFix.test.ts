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
// 1. التحقق الدقيق من المواضع الـ 240 للمد المنفصل الحكمي (190 يَا + 50 هَا)
// ============================================================================

test('1. مسح الـ 240 موضعاً للمد المنفصل الحكمي (190 ياء نداء + 50 هاء تنبيه) وتأكيد تصنيفها madd_munfasil في الوقف والوصل', () => {
  const expectedYaForms: Record<string, number> = {
    'يَٰٓأَيُّهَا': 142,
    'يَٰٓأَهْلَ': 13,
    'يَٰٓأَبَتِ': 8,
    'يَٰٓأُو۟لِى': 5,
    'يَٰٓـَٔادَمُ': 4,
    'يَٰٓإِبْرَٰهِيمُ': 4,
    'يَٰٓأَبَانَا': 4,
    'يَٰٓأَبَانَآ': 2,
    'يَٰٓإِبْلِيسُ': 2,
    'وَيَٰٓـَٔادَمُ': 1,
    'يَٰٓأَرْضُ': 1,
    'يَٰٓأَسَفَىٰ': 1,
    'يَٰٓأُخْتَ': 1,
    'يَٰٓأَيُّهَ': 1,
    'يَٰٓأَيَّتُهَا': 1
  };

  const expectedHaForms: Record<string, number> = {
    'هَٰٓؤُلَآءِ': 41,
    'هَٰٓأَنتُمْ': 4,
    'أَهَٰٓؤُلَآءِ': 4,
    'وَهَٰٓؤُلَآءِ': 1
  };

  const actualYaPause: Record<string, number> = {};
  const actualHaPause: Record<string, number> = {};
  const actualYaCont: Record<string, number> = {};
  const actualHaCont: Record<string, number> = {};
  let hukmiMuttasilLeaks = 0;

  for (const surah of HAFS_CORPUS) {
    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    for (const [modeName, events, yaMap, haMap] of [
      ['pause', resP.allEvents, actualYaPause, actualHaPause],
      ['cont', resC.allEvents, actualYaCont, actualHaCont]
    ] as const) {
      for (const ev of events) {
        if (ev.category !== 'madd') continue;
        if (ev.word in expectedYaForms) {
          if (ev.ruleType === 'madd_munfasil' && ev.nameArabic.includes('حكمي')) {
            yaMap[ev.word] = (yaMap[ev.word] || 0) + 1;
          } else if (ev.ruleType === 'madd_muttasil' && modeName === 'pause') {
            hukmiMuttasilLeaks++;
          }
        }
        if (ev.word in expectedHaForms) {
          if (ev.ruleType === 'madd_munfasil' && ev.nameArabic.includes('حكمي')) {
            haMap[ev.word] = (haMap[ev.word] || 0) + 1;
          }
        }
      }
    }
  }

  assert.equal(hukmiMuttasilLeaks, 0, 'لا يجوز بقاء أي موضع من صيغ النداء الـ190 بوصفه مداً متصلاً');
  assert.deepEqual(actualYaPause, expectedYaForms);
  assert.deepEqual(actualYaCont, expectedYaForms);
  assert.deepEqual(actualHaPause, expectedHaForms);
  assert.deepEqual(actualHaCont, expectedHaForms);

  const yaTotal = Object.values(actualYaPause).reduce((a, b) => a + b, 0);
  const haTotal = Object.values(actualHaPause).reduce((a, b) => a + b, 0);
  assert.equal(yaTotal, 190);
  assert.equal(haTotal, 50);
  assert.equal(yaTotal + haTotal, 240);
});

// ============================================================================
// 2. شواهد قرآنية محددة للنداء والتنبيه المرسومين مع الألف الخنجرية
// ============================================================================

test('2. شواهد ياء النداء وهاء التنبيه (بما فيها المسبوقة بالواو أو همزة الاستفهام، وهمزة الكشيدة)', () => {
  const cases: Array<{ surah: number; ayah: number; word: string; expectedPause: string[]; expectedCont: string[] }> = [
    { surah: 2, ayah: 21, word: 'يَٰٓأَيُّهَا', expectedPause: ['madd_munfasil:ا'], expectedCont: ['madd_munfasil:ا'] },
    { surah: 3, ayah: 64, word: 'يَٰٓأَهْلَ', expectedPause: ['madd_munfasil:ا'], expectedCont: ['madd_munfasil:ا'] },
    { surah: 12, ayah: 4, word: 'يَٰٓأَبَتِ', expectedPause: ['madd_munfasil:ا'], expectedCont: ['madd_munfasil:ا'] },
    { surah: 2, ayah: 179, word: 'يَٰٓأُو۟لِى', expectedPause: ['madd_munfasil:ا'], expectedCont: ['madd_munfasil:ا'] },
    { surah: 2, ayah: 33, word: 'يَٰٓـَٔادَمُ', expectedPause: ['madd_munfasil:ا', 'madd_badal:ا'], expectedCont: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 7, ayah: 19, word: 'وَيَٰٓـَٔادَمُ', expectedPause: ['madd_munfasil:ا', 'madd_badal:ا'], expectedCont: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 11, ayah: 76, word: 'يَٰٓإِبْرَٰهِيمُ', expectedPause: ['madd_munfasil:ا', 'madd_tabii:ا', 'madd_tabii:ي'], expectedCont: ['madd_munfasil:ا', 'madd_tabii:ا', 'madd_tabii:ي'] },
    { surah: 12, ayah: 63, word: 'يَٰٓأَبَانَا', expectedPause: ['madd_munfasil:ا', 'madd_tabii:ا', 'madd_tabii:ا'], expectedCont: ['madd_munfasil:ا', 'madd_tabii:ا', 'madd_tabii:ا'] },
    { surah: 12, ayah: 81, word: 'يَٰٓأَبَانَآ', expectedPause: ['madd_munfasil:ا', 'madd_tabii:ا', 'madd_munfasil:ا'], expectedCont: ['madd_munfasil:ا', 'madd_tabii:ا', 'madd_munfasil:ا'] },
    { surah: 15, ayah: 32, word: 'يَٰٓإِبْلِيسُ', expectedPause: ['madd_munfasil:ا', 'madd_tabii:ي'], expectedCont: ['madd_munfasil:ا', 'madd_tabii:ي'] },
    { surah: 3, ayah: 66, word: 'هَٰٓأَنتُمْ', expectedPause: ['madd_munfasil:ا'], expectedCont: ['madd_munfasil:ا'] }
  ];

  for (const c of cases) {
    const resP = analyzeSingleAyah(c.surah, c.ayah, 'verse_endings');
    const resC = analyzeSingleAyah(c.surah, c.ayah, 'continuous');
    const actualP = resP.allEvents.filter(e => e.category === 'madd' && e.word === c.word).map(e => `${e.ruleType}:${e.letter}`);
    const actualC = resC.allEvents.filter(e => e.category === 'madd' && e.word === c.word).map(e => `${e.ruleType}:${e.letter}`);
    assert.deepEqual(actualP, c.expectedPause, `${c.surah}:${c.ayah} ${c.word} (pause)`);
    assert.deepEqual(actualC, c.expectedCont, `${c.surah}:${c.ayah} ${c.word} (continuous)`);
  }
});

// ============================================================================
// 3. ثنائية المد في هَٰٓؤُلَآءِ وأخواتها: الأول منفصل حكمي والثاني متصل واجب
// ============================================================================

test('3. الكلمات الجامعة بين المدين (هَٰٓؤُلَآءِ، أَهَٰٓؤُلَآءِ، وَهَٰٓؤُلَآءِ): الأول madd_munfasil والثاني madd_muttasil', () => {
  const dualCases: Array<{ surah: number; ayah: number; word: string; expected: string[] }> = [
    {
      surah: 2,
      ayah: 31,
      word: 'هَٰٓؤُلَآءِ',
      expected: ['madd_munfasil:ا', 'madd_muttasil:ا']
    },
    {
      surah: 5,
      ayah: 53,
      word: 'أَهَٰٓؤُلَآءِ',
      expected: ['madd_munfasil:ا', 'madd_muttasil:ا']
    },
    {
      surah: 17,
      ayah: 20,
      word: 'وَهَٰٓؤُلَآءِ',
      expected: ['madd_munfasil:ا', 'madd_muttasil:ا']
    }
  ];

  for (const c of dualCases) {
    const resP = analyzeSingleAyah(c.surah, c.ayah, 'verse_endings');
    const resC = analyzeSingleAyah(c.surah, c.ayah, 'continuous');
    const actualP = resP.allEvents.filter(e => e.category === 'madd' && e.word === c.word).map(e => `${e.ruleType}:${e.letter}`);
    const actualC = resC.allEvents.filter(e => e.category === 'madd' && e.word === c.word).map(e => `${e.ruleType}:${e.letter}`);
    assert.deepEqual(actualP, c.expected, `${c.surah}:${c.ayah} ${c.word} (pause)`);
    assert.deepEqual(actualC, c.expected, `${c.surah}:${c.ayah} ${c.word} (continuous)`);
  }
});

// ============================================================================
// 4. الشواهد السالبة: بقاء المد المتصل الحقيقي والمد الطبيعي دون مساس
// ============================================================================

test('4. الشواهد السالبة: بقاء هَآؤُمُ وأَسَٰٓـُٔوا۟ وٱلَّٰٓـِٔى وأُو۟لَٰٓئِكَ والمَلَٰٓئِكَةِ وطَٰٓئِرٍ مداً متصلاً واجباً وبقاء الألف الخنجرية غير المهموزة مداً طبيعياً', () => {
  const muttasilCases: Array<{ surah: number; ayah: number; word: string; expected: string[] }> = [
    // هَآؤُمُ (69:19): ألف خنجرية ليست — هنا هاء + ألف ممدودة أصيلة وليست ألفاً خنجرية على هاء، وبعضها همزتها أصلية في اسم الفعل
    { surah: 69, ayah: 19, word: 'هَآؤُمُ', expected: ['madd_muttasil:ا'] },
    { surah: 30, ayah: 10, word: 'أَسَٰٓـُٔوا۟', expected: ['madd_muttasil:ا'] },
    { surah: 53, ayah: 31, word: 'أَسَٰٓـُٔوا۟', expected: ['madd_muttasil:ا', 'madd_badal:و'] },
    { surah: 33, ayah: 4, word: 'ٱلَّٰٓـِٔى', expected: ['madd_muttasil:ا', 'madd_badal:ي'] },
    { surah: 58, ayah: 2, word: 'ٱلَّٰٓـِٔى', expected: ['madd_muttasil:ا', 'madd_badal:ي'] },
    { surah: 65, ayah: 4, word: 'وَٱلَّٰٓـِٔى', expected: ['madd_muttasil:ا', 'madd_badal:ي', 'madd_muttasil:ا', 'madd_badal:ي'] },
    { surah: 2, ayah: 5, word: 'أُو۟لَٰٓئِكَ', expected: ['madd_muttasil:ا'] },
    { surah: 2, ayah: 30, word: 'لِلْمَلَٰٓئِكَةِ', expected: ['madd_muttasil:ا'] },
    { surah: 2, ayah: 248, word: 'ٱلْمَلَٰٓئِكَةُ', expected: ['madd_muttasil:ا'] },
    { surah: 6, ayah: 38, word: 'طَٰٓئِرٍۢ', expected: ['madd_muttasil:ا'] },
    { surah: 66, ayah: 5, word: 'تَٰٓئِبَٰتٍ', expected: ['madd_muttasil:ا', 'madd_tabii:ا'] },
    { surah: 66, ayah: 5, word: 'سَٰٓئِحَٰتٍۢ', expected: ['madd_muttasil:ا', 'madd_tabii:ا'] }
  ];

  for (const c of muttasilCases) {
    const res = analyzeSingleAyah(c.surah, c.ayah, 'verse_endings');
    const actual = res.allEvents.filter(e => e.category === 'madd' && e.word === c.word).map(e => `${e.ruleType}:${e.letter}`);
    assert.deepEqual(actual, c.expected, `${c.surah}:${c.ayah} ${c.word}`);
  }

  // مد طبيعي بالألف الخنجرية: 1:2 ٱلْعَٰلَمِينَ، و33:30 يَٰنِسَآءَ (ياء النداء قبل غير الهمزة تبقى مداً طبيعياً، ونِسَآءَ متصلاً)
  const fatihah2 = analyzeSingleAyah(1, 2);
  assert.deepEqual(
    fatihah2.allEvents.filter(e => e.category === 'madd' && e.word === 'ٱلْعَٰلَمِينَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا', 'madd_aarid:ي']
  );

  const ahzab30 = analyzeSingleAyah(33, 30);
  assert.deepEqual(
    ahzab30.allEvents.filter(e => e.category === 'madd' && e.word === 'يَٰنِسَآءَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا', 'madd_muttasil:ا']
  );

  // حالات تركيبية حَدّية تضمن انضباط الشرط البنيوي:
  // 1) nextCons.base === 'ئ' (مثل يَٰٓئِسَ) تبقى متصلاً
  const syntheticYaNabra = 'يَٰٓئِسَ';
  const unitsYaNabra = parseWordUnits(syntheticYaNabra);
  const resYaNabra = detectMaddType(unitsYaNabra[0], 0, unitsYaNabra, syntheticYaNabra, false, 'continuous', []);
  assert.equal(resYaNabra?.ruleType, 'madd_muttasil');

  // 2) السابقة غير (و/ف/أ) مثل تَ أو نَ (تَٰٓأَتِي) تبقى متصلاً
  const syntheticTaPrefix = 'تَيَٰٓأَتِي';
  const unitsTaPrefix = parseWordUnits(syntheticTaPrefix);
  const resTaPrefix = detectMaddType(unitsTaPrefix[1], 1, unitsTaPrefix, syntheticTaPrefix, false, 'continuous', []);
  assert.equal(resTaPrefix?.ruleType, 'madd_muttasil');

  // 3) الياء المشددة (يَّٰٓأَ) لا تُحسب ياء نداء وتبقى متصلاً
  const syntheticShaddahYa = 'يَّٰٓأَدُ';
  const unitsShaddahYa = parseWordUnits(syntheticShaddahYa);
  const resShaddahYa = detectMaddType(unitsShaddahYa[0], 0, unitsShaddahYa, syntheticShaddahYa, false, 'continuous', []);
  assert.equal(resShaddahYa?.ruleType, 'madd_muttasil');
});

// ============================================================================
// 5. مسح شامل لكامل مصحف حفص (114 سورة): الإجماليات النهائية وصفر تعارض
// ============================================================================

test('5. المسح الشامل لـ 114 سورة في الوقف والوصل: تحول 240 موضعاً بدقة مع ثبات الإجماليات وبقية الأبواب', () => {
  const maddPause = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, badal: 0, total: 0 };
  const maddCont = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, badal: 0, total: 0 };
  let qalqalahPause = 0;
  let noonPause = 0;
  let leenPause = 0;
  let duplicateUnitEvents = 0;

  for (const surah of HAFS_CORPUS) {
    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    maddPause.tabii += resP.madd.maddTabii.count;
    maddPause.muttasil += resP.madd.maddMuttasil.count;
    maddPause.munfasil += resP.madd.maddMunfasil.count;
    maddPause.lazim += resP.madd.maddLazim.count;
    maddPause.aarid += resP.madd.maddAarid.count;
    maddPause.iwad += resP.madd.maddIwad.count;
    maddPause.badal += resP.madd.maddBadal.count;
    maddPause.total += resP.madd.total;

    maddCont.tabii += resC.madd.maddTabii.count;
    maddCont.muttasil += resC.madd.maddMuttasil.count;
    maddCont.munfasil += resC.madd.maddMunfasil.count;
    maddCont.lazim += resC.madd.maddLazim.count;
    maddCont.aarid += resC.madd.maddAarid.count;
    maddCont.iwad += resC.madd.maddIwad.count;
    maddCont.badal += resC.madd.maddBadal.count;
    maddCont.total += resC.madd.total;

    qalqalahPause += resP.qalqalah.total;
    noonPause += resP.noonTanween.total;
    leenPause += resP.leen.total;

    for (const evList of [resP.allEvents, resC.allEvents]) {
      const seenPositions = new Set<string>();
      for (const ev of evList) {
        if (ev.category !== 'madd') continue;
        const parts = ev.id.split('-');
        const posKey = `${parts[2]}-${parts[3]}-${parts[4]}`;
        if (seenPositions.has(posKey)) duplicateUnitEvents++;
        seenPositions.add(posKey);
      }
    }
  }

  assert.equal(duplicateUnitEvents, 0, 'لا يجوز تسجيل أكثر من حكم مد واحد على الوحدة نفسها');

  assert.deepEqual(maddPause, {
    tabii: 34191,
    muttasil: 1949,
    munfasil: 2913,
    lazim: 143,
    aarid: 4585,
    iwad: 903,
    badal: 1853,
    total: 46537
  });

  assert.deepEqual(maddCont, {
    tabii: 38656,
    muttasil: 1949,
    munfasil: 2969,
    lazim: 143,
    aarid: 0,
    iwad: 0,
    badal: 1897,
    total: 45614
  });

  // ثبات بقية الأبواب (مع تحديث القلقلة إلى 3834 وتحديث النون والتنوين إلى 13965 بعد رصد إخفاء النون الصغيرة في 21:88 نُۨجِى)
  assert.equal(qalqalahPause, 3834);
  assert.equal(noonPause, 13965);
  assert.equal(leenPause, 5514);
});
