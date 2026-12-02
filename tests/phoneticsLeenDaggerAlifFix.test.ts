import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectLeenType,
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

function analyzeAyah(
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
// 1. استبعاد الواو الحاملة للألف الخنجرية (U+0670) من واو اللين مع بقاء المد
// ============================================================================

test('1. الشواهد الأربع (2:3 ٱلصَّلَوٰةَ، 2:43 ٱلزَّكَوٰةَ، 2:85 ٱلْحَيَوٰةِ، 2:275 ٱلرِّبَوٰا۟): صفر waw_leen وبقاء المد دون ازدواج', () => {
  const cases = [
    { surah: 2, ayah: 3, fragment: 'ٱلصَّلَوٰةَ', expectedMadd: ['madd_tabii:ا'] },
    { surah: 2, ayah: 43, fragment: 'ٱلزَّكَوٰةَ', expectedMadd: ['madd_tabii:ا'] },
    { surah: 2, ayah: 85, fragment: 'ٱلْحَيَوٰةِ', expectedMadd: ['madd_tabii:ا'] },
    { surah: 2, ayah: 275, fragment: 'ٱلرِّبَوٰا۟', expectedMadd: ['madd_tabii:ا', 'madd_tabii:ا', 'madd_tabii:ا'] },
    { surah: 2, ayah: 278, fragment: 'ٱلرِّبَوٰٓا۟', expectedMadd: ['madd_munfasil:ا'] }
  ] as const;

  for (const c of cases) {
    const text = getAyahText(c.surah, c.ayah);
    const word = text.split(/\s+/).find(w => w.includes(c.fragment));
    assert.ok(word, `${c.surah}:${c.ayah} must contain ${c.fragment}`);

    const units = parseWordUnits(word);
    const wawIdx = units.findIndex(u => u.base === 'و' && u.hasDaggerAlif);
    assert.ok(wawIdx > 0, `${word} must have و with hasDaggerAlif`);
    assert.equal(detectLeenType(units[wawIdx], wawIdx, units), null, `${word}: وٰ ليست واو لين`);

    const res = analyzeAyah(c.surah, c.ayah, 'verse_endings');
    const leenOnWord = res.allEvents.filter(e => e.category === 'leen' && e.word === word);
    assert.equal(leenOnWord.length, 0, `${c.surah}:${c.ayah} ${word}: لا يجوز تسجيل حدث لين`);

    const maddOnWord = res.allEvents.filter(e => e.category === 'madd' && e.word === word);
    assert.deepEqual(
      maddOnWord.map(e => `${e.ruleType}:${e.letter}`),
      [...c.expectedMadd],
      `${c.surah}:${c.ayah} ${word}: يجب أن تبقى أحداث المد سليمة دون تغيير`
    );
  }
});

// ============================================================================
// 2. استمرار اكتشاف واو اللين وياء اللين الصحيحتين واستبعاد الصفر المستدير
// ============================================================================

test('2. بقاء واو اللين وياء اللين الصحيحتين في شواهد مصحف حفص دون مساس', () => {
  // واو اللين الصحيحة: 108:1 ٱلْكَوْثَرَ، 106:4 خَوْفٍۭ، 2:19 ٱلْمَوْتِ، 2:4 وَمَا يُؤْمِنُونَ لا، 41:44 وَلَوْ / لَوْلَا
  const kawthar = analyzeAyah(108, 1);
  assert.ok(
    kawthar.leen.wawLeen.examples.some(e => e.word === 'ٱلْكَوْثَرَ' && e.ruleType === 'waw_leen'),
    '108:1 ٱلْكَوْثَرَ: واو لين صحيحة يجب أن تبقى'
  );
  assert.ok(
    kawthar.leen.yaLeen.examples.some(e => e.word === 'أَعْطَيْنَٰكَ' && e.ruleType === 'ya_leen'),
    '108:1 أَعْطَيْنَٰكَ: ياء لين صحيحة يجب أن تبقى'
  );

  const quraysh4 = analyzeAyah(106, 4);
  assert.ok(
    quraysh4.leen.wawLeen.examples.some(e => e.word.includes('خَوْفٍ') && e.ruleType === 'waw_leen'),
    '106:4 خَوْفٍ: واو لين صحيحة'
  );

  const quraysh1_2 = analyzeSurahTajweed(
    [
      { numberInSurah: 1, textUthmani: getAyahText(106, 1) },
      { numberInSurah: 2, textUthmani: getAyahText(106, 2) }
    ],
    106,
    { pauseMode: 'verse_endings', riwayah: 'hafs' }
  );
  assert.ok(quraysh1_2.leen.yaLeen.examples.some(e => e.word === 'قُرَيْشٍ'));
  assert.ok(quraysh1_2.leen.yaLeen.examples.some(e => e.word === 'وَٱلصَّيْفِ'));
});

test('3. استبعاد الحرف الحامل للصفر المستدير (hasSifrMustadir) من اللين اتساقاً مع الحرف المنطوق', () => {
  const wawSifr = parseWordUnits('لَوْ');
  wawSifr[1] = { ...wawSifr[1], hasSifrMustadir: true, diacritics: '\u06DF' };
  assert.equal(detectLeenType(wawSifr[1], 1, wawSifr), null);

  const yaSifr = parseWordUnits('كَيْ');
  yaSifr[1] = { ...yaSifr[1], hasSifrMustadir: true, diacritics: '\u06DF' };
  assert.equal(detectLeenType(yaSifr[1], 1, yaSifr), null);
});

// ============================================================================
// 3. مسح شامل لمصحف حفص (114 سورة): إزالة الازدواج وثبات المدود
// ============================================================================

test('4. مسح شامل لمصحف حفص (114 سورة): صفر ازدواج (مد + لين)، هبوط waw_leen بمقدار 184، وثبات المدود', () => {
  let wawLeenPause = 0;
  let yaLeenPause = 0;
  let wawLeenCont = 0;
  let yaLeenCont = 0;
  let maddPauseTotal = 0;
  let maddContTotal = 0;
  let overlapCount = 0;

  for (const surah of HAFS_CORPUS) {
    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    wawLeenPause += resP.leen.wawLeen.count;
    yaLeenPause += resP.leen.yaLeen.count;
    wawLeenCont += resC.leen.wawLeen.count;
    yaLeenCont += resC.leen.yaLeen.count;
    maddPauseTotal += resP.madd.total;
    maddContTotal += resC.madd.total;

    for (const ayah of surah.ayahs) {
      const words = (ayah.textUthmani || '')
        .trim()
        .replace(/[\uFEFF]/g, '')
        .split(/\s+/)
        .filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));

      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const units = parseWordUnits(w);
        const isLast = wi === words.length - 1;
        const nextUnits = !isLast && wi + 1 < words.length ? parseWordUnits(words[wi + 1]) : [];
        for (let ui = 0; ui < units.length; ui++) {
          const l = detectLeenType(units[ui], ui, units);
          const mP = detectMaddType(units[ui], ui, units, w, isLast, 'verse_endings', nextUnits);
          const mC = detectMaddType(units[ui], ui, units, w, isLast, 'continuous', nextUnits);
          if (l && (mP || mC)) {
            overlapCount++;
          }
        }
      }
    }
  }

  assert.equal(overlapCount, 0, 'يجب ألا يجتمع تصنيف مد ولين على الوحدة الحرفية نفسها في كامل المصحف');
  // قبل الإصلاح: wawLeen = 2630، yaLeen = 3068، total = 5698
  // بعد الإصلاح: إزالة 184 واو لين زائفة -> wawLeen = 2446، yaLeen = 3068، total = 5514
  assert.equal(wawLeenPause, 2446);
  assert.equal(yaLeenPause, 3068);
  assert.equal(wawLeenCont, 2446);
  assert.equal(yaLeenCont, 3068);

  // ثبات إجمالي المدود دون تغيير في الوضعين
  assert.equal(maddPauseTotal, 46537);
  assert.equal(maddContTotal, 45614);
});
