import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectNoonTanweenType,
  IDGHAM_GHUNNAH_LETTERS,
  IDGHAM_NO_GHUNNAH_LETTERS,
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
// 1. مواضع «بنيان» السبعة في مصحف حفص: إظهار مطلق لا إدغام بغنة
// ============================================================================

test('1. مواضع «بنيان» السبعة (9:109×2، 9:110، 16:26، 18:21، 37:97، 61:4) تُصنّف إظهاراً مطلقاً في الوقف والوصل', () => {
  const bunyanTargets: Array<{
    surah: number;
    ayah: number;
    word: string;
    expectedOccurrences: number;
    expectedTanweenRule?: string;
  }> = [
    { surah: 9, ayah: 109, word: 'بُنْيَٰنَهُۥ', expectedOccurrences: 2 },
    { surah: 9, ayah: 110, word: 'بُنْيَٰنُهُمُ', expectedOccurrences: 1 },
    { surah: 16, ayah: 26, word: 'بُنْيَٰنَهُم', expectedOccurrences: 1 },
    { surah: 18, ayah: 21, word: 'بُنْيَٰنًۭا', expectedOccurrences: 1, expectedTanweenRule: 'idgham_without_ghunnah' },
    { surah: 37, ayah: 97, word: 'بُنْيَٰنًۭا', expectedOccurrences: 1, expectedTanweenRule: 'ikhfa_haqiqi' },
    { surah: 61, ayah: 4, word: 'بُنْيَٰنٌۭ', expectedOccurrences: 1, expectedTanweenRule: 'idgham_with_ghunnah' }
  ];

  let totalVerified = 0;

  for (const t of bunyanTargets) {
    for (const mode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeSingleAyah(t.surah, t.ayah, mode);
      const mutlaqOnWord = res.allEvents.filter(
        e => e.ruleType === 'izhar_mutlaq' && e.word === t.word && e.letter === 'ن'
      );
      assert.equal(
        mutlaqOnWord.length,
        t.expectedOccurrences,
        `${t.surah}:${t.ayah} ${t.word} (${mode}) يجب أن يسجل إظهاراً مطلقاً للنون الساكنة`
      );

      // تأكد من عدم تصنيف النون الساكنة في كلمة بنيان إدغاماً بغنة
      const wrongIdghamNoon = res.allEvents.filter(
        e => e.ruleType === 'idgham_with_ghunnah' && e.word === t.word && e.letter === 'ن'
      );
      assert.equal(wrongIdghamNoon.length, 0, `${t.surah}:${t.ayah} ${t.word} لا يجوز إدغام نونها الساكنة`);

      // إذا حمل آخر الكلمة تنويناً فيبقى حكم التنوين مستقلاً وسليماً
      if (t.expectedTanweenRule) {
        const tanweenEvents = res.allEvents.filter(
          e => e.category === 'noon_tanween' && e.word === t.word && e.letter === 'تنوين'
        );
        assert.deepEqual(
          tanweenEvents.map(e => e.ruleType),
          [t.expectedTanweenRule],
          `${t.surah}:${t.ayah} ${t.word}: يحافظ التنوين في آخر الكلمة على حكمه الصحيح`
        );
      }
    }
    totalVerified += t.expectedOccurrences;
  }

  assert.equal(totalVerified, 7);
});

// ============================================================================
// 2. مسح جميع مواضع الكلمات الأربع للإظهار المطلق في كامل مصحف حفص (125 موضعاً)
// ============================================================================

test('2. جميع مواضع الكلمات الأربع (الدنيا، بنيان، قنوان، صنوان) في السور الـ114: 125 موضع إظهار مطلق وصفر إدغام داخل الكلمة', () => {
  const countsByRoot = { dunya: 0, bunyan: 0, qinwan: 0, sinwan: 0 };
  let totalMutlaqVerseEndings = 0;
  let totalMutlaqContinuous = 0;
  let sameWordIdghamMistakes = 0;

  for (const surah of HAFS_CORPUS) {
    const resVE = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resCont = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    const veMutlaq = resVE.allEvents.filter(e => e.ruleType === 'izhar_mutlaq');
    const contMutlaq = resCont.allEvents.filter(e => e.ruleType === 'izhar_mutlaq');
    totalMutlaqVerseEndings += veMutlaq.length;
    totalMutlaqContinuous += contMutlaq.length;

    assert.deepEqual(
      veMutlaq.map(e => `${e.verseNumber}:${e.word}`),
      contMutlaq.map(e => `${e.verseNumber}:${e.word}`),
      `تطابق مواضع الإظهار المطلق في سورة ${surah.number} بين الوقف والوصل`
    );

    for (const ev of veMutlaq) {
      const normalized = ev.word.replace(/\u0670/g, 'ا').replace(/[\u064B-\u065F\u06D6-\u06ED]/g, '');
      if (normalized.includes('دنيا')) countsByRoot.dunya++;
      else if (normalized.includes('بنيان')) countsByRoot.bunyan++;
      else if (normalized.includes('قنوان')) countsByRoot.qinwan++;
      else if (normalized.includes('صنوان')) countsByRoot.sinwan++;
      else assert.fail(`كلمة غير متوقعة في الإظهار المطلق: ${surah.number}:${ev.verseNumber} ${ev.word}`);
    }

    // فحص مباشر على كل كلمة في المصحف: كل نون ساكنة متلوة بحرف إدغام في نفس الكلمة يجب أن تكون izhar_mutlaq
    for (const ayah of surah.ayahs) {
      const words = (ayah.textUthmani || '')
        .trim()
        .replace(/[\uFEFF]/g, '')
        .split(/\s+/)
        .filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));
      for (const w of words) {
        const units = parseWordUnits(w);
        for (let ui = 0; ui + 1 < units.length; ui++) {
          const u = units[ui];
          const isNoonSakinah = u.base === 'ن' && (u.hasSukun || (!u.hasVowel && !u.hasShaddah && !u.hasTanween));
          if (!isNoonSakinah) continue;
          const nextBase = units[ui + 1].base;
          if (IDGHAM_GHUNNAH_LETTERS.has(nextBase) || IDGHAM_NO_GHUNNAH_LETTERS.has(nextBase)) {
            const res = detectNoonTanweenType(u, ui, units, w, []);
            if (res?.ruleType !== 'izhar_mutlaq') {
              sameWordIdghamMistakes++;
            }
          }
        }
      }
    }
  }

  assert.equal(sameWordIdghamMistakes, 0, 'لا يجوز بقاء أي نون ساكنة متلوة بحرف إدغام داخل كلمة واحدة مصنفة غير izhar_mutlaq');
  assert.equal(totalMutlaqVerseEndings, 125);
  assert.equal(totalMutlaqContinuous, 125);
  assert.deepEqual(countsByRoot, {
    dunya: 115,
    bunyan: 7,
    qinwan: 1,
    sinwan: 2
  });
});

// ============================================================================
// 3. حالات سلبية بتسلسلات مشابهة وحفظ التمييز مع الإدغام بغنة
// ============================================================================

test('3. الحالات السلبية (مشتقات «بنين/بنينا»، التقاء النون الساكنة بالياء/الواو بين كلمتين، والتركيبات الاصطناعية)', () => {
  // كلمات قرآنية من مادة (بني) تحتوي نوناً وياءً أو ألفاً خنجرية وليست «بنيان»
  for (const [surah, ayah, word] of [
    [3, 14, 'وَٱلْبَنِينَ'],
    [3, 79, 'رَبَّٰنِيِّۦنَ'],
    [16, 72, 'بَنِينَ'],
    [50, 6, 'بَنَيْنَٰهَا'],
    [51, 47, 'بَنَيْنَٰهَا'],
    [78, 12, 'وَبَنَيْنَا']
  ] as const) {
    const res = analyzeSingleAyah(surah, ayah);
    assert.equal(
      res.allEvents.filter(e => e.ruleType === 'izhar_mutlaq' && e.word === word).length,
      0,
      `${surah}:${ayah} ${word} لا يستحق الإظهار المطلق`
    );
  }

  // الإدغام بغنة بين كلمتين عند الياء والواو يبقى idgham_with_ghunnah لا izhar_mutlaq
  const b8 = analyzeSingleAyah(2, 8);
  assert.ok(b8.allEvents.some(e => e.ruleType === 'idgham_with_ghunnah' && e.word === 'مَن' && e.letter === 'ن'));
  assert.equal(b8.allEvents.filter(e => e.ruleType === 'izhar_mutlaq').length, 0);

  const z7 = analyzeSingleAyah(99, 7);
  assert.ok(z7.allEvents.some(e => e.ruleType === 'idgham_with_ghunnah' && e.word === 'فَمَن' && e.letter === 'ن'));

  const r13_11 = analyzeSingleAyah(13, 11);
  assert.ok(r13_11.allEvents.some(e => e.ruleType === 'idgham_with_ghunnah' && e.word === 'مِن' && e.letter === 'ن'));

  // حالات اصطناعية للتمييز البنيوي:
  // 1) الصيغة الإملائية القياسية «بُنْيَانٌ» -> النون الساكنة izhar_mutlaq
  const stdBunyan = parseWordUnits('بُنْيَانٌ');
  assert.equal(detectNoonTanweenType(stdBunyan[1], 1, stdBunyan, 'بُنْيَانٌ', [])?.ruleType, 'izhar_mutlaq');

  // 2) كلمة تحتوي على تسلسل مشابه لكن النون غير ساكنة أو الحرف غير متطابق («بَنِيًّا» / «بَنَيْنَا»)
  for (const negativeWord of ['بَنِيًّا', 'بَنَيْنَا', 'تِبْيَانًۭا']) {
    const us = parseWordUnits(negativeWord);
    for (let i = 0; i < us.length; i++) {
      assert.notEqual(
        detectNoonTanweenType(us[i], i, us, negativeWord, [])?.ruleType,
        'izhar_mutlaq',
        `${negativeWord} لا يجوز تصنيفها إظهاراً مطلقاً`
      );
    }
  }

  // 3) نون ساكنة سابقة لغير الياء/الواو داخل كلمة اصطناعية تحوي «بنيان» (مثل «مِنْبُنْيَان»): الأولى إقلاب والثانية إظهار مطلق
  const prefixed = parseWordUnits('مِنْبُنْيَان');
  assert.equal(detectNoonTanweenType(prefixed[1], 1, prefixed, 'مِنْبُنْيَان', [])?.ruleType, 'iqlab');
  assert.equal(detectNoonTanweenType(prefixed[3], 3, prefixed, 'مِنْبُنْيَان', [])?.ruleType, 'izhar_mutlaq');
});

// ============================================================================
// 4. مقارنة شاملة على السور الـ114: تحوّل 7 مواضع فقط من الإدغام بغنة إلى الإظهار المطلق
// ============================================================================

test('4. المسح الشامل على 114 سورة في الوضعين: تحديث الإدغام بغنة والإظهار المطلق بـ 7 مواضع فقط وثبات باقي الأحكام', () => {
  const noonPause = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };
  const noonCont = { izharHalqi: 0, idghamWithGhunnah: 0, idghamWithoutGhunnah: 0, iqlab: 0, ikhfaHaqiqi: 0, total: 0 };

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
  }

  // قبل: izharHalqi 3126 (3008+118) و idghamWithGhunnah 3941 -> بعد: 3133 (3008+125) و 3934
  assert.deepEqual(noonPause, {
    izharHalqi: 3133,
    idghamWithGhunnah: 3934,
    idghamWithoutGhunnah: 1036,
    iqlab: 562,
    ikhfaHaqiqi: 5300,
    total: 13965
  });

  // قبل: izharHalqi 3511 (3393+118) و idghamWithGhunnah 4876 -> بعد: 3518 (3393+125) و 4869
  assert.deepEqual(noonCont, {
    izharHalqi: 3518,
    idghamWithGhunnah: 4869,
    idghamWithoutGhunnah: 1151,
    iqlab: 573,
    ikhfaHaqiqi: 5765,
    total: 15876
  });
});
