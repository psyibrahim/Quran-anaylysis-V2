import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeSurahTajweed,
  detectQalqalahType,
  isExpectedMuqattaatOpeningWord,
  parseWordUnits,
  QALQALAH_LETTERS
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

interface AuditedCase {
  surah: number;
  ayah: number;
  word: string;
  letter: string;
  category: 'idgham_mutajanisayn_kamil' | 'idgham_mutajanisayn_naqis' | 'idgham_mutaqaribayn' | 'muqattaat_ta' | 'muqattaat_qaf';
}

// القائمة الكاملة للحالات الـ48 المشتبهة في التدقيق:
// - 43 حالة إدغام (38 د->تّ، 4 ط->ت ناقص، 1 ق->كّ)
// - 4 حالات طاء في فواتح السور
// - 1 حالة قٓ في فاتحة عٓسٓقٓ (42:2)
const AUDITED_48_FALSE_POSITIVES: AuditedCase[] = [
  { surah: 2, ayah: 233, word: 'أَرَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 3, ayah: 194, word: 'وَعَدتَّنَا', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 4, ayah: 20, word: 'أَرَدتُّمُ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 4, ayah: 89, word: 'وَجَدتُّمُوهُمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 5, ayah: 28, word: 'بَسَطتَ', letter: 'ط', category: 'idgham_mutajanisayn_naqis' },
  { surah: 5, ayah: 89, word: 'عَقَّدتُّمُ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 5, ayah: 110, word: 'أَيَّدتُّكَ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 7, ayah: 44, word: 'وَجَدتُّم', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 8, ayah: 42, word: 'تَوَاعَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 8, ayah: 56, word: 'عَٰهَدتَّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 9, ayah: 1, word: 'عَٰهَدتُّم', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 9, ayah: 4, word: 'عَٰهَدتُّم', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 9, ayah: 5, word: 'وَجَدتُّمُوهُمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 9, ayah: 7, word: 'عَٰهَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 11, ayah: 30, word: 'طَرَدتُّهُمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 11, ayah: 34, word: 'أَرَدتُّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 12, ayah: 32, word: 'رَٰوَدتُّهُۥ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 12, ayah: 47, word: 'حَصَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 12, ayah: 51, word: 'رَٰوَدتُّنَّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 12, ayah: 51, word: 'رَٰوَدتُّهُۥ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 12, ayah: 80, word: 'فَرَّطتُمْ', letter: 'ط', category: 'idgham_mutajanisayn_naqis' },
  { surah: 14, ayah: 22, word: 'وَوَعَدتُّكُمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 16, ayah: 91, word: 'عَٰهَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 16, ayah: 94, word: 'صَدَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 17, ayah: 8, word: 'عُدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 17, ayah: 74, word: 'كِدتَّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 18, ayah: 36, word: 'رُّدِدتُّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 18, ayah: 51, word: 'أَشْهَدتُّهُمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 18, ayah: 79, word: 'فَأَرَدتُّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 19, ayah: 33, word: 'وُلِدتُّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 20, ayah: 1, word: 'طه', letter: 'ط', category: 'muqattaat_ta' },
  { surah: 20, ayah: 86, word: 'أَرَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 26, ayah: 1, word: 'طسٓمٓ', letter: 'ط', category: 'muqattaat_ta' },
  { surah: 26, ayah: 22, word: 'عَبَّدتَّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 27, ayah: 1, word: 'طسٓ', letter: 'ط', category: 'muqattaat_ta' },
  { surah: 27, ayah: 22, word: 'أَحَطتُ', letter: 'ط', category: 'idgham_mutajanisayn_naqis' },
  { surah: 27, ayah: 23, word: 'وَجَدتُّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 27, ayah: 24, word: 'وَجَدتُّهَا', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 28, ayah: 1, word: 'طسٓمٓ', letter: 'ط', category: 'muqattaat_ta' },
  { surah: 37, ayah: 56, word: 'كِدتَّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 39, ayah: 56, word: 'فَرَّطتُ', letter: 'ط', category: 'idgham_mutajanisayn_naqis' },
  { surah: 40, ayah: 8, word: 'وَعَدتَّهُمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 41, ayah: 21, word: 'شَهِدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 42, ayah: 2, word: 'عٓسٓقٓ', letter: 'ق', category: 'muqattaat_qaf' },
  { surah: 43, ayah: 24, word: 'وَجَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 74, ayah: 14, word: 'وَمَهَّدتُّ', letter: 'د', category: 'idgham_mutajanisayn_kamil' },
  { surah: 77, ayah: 20, word: 'نَخْلُقكُّم', letter: 'ق', category: 'idgham_mutaqaribayn' },
  { surah: 109, ayah: 4, word: 'عَبَدتُّمْ', letter: 'د', category: 'idgham_mutajanisayn_kamil' }
];

// ============================================================================
// 1. الشواهد الإلزامية وجميع الحالات الـ48 المشتبهة
// ============================================================================

test('1. الشواهد الإلزامية الستة لا تسجل أي قلقلة في الوقف أو الوصل', () => {
  const mandatory: Array<{ surah: number; ayah: number; word: string; letter: string }> = [
    { surah: 2, ayah: 233, word: 'أَرَدتُّمْ', letter: 'د' },
    { surah: 5, ayah: 28, word: 'بَسَطتَ', letter: 'ط' },
    { surah: 27, ayah: 22, word: 'أَحَطتُ', letter: 'ط' },
    { surah: 77, ayah: 20, word: 'نَخْلُقكُّم', letter: 'ق' },
    { surah: 20, ayah: 1, word: 'طه', letter: 'ط' },
    { surah: 42, ayah: 2, word: 'عٓسٓقٓ', letter: 'ق' }
  ];

  for (const m of mandatory) {
    for (const pauseMode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeSingleAyah(m.surah, m.ayah, pauseMode);
      const hits = res.allEvents.filter(
        e => e.category === 'qalqalah' && e.word === m.word && e.letter === m.letter
      );
      assert.equal(
        hits.length,
        0,
        `الشاهد الإلزامي ${m.surah}:${m.ayah} (${m.word} - ${m.letter}) يجب ألا يسجل قلقلة في وضع ${pauseMode}`
      );
    }
  }
});

test('2. التحقق الإفرادي من جميع الحالات الـ48 المشتبهة (43 إدغام + 4 طاء الفواتح + عٓسٓقٓ)', () => {
  assert.equal(AUDITED_48_FALSE_POSITIVES.length, 48);

  for (const c of AUDITED_48_FALSE_POSITIVES) {
    const ayahText = getAyahText(c.surah, c.ayah);
    assert.ok(ayahText.includes(c.word), `الكلمة ${c.word} يجب أن توجد في ${c.surah}:${c.ayah}`);

    for (const pauseMode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeSingleAyah(c.surah, c.ayah, pauseMode);
      const hits = res.allEvents.filter(
        e => e.category === 'qalqalah' && e.word === c.word && e.letter === c.letter
      );
      assert.equal(
        hits.length,
        0,
        `الحالة ${c.surah}:${c.ayah} (${c.word} - ${c.letter} [${c.category}]) يجب ألا تسجل قلقلة في ${pauseMode}`
      );
    }
  }
});

// ============================================================================
// 2. اختبارات الوحدة المباشرة لدالة detectQalqalahType
// ============================================================================

test('3. غياب الحركة وحده لا يكفي لإثبات السكون؛ ويشترط السكون الصريح في غير موضع الوقف الحقيقي', () => {
  // حرف غير مشكول في وسط الكلمة دون سكون صريح لا يُعدّ ساكناً أصلياً
  for (const word of ['أَرَدتُّمْ', 'بَسَطتَ', 'أَحَطتُ', 'نَخْلُقكُّم', 'طه', 'طسٓمٓ']) {
    const units = parseWordUnits(word);
    for (let i = 0; i < units.length; i++) {
      if (QALQALAH_LETTERS.has(units[i].base)) {
        assert.equal(
          detectQalqalahType(units[i], i, units, false, 'verse_endings'),
          null,
          `الكلمة ${word} لا يجب أن تُنتج قلقلة في الوصل`
        );
        assert.equal(
          detectQalqalahType(units[i], i, units, true, 'verse_endings'),
          null,
          `الكلمة ${word} لا يجب أن تُنتج قلقلة في الوقف`
        );
      }
    }
  }

  // عٓسٓقٓ في رأس الآية لا يُسجّل قلقلة كبرى لوجود علامة المدة (ٓ)
  const aynSeenQaf = parseWordUnits('عٓسٓقٓ');
  assert.equal(
    detectQalqalahType(aynSeenQaf[2], 2, aynSeenQaf, true, 'verse_endings'),
    null,
    'عٓسٓقٓ (42:2) لا تُسجّل قلقلة كبرى عند الوقف'
  );

  // السكون القياسي (\u0652) والسكون القرآني (\u06E1) كلاهما يُكتشف عند التصريح بالسكون
  for (const word of ['يَدْخُلُ', 'يَدۡخُلُ', 'يَلِدْ', 'يَلِدۡ']) {
    const units = parseWordUnits(word);
    const dIdx = units.findIndex(u => u.base === 'د');
    assert.ok(dIdx >= 0);
    assert.equal(
      detectQalqalahType(units[dIdx], dIdx, units, false, 'continuous')?.ruleType,
      'qalqalah_sughra',
      `الكلمة ${word} بسكون صريح يجب أن تُكتشف قلقلة صغرى`
    );
  }
});

// ============================================================================
// 3. الحفاظ على اكتشاف القلقلة الصحيحة المتنوعة (وسط الكلمة وعند الوقف)
// ============================================================================

test('4. استمرار اكتشاف القلقلة الصحيحة في السكون الأصلي وسط الكلمة وعند الوقف (صغرى، كبرى، أكبر)', () => {
  // أ) قلقلة صغرى في وسط الكلمة لجميع حروف قطب جد الخمسة
  const sughraWitnesses: Array<{ surah: number; ayah: number; word: string; letter: string }> = [
    { surah: 96, ayah: 1, word: 'ٱقْرَأْ', letter: 'ق' },
    { surah: 106, ayah: 4, word: 'أَطْعَمَهُم', letter: 'ط' },
    { surah: 103, ayah: 3, word: 'بِٱلصَّبْرِ', letter: 'ب' },
    { surah: 2, ayah: 22, word: 'تَجْعَلُوا۟', letter: 'ج' },
    { surah: 94, ayah: 1, word: 'صَدْرَكَ', letter: 'د' },
    { surah: 112, ayah: 3, word: 'يَلِدْ', letter: 'د' },
    { surah: 96, ayah: 19, word: 'وَٱقْتَرِب', letter: 'ق' }
  ];

  for (const w of sughraWitnesses) {
    for (const pauseMode of ['verse_endings', 'continuous'] as const) {
      const res = analyzeSingleAyah(w.surah, w.ayah, pauseMode);
      const found = res.allEvents.filter(
        e => e.ruleType === 'qalqalah_sughra' && e.word === w.word && e.letter === w.letter
      );
      assert.equal(
        found.length,
        1,
        `القلقلة الصغرى في ${w.surah}:${w.ayah} (${w.word} - ${w.letter}) يجب أن تستمر في وضع ${pauseMode}`
      );
    }
  }

  // ب) قلقلة كبرى وأكبر عند الوقف على رأس الآية
  const kubraWitnesses: Array<{ surah: number; ayah: number; word: string; letter: string }> = [
    { surah: 112, ayah: 1, word: 'أَحَدٌ', letter: 'د' },
    { surah: 112, ayah: 3, word: 'يُولَدْ', letter: 'د' },
    { surah: 113, ayah: 1, word: 'ٱلْفَلَقِ', letter: 'ق' },
    { surah: 94, ayah: 7, word: 'فَٱنصَبْ', letter: 'ب' },
    { surah: 94, ayah: 8, word: 'فَٱرْغَب', letter: 'ب' },
    { surah: 96, ayah: 19, word: 'وَٱقْتَرِب', letter: 'ب' },
    { surah: 85, ayah: 1, word: 'ٱلْبُرُوجِ', letter: 'ج' },
    { surah: 85, ayah: 20, word: 'مُّحِيطٌۢ', letter: 'ط' }
  ];

  for (const w of kubraWitnesses) {
    const resP = analyzeSingleAyah(w.surah, w.ayah, 'verse_endings');
    const found = resP.qalqalah.kubra.examples.filter(e => e.word === w.word && e.letter === w.letter);
    assert.equal(found.length, 1, `القلقلة الكبرى في ${w.surah}:${w.ayah} (${w.word}) يجب أن تستمر عند الوقف`);
  }

  const akbarRes = analyzeSingleAyah(111, 1, 'verse_endings');
  assert.equal(akbarRes.qalqalah.akbar.count, 1);
  assert.equal(akbarRes.qalqalah.akbar.examples[0].word, 'وَتَبَّ');
});

// ============================================================================
// 4. مسح مصحف حفص كاملاً (114 سورة) في وضعي verse_endings و continuous
// ============================================================================

test('5. المسح الشامل لمصحف حفص (114 سورة): الأعداد الدقيقة، صفر إيجابيات كاذبة، وصفر تعارض أو ازدواج', () => {
  const pauseCounts = { sughra: 0, kubra: 0, akbar: 0, total: 0 };
  const contCounts = { sughra: 0, kubra: 0, akbar: 0, total: 0 };
  const otherPause = { madd: 0, noon: 0, meem: 0, mushaddad: 0, leen: 0 };

  let unvoweledMidQalqalah = 0;
  let muqattaatQalqalah = 0;
  let duplicatePositionEvents = 0;
  let crossCategoryQalqalahCollisions = 0;

  for (const surah of HAFS_CORPUS) {
    const resP = analyzeSurahTajweed(surah.ayahs, surah.number, {
      pauseMode: 'verse_endings',
      riwayah: 'hafs'
    });
    const resC = analyzeSurahTajweed(surah.ayahs, surah.number, {
      pauseMode: 'continuous',
      riwayah: 'hafs'
    });

    pauseCounts.sughra += resP.qalqalah.sughra.count;
    pauseCounts.kubra += resP.qalqalah.kubra.count;
    pauseCounts.akbar += resP.qalqalah.akbar.count;
    pauseCounts.total += resP.qalqalah.total;

    contCounts.sughra += resC.qalqalah.sughra.count;
    contCounts.kubra += resC.qalqalah.kubra.count;
    contCounts.akbar += resC.qalqalah.akbar.count;
    contCounts.total += resC.qalqalah.total;

    otherPause.madd += resP.madd.total;
    otherPause.noon += resP.noonTanween.total;
    otherPause.meem += resP.meemSakinah.total;
    otherPause.mushaddad += resP.mushaddadGhunnah.total;
    otherPause.leen += resP.leen.total;

    // التحقق من عدم وجود ازدواج أو تعارض في التصنيف على الوحدة نفسها
    for (const res of [resP, resC]) {
      const qalqalahPos = new Set<string>();
      const maddOrLeenPos = new Set<string>();

      for (const ev of res.allEvents) {
        const parts = ev.id.split('-');
        // معرفات القلقلة والمد واللين تنتهي دائماً بـ vNum-wIdx-uIdx
        if (parts.length < 3) continue;
        const posKey = parts.slice(-3).join('-');
        if (ev.category === 'qalqalah') {
          if (qalqalahPos.has(posKey)) duplicatePositionEvents++;
          qalqalahPos.add(posKey);
        } else if (ev.category === 'madd' || ev.category === 'leen') {
          maddOrLeenPos.add(posKey);
        }
      }

      for (const pos of qalqalahPos) {
        if (maddOrLeenPos.has(pos)) crossCategoryQalqalahCollisions++;
      }
    }

    // فحص كل حرف قلقلة في كل كلمة للتحقق من عدم وجود أي حالة غير مشكولة متسللة أو في الفواتح
    for (const ayah of surah.ayahs) {
      const text = (ayah.textUthmani || '').trim().replace(/[\uFEFF]/g, '');
      const words = text.split(/\s+/).filter(w => Boolean(w) && !/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(w));
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const units = parseWordUnits(w);
        const isLast = wi === words.length - 1;
        const isMuq = isExpectedMuqattaatOpeningWord(surah.number, ayah.numberInSurah, wi, w);

        for (let ui = 0; ui < units.length; ui++) {
          const u = units[ui];
          if (!QALQALAH_LETTERS.has(u.base)) continue;

          const qP = detectQalqalahType(u, ui, units, isLast, 'verse_endings');
          const qC = detectQalqalahType(u, ui, units, isLast, 'continuous');

          if (qP?.ruleType === 'qalqalah_sughra' && !u.hasSukun) unvoweledMidQalqalah++;
          if (qC?.ruleType === 'qalqalah_sughra' && !u.hasSukun) unvoweledMidQalqalah++;
          if (isMuq && (qP !== null || qC !== null)) muqattaatQalqalah++;
        }
      }
    }
  }

  assert.equal(unvoweledMidQalqalah, 0, 'صفر قلقلة صغرى على أي حرف غير مسكّن صراحةً');
  assert.equal(muqattaatQalqalah, 0, 'صفر قلقلة على حروف فواتح السور في كامل المصحف');
  assert.equal(duplicatePositionEvents, 0, 'صفر ازدواج في تصنيف القلقلة على نفس الحرف');
  assert.equal(crossCategoryQalqalahCollisions, 0, 'صفر تعارض بين القلقلة والمد/اللين على نفس الوحدة');

  // الأعداد الدقيقة بعد إزالة 48 حالة في الوقف (3882 -> 3834) و47 حالة في الوصل (3462 -> 3415)
  assert.deepEqual(pauseCounts, { sughra: 3413, kubra: 420, akbar: 1, total: 3834 });
  assert.deepEqual(contCounts, { sughra: 3415, kubra: 0, akbar: 0, total: 3415 });

  // ثبات بقية الكواشف (وتحديث النون والتنوين إلى 13965 بعد رصد إخفاء النون الصغيرة في 21:88 نُۨجِى)
  assert.equal(otherPause.madd, 46537);
  assert.equal(otherPause.noon, 13965);
  assert.equal(otherPause.leen, 5514);
});
