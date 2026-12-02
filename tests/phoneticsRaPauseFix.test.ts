import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectRaRule,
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

function getLastWordRaRule(
  surahNum: number,
  ayahNum: number,
  pauseMode: 'verse_endings' | 'continuous'
) {
  const res = analyzeSurahTajweed(
    [{ numberInSurah: ayahNum, textUthmani: getAyahText(surahNum, ayahNum) }],
    surahNum,
    { pauseMode, riwayah: 'hafs' }
  );
  const raEvents = res.allEvents.filter(
    e => e.category === 'tafkheem_tarqeeq' && e.letter === 'ر'
  );
  const lastRa = raEvents[raEvents.length - 1];
  assert.ok(lastRa, `${surahNum}:${ayahNum} must have a final Ra event`);
  return { lastRa, allRa: raEvents };
}

// ============================================================================
// 1. الشواهد الستة المطلوبة للتحقق في وضع الوقف على رؤوس الآي (verse_endings)
// ============================================================================

test('1. الشواهد المرققة عند الوقف (2:20 قَدِيرٌ، 2:110 بَصِيرٌ، 2:126 ٱلْمَصِيرُ) مسبوقة بياء مدية ساكنة', () => {
  for (const [surah, ayah, fragment] of [
    [2, 20, 'قَدِيرٌ'],
    [2, 110, 'بَصِيرٌ'],
    [2, 126, 'ٱلْمَصِيرُ']
  ] as const) {
    const { lastRa } = getLastWordRaRule(surah, ayah, 'verse_endings');
    assert.ok(lastRa.word.includes(fragment), `${surah}:${ayah} last word should match ${fragment}`);
    assert.equal(
      lastRa.ruleType,
      'ra_muraqqaqah',
      `${surah}:${ayah} (${lastRa.word}): الراء الموقوف عليها بعد ياء ساكنة يجب أن تُرقّق`
    );
  }
});

test('2. 2:167 ٱلنَّارِ: تُفخّم وقفاً لوقوعها بعد ألف ساكنة قبلها فتح (وتُرقّق وصلاً فقط)', () => {
  // تنبيه علمي مهم: وردت 2:167 ٱلنَّارِ في قائمة التحقق المبدئية ضمن المرقق،
  // لكن الحكم الصحيح في رواية حفص عند الوقف على «ٱلنَّارِ» هو التفخيم؛
  // لأن الراء تسكن للوقف ويسبقها ألف مدية مسبوقة بفتح (نَ + ا + رْ)، ولا يُعتد بالكسرة الإعرابية عند الوقف.
  const pauseRes = getLastWordRaRule(2, 167, 'verse_endings');
  assert.equal(pauseRes.lastRa.word, 'ٱلنَّارِ');
  assert.equal(
    pauseRes.lastRa.ruleType,
    'ra_mufakhkhamah',
    '2:167 ٱلنَّارِ عند الوقف: راء ساكنة مسبوقة بألف قبلها فتح فتفخم'
  );

  const contRes = getLastWordRaRule(2, 167, 'continuous');
  assert.equal(
    contRes.lastRa.ruleType,
    'ra_muraqqaqah',
    '2:167 ٱلنَّارِ في الوصل: مكسورة فترقق'
  );
});

test('3. الشواهد المفخمة عند الوقف (2:270 أَنصَارٍ، 89:1 وَٱلْفَجْرِ)', () => {
  const ansar = getLastWordRaRule(2, 270, 'verse_endings');
  assert.ok(ansar.lastRa.word.includes('أَنصَارٍ'));
  assert.equal(ansar.lastRa.ruleType, 'ra_mufakhkhamah', '2:270 أَنصَارٍ: تفخم وقفاً بعد ألف قبلها فتح');

  const fajr = getLastWordRaRule(89, 1, 'verse_endings');
  assert.ok(fajr.lastRa.word.includes('ٱلْفَجْرِ'));
  assert.equal(fajr.lastRa.ruleType, 'ra_mufakhkhamah', '89:1 وَٱلْفَجْرِ: تفخم وقفاً بعد ساكن قبله فتح');
});

test('4. شواهد وقفية إضافية: المشدد المسبوق بكسر (54:2) والساكن المستفل قبله كسر (38:1، 89:5) والألف الخنجرية (3:13) والضم/السكون (54:16، 89:4)', () => {
  assert.equal(getLastWordRaRule(54, 2, 'verse_endings').lastRa.ruleType, 'ra_muraqqaqah', '54:2 مُّسْتَمِرٌّۭ ترقق وقفاً');
  assert.equal(getLastWordRaRule(38, 1, 'verse_endings').lastRa.ruleType, 'ra_muraqqaqah', '38:1 ٱلذِّكْرِ ترقق وقفاً');
  assert.equal(getLastWordRaRule(89, 5, 'verse_endings').lastRa.ruleType, 'ra_muraqqaqah', '89:5 حِجْرٍ ترقق وقفاً');
  assert.equal(getLastWordRaRule(3, 13, 'verse_endings').lastRa.ruleType, 'ra_mufakhkhamah', '3:13 ٱلْأَبْصَٰرِ تفخم وقفاً');
  assert.equal(getLastWordRaRule(54, 16, 'verse_endings').lastRa.ruleType, 'ra_mufakhkhamah', '54:16 وَنُذُرِ تفخم وقفاً');
  assert.equal(getLastWordRaRule(89, 4, 'verse_endings').lastRa.ruleType, 'ra_mufakhkhamah', '89:4 يَسْرِ تفخم وقفاً');
});

// ============================================================================
// 2. اختبارات مضادة: ثبات وضع الوصل، وثبات الراءات غير النهائية، ومنع التسرب للإعراب
// ============================================================================

test('5. اختبار مضاد: وضع الوصل (continuous) يحفظ الحركة الإعرابية لكل الشواهد دون تأثر بالوقف', () => {
  assert.equal(getLastWordRaRule(2, 20, 'continuous').lastRa.ruleType, 'ra_mufakhkhamah');
  assert.equal(getLastWordRaRule(2, 110, 'continuous').lastRa.ruleType, 'ra_mufakhkhamah');
  assert.equal(getLastWordRaRule(2, 126, 'continuous').lastRa.ruleType, 'ra_mufakhkhamah');
  assert.equal(getLastWordRaRule(2, 167, 'continuous').lastRa.ruleType, 'ra_muraqqaqah');
  assert.equal(getLastWordRaRule(2, 270, 'continuous').lastRa.ruleType, 'ra_muraqqaqah');
  assert.equal(getLastWordRaRule(89, 1, 'continuous').lastRa.ruleType, 'ra_muraqqaqah');
});

test('6. اختبار مضاد: الراء غير الواقعة في الكلمة الأخيرة أو قبل نهاية الكلمة لا تتأثر بقواعد الوقف', () => {
  const unitsQadir = parseWordUnits('قَدِيرٌ');
  const rIdx = unitsQadir.length - 1;
  // نفس الكلمة في درج الآية (ليست الكلمة الأخيرة) تتبع حركتها المكتوبة (الضم -> مفخمة)
  assert.equal(
    detectRaRule(unitsQadir[rIdx], rIdx, unitsQadir, false, 'verse_endings')?.ruleType,
    'ra_mufakhkhamah'
  );
  // وفي نهاية الآية عند الوقف تتبع قاعدة الوقف (بعد ياء ساكنة -> مرققة)
  assert.equal(
    detectRaRule(unitsQadir[rIdx], rIdx, unitsQadir, true, 'verse_endings')?.ruleType,
    'ra_muraqqaqah'
  );

  // راء وسط الكلمة (مثل 2:167 حَسَرَٰتٍ) لا تتغير بين الوقف والوصل
  const a167Pause = getLastWordRaRule(2, 167, 'verse_endings').allRa.slice(0, -1);
  const a167Cont = getLastWordRaRule(2, 167, 'continuous').allRa.slice(0, -1);
  assert.deepEqual(
    a167Pause.map(e => `${e.word}:${e.ruleType}`),
    a167Cont.map(e => `${e.word}:${e.ruleType}`)
  );

  // عدم سريان حركة الإعراب المكتوبة عند تحقق شروط الوقف حتى في غياب قرينة سابقة
  const bareRa = parseWordUnits('رِ');
  assert.equal(
    detectRaRule(bareRa[0], 0, bareRa, true, 'verse_endings')?.ruleType,
    'unsupported',
    'الراء الموقوف عليها بلا قرينة سابقة لا يجوز أن تستند إلى كسرتها الإعرابية'
  );
});

// ============================================================================
// 3. التحقق الشامل عبر 114 سورة في مصحف حفص (الوقف مقابل الوصل)
// ============================================================================

test('7. مسح شامل لمصحف حفص (114 سورة): ثبات الوصل والراءات غير النهائية، وحصر التغيير في 291 موضعاً برؤوس الآي', () => {
  const pauseTotals = { muf: 0, mur: 0, unsup: 0 };
  const contTotals = { muf: 0, mur: 0, unsup: 0 };
  let diffTotal = 0;
  let nonFinalDiffs = 0;

  for (const surah of HAFS_CORPUS) {
    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'verse_endings', riwayah: 'hafs' });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, { pauseMode: 'continuous', riwayah: 'hafs' });

    pauseTotals.muf += resP.tafkheemTarqeeq.raMufakhkhamah.count;
    pauseTotals.mur += resP.tafkheemTarqeeq.raMuraqqaqah.count;
    pauseTotals.unsup += resP.allEvents.filter(e => e.ruleType === 'unsupported').length;

    contTotals.muf += resC.tafkheemTarqeeq.raMufakhkhamah.count;
    contTotals.mur += resC.tafkheemTarqeeq.raMuraqqaqah.count;
    contTotals.unsup += resC.allEvents.filter(e => e.ruleType === 'unsupported').length;

    const raP = resP.allEvents.filter(e => e.category === 'tafkheem_tarqeeq' && e.letter === 'ر');
    const raC = resC.allEvents.filter(e => e.category === 'tafkheem_tarqeeq' && e.letter === 'ر');
    assert.equal(raP.length, raC.length, `Surah ${surah.number}: Ra event count must match between pause and continuous`);

    // فحص تطابق كل الراءات غير النهائية وتحديد مواضع التغيير بدقة
    const ayahsMap = new Map(surah.ayahs.map(a => [a.numberInSurah, a.textUthmani || '']));
    for (let i = 0; i < raP.length; i++) {
      if (raP[i].ruleType !== raC[i].ruleType) {
        diffTotal++;
        const words = ayahsMap
          .get(raP[i].verseNumber)!
          .trim()
          .replace(/[\uFEFF]/g, '')
          .split(/\s+/)
          .filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));
        const lastWord = words[words.length - 1];
        if (raP[i].word !== lastWord) {
          nonFinalDiffs++;
        }
      }
    }
  }

  assert.equal(nonFinalDiffs, 0, 'يجب ألا تتغير أي راء ليست في الكلمة الأخيرة من الآية');
  assert.equal(diffTotal, 291, 'عدد المواضع التي يتغير فيها حكم الراء بين الوصل والوقف هو 291 موضعاً');
  assert.deepEqual(contTotals, { muf: 9637, mur: 2759, unsup: 7 });
  assert.deepEqual(pauseTotals, { muf: 9618, mur: 2778, unsup: 7 });
});
