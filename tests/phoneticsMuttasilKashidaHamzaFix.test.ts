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
// 1. الشواهد القرآنية الفعلية للمد المتصل قبل همزة الكشيدة (ـٔ: U+0640 + U+0654)
// ============================================================================

test('1. شواهد الياء المدية قبل همزة الكشيدة (ـٔ): تصنف مداً متصلاً واجباً في الوقف والوصل دون ازدواج', () => {
  const cases: Array<{
    surah: number;
    ayah: number;
    word: string;
    expectedPause: string[];
    expectedCont: string[];
  }> = [
    {
      surah: 2,
      ayah: 81,
      word: 'خَطِيٓـَٔتُهُۥ',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 4,
      ayah: 4,
      word: 'هَنِيٓـًۭٔا',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 4,
      ayah: 4,
      word: 'مَّرِيٓـًۭٔا',
      expectedPause: ['madd_muttasil:ي', 'madd_iwad:ا'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 4,
      ayah: 112,
      word: 'خَطِيٓـَٔةً',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 4,
      ayah: 112,
      word: 'بَرِيٓـًۭٔا',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 7,
      ayah: 161,
      word: 'خَطِيٓـَٰٔتِكُمْ',
      expectedPause: ['madd_muttasil:ي', 'madd_badal:ا'],
      expectedCont: ['madd_muttasil:ي', 'madd_badal:ا']
    },
    {
      surah: 10,
      ayah: 41,
      word: 'بَرِيٓـُٔونَ',
      expectedPause: ['madd_muttasil:ي', 'madd_badal:و'],
      expectedCont: ['madd_muttasil:ي', 'madd_badal:و']
    },
    {
      surah: 26,
      ayah: 82,
      word: 'خَطِيٓـَٔتِى',
      expectedPause: ['madd_muttasil:ي', 'madd_tabii:ي'],
      expectedCont: ['madd_muttasil:ي', 'madd_tabii:ي']
    },
    {
      surah: 52,
      ayah: 19,
      word: 'هَنِيٓـًٔۢا',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 67,
      ayah: 27,
      word: 'سِيٓـَٔتْ',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 69,
      ayah: 24,
      word: 'هَنِيٓـًٔۢا',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    },
    {
      surah: 71,
      ayah: 25,
      word: 'خَطِيٓـَٰٔتِهِمْ',
      expectedPause: ['madd_muttasil:ي', 'madd_badal:ا'],
      expectedCont: ['madd_muttasil:ي', 'madd_badal:ا']
    },
    {
      surah: 77,
      ayah: 43,
      word: 'هَنِيٓـًٔۢا',
      expectedPause: ['madd_muttasil:ي'],
      expectedCont: ['madd_muttasil:ي']
    }
  ];

  for (const c of cases) {
    const resPause = analyzeSingleAyah(c.surah, c.ayah, 'verse_endings');
    const resCont = analyzeSingleAyah(c.surah, c.ayah, 'continuous');
    const actualPause = resPause.allEvents
      .filter(e => e.category === 'madd' && e.word === c.word)
      .map(e => `${e.ruleType}:${e.letter}`);
    const actualCont = resCont.allEvents
      .filter(e => e.category === 'madd' && e.word === c.word)
      .map(e => `${e.ruleType}:${e.letter}`);

    assert.deepEqual(actualPause, c.expectedPause, `${c.surah}:${c.ayah} ${c.word} (verse_endings)`);
    assert.deepEqual(actualCont, c.expectedCont, `${c.surah}:${c.ayah} ${c.word} (continuous)`);
  }
});

test('2. شواهد الألف الخنجرية قبل همزة الكشيدة (ـٔ): أَسَٰٓـُٔوا۟ وٱلَّٰٓـِٔى متصلة واجبة، ويَٰٓـَٔادَمُ منفصلة حكمياً', () => {
  const cases: Array<{ surah: number; ayah: number; word: string; expected: string[] }> = [
    { surah: 2, ayah: 33, word: 'يَٰٓـَٔادَمُ', expected: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 2, ayah: 35, word: 'يَٰٓـَٔادَمُ', expected: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 7, ayah: 19, word: 'وَيَٰٓـَٔادَمُ', expected: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 20, ayah: 117, word: 'يَٰٓـَٔادَمُ', expected: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 20, ayah: 120, word: 'يَٰٓـَٔادَمُ', expected: ['madd_munfasil:ا', 'madd_badal:ا'] },
    { surah: 30, ayah: 10, word: 'أَسَٰٓـُٔوا۟', expected: ['madd_muttasil:ا'] },
    { surah: 53, ayah: 31, word: 'أَسَٰٓـُٔوا۟', expected: ['madd_muttasil:ا', 'madd_badal:و'] },
    { surah: 33, ayah: 4, word: 'ٱلَّٰٓـِٔى', expected: ['madd_muttasil:ا', 'madd_badal:ي'] },
    { surah: 58, ayah: 2, word: 'ٱلَّٰٓـِٔى', expected: ['madd_muttasil:ا', 'madd_badal:ي'] },
    // 65:4 تحتوي على موضعين متكررين من وَٱلَّٰٓـِٔى في الآية نفسها
    {
      surah: 65,
      ayah: 4,
      word: 'وَٱلَّٰٓـِٔى',
      expected: ['madd_muttasil:ا', 'madd_badal:ي', 'madd_muttasil:ا', 'madd_badal:ي']
    }
  ];

  for (const c of cases) {
    const resPause = analyzeSingleAyah(c.surah, c.ayah, 'verse_endings');
    const resCont = analyzeSingleAyah(c.surah, c.ayah, 'continuous');
    const actualPause = resPause.allEvents
      .filter(e => e.category === 'madd' && e.word === c.word)
      .map(e => `${e.ruleType}:${e.letter}`);
    const actualCont = resCont.allEvents
      .filter(e => e.category === 'madd' && e.word === c.word)
      .map(e => `${e.ruleType}:${e.letter}`);

    assert.deepEqual(actualPause, c.expected, `${c.surah}:${c.ayah} ${c.word} (verse_endings)`);
    assert.deepEqual(actualCont, c.expected, `${c.surah}:${c.ayah} ${c.word} (continuous)`);
  }
});

// ============================================================================
// 2. التحقق من وضع U+0655 في مصحف حفص واختباره كحالة محاكاة فقط
// ============================================================================

test('3. غياب U+0655 فعلياً في بيانات مصحف حفص، مع دعم ـٕ (U+0640 + U+0655) موضعياً داخل detectMaddType', () => {
  let raw0655Count = 0;
  for (const surah of HAFS_CORPUS) {
    for (const ayah of surah.ayahs) {
      const text = ayah.textUthmani || ayah.textSimple || '';
      if (text.includes('\u0655')) raw0655Count++;
    }
  }
  assert.equal(raw0655Count, 0, 'تأكيد خلو بيانات مصحف حفص الحالية من نقطة U+0655');

  // اختبار موضعي على تمثيل افتراضي لصيغة الكشيدة + U+0655 للتأكد من تعامل detectMaddType معها بانتظام
  const syntheticWord = 'جِيٓ\u0640\u0655ِ';
  const units = parseWordUnits(syntheticWord);
  const maddIdx = units.findIndex(u => u.base === 'ي');
  assert.ok(maddIdx >= 0);
  const res = detectMaddType(units[maddIdx], maddIdx, units, syntheticWord, false, 'continuous', []);
  assert.equal(res?.ruleType, 'madd_muttasil');

  // كما يجب ألا تتحول الكشيدة المجردة (بلا U+0654 أو U+0655) أو علامات الرسم الأخرى إلى همزة قطع
  const plainTatweelWord = 'قِيـلَ';
  const plainUnits = parseWordUnits(plainTatweelWord);
  const plainYaIdx = plainUnits.findIndex(u => u.base === 'ي');
  const plainRes = detectMaddType(plainUnits[plainYaIdx], plainYaIdx, plainUnits, plainTatweelWord, false, 'continuous', []);
  assert.equal(plainRes?.ruleType, 'madd_tabii');
});

// ============================================================================
// 3. بقاء المد المتصل العادي والمد المنفصل والمد الطبيعي دون التباس
// ============================================================================

test('4. بقاء المد المتصل العادي صحيحاً وعدم تحويل المد المنفصل أو الطبيعي أو 2:72 فَٱدَّٰرَْٰٔتُمْ إلى مد متصل', () => {
  // مد متصل عادي: 2:19 ٱلسَّمَآءِ، 2:31 هَٰٓؤُلَآءِ (المد الثاني لَآءِ)، 110:1 جَآءَ؛ ومنفصل حكمي: 2:21 يَٰٓأَيُّهَا، 2:31 هَٰٓؤُلَآءِ (المد الأول هَٰٓ)
  const baqarah19 = analyzeSingleAyah(2, 19);
  assert.ok(baqarah19.madd.maddMuttasil.examples.some(e => e.word === 'ٱلسَّمَآءِ'));

  const baqarah21 = analyzeSingleAyah(2, 21);
  assert.ok(baqarah21.madd.maddMunfasil.examples.some(e => e.word === 'يَٰٓأَيُّهَا'));
  assert.ok(!baqarah21.madd.maddMuttasil.examples.some(e => e.word === 'يَٰٓأَيُّهَا'));

  const baqarah31 = analyzeSingleAyah(2, 31);
  assert.equal(
    baqarah31.madd.maddMuttasil.examples.filter(e => e.word === 'هَٰٓؤُلَآءِ').length,
    1
  );
  assert.equal(
    baqarah31.madd.maddMunfasil.examples.filter(e => e.word === 'هَٰٓؤُلَآءِ').length,
    1
  );

  const nasr1 = analyzeSingleAyah(110, 1);
  assert.ok(nasr1.madd.maddMuttasil.examples.some(e => e.word === 'جَآءَ'));

  // مد منفصل: 2:4 بِمَآ أُنزِلَ، 108:1 إِنَّآ أَعْطَيْنَٰكَ (لا يتحول إلى متصل)
  const baqarah4 = analyzeSingleAyah(2, 4);
  assert.ok(baqarah4.madd.maddMunfasil.examples.some(e => e.word === 'بِمَآ'));
  assert.ok(!baqarah4.madd.maddMuttasil.examples.some(e => e.word === 'بِمَآ'));

  const kawthar1 = analyzeSingleAyah(108, 1);
  assert.ok(kawthar1.madd.maddMunfasil.examples.some(e => e.word === 'إِنَّآ'));
  assert.equal(kawthar1.madd.maddMuttasil.count, 0);

  // مد طبيعي: 1:2 ٱلْعَٰلَمِينَ، 1:3 ٱلرَّحْمَٰنِ، 2:72 فَٱدَّٰرَْٰٔتُمْ (الراء تحمل U+0654 وليست همزة كشيدة بعد الدال)
  const fatihah3 = analyzeSingleAyah(1, 3);
  assert.ok(fatihah3.madd.maddTabii.examples.some(e => e.word === 'ٱلرَّحْمَٰنِ'));
  assert.equal(fatihah3.madd.maddMuttasil.count, 0);

  const baqarah72 = analyzeSingleAyah(2, 72);
  assert.deepEqual(
    baqarah72.allEvents
      .filter(e => e.category === 'madd' && e.word === 'فَٱدَّٰرَْٰٔتُمْ')
      .map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا', 'madd_tabii:ا']
  );
});

// ============================================================================
// 4. مسح شامل لكامل مصحف حفص (114 سورة): ثبات الإجمالي ومنع التكرار والتعارض
// ============================================================================

test('5. مسح شامل لمصحف حفص (114 سورة): ارتفاع المد المتصل بـ 24 موضعاً على حساب الطبيعي، وثبات بقية المدود وصفر تعارض', () => {
  const maddPause = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, badal: 0, total: 0 };
  const maddCont = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, badal: 0, total: 0 };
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

    for (const evList of [resP.allEvents, resC.allEvents]) {
      const seenPositions = new Set<string>();
      for (const ev of evList) {
        if (ev.category !== 'madd') continue;
        const parts = ev.id.split('-'); // madd-<ruleType>-<verse>-<wIdx>-<uIdx>
        const posKey = `${parts[2]}-${parts[3]}-${parts[4]}`;
        if (seenPositions.has(posKey)) duplicateUnitEvents++;
        seenPositions.add(posKey);
      }
    }
  }

  assert.equal(duplicateUnitEvents, 0, 'لا يجوز تسجيل أكثر من حكم مد واحد على الوحدة الحرفية نفسها');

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
});
