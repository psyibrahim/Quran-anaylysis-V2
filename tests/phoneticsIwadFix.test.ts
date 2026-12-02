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
// 1. شواهد مد العوض وتصحيح العارض للسكون المجاور (الوقف مقابل الوصل)
// ============================================================================

test('1. النساء 4:1 (رَقِيبًۭا)، 4:5 (مَّعْرُوفًۭا)، 4:11 (حَكِيمًۭا): مد طبيعي + مد عوض وقفاً دون عارض كاذب', () => {
  for (const [surah, ayah, word, prevMaddLetter] of [
    [4, 1, 'رَقِيبًۭا', 'ي'],
    [4, 5, 'مَّعْرُوفًۭا', 'و'],
    [4, 11, 'حَكِيمًۭا', 'ي']
  ] as const) {
    const pauseRes = analyzeSingleAyah(surah, ayah, 'verse_endings');
    const maddOnTarget = pauseRes.allEvents.filter(e => e.category === 'madd' && e.word === word);

    assert.deepEqual(
      maddOnTarget.map(e => `${e.ruleType}:${e.letter}`),
      [`madd_tabii:${prevMaddLetter}`, 'madd_iwad:ا'],
      `${surah}:${ayah} ${word} وقفاً: مد طبيعي للحرف السابق ومد عوض مستقل دون عارض للسكون`
    );
    assert.equal(pauseRes.madd.maddIwad.count, 1);
    assert.equal(
      pauseRes.allEvents.filter(e => e.ruleType === 'madd_aarid' && e.word === word).length,
      0
    );

    // في وضع الوصل (عبر وصل الآية بالتي تليها) يختفي مد العوض ويبقى المد الطبيعي وحكم التنوين
    const contTwoAyahs = analyzeSurahTajweed(
      [
        { numberInSurah: ayah, textUthmani: getAyahText(surah, ayah) },
        { numberInSurah: ayah + 1, textUthmani: getAyahText(surah, ayah + 1) }
      ],
      surah,
      { pauseMode: 'continuous', riwayah: 'hafs' }
    );
    assert.equal(contTwoAyahs.madd.maddIwad.count, 0, `${surah}:${ayah} في الوصل لا يسجل مد عوض`);
    const contOnTarget = contTwoAyahs.allEvents.filter(
      e => e.verseNumber === ayah && e.category === 'madd' && e.word === word
    );
    assert.deepEqual(contOnTarget.map(e => `${e.ruleType}:${e.letter}`), [`madd_tabii:${prevMaddLetter}`]);
  }
});

test('2. الإسراء 17:109 (خُشُوعًۭا ۩): رصد مد العوض وقفاً رغم تلو علامة السجدة، وغيابه وصلاً', () => {
  const pauseRes = analyzeSingleAyah(17, 109, 'verse_endings');
  assert.equal(pauseRes.madd.maddIwad.count, 1);
  assert.deepEqual(
    pauseRes.allEvents.filter(e => e.category === 'madd' && e.word === 'خُشُوعًۭا').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:و', 'madd_iwad:ا'],
    '17:109 خُشُوعًۭا: واو المد الطبيعي + مد العوض عند الوقف'
  );

  const contRes = analyzeSurahTajweed(
    [
      { numberInSurah: 109, textUthmani: getAyahText(17, 109) },
      { numberInSurah: 110, textUthmani: getAyahText(17, 110) }
    ],
    17,
    { pauseMode: 'continuous', riwayah: 'hafs' }
  );
  assert.equal(contRes.madd.maddIwad.count, 0);
});

test('3. الألف المقصورة المنونة بالفتح في رؤوس الآي (18:13 هُدًۭى، 20:12 طُوًۭى): مد طبيعي عند الوقف لا مد عوض', () => {
  for (const [surah, ayah, word] of [
    [18, 13, 'هُدًۭى'],
    [20, 12, 'طُوًۭى']
  ] as const) {
    const pauseRes = analyzeSingleAyah(surah, ayah, 'verse_endings');
    assert.equal(pauseRes.madd.maddIwad.count, 0, `${surah}:${ayah} ${word}: لا يُصنَّف مد عوض`);
    assert.deepEqual(
      pauseRes.allEvents.filter(e => e.category === 'madd' && e.word === word).map(e => `${e.ruleType}:${e.letter}`),
      ['madd_tabii:ا'],
      `${surah}:${ayah} ${word}: يُصنَّف مداً طبيعياً عند الوقف`
    );

    const contRes = analyzeSurahTajweed(
      [
        { numberInSurah: ayah, textUthmani: getAyahText(surah, ayah) },
        { numberInSurah: ayah + 1, textUthmani: getAyahText(surah, ayah + 1) }
      ],
      surah,
      { pauseMode: 'continuous', riwayah: 'hafs' }
    );
    assert.equal(contRes.madd.maddIwad.count, 0);
    assert.equal(
      contRes.allEvents.filter(e => e.verseNumber === ayah && e.category === 'madd' && e.word === word).length,
      0,
      `${surah}:${ayah} ${word} وصلاً: يثبت التنوين لفظاً فلا مد طبيعياً ولا عوضاً`
    );
  }
});

test('4. الواقعة 56:35 (إِنشَآءًۭ): بقاء المد المتصل على الألف السابقة، وإضافة مد العوض على الهمزة المنونة وقفاً فقط', () => {
  const pauseRes = analyzeSingleAyah(56, 35, 'verse_endings');
  assert.equal(pauseRes.madd.maddIwad.count, 1);
  assert.deepEqual(
    pauseRes.allEvents.filter(e => e.category === 'madd' && e.word === 'إِنشَآءًۭ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا', 'madd_iwad:ا'],
    '56:35 إِنشَآءًۭ وقفاً: مد متصل واجب على الألف + مد عوض مستقل على الهمزة المتطرفة المنونة'
  );

  // الصيغة الإملائية الصريحة (إِنشَاءً) تعطي السلوك نفسه وقفاً ووصلاً
  const orthoUnits = parseWordUnits('إِنشَاءً');
  assert.equal(detectMaddType(orthoUnits[3], 3, orthoUnits, 'إِنشَاءً', true, 'verse_endings', [])?.ruleType, 'madd_muttasil');
  assert.equal(detectMaddType(orthoUnits[4], 4, orthoUnits, 'إِنشَاءً', true, 'verse_endings', [])?.ruleType, 'madd_iwad');
  assert.equal(detectMaddType(orthoUnits[4], 4, orthoUnits, 'إِنشَاءً', true, 'continuous', []) ?? null, null);

  const contRes = analyzeSurahTajweed(
    [
      { numberInSurah: 35, textUthmani: getAyahText(56, 35) },
      { numberInSurah: 36, textUthmani: getAyahText(56, 36) }
    ],
    56,
    { pauseMode: 'continuous', riwayah: 'hafs' }
  );
  assert.equal(contRes.madd.maddIwad.count, 0, '56:35 في الوصل لا يسجل مد عوض');
  assert.deepEqual(
    contRes.allEvents.filter(e => e.verseNumber === 35 && e.category === 'madd' && e.word === 'إِنشَآءًۭ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا'],
    '56:35 في الوصل يحفظ المد المتصل على الألف فقط'
  );
});

test('5. حالات الاستبعاد: التاء المربوطة (69:10 رَّابِيَةً، 88:4 حَامِيَةًۭ)، والفتحة غير المنونة (18:1 عِوَجَا)، ووسط الآية (96:15 لَنَسْفَعًۢا)', () => {
  // التاء المربوطة المنونة بالفتح: لا مد عوض
  for (const [surah, ayah, word] of [
    [69, 10, 'رَّابِيَةً'],
    [88, 4, 'حَامِيَةًۭ']
  ] as const) {
    const res = analyzeSingleAyah(surah, ayah, 'verse_endings');
    assert.equal(res.madd.maddIwad.count, 0, `${surah}:${ayah} ${word}: التاء المربوطة يوقف عليها هاءً لا مد عوض فيها`);
    assert.equal(res.allEvents.filter(e => e.ruleType === 'madd_iwad').length, 0);
  }

  // الكهف 18:1 عِوَجَا: ألف مفتوح ما قبلها دون تنوين -> مد طبيعي لا عوض
  const kahf1 = analyzeSingleAyah(18, 1, 'verse_endings');
  assert.equal(kahf1.madd.maddIwad.count, 0, '18:1 عِوَجَا: ليست منونة بالفتح فلا تكون مد عوض');
  assert.deepEqual(
    kahf1.allEvents.filter(e => e.category === 'madd' && e.word === 'عِوَجَا').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا']
  );

  // العلق 96:15 لَنَسْفَعًۢا: وسط آية -> لا مد عوض (بل إقلاب في النون/التنوين)
  const alaq15 = analyzeSingleAyah(96, 15, 'verse_endings');
  assert.equal(alaq15.madd.maddIwad.count, 0, '96:15 لَنَسْفَعًۢا في وسط الآية لا تسجل مد عوض');
  assert.ok(alaq15.noonTanween.iqlab.examples.some(e => e.word === 'لَنَسْفَعًۢا'));

  // الحالات التي تحمل فيها الهمزة التنوين على تطويل (19:9 شَيْـًۭٔا، 4:4 مَّرِيٓـًۭٔا): ترصد مد عوض على الألف
  // مع تصنيف الياء المدية قبل همزة الكشيدة (ـٔ) في 4:4 مَّرِيٓـًۭٔا مداً متصلاً واجباً
  const maryam9 = analyzeSingleAyah(19, 9, 'verse_endings');
  assert.deepEqual(
    maryam9.allEvents.filter(e => e.category === 'madd' && e.word === 'شَيْـًۭٔا').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_iwad:ا']
  );
  const nisa4 = analyzeSingleAyah(4, 4, 'verse_endings');
  assert.deepEqual(
    nisa4.allEvents.filter(e => e.category === 'madd' && e.word === 'مَّرِيٓـًۭٔا').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ي', 'madd_iwad:ا']
  );
});

// ============================================================================
// 2. مسح شامل لمصحف حفص (114 سورة): الأعداد الدقيقة ومنع الازدواجية
// ============================================================================

test('6. مسح شامل لمصحف حفص (114 سورة): رصد 903 مد عوض وقفاً و0 وصلاً دون ازدواجية وتصحيح العارض', () => {
  const pauseCounts = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, total: 0 };
  const contCounts = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, total: 0 };
  let duplicateIwadWords = 0;

  for (const surah of HAFS_CORPUS) {
    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    pauseCounts.tabii += resP.madd.maddTabii.count;
    pauseCounts.muttasil += resP.madd.maddMuttasil.count;
    pauseCounts.munfasil += resP.madd.maddMunfasil.count;
    pauseCounts.lazim += resP.madd.maddLazim.count;
    pauseCounts.aarid += resP.madd.maddAarid.count;
    pauseCounts.iwad += resP.madd.maddIwad.count;
    pauseCounts.total += resP.madd.total;

    contCounts.tabii += resC.madd.maddTabii.count;
    contCounts.muttasil += resC.madd.maddMuttasil.count;
    contCounts.munfasil += resC.madd.maddMunfasil.count;
    contCounts.lazim += resC.madd.maddLazim.count;
    contCounts.aarid += resC.madd.maddAarid.count;
    contCounts.iwad += resC.madd.maddIwad.count;
    contCounts.total += resC.madd.total;

    // التحقق من عدم احتساب مد العوض أكثر من مرة واحدة في الآية/الكلمة
    const iwadByVerse = new Map<number, number>();
    for (const ev of resP.allEvents) {
      if (ev.ruleType !== 'madd_iwad') continue;
      const n = (iwadByVerse.get(ev.verseNumber) || 0) + 1;
      iwadByVerse.set(ev.verseNumber, n);
      if (n > 1) duplicateIwadWords++;
    }
  }

  assert.equal(duplicateIwadWords, 0, 'لا يجوز تكرار مد العوض في الكلمة أو نهاية الآية الواحدة');

  // التفصيل الدقيق لـ 903 مد عوض في وضع الوقف (مع تصنيف 1853 مد بدل و143 مداً لازماً و4585 عارضاً و1949 متصلاً و2913 منفصلاً)
  assert.deepEqual(pauseCounts, {
    tabii: 34191,
    muttasil: 1949,
    munfasil: 2913,
    lazim: 143,
    aarid: 4585,
    iwad: 903,
    total: 46537
  });

  // وضع الوصل المستمر لا يتأثر بمد العوض (0 مد عوض، مع 1897 مد بدل و143 مداً لازماً و1949 متصلاً و2969 منفصلاً)
  assert.deepEqual(contCounts, {
    tabii: 38656,
    muttasil: 1949,
    munfasil: 2969,
    lazim: 143,
    aarid: 0,
    iwad: 0,
    total: 45614
  });
});
