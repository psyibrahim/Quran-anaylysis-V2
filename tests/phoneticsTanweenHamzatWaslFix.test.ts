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

function getAyahWords(surahNum: number, ayahNum: number): string[] {
  return getAyahText(surahNum, ayahNum)
    .trim()
    .replace(/[\uFEFF]/g, '')
    .split(/\s+/)
    .filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));
}

function analyzeAyahWindow(
  surahNum: number,
  ayahNumbers: number[],
  pauseMode: 'verse_endings' | 'continuous'
) {
  return analyzeSurahTajweed(
    ayahNumbers.map(n => ({ numberInSurah: n, textUthmani: getAyahText(surahNum, n) })),
    surahNum,
    { pauseMode, riwayah: 'hafs' }
  );
}

// ============================================================================
// 1. الشواهد الستة الإلزامية: التنوين المتبوع بهمزة الوصل لا يأخذ حكماً
// ============================================================================

test('1. الشواهد الستة الإلزامية (2:180، 7:164، 4:171، 7:49، 5:3، 5:97): عدم تسجيل أي حكم نون/تنوين على التنوين قبل همزة الوصل', () => {
  const mandatoryCases: Array<{
    surah: number;
    ayah: number;
    word: string;
    nextWord: string;
    ayahWindow: number[];
  }> = [
    { surah: 2, ayah: 180, word: 'خَيْرًا', nextWord: 'ٱلْوَصِيَّةُ', ayahWindow: [180] },
    { surah: 7, ayah: 164, word: 'قَوْمًۭا', nextWord: 'ٱللَّهُ', ayahWindow: [164] },
    { surah: 4, ayah: 171, word: 'ثَلَٰثَةٌ', nextWord: 'ٱنتَهُوا۟', ayahWindow: [171] },
    { surah: 7, ayah: 49, word: 'بِرَحْمَةٍ', nextWord: 'ٱدْخُلُوا۟', ayahWindow: [49] },
    { surah: 5, ayah: 3, word: 'فِسْقٌ', nextWord: 'ٱلْيَوْمَ', ayahWindow: [3] },
    { surah: 5, ayah: 97, word: 'عَلِيمٌ', nextWord: 'ٱعْلَمُوٓا۟', ayahWindow: [97, 98] }
  ];

  for (const c of mandatoryCases) {
    // فحص الدالة المباشرة على الكلمة المتبوعة بهمزة الوصل
    const units = parseWordUnits(c.word);
    const nextUnits = parseWordUnits(c.nextWord);
    assert.equal(nextUnits[0]?.base, 'ٱ', `${c.surah}:${c.ayah} ${c.nextWord} يجب أن تبدأ بهمزة وصل`);
    const tIdx = units.findIndex(u => u.hasTanween);
    assert.ok(tIdx >= 0, `${c.surah}:${c.ayah} ${c.word} يجب أن تحمل تنويناً`);
    assert.equal(
      detectNoonTanweenType(units[tIdx], tIdx, units, c.word, nextUnits),
      null,
      `${c.surah}:${c.ayah} ${c.word} ${c.nextWord}: التنوين قبل همزة الوصل يُكسر ولا يُعطى حكماً`
    );

    // فحص المحلل الكامل في وضعي الوقف والوصل
    for (const mode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeAyahWindow(c.surah, c.ayahWindow, mode);
      const eventsOnWord = res.allEvents.filter(
        e => e.verseNumber === c.ayah && e.category === 'noon_tanween' && e.word === c.word
      );
      assert.equal(
        eventsOnWord.length,
        0,
        `${c.surah}:${c.ayah} ${c.word} (${mode}): يجب ألا يسجل أي حدث من أحكام النون والتنوين`
      );
    }
  }
});

// ============================================================================
// 2. شمول الإصلاح لأنواع التنوين الثلاثة وتنوع الحروف بعد همزة الوصل
// ============================================================================

test('2. التنوين بأنواعه الثلاثة (الفتح والضم والكسر) وتنوع الحروف التالية لهمزة الوصل (إظهار/إدغام/إخفاء/إقلاب)', () => {
  const waslCases: Array<{
    surah: number;
    ayah: number;
    tanweenKind: 'fath' | 'damm' | 'kasr';
    word: string;
    nextWord: string;
    afterWaslBase: string;
    ayahWindow: number[];
  }> = [
    // تنوين الفتح
    { surah: 4, ayah: 49, tanweenKind: 'fath', word: 'فَتِيلًا', nextWord: 'ٱنظُرْ', afterWaslBase: 'ن', ayahWindow: [49, 50] },
    { surah: 7, ayah: 148, tanweenKind: 'fath', word: 'سَبِيلًا', nextWord: 'ٱتَّخَذُوهُ', afterWaslBase: 'ت', ayahWindow: [148] },
    { surah: 17, ayah: 13, tanweenKind: 'fath', word: 'مَنشُورًا', nextWord: 'ٱقْرَأْ', afterWaslBase: 'ق', ayahWindow: [13, 14] },
    { surah: 79, ayah: 16, tanweenKind: 'fath', word: 'طُوًى', nextWord: 'ٱذْهَبْ', afterWaslBase: 'ذ', ayahWindow: [16, 17] },
    { surah: 57, ayah: 27, tanweenKind: 'fath', word: 'وَرَهْبَانِيَّةً', nextWord: 'ٱبْتَدَعُوهَا', afterWaslBase: 'ب', ayahWindow: [27] },
    // تنوين الضم
    { surah: 2, ayah: 61, tanweenKind: 'damm', word: 'خَيْرٌ', nextWord: 'ٱهْبِطُوا۟', afterWaslBase: 'ه', ayahWindow: [61] },
    { surah: 9, ayah: 24, tanweenKind: 'damm', word: 'وَأَمْوَٰلٌ', nextWord: 'ٱقْتَرَفْتُمُوهَا', afterWaslBase: 'ق', ayahWindow: [24] },
    { surah: 22, ayah: 11, tanweenKind: 'damm', word: 'خَيْرٌ', nextWord: 'ٱطْمَأَنَّ', afterWaslBase: 'ط', ayahWindow: [11] },
    { surah: 23, ayah: 38, tanweenKind: 'damm', word: 'رَجُلٌ', nextWord: 'ٱفْتَرَىٰ', afterWaslBase: 'ف', ayahWindow: [38] },
    { surah: 9, ayah: 30, tanweenKind: 'damm', word: 'عُزَيْرٌ', nextWord: 'ٱبْنُ', afterWaslBase: 'ب', ayahWindow: [30] },
    // تنوين الكسر
    { surah: 34, ayah: 13, tanweenKind: 'kasr', word: 'رَّاسِيَٰتٍ', nextWord: 'ٱعْمَلُوٓا۟', afterWaslBase: 'ع', ayahWindow: [13] },
    { surah: 14, ayah: 18, tanweenKind: 'kasr', word: 'كَرَمَادٍ', nextWord: 'ٱشْتَدَّتْ', afterWaslBase: 'ش', ayahWindow: [18] },
    { surah: 14, ayah: 26, tanweenKind: 'kasr', word: 'خَبِيثَةٍ', nextWord: 'ٱجْتُثَّتْ', afterWaslBase: 'ج', ayahWindow: [26] },
    { surah: 19, ayah: 7, tanweenKind: 'kasr', word: 'بِغُلَٰمٍ', nextWord: 'ٱسْمُهُۥ', afterWaslBase: 'س', ayahWindow: [7] },
    { surah: 38, ayah: 41, tanweenKind: 'kasr', word: 'وَعَذَابٍ', nextWord: 'ٱرْكُضْ', afterWaslBase: 'ر', ayahWindow: [41, 42] }
  ];

  for (const c of waslCases) {
    const units = parseWordUnits(c.word);
    const nextUnits = parseWordUnits(c.nextWord);
    assert.equal(nextUnits[0]?.base, 'ٱ');
    assert.equal(nextUnits[1]?.base, c.afterWaslBase);
    const tIdx = units.findIndex(u => u.hasTanween);
    assert.ok(tIdx >= 0);

    assert.equal(
      detectNoonTanweenType(units[tIdx], tIdx, units, c.word, nextUnits),
      null,
      `${c.surah}:${c.ayah} (${c.tanweenKind}) ${c.word} ${c.nextWord}: يجب رفض أي حكم قبل همزة الوصل`
    );

    for (const mode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeAyahWindow(c.surah, c.ayahWindow, mode);
      assert.equal(
        res.allEvents.filter(
          e => e.verseNumber === c.ayah && e.category === 'noon_tanween' && e.letter === 'تنوين' && e.word === c.word
        ).length,
        0,
        `${c.surah}:${c.ayah} ${c.word} (${mode}) يجب ألا يسجل أي حدث على التنوين قبل همزة الوصل`
      );
    }
  }

  // قاعدة عامة أيضاً للنون الساكنة التركيبية إذا جاءت مباشرة قبل همزة الوصل
  const minUnits = parseWordUnits('مِنْ');
  const nIdx = minUnits.findIndex(u => u.base === 'ن');
  assert.equal(detectNoonTanweenType(minUnits[nIdx], nIdx, minUnits, 'مِنْ', parseWordUnits('ٱللَّهِ')), null);
});

// ============================================================================
// 3. الشواهد الإيجابية الصحيحة التي لا تتبعها همزة وصل (عدم إفساد الأحكام الصحيحة)
// ============================================================================

test('3. بقاء أحكام الإظهار الحلقي والمطلق والإدغام بنوعيه والإقلاب والإخفاء سليمة دون تأثر بالإصلاح', () => {
  // إظهار حلقي: 2:6 سَوَآءٌ عَلَيْهِمْ، 2:18 بُكْمٌ عُمْىٌۭ، 1:7 أَنْعَمْتَ
  const b6 = analyzeAyahWindow(2, [6], 'verse_endings');
  assert.ok(b6.allEvents.some(e => e.ruleType === 'izhar_halqi' && e.word === 'سَوَآءٌ' && e.letter === 'تنوين'));
  const b18 = analyzeAyahWindow(2, [18], 'verse_endings');
  assert.ok(b18.allEvents.some(e => e.ruleType === 'izhar_halqi' && e.word === 'بُكْمٌ' && e.letter === 'تنوين'));
  const f7 = analyzeAyahWindow(1, [7], 'verse_endings');
  assert.ok(f7.allEvents.some(e => e.ruleType === 'izhar_halqi' && e.word === 'أَنْعَمْتَ' && e.letter === 'ن'));

  // إدغام بغنة: 2:5 هُدًۭى مِّن، 2:19 ظُلُمَٰتٌۭ وَرَعْدٌۭ، 4:137-138? لا، 2:243... 4:171 خَيْرًۭا لَّكُمْ (بغير غنة)، إِلَٰهٌۭ وَٰحِدٌۭ (بغنة)
  const b5 = analyzeAyahWindow(2, [5], 'verse_endings');
  assert.ok(b5.noonTanween.idghamWithGhunnah.examples.some(e => e.word === 'هُدًۭى' && e.letter === 'تنوين'));
  const b19 = analyzeAyahWindow(2, [19], 'verse_endings');
  assert.ok(b19.noonTanween.idghamWithGhunnah.examples.some(e => e.word === 'ظُلُمَٰتٌۭ' && e.letter === 'تنوين'));

  // إدغام بغير غنة: 2:2 هُدًۭى لِّلْمُتَّقِينَ، 2:17 ظُلُمَٰتٍۢ لَّا
  const b2 = analyzeAyahWindow(2, [2], 'verse_endings');
  assert.ok(b2.noonTanween.idghamWithoutGhunnah.examples.some(e => e.word === 'هُدًۭى' && e.letter === 'تنوين'));
  const b17 = analyzeAyahWindow(2, [17], 'verse_endings');
  assert.ok(b17.noonTanween.idghamWithoutGhunnah.examples.some(e => e.word === 'ظُلُمَٰتٍۢ' && e.letter === 'تنوين'));

  // إقلاب: 2:10 أَلِيمٌۢ بِمَا، 2:27 مِنۢ بَعْدِ
  const b10 = analyzeAyahWindow(2, [10], 'verse_endings');
  assert.ok(b10.noonTanween.iqlab.examples.some(e => e.word === 'أَلِيمٌۢ' && e.letter === 'تنوين'));
  const b27 = analyzeAyahWindow(2, [27], 'verse_endings');
  assert.ok(b27.noonTanween.iqlab.examples.some(e => e.word === 'مِنۢ' && e.letter === 'ن'));

  // إخفاء حقيقي: 2:10 مَّرَضٌۭ فَزَادَهُمُ، 2:20 شَىْءٍۢ قَدِيرٌ
  assert.ok(b10.noonTanween.ikhfaHaqiqi.examples.some(e => e.word === 'مَّرَضٌۭ' && e.letter === 'تنوين'));
  const b20 = analyzeAyahWindow(2, [20], 'verse_endings');
  assert.ok(b20.noonTanween.ikhfaHaqiqi.examples.some(e => e.word === 'شَىْءٍۢ' && e.letter === 'تنوين'));

  // إظهار مطلق: 2:85 ٱلدُّنْيَا، 6:99 قِنْوَانٌۭ
  const b85 = analyzeAyahWindow(2, [85], 'verse_endings');
  assert.ok(b85.allEvents.some(e => e.ruleType === 'izhar_mutlaq' && e.word === 'ٱلدُّنْيَا'));
  const a6_99 = analyzeAyahWindow(6, [99], 'verse_endings');
  assert.ok(a6_99.allEvents.some(e => e.ruleType === 'izhar_mutlaq' && e.word === 'قِنْوَانٌۭ'));
});

// ============================================================================
// 4. التحقق الشامل من المواضع الـ104 (والـ107 كاملةً مع ٱبْ) وأعداد المصحف
// ============================================================================

test('4. مسح جميع المواضع الـ104 للتنوين قبل همزة الوصل في مصحف حفص: صفر تصنيفات خاطئة في الوقف والوصل', () => {
  const allWaslOccurrences: Array<{
    surah: number;
    ayah: number;
    wordIndexInAyah: number;
    word: string;
    nextWord: string;
    inVerseEndings: boolean;
    afterWaslBase: string;
  }> = [];

  for (const surah of HAFS_CORPUS) {
    const flat: Array<{
      ayah: number;
      wordIndexInAyah: number;
      word: string;
      isLastWordOfAyah: boolean;
      units: ReturnType<typeof parseWordUnits>;
    }> = [];

    for (const ayah of surah.ayahs) {
      const words = getAyahWords(surah.number, ayah.numberInSurah);
      words.forEach((word, wi) => {
        flat.push({
          ayah: ayah.numberInSurah,
          wordIndexInAyah: wi,
          word,
          isLastWordOfAyah: wi === words.length - 1,
          units: parseWordUnits(word)
        });
      });
    }

    for (let i = 0; i < flat.length - 1; i++) {
      const cur = flat[i];
      const nxt = flat[i + 1];
      const tIdx = cur.units.findIndex(u => u.hasTanween);
      if (tIdx >= 0 && nxt.units[0]?.base === 'ٱ') {
        allWaslOccurrences.push({
          surah: surah.number,
          ayah: cur.ayah,
          wordIndexInAyah: cur.wordIndexInAyah,
          word: cur.word,
          nextWord: nxt.word,
          inVerseEndings: !cur.isLastWordOfAyah,
          afterWaslBase: nxt.units[1]?.base || ''
        });
      }
    }
  }

  const nonBaa104 = allWaslOccurrences.filter(o => o.afterWaslBase !== 'ب');
  const inVerseEndings43 = nonBaa104.filter(o => o.inVerseEndings);
  assert.equal(allWaslOccurrences.length, 107, 'مجموع مواضع التنوين المتبوع بهمزة الوصل في مصحف حفص هو 107');
  assert.equal(nonBaa104.length, 104, 'المواضع الـ104 التي كانت تتأثر بتجاوز همزة الوصل');
  assert.equal(inVerseEndings43.length, 43, 'المواضع الـ43 داخل الآيات التي كانت تتأثر في وضع verse_endings');

  let remainingErrorsContinuous = 0;
  let remainingErrorsVerseEndings = 0;

  for (const occ of allWaslOccurrences) {
    const units = parseWordUnits(occ.word);
    const nextUnits = parseWordUnits(occ.nextWord);
    const tIdx = units.findIndex(u => u.hasTanween);
    assert.equal(
      detectNoonTanweenType(units[tIdx], tIdx, units, occ.word, nextUnits),
      null,
      `${occ.surah}:${occ.ayah} (${occ.word} ${occ.nextWord}) يجب أن يعيد null`
    );
  }

  // التحقق من عدم ظهور أي حدث من أحكام النون/التنوين على هذه المواضع في analyzeSurahTajweed
  const bySurah = new Map<number, typeof allWaslOccurrences>();
  for (const occ of allWaslOccurrences) {
    const list = bySurah.get(occ.surah) || [];
    list.push(occ);
    bySurah.set(occ.surah, list);
  }

  for (const surah of HAFS_CORPUS) {
    const surahOccs = bySurah.get(surah.number);
    if (!surahOccs) continue;
    const resVE = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resCont = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    for (const occ of surahOccs) {
      // في الوضعين نتحقق من غياب أي حدث tanween على نفس الآية والكلمة عندما لا تتكرر كلمة مطابقة أخرى بأحداث زائدة
      const veMatches = resVE.allEvents.filter(
        e => e.verseNumber === occ.ayah && e.category === 'noon_tanween' && e.letter === 'تنوين' && e.word === occ.word
      );
      const contMatches = resCont.allEvents.filter(
        e => e.verseNumber === occ.ayah && e.category === 'noon_tanween' && e.letter === 'تنوين' && e.word === occ.word
      );
      // نتحقق مباشرة بالمعرف wIdx-uIdx عبر فهرس الكلمة في السورة
      const ayahWordsBefore = surah.ayahs
        .filter(a => a.numberInSurah < occ.ayah)
        .reduce((acc, a) => acc + getAyahWords(surah.number, a.numberInSurah).length, 0);
      const targetWIdx = ayahWordsBefore + occ.wordIndexInAyah;
      const targetUIdx = parseWordUnits(occ.word).findIndex(u => u.hasTanween);

      if (veMatches.some(e => e.id.endsWith(`-${occ.ayah}-${targetWIdx}-${targetUIdx}`))) {
        remainingErrorsVerseEndings++;
      }
      if (contMatches.some(e => e.id.endsWith(`-${occ.ayah}-${targetWIdx}-${targetUIdx}`))) {
        remainingErrorsContinuous++;
      }
    }
  }

  assert.equal(remainingErrorsVerseEndings, 0, 'صفر أحداث متبقية في وضع verse_endings على أي تنوين قبل همزة الوصل');
  assert.equal(remainingErrorsContinuous, 0, 'صفر أحداث متبقية في وضع continuous على أي تنوين قبل همزة الوصل');
});

test('5. مسح مصحف حفص كاملاً (114 سورة): الأعداد الدقيقة لأحكام النون بعد الإصلاح وثبات سائر الكواشف', () => {
  const noonPause = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const noonCont = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const othersPause = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0 };
  const othersCont = { qalqalah: 0, meem: 0, mushaddad: 0, madd: 0, leen: 0 };

  for (const surah of HAFS_CORPUS) {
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

  // إزالة 43 موضعاً خاطئاً في وضع verse_endings (14008 -> 13965)، مع تصحيح 7 مواضع بُنْيَٰن (3126->3133 و 3941->3934)
  assert.deepEqual(noonPause, {
    izharHalqi: 3133,
    idghamWithGhunnah: 3934,
    idghamWithoutGhunnah: 1036,
    iqlab: 562,
    ikhfaHaqiqi: 5300,
    total: 13965
  });

  // إزالة 104 مواضع خاطئة في وضع continuous (15980 -> 15876)، مع تصحيح 7 مواضع بُنْيَٰن (3511->3518 و 4876->4869)
  assert.deepEqual(noonCont, {
    izharHalqi: 3518,
    idghamWithGhunnah: 4869,
    idghamWithoutGhunnah: 1151,
    iqlab: 573,
    ikhfaHaqiqi: 5765,
    total: 15876
  });

  // ثبات بقية الكواشف دون أي تغيير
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
