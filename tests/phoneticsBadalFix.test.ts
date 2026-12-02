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
// 1. البدل الخالص بصوره المختلفة
// ============================================================================

test('1. البدل الخالص بصوره الصريحة (2:8، 2:9، 2:31، 2:101، 3:173، 2:225، 10:53)', () => {
  // 2:8: ءَامَنَّا و ٱلْءَاخِرِ
  const b8 = analyzeSingleAyah(2, 8);
  assert.deepEqual(
    b8.allEvents.filter(e => e.ruleType === 'madd_badal').map(e => `${e.word}:${e.letter}`),
    ['ءَامَنَّا:ا', 'ٱلْءَاخِرِ:ا'],
    '2:8: رصد مد البدل في ءَامَنَّا و ٱلْءَاخِرِ'
  );

  // 2:9: ءَامَنُوا۟ (بدل على ءَا، وطبيعي على واو الجماعة لا بدل)
  const b9 = analyzeSingleAyah(2, 9);
  assert.deepEqual(
    b9.allEvents.filter(e => e.category === 'madd' && e.word === 'ءَامَنُوا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_badal:ا', 'madd_tabii:و'],
    '2:9 ءَامَنُوا۟: مد بدل على الألف بعد الهمزة ومد طبيعي على الواو'
  );

  // 2:31: ءَادَمَ و أَنۢبِـُٔونِى
  const b31 = analyzeSingleAyah(2, 31);
  assert.deepEqual(
    b31.allEvents.filter(e => e.ruleType === 'madd_badal').map(e => `${e.word}:${e.letter}`),
    ['ءَادَمَ:ا', 'أَنۢبِـُٔونِى:و'],
    '2:31: مد بدل بالألف في ءَادَمَ وبالواو بعد همزة التطويل في أَنۢبِـُٔونِى'
  );

  // 2:101: أُوتُوا۟ (بدل على الواو بعد الهمزة أُ)
  const b101 = analyzeSingleAyah(2, 101);
  assert.ok(
    b101.allEvents.some(e => e.word === 'أُوتُوا۟' && e.ruleType === 'madd_badal' && e.letter === 'و'),
    '2:101 أُوتُوا۟: مد بدل بالواو بعد الهمزة المضمومة'
  );

  // 3:173: إِيمَٰنًۭا (بدل بالياء بعد الهمزة المكسورة إِ)
  const a3_173 = analyzeSingleAyah(3, 173);
  assert.ok(
    a3_173.allEvents.some(e => e.word === 'إِيمَٰنًۭا' && e.ruleType === 'madd_badal' && e.letter === 'ي'),
    '3:173 إِيمَٰنًۭا: مد بدل بالياء بعد إِ'
  );

  // 2:225: يُؤَاخِذُكُمُ (ؤَ + ا) و 10:53: إِى (إِ + ى)
  const b225 = analyzeSingleAyah(2, 225);
  assert.ok(b225.allEvents.some(e => e.word === 'يُؤَاخِذُكُمُ' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  const y10_53 = analyzeSingleAyah(10, 53);
  assert.ok(y10_53.allEvents.some(e => e.word === 'إِى' && e.ruleType === 'madd_badal' && e.letter === 'ي'));
});

// ============================================================================
// 2. الهمزة على التطويل والألف الخنجرية على الهمزة
// ============================================================================

test('2. الهمزة المرسومة على التطويل والألف الخنجرية المحمولة على الهمزة نفسها', () => {
  // همزة على التطويل: 2:33 يَٰٓـَٔادَمُ، 18:31 مُّتَّكِـِٔينَ، 33:4 ٱلَّٰٓـِٔى
  const b33 = analyzeSingleAyah(2, 33);
  assert.ok(b33.allEvents.some(e => e.word === 'يَٰٓـَٔادَمُ' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  const k18_31 = analyzeSingleAyah(18, 31);
  assert.ok(k18_31.allEvents.some(e => e.word === 'مُّتَّكِـِٔينَ' && e.ruleType === 'madd_badal' && e.letter === 'ي'));

  const ahz4 = analyzeSingleAyah(33, 4);
  assert.ok(ahz4.allEvents.some(e => e.word === 'ٱلَّٰٓـِٔى' && e.ruleType === 'madd_badal' && e.letter === 'ي'));

  // ألف خنجرية على الهمزة نفسها: 2:71 ٱلْـَٰٔنَ، 7:20 سَوْءَٰتِهِمَا، 7:161 خَطِيٓـَٰٔتِكُمْ، 12:2 قُرْءَٰنًا، 43:58 ءَأَٰلِهَتُنَا
  const b71 = analyzeSingleAyah(2, 71);
  assert.ok(b71.allEvents.some(e => e.word === 'ٱلْـَٰٔنَ' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  const a7_20 = analyzeSingleAyah(7, 20);
  assert.ok(a7_20.allEvents.some(e => e.word === 'سَوْءَٰتِهِمَا' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  const a7_161 = analyzeSingleAyah(7, 161);
  assert.ok(a7_161.allEvents.some(e => e.word === 'خَطِيٓـَٰٔتِكُمْ' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  const y12_2 = analyzeSingleAyah(12, 2);
  assert.ok(y12_2.allEvents.some(e => e.word === 'قُرْءَٰنًا' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  const z43_58 = analyzeSingleAyah(43, 58);
  assert.ok(z43_58.allEvents.some(e => e.word === 'ءَأَٰلِهَتُنَا' && e.ruleType === 'madd_badal' && e.letter === 'ا'));

  // 2:72 فَٱدَّٰرَْٰٔتُمْ: الألف الخنجرية على الراء لا على الهمزة الساكنة -> لا مد بدل
  const b72 = analyzeSingleAyah(2, 72);
  assert.equal(b72.allEvents.filter(e => e.word === 'فَٱدَّٰرَْٰٔتُمْ' && e.ruleType === 'madd_badal').length, 0);
});

// ============================================================================
// 3. الواو الصغيرة U+06E5 والياء الصغيرة U+06E6 بعد الهمزة
// ============================================================================

test('3. الواو الصغيرة U+06E5 في 81:8 والياء الصغيرة U+06E6 في 106:2', () => {
  const t81_8 = analyzeSingleAyah(81, 8);
  assert.deepEqual(
    t81_8.allEvents.filter(e => e.category === 'madd' && e.word === 'ٱلْمَوْءُۥدَةُ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_badal:و'],
    '81:8 ٱلْمَوْءُۥدَةُ: واو صغيرة مدية بعد الهمزة تُرصد مد بدل بالواو'
  );

  const q106_2 = analyzeSingleAyah(106, 2);
  assert.deepEqual(
    q106_2.allEvents.filter(e => e.category === 'madd' && e.word === 'إِۦلَٰفِهِمْ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_badal:ي', 'madd_tabii:ا'],
    '106:2 إِۦلَٰفِهِمْ: ياء صغيرة بعد الهمزة مد بدل بالياء + ألف خنجرية على اللام مد طبيعي'
  );

  // التحقق من أن الواو والياء الصغيرتين على غير الهمزة (مثل لَهُۥ وبِهِۦ) لا تُحتسبان مد بدل
  const b79 = analyzeSingleAyah(2, 79);
  assert.equal(b79.allEvents.filter(e => e.ruleType === 'madd_badal' && e.word === 'بِهِۦ').length, 0);
});

// ============================================================================
// 4. استبعاد الألف الخنجرية على حرف تالٍ للهمزة وحالات اللين والسكون والتشديد والصفر المستدير
// ============================================================================

test('4. عدم احتساب الألف الخنجرية على حرف تالٍ للهمزة مد بدل (2:5 أُو۟لَٰٓئِكَ و 2:133 إِلَٰهَكَ)', () => {
  const b5 = analyzeSingleAyah(2, 5);
  assert.equal(b5.madd.maddBadal.count, 0, '2:5: لا مد بدل في أُو۟لَٰٓئِكَ أو وَأُو۟لَٰٓئِكَ');
  assert.deepEqual(
    b5.allEvents.filter(e => e.category === 'madd' && e.word.includes('أُو۟لَٰٓئِكَ')).map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا', 'madd_muttasil:ا']
  );

  const b133 = analyzeSingleAyah(2, 133);
  assert.equal(
    b133.allEvents.filter(e => e.ruleType === 'madd_badal' && e.word.includes('إِلَٰه')).length,
    0,
    '2:133 إِلَٰهَكَ / وَإِلَٰهَ / إِلَٰهًۭا: الألف الخنجرية على اللام لا على الهمزة'
  );
  assert.deepEqual(
    b133.allEvents.filter(e => e.category === 'madd' && e.word === 'إِلَٰهَكَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا']
  );
});

test('5. استبعاد حالات اللين والسكون والتشديد والحركة والصفر المستدير (2:19، 2:79، 3:144، 5:18)', () => {
  // 2:19: أَوْ (واو لين لا بدل)؛ مع وجود ءَاذَانِهِم (بدل)
  const b19 = analyzeSingleAyah(2, 19);
  assert.equal(b19.allEvents.filter(e => e.ruleType === 'madd_badal' && e.word === 'أَوْ').length, 0);
  assert.ok(b19.leen.wawLeen.examples.some(e => e.word === 'أَوْ'));
  assert.deepEqual(
    b19.allEvents.filter(e => e.ruleType === 'madd_badal').map(e => `${e.word}:${e.letter}`),
    ['ءَاذَانِهِم:ا']
  );

  // 2:79: بِأَيْدِيهِمْ / أَيْدِيهِمْ (ياء لين بعد أَ ثم ياء مد طبيعي بعد دِ) -> 0 مد بدل
  const b79 = analyzeSingleAyah(2, 79);
  assert.equal(b79.madd.maddBadal.count, 0, '2:79: لا مد بدل في أَيْدِيهِمْ أو بِأَيْدِيهِمْ');
  assert.ok(b79.leen.yaLeen.examples.some(e => e.word.includes('أَيْدِيهِمْ')));

  // 3:144: أَفَإِي۟ن (صفر مستدير على الياء ي۟) -> 0 مد
  const a3_144 = analyzeSingleAyah(3, 144);
  assert.equal(a3_144.allEvents.filter(e => e.category === 'madd' && e.word === 'أَفَإِي۟ن').length, 0);

  // 5:18: أَبْنَٰٓؤُا۟ (صفر مستدير على الألف بعد الهمزة ا۟) و وَأَحِبَّٰٓؤُهُۥ -> 0 مد بدل
  const m5_18 = analyzeSingleAyah(5, 18);
  assert.equal(m5_18.madd.maddBadal.count, 0, '5:18: لا مد بدل في أَبْنَٰٓؤُا۟ أو وَأَحِبَّٰٓؤُهُۥ');
  assert.deepEqual(
    m5_18.allEvents.filter(e => e.category === 'madd' && e.word === 'أَبْنَٰٓؤُا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا']
  );

  // حالات التشديد/الحركة/السكون: إِيَّاكَ (1:5) و بِأَييِّكُمُ (68:6) وأَو (83:3) وجُزْءًۭا (2:260)
  const f1_5 = analyzeSingleAyah(1, 5);
  assert.equal(f1_5.madd.maddBadal.count, 0, '1:5 إِيَّاكَ: الياء مشددة مفتوحة لا مدية');
  const q68_6 = analyzeSingleAyah(68, 6);
  assert.equal(q68_6.allEvents.filter(e => e.word === 'بِأَييِّكُمُ' && e.category === 'madd').length, 0);
  const m83_3 = analyzeSingleAyah(83, 3);
  assert.equal(m83_3.allEvents.filter(e => e.word === 'أَو' && e.category === 'madd').length, 0);
  const b260 = analyzeSingleAyah(2, 260);
  assert.equal(b260.allEvents.filter(e => e.word === 'جُزْءًۭا' && e.ruleType === 'madd_badal').length, 0);

  // تركيب اصطناعي: همزة مكسورة تليها ياء متحركة أو مشددة أو ساكنة صريحة لا تُحتسب مد بدل
  for (const w of ['إِيَ', 'إِيّ', 'إِيْ']) {
    const us = parseWordUnits(w);
    assert.equal(detectMaddType(us[1], 1, us, w, false, 'continuous', []), null);
  }
});

// ============================================================================
// 5. أولوية المدود الأقوى ومواضع مد الفرق الأربعة والوقف والوصل في 53:11
// ============================================================================

test('6. أولوية المدود المتداخلة: اللازم ومد الفرق (6:143، 6:144، 10:59، 27:59) والمتصل والمنفصل والعارض', () => {
  // مواضع مد الفرق الأربعة: تصنف madd_lazim دون ازدواجية مع tabii أو badal
  for (const [surah, ayah, word] of [
    [6, 143, 'ءَآلذَّكَرَيْنِ'],
    [6, 144, 'ءَآلذَّكَرَيْنِ'],
    [10, 59, 'ءَآللَّهُ'],
    [27, 59, 'ءَآللَّهُ']
  ] as const) {
    for (const mode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeSingleAyah(surah, ayah, mode);
      const onWord = res.allEvents.filter(e => e.category === 'madd' && e.word === word);
      assert.deepEqual(
        onWord.map(e => `${e.ruleType}:${e.letter}`),
        ['madd_lazim:ا'],
        `${surah}:${ayah} ${word} (${mode}): مد فرق يُصنف madd_lazim فقط دون ازدواجية`
      );
    }
  }

  // مد لازم مع بدل منفصل في 10:51 و 10:91 (ءَآلْـَٰٔنَ) و 5:2 (ءَآمِّينَ)
  const y10_51 = analyzeSingleAyah(10, 51);
  assert.deepEqual(
    y10_51.allEvents.filter(e => e.category === 'madd' && e.word === 'ءَآلْـَٰٔنَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_lazim:ا', 'madd_badal:ا'],
    '10:51 ءَآلْـَٰٔنَ: الموضع الأول لازم والثاني بدل بألف خنجرية'
  );
  const m5_2 = analyzeSingleAyah(5, 2);
  assert.deepEqual(
    m5_2.allEvents.filter(e => e.category === 'madd' && e.word === 'ءَآمِّينَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_lazim:ا', 'madd_tabii:ي']
  );

  // مد متصل على بدل: 2:264 رِئَآءَ و 60:4 بُرَءَٰٓؤُا۟
  const b264 = analyzeSingleAyah(2, 264);
  assert.deepEqual(
    b264.allEvents.filter(e => e.category === 'madd' && e.word === 'رِئَآءَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا']
  );
  const m60_4 = analyzeSingleAyah(60, 4);
  assert.deepEqual(
    m60_4.allEvents.filter(e => e.category === 'madd' && e.word === 'بُرَءَٰٓؤُا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_muttasil:ا']
  );

  // مد منفصل على بدل: 12:38 ءَابَآءِىٓ (ءَا بدل، بَآ متصل، ءِىٓ منفصل) و 9:64 ٱسْتَهْزِءُوٓا۟
  const y12_38 = analyzeSingleAyah(12, 38);
  assert.deepEqual(
    y12_38.allEvents.filter(e => e.category === 'madd' && e.word === 'ءَابَآءِىٓ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_badal:ا', 'madd_muttasil:ا', 'madd_munfasil:ي']
  );
  const t9_64 = analyzeSingleAyah(9, 64);
  assert.deepEqual(
    t9_64.allEvents.filter(e => e.category === 'madd' && e.word === 'ٱسْتَهْزِءُوٓا۟').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_munfasil:و']
  );

  // مد عارض للسكون على بدل وقفاً مقابل ظهوره بدلاً وصلاً: 2:14 مُسْتَهْزِءُونَ، 2:65 خَٰسِـِٔينَ، 3:14 ٱلْمَـَٔابِ
  for (const [surah, ayah, word, letter] of [
    [2, 14, 'مُسْتَهْزِءُونَ', 'و'],
    [2, 65, 'خَٰسِـِٔينَ', 'ي'],
    [3, 14, 'ٱلْمَـَٔابِ', 'ا']
  ] as const) {
    const p = analyzeSingleAyah(surah, ayah, 'verse_endings');
    const c = analyzeSingleAyah(surah, ayah, 'continuous');
    assert.deepEqual(
      p.allEvents.filter(e => e.category === 'madd' && e.word === word).slice(-1).map(e => `${e.ruleType}:${e.letter}`),
      [`madd_aarid:${letter}`],
      `${surah}:${ayah} ${word} وقفاً: العارض أقوى من البدل`
    );
    assert.deepEqual(
      c.allEvents.filter(e => e.category === 'madd' && e.word === word).slice(-1).map(e => `${e.ruleType}:${e.letter}`),
      [`madd_badal:${letter}`],
      `${surah}:${ayah} ${word} وصلاً: يزول العارض فيظهر مد البدل`
    );
  }
});

test('7. الفرق بين الوقف والوصل في 53:11 رَأَىٰٓ (بدل وقفاً، منفصل وصلاً مع 53:12)', () => {
  const ayahs53_11_12 = [
    { numberInSurah: 11, textUthmani: getAyahText(53, 11) },
    { numberInSurah: 12, textUthmani: getAyahText(53, 12) }
  ];

  const pauseRes = analyzeSurahTajweed(ayahs53_11_12, 53, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  const contRes = analyzeSurahTajweed(ayahs53_11_12, 53, { pauseMode: 'continuous', riwayah: 'hafs' });

  assert.deepEqual(
    pauseRes.allEvents
      .filter(e => e.verseNumber === 11 && e.category === 'madd' && e.word === 'رَأَىٰٓ')
      .map(e => `${e.ruleType}:${e.letter}`),
    ['madd_badal:ا'],
    '53:11 رَأَىٰٓ عند الوقف: لا يتلوه همز فيظهر مد البدل'
  );

  assert.deepEqual(
    contRes.allEvents
      .filter(e => e.verseNumber === 11 && e.category === 'madd' && e.word === 'رَأَىٰٓ')
      .map(e => `${e.ruleType}:${e.letter}`),
    ['madd_munfasil:ا'],
    '53:11 رَأَىٰٓ عند الوصل بـ 53:12 (أَفَتُمَٰرُونَهُۥ): يتقدم المنفصل على البدل'
  );
});

// ============================================================================
// 6. إصلاح المواضع الأحد عشر التي كانت تتأثر بشرط length - 3
// ============================================================================

test('8. المواضع الأحد عشر (مواضع ٱلْأُولَىٰ العشرة و93:6 فَـَٔاوَىٰ): تعود مد بدل عند الوقف دون تعطيل العارض الحقيقي', () => {
  const alUlaTen: Array<[number, number, string]> = [
    [20, 21, 'ٱلْأُولَىٰ'],
    [20, 51, 'ٱلْأُولَىٰ'],
    [20, 133, 'ٱلْأُولَىٰ'],
    [53, 25, 'وَٱلْأُولَىٰ'],
    [53, 50, 'ٱلْأُولَىٰ'],
    [53, 56, 'ٱلْأُولَىٰٓ'],
    [79, 25, 'وَٱلْأُولَىٰٓ'],
    [87, 18, 'ٱلْأُولَىٰ'],
    [92, 13, 'وَٱلْأُولَىٰ'],
    [93, 4, 'ٱلْأُولَىٰ']
  ];

  for (const [surah, ayah, word] of alUlaTen) {
    const res = analyzeSingleAyah(surah, ayah, 'verse_endings');
    const onWord = res.allEvents.filter(e => e.category === 'madd' && e.word === word);
    assert.deepEqual(
      onWord.map(e => `${e.ruleType}:${e.letter}`),
      ['madd_badal:و', 'madd_tabii:ا'],
      `${surah}:${ayah} ${word}: واو البدل تبقى madd_badal وقفاً لا madd_aarid`
    );
    assert.equal(onWord.filter(e => e.ruleType === 'madd_aarid').length, 0);
  }

  // 93:6 فَـَٔاوَىٰ
  const d93_6 = analyzeSingleAyah(93, 6, 'verse_endings');
  assert.deepEqual(
    d93_6.allEvents.filter(e => e.category === 'madd' && e.word === 'فَـَٔاوَىٰ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_badal:ا', 'madd_tabii:ا'],
    '93:6 فَـَٔاوَىٰ: ألف البدل تبقى madd_badal وقفاً لا madd_aarid'
  );
  assert.equal(d93_6.madd.maddAarid.count, 0);

  // بقاء العارض الحقيقي للسكون في سائر الكلمات
  const fatiha2 = analyzeSingleAyah(1, 2, 'verse_endings');
  assert.deepEqual(
    fatiha2.allEvents.filter(e => e.category === 'madd' && e.word === 'ٱلْعَٰلَمِينَ').map(e => `${e.ruleType}:${e.letter}`),
    ['madd_tabii:ا', 'madd_aarid:ي']
  );
});

// ============================================================================
// 7. مسح شامل لمصحف حفص (114 سورة): مطابقة الأعداد وثبات بقية الأحكام
// ============================================================================

test('9. مسح شامل لمصحف حفص (114 سورة): ثبات العوض والإقلاب والقلقلة وU+06DF والأعداد الدقيقة لمد البدل', () => {
  const maddPause = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, badal: 0, total: 0 };
  const maddCont = { tabii: 0, muttasil: 0, munfasil: 0, lazim: 0, aarid: 0, iwad: 0, badal: 0, total: 0 };
  let qalqalahPause = 0;
  let qalqalahCont = 0;
  let iqlabPause = 0;
  let iqlabCont = 0;
  let noonPause = 0;
  let leenPause = 0;
  let maddOnSifrMustadir = 0;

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
    qalqalahCont += resC.qalqalah.total;
    iqlabPause += resP.noonTanween.iqlab.count;
    iqlabCont += resC.noonTanween.iqlab.count;
    noonPause += resP.noonTanween.total;
    leenPause += resP.leen.total;

    for (const ayah of surah.ayahs) {
      const text = (ayah.textUthmani || '').trim().replace(/[\uFEFF]/g, '');
      const words = text.split(/\s+/).filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        if (!w.includes('\u06DF')) continue;
        const units = parseWordUnits(w);
        const isLast = wi === words.length - 1;
        const nextUnits = !isLast && wi + 1 < words.length ? parseWordUnits(words[wi + 1]) : [];
        for (let ui = 0; ui < units.length; ui++) {
          if (units[ui].hasSifrMustadir) {
            if (detectMaddType(units[ui], ui, units, w, isLast, 'verse_endings', nextUnits) !== null) maddOnSifrMustadir++;
            if (detectMaddType(units[ui], ui, units, w, isLast, 'continuous', nextUnits) !== null) maddOnSifrMustadir++;
          }
        }
      }
    }
  }

  assert.deepEqual(maddPause, {
    tabii: 34191,
    muttasil: 2189,
    munfasil: 2673,
    lazim: 143,
    aarid: 4585,
    iwad: 903,
    badal: 1853,
    total: 46537
  });

  assert.deepEqual(maddCont, {
    tabii: 38656,
    muttasil: 2189,
    munfasil: 2729,
    lazim: 143,
    aarid: 0,
    iwad: 0,
    badal: 1897,
    total: 45614
  });

  // عدم حدوث أي تغيير في العوض والإقلاب والقلقلة وU+06DF، وتحديث اللين إلى 5514 بعد إزالة 184 واو لين زائفة على الواو الحاملة للألف الخنجرية، وتحول 24 موضع مد قبل همزة الكشيدة إلى متصل
  assert.equal(maddPause.iwad, 903);
  assert.equal(maddCont.iwad, 0);
  assert.equal(iqlabPause, 562);
  assert.equal(iqlabCont, 573);
  assert.equal(noonPause, 14008);
  assert.equal(qalqalahPause, 3882);
  assert.equal(qalqalahCont, 3462);
  assert.equal(leenPause, 5514);
  assert.equal(maddOnSifrMustadir, 0);
});
