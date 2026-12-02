import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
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

function getAyahText(surahNum: number, ayahNum: number): string {
  const surah = HAFS_CORPUS.find(s => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah.textUthmani || '';
}

function analyzeSingleAyah(surahNum: number, ayahNum: number, pauseMode: 'verse_endings' | 'continuous' = 'verse_endings') {
  const textUthmani = getAyahText(surahNum, ayahNum);
  return analyzeSurahTajweed([{ numberInSurah: ayahNum, textUthmani }], surahNum, {
    pauseMode,
    riwayah: 'hafs'
  });
}

// ============================================================================
// 1. الإقلاب الصحيح للنون الساكنة والتنوين قبل الباء (شواهد قرآنية حقيقية)
// ============================================================================

test('1. نون ساكنة قبل الباء (في كلمة واحدة وفي كلمتين) تُصنف إقلاباً بدقة', () => {
  // في كلمة واحدة: البقرة 2:31 (أَنۢبِـُٔونِى)، 2:33 (أَنۢبِئْهُم، أَنۢبَأَهُم)، 2:61 (تُنۢبِتُ)، 2:261 (أَنۢبَتَتْ، سُنۢبُلَةٍۢ)
  const b31 = analyzeSingleAyah(2, 31);
  assert.equal(
    b31.noonTanween.iqlab.examples.filter(e => e.word.includes('أَنۢبِـُٔونِى') && e.letter === 'ن').length,
    1,
    '2:31 أَنۢبِـُٔونِى — نون ساكنة قبل الباء في كلمة واحدة'
  );

  const b33 = analyzeSingleAyah(2, 33);
  const b33IqlabWords = b33.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word);
  assert.deepEqual(b33IqlabWords, ['أَنۢبِئْهُم', 'أَنۢبَأَهُم'], '2:33 أَنۢبِئْهُم و أَنۢبَأَهُم — نونان ساكنتان قبل الباء');

  const b261 = analyzeSingleAyah(2, 261);
  assert.equal(
    b261.allEvents.filter(e => e.ruleType === 'iqlab' && (e.word.includes('أَنۢبَتَتْ') || e.word.includes('سُنۢبُلَةٍ'))).length,
    2,
    '2:261 أَنۢبَتَتْ و سُنۢبُلَةٍۢ — نون ساكنة قبل الباء في الكلمتين'
  );

  // في كلمتين: البقرة 2:27 (مِنۢ بَعْدِ)، البقرة 2:61 (مِنۢ بَقْلِهَا)، النمل 27:8 (أَنۢ بُورِكَ)
  const b27 = analyzeSingleAyah(2, 27);
  assert.deepEqual(
    b27.allEvents.filter(e => e.ruleType === 'iqlab').map(e => `${e.word}:${e.letter}`),
    ['مِنۢ:ن'],
    '2:27 مِنۢ بَعْدِ — نون ساكنة قبل الباء بين كلمتين'
  );

  const b61 = analyzeSingleAyah(2, 61);
  assert.deepEqual(
    b61.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word),
    ['تُنۢبِتُ', 'مِنۢ'],
    '2:61 تُنۢبِتُ (في كلمة) و مِنۢ بَقْلِهَا (في كلمتين)'
  );

  const n27_8 = analyzeSingleAyah(27, 8);
  assert.ok(
    n27_8.allEvents.some(e => e.ruleType === 'iqlab' && e.word.includes('أَنۢ') && e.letter === 'ن'),
    '27:8 أَنۢ بُورِكَ — نون ساكنة قبل الباء بين كلمتين'
  );

  // التحقق المباشر من detectNoonTanweenType على نص إملائي خالٍ من علامة الميم الصغيرة (إثبات الاعتماد على الباء)
  const plainNoonUnits = parseWordUnits('أَنْبِئْهُمْ');
  const nIdx = plainNoonUnits.findIndex(u => u.base === 'ن');
  assert.equal(
    detectNoonTanweenType(plainNoonUnits[nIdx], nIdx, plainNoonUnits, 'أَنْبِئْهُمْ', [])?.ruleType,
    'iqlab',
    'النون الساكنة قبل الباء تُصنف إقلاباً حتى بدون علامة U+06E2'
  );
});

test('2. تنوين قبل الباء (الفتح والضم والكسر) يُصنف إقلاباً بدقة، ويُمنع عند التقاء الساكنين نحو ٱبْنُ', () => {
  // البقرة 2:10 (أَلِيمٌۢ بِمَا — تنوين ضم بـ U+06E2)
  const b10 = analyzeSingleAyah(2, 10);
  const b10Iqlab = b10.allEvents.filter(e => e.ruleType === 'iqlab');
  assert.deepEqual(b10Iqlab.map(e => `${e.word}:${e.letter}`), ['أَلِيمٌۢ:تنوين'], '2:10 فقط أَلِيمٌۢ بِمَا إقلاب، لا مَّرَضٌۭ ولا مَرَضًۭا');

  // البقرة 2:41 (كَافِرٍۭ بِهِۦ — تنوين كسر بـ U+06ED) وهود 11:27 (فَضْلٍۭ بَلْ — تنوين كسر بـ U+06ED)
  const b41 = analyzeSingleAyah(2, 41);
  assert.deepEqual(b41.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word), ['كَافِرٍۭ'], '2:41 كَافِرٍۭ بِهِۦ إقلاب ولا يدخل مُصَدِّقًۭا لِّمَا ولا ثَمَنًۭا قَلِيلًۭا');

  const h11_27 = analyzeSingleAyah(11, 27);
  assert.deepEqual(h11_27.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word), ['فَضْلٍۭ'], '11:27 فَضْلٍۭ بَلْ إقلاب');

  // البقرة 2:95 (أَبَدًۢا بِمَا — تنوين فتح + ألف، وعَلِيمٌۢ بِٱلظَّٰلِمِينَ) والعلق 96:15 (لَنَسْفَعًۢا بِٱلنَّاصِيَةِ)
  const b95 = analyzeSingleAyah(2, 95);
  assert.deepEqual(
    b95.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word),
    ['أَبَدًۢا', 'عَلِيمٌۢ'],
    '2:95 أَبَدًۢا بِمَا (تنوين فتح متبوع بألف قبل الباء) و عَلِيمٌۢ بِٱلظَّٰلِمِينَ'
  );

  const a96_15 = analyzeSingleAyah(96, 15);
  assert.deepEqual(
    a96_15.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word),
    ['لَنَسْفَعًۢا'],
    '96:15 لَنَسْفَعًۢا بِٱلنَّاصِيَةِ — نون التوكيد الخفيفة المرسومة تنوين فتح قبل الباء'
  );

  // وصل الآيتين النساء 4:137-138 (سَبِيلًۢا بَشِّرِ) في وضع الوصل مقابل الوقف
  const nisa137_138 = [
    { numberInSurah: 137, textUthmani: getAyahText(4, 137) },
    { numberInSurah: 138, textUthmani: getAyahText(4, 138) }
  ];
  const pauseRes = analyzeSurahTajweed(nisa137_138, 4, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  const contRes = analyzeSurahTajweed(nisa137_138, 4, { pauseMode: 'continuous', riwayah: 'hafs' });
  assert.equal(pauseRes.noonTanween.iqlab.count, 0, '4:137 وقفاً على سَبِيلًۢا: مد عوض بلا إقلاب');
  assert.equal(contRes.noonTanween.iqlab.count, 1, '4:137-138 وصلاً: سَبِيلًۢا بَشِّرِ إقلاب');

  // التقاء الساكنين بعد التنوين قبل همزة الوصل المتلوة بباء ساكنة: التوبة 9:30، هود 11:42، الحديد 57:27
  for (const [surah, ayah, word] of [
    [9, 30, 'عُزَيْرٌ'],
    [11, 42, 'نُوحٌ'],
    [57, 27, 'وَرَهْبَانِيَّةً']
  ] as const) {
    const res = analyzeSingleAyah(surah, ayah);
    assert.equal(
      res.allEvents.filter(e => e.ruleType === 'iqlab' && e.word.includes(word)).length,
      0,
      `${surah}:${ayah} (${word} قبل ٱبْ...): يُكسر التنوين لالتقاء الساكنين ولا يكون إقلاباً`
    );
  }
});

// ============================================================================
// 2. منع تصنيف الإدغام والإخفاء إقلاباً عند حمل التنوين U+06E2 أو U+06ED
// ============================================================================

test('3. تنوين يحمل علامة U+06E2 أو U+06ED قبل اللام يُصنف إدغاماً بغير غنة لا إقلاباً', () => {
  // البقرة 2:2: هُدًۭى لِّلْمُتَّقِينَ (تنوين فتح مع U+06ED قبل اللام)
  const b2 = analyzeSingleAyah(2, 2);
  assert.equal(b2.noonTanween.iqlab.count, 0, '2:2 لا يحتوي على أي إقلاب');
  assert.ok(
    b2.noonTanween.idghamWithoutGhunnah.examples.some(e => e.word === 'هُدًۭى' && e.letter === 'تنوين'),
    '2:2 هُدًۭى لِّلْمُتَّقِينَ -> إدغام بغير غنة'
  );

  // البقرة 2:17: ظُلُمَٰتٍۢ لَّا (تنوين كسر مع U+06E2 قبل اللام)
  const b17 = analyzeSingleAyah(2, 17);
  assert.equal(b17.noonTanween.iqlab.count, 0, '2:17 لا يحتوي على أي إقلاب');
  assert.ok(
    b17.noonTanween.idghamWithoutGhunnah.examples.some(e => e.word === 'ظُلُمَٰتٍۢ' && e.letter === 'تنوين'),
    '2:17 ظُلُمَٰتٍۢ لَّا -> إدغام بغير غنة'
  );
});

test('4. تنوين يحمل علامة U+06E2 أو U+06ED قبل الميم يُصنف إدغاماً بغنة لا إقلاباً', () => {
  // البقرة 2:5: هُدًۭى مِّن (U+06ED قبل الميم)
  const b5 = analyzeSingleAyah(2, 5);
  assert.equal(b5.noonTanween.iqlab.count, 0, '2:5 لا يحتوي على أي إقلاب');
  assert.ok(
    b5.noonTanween.idghamWithGhunnah.examples.some(e => e.word === 'هُدًۭى' && e.letter === 'تنوين'),
    '2:5 هُدًۭى مِّن -> إدغام بغنة'
  );

  // البقرة 2:19: كَصَيِّبٍۢ مِّنَ (U+06E2 قبل الميم)
  const b19 = analyzeSingleAyah(2, 19);
  assert.ok(
    b19.noonTanween.idghamWithGhunnah.examples.some(e => e.word === 'كَصَيِّبٍۢ' && e.letter === 'تنوين'),
    '2:19 كَصَيِّبٍۢ مِّنَ -> إدغام بغنة لا إقلاب'
  );
  // البقرة 2:19 تحتوي فقط على إقلاب واحد حقيقي هو مُحِيطٌۢ بِٱلْكَٰفِرِينَ
  assert.deepEqual(
    b19.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word),
    ['مُحِيطٌۢ'],
    '2:19 الإقلاب الحقيقي الوحيد فيها مُحِيطٌۢ بِٱلْكَٰفِرِينَ؛ لا كَصَيِّبٍۢ ولا ظُلُمَٰتٌۭ ولا وَرَعْدٌۭ ولا وَبَرْقٌۭ'
  );
});

test('5. تنوين يحمل علامة U+06E2 أو U+06ED قبل الفاء يُصنف إخفاءً حقيقياً لا إقلاباً', () => {
  // البقرة 2:10: مَّرَضٌۭ فَزَادَهُمُ (U+06ED قبل الفاء)
  const b10 = analyzeSingleAyah(2, 10);
  assert.ok(
    b10.noonTanween.ikhfaHaqiqi.examples.some(e => e.word === 'مَّرَضٌۭ' && e.letter === 'تنوين'),
    '2:10 مَّرَضٌۭ فَزَادَهُمُ -> إخفاء حقيقي'
  );

  // البقرة 2:17: نَارًۭا فَلَمَّآ (U+06ED قبل الفاء)
  const b17 = analyzeSingleAyah(2, 17);
  assert.ok(
    b17.noonTanween.ikhfaHaqiqi.examples.some(e => e.word === 'نَارًۭا' && e.letter === 'تنوين'),
    '2:17 نَارًۭا فَلَمَّآ -> إخفاء حقيقي'
  );

  // البقرة 2:37: كَلِمَٰتٍۢ فَتَابَ (U+06E2 قبل الفاء)
  const b37 = analyzeSingleAyah(2, 37);
  assert.equal(b37.noonTanween.iqlab.count, 0, '2:37 لا يحتوي على إقلاب');
  assert.ok(
    b37.noonTanween.ikhfaHaqiqi.examples.some(e => e.word === 'كَلِمَٰتٍۢ' && e.letter === 'تنوين'),
    '2:37 كَلِمَٰتٍۢ فَتَابَ -> إخفاء حقيقي'
  );
});

test('6. حفظ التمييز الدقيق لبقية أحكام الإدغام والإخفاء والإظهار دون التباس بالإقلاب', () => {
  // البقرة 2:18: صُمٌّۢ بُكْمٌ عُمْىٌۭ فَهُمْ -> صُمٌّۢ (إقلاب)، بُكْمٌ عُمْىٌۭ (إظهار حلقي)، عُمْىٌۭ فَهُمْ (إخفاء حقيقي)
  const b18 = analyzeSingleAyah(2, 18);
  assert.deepEqual(b18.allEvents.filter(e => e.ruleType === 'iqlab').map(e => e.word), ['صُمٌّۢ']);
  assert.deepEqual(b18.allEvents.filter(e => e.ruleType === 'izhar_halqi').map(e => e.word), ['بُكْمٌ']);
  assert.deepEqual(b18.allEvents.filter(e => e.ruleType === 'ikhfa_haqiqi').map(e => e.word), ['عُمْىٌۭ']);

  // البقرة 2:19: ظُلُمَٰتٌۭ وَرَعْدٌۭ (إدغام بغنة)، وَرَعْدٌۭ وَبَرْقٌۭ (إدغام بغنة)، وَبَرْقٌۭ يَجْعَلُونَ (إدغام بغنة)
  const b19 = analyzeSingleAyah(2, 19);
  const b19IdghamGhunnah = b19.allEvents.filter(e => e.ruleType === 'idgham_with_ghunnah').map(e => e.word);
  for (const w of ['كَصَيِّبٍۢ', 'ظُلُمَٰتٌۭ', 'وَرَعْدٌۭ', 'وَبَرْقٌۭ']) {
    assert.ok(b19IdghamGhunnah.includes(w), `2:19 ${w} يجب أن يُصنف إدغاماً بغنة`);
  }

  // البقرة 2:20: شَىْءٍۢ قَدِيرٌ -> إخفاء حقيقي (لا إقلاب)
  const b20 = analyzeSingleAyah(2, 20);
  assert.equal(b20.noonTanween.iqlab.count, 0, '2:20 لا تحتوي على إقلاب');
  assert.ok(
    b20.noonTanween.ikhfaHaqiqi.examples.some(e => e.word === 'شَىْءٍۢ' && e.letter === 'تنوين'),
    '2:20 شَىْءٍۢ قَدِيرٌ -> إخفاء حقيقي'
  );

  // البقرة 2:6: سَوَآءٌ عَلَيْهِمْ (إظهار حلقي)، أَمْ لَمْ (إظهار شفوي)، ءَأَنذَرْتَهُمْ و تُنذِرْهُمْ (إخفاء حقيقي)
  const b6 = analyzeSingleAyah(2, 6);
  assert.equal(b6.noonTanween.iqlab.count, 0);
  assert.ok(b6.noonTanween.izharHalqi.examples.some(e => e.word === 'سَوَآءٌ'));
  assert.equal(b6.noonTanween.ikhfaHaqiqi.count, 2);

  // حالة اصطناعية بحرف ليس نوناً ولا يحمل تنويناً ولكنه يحمل U+06E2: لا يولّد تنويناً ولا إقلاباً
  const syntheticUnits = parseWordUnits('بۢ');
  assert.equal(
    detectNoonTanweenType(syntheticUnits[0], 0, syntheticUnits, 'بۢ', parseWordUnits('بِسْمِ')),
    null,
    'رمز U+06E2 وحده على حرف غير النون والتنوين لا يولّد حدثاً تجويدياً'
  );
});

// ============================================================================
// 3. مسح شامل لكامل مصحف حفص (114 سورة): إثبات 100% صحة التصنيف الجديد
// ============================================================================

test('7. مسح شامل لمصحف حفص (114 سورة): كل حدث إقلاب متحقق بالباء مباشرة وصفر إقلاب كاذب', () => {
  let totalVerseEndings = 0;
  let totalContinuous = 0;
  let totalIzharHalqi = 0;
  let totalIdghamWithGhunnah = 0;
  let totalIdghamWithoutGhunnah = 0;
  let totalIkhfaHaqiqi = 0;

  for (const surah of HAFS_CORPUS) {
    const resPause = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resCont = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    totalVerseEndings += resPause.noonTanween.iqlab.count;
    totalContinuous += resCont.noonTanween.iqlab.count;
    totalIzharHalqi += resPause.noonTanween.izharHalqi.count;
    totalIdghamWithGhunnah += resPause.noonTanween.idghamWithGhunnah.count;
    totalIdghamWithoutGhunnah += resPause.noonTanween.idghamWithoutGhunnah.count;
    totalIkhfaHaqiqi += resPause.noonTanween.ikhfaHaqiqi.count;

    // تحقق مستقل على مستوى كل كلمة وحدث إقلاب في السورة
    const ayahMap = new Map(surah.ayahs.map(a => [a.numberInSurah, a.textUthmani || '']));
    for (const ev of resPause.allEvents) {
      if (ev.ruleType !== 'iqlab') continue;

      const ayahText = ayahMap.get(ev.verseNumber) || '';
      const words = ayahText
        .trim()
        .replace(/[\uFEFF]/g, '')
        .split(/\s+/)
        .filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));

      const wordPositions = words
        .map((w, idx) => ({ w, idx }))
        .filter(entry => entry.w === ev.word);
      assert.ok(wordPositions.length > 0, `${surah.number}:${ev.verseNumber} Word ${ev.word} must exist`);

      const hasValidBaaContext = wordPositions.some(({ w, idx }) => {
        const units = parseWordUnits(w);
        const nextUnits = idx + 1 < words.length ? parseWordUnits(words[idx + 1]) : [];
        if (ev.letter === 'ن') {
          return units.some((u, ui) => {
            const isNoonSakinah = u.base === 'ن' && (u.hasSukun || (!u.hasVowel && !u.hasShaddah && !u.hasTanween));
            if (!isNoonSakinah) return false;
            return ui + 1 < units.length ? units[ui + 1].base === 'ب' : nextUnits[0]?.base === 'ب';
          });
        }
        return units.some(u => u.hasTanween) && nextUnits[0]?.base === 'ب';
      });

      assert.equal(
        hasValidBaaContext,
        true,
        `${surah.number}:${ev.verseNumber} (${ev.word} / ${ev.letter}) يجب أن يسبقه شرط الإقلاب المباشر بالباء`
      );
    }
  }

  assert.equal(totalVerseEndings, 562, 'العدد الدقيق لمواضع الإقلاب في مصحف حفص بوضع الوقف على رؤوس الآي هو 562');
  assert.equal(totalContinuous, 573, 'العدد الدقيق لمواضع الإقلاب في مصحف حفص بوضع الوصل (مع 11 موضعاً بين الآيات) هو 573');
  assert.equal(totalIzharHalqi, 3134, 'الإظهار الحلقي+المطلق (3009+125=3134) بعد رصد إظهار 6:26 وَيَنْـَٔوْنَ');
  assert.equal(totalIdghamWithGhunnah, 3934, 'الإدغام بغنة (3934) بعد نقل مواضع بُنْيَٰن السبعة إلى الإظهار المطلق');
  assert.equal(totalIdghamWithoutGhunnah, 1035, 'الإدغام بغير غنة (1035) بعد استبعاد موضع السكت 75:27 مَنْ ۜ رَاقٍ');
  assert.equal(totalIkhfaHaqiqi, 5301, 'الإخفاء الحقيقي (5301) بعد رصد النون الصغيرة U+06E8 في 21:88 نُۨجِى');
});
