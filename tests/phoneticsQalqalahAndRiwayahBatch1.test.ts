import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  analyzeSurahTajweed,
  calculatePhoneticStats,
  checkTajweedRiwayahCompatibility,
  clearTajweedAnalysisCache,
  detectQalqalahType,
  parseWordUnits,
  QALQALAH_LETTERS,
} from '../src/utils/phonetics';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { PhoneticRadarAnalysis } from '../src/components/PhoneticRadarAnalysis';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';

function loadJson<T>(relPath: string): T {
  const fullPath = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const raw = loadJson<QuranSurahCorpus[] | { surahs: QuranSurahCorpus[] }>(relPath);
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const WARSH_CORPUS = loadCorpus('src/data/madani/quranCorpus_madani.json');
const HAFS_SURAHS = loadJson<SurahData[]>('src/data/surahs_fatihah.json');
const WARSH_SURAHS = loadJson<SurahData[]>('src/data/madani/surahs_madani.json');
const HAFS_LETTER_STATS = loadJson<LetterStatsData>('src/data/letterStats_fatihah.json');
const WARSH_LETTER_STATS = loadJson<LetterStatsData>('src/data/madani/letterStats_madani.json');

function getAyahText(corpus: QuranSurahCorpus[], surahNum: number, ayahNum: number): string {
  const surah = corpus.find(s => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah.textUthmani || ayah.textSimple || '';
}

// ============================================================================
// 1. اختبارات القلقلة عند الوقف وأصل الكلمة (Qalqalah Pause & Unit Rules)
// ============================================================================

test('1.1 رَقِيبًا (4:1) والكلمات المماثلة المنتهية بألف/ألف مقصورة/ياء لا تُسند قلقلة كبرى أو أكبر', () => {
  // النص الحقيقي في مصحف حفص (4:1 رَقِيبًۭا) + الصيغة القياسية (رَقِيبًا)
  const wordCorpus4_1 = getAyahText(HAFS_CORPUS, 4, 1).trim().split(/\s+/).pop()!;
  assert.ok(wordCorpus4_1.includes('رَقِيب'));

  for (const w of ['رَقِيبًا', wordCorpus4_1]) {
    const units = parseWordUnits(w);
    const bIdx = units.findIndex(u => u.base === 'ب');
    assert.ok(bIdx >= 0);
    assert.equal(
      detectQalqalahType(units[bIdx], bIdx, units, true, 'verse_endings'),
      null,
      `الباء المنوّنة بالفتح قبل الألف في «${w}» متحركة عند الوقف (مد عوض) ولا تقلقل`
    );
  }

  // حالات قرآنية موثقة مماثلة في مصحف حفص:
  // - النساء 4:6: حَسِيبًۭا (تنوين فتح + ألف)
  // - النساء 4:9: سَدِيدًا (تنوين فتح + ألف)
  // - الكهف 18:98: حَقًّۭا (شدة + تنوين فتح + ألف)
  // - الكهف 18:1: عِوَجَا ۜ (فتحة + ألف)
  // - طه 20:2: لِتَشْقَىٰٓ (فتحة + ألف مقصورة)
  // - طه 20:86: مَّوْعِدِى (كسرة + ياء مدية)
  // - الليل 92:11: تَرَدَّىٰٓ (شدة + فتحة + ألف مقصورة)
  const cases: Array<{ surah: number; ayah: number; targetWordFragment: string; forbiddenLetter: string }> = [
    { surah: 4, ayah: 1, targetWordFragment: 'رَقِيب', forbiddenLetter: 'ب' },
    { surah: 4, ayah: 6, targetWordFragment: 'حَسِيب', forbiddenLetter: 'ب' },
    { surah: 4, ayah: 9, targetWordFragment: 'سَدِيد', forbiddenLetter: 'د' },
    { surah: 18, ayah: 98, targetWordFragment: 'حَقّ', forbiddenLetter: 'ق' },
    { surah: 18, ayah: 1, targetWordFragment: 'عِوَجَا', forbiddenLetter: 'ج' },
    { surah: 20, ayah: 2, targetWordFragment: 'لِتَشْقَى', forbiddenLetter: 'ق' },
    { surah: 20, ayah: 86, targetWordFragment: 'مَّوْعِدِى', forbiddenLetter: 'د' },
    { surah: 92, ayah: 11, targetWordFragment: 'تَرَدَّى', forbiddenLetter: 'د' }
  ];

  for (const c of cases) {
    const ayahText = getAyahText(HAFS_CORPUS, c.surah, c.ayah);
    const analysis = analyzeSurahTajweed(
      [{ numberInSurah: c.ayah, textUthmani: ayahText }],
      c.surah,
      { pauseMode: 'verse_endings', riwayah: 'hafs' }
    );
    const qalqalahOnTargetWord = analysis.allEvents.filter(
      e =>
        e.category === 'qalqalah' &&
        e.word.includes(c.targetWordFragment) &&
        e.letter === c.forbiddenLetter
    );
    assert.equal(
      qalqalahOnTargetWord.length,
      0,
      `الموضع ${c.surah}:${c.ayah} (${c.targetWordFragment}) يجب ألا يسجل أي قلقلة لحرف «${c.forbiddenLetter}» عند الوقف`
    );
  }
});

test('1.2 الوقف الصحيح على حرف القلقلة: كبرى للمخفف، وأكبر للمشدد، وصغرى للسكون الأصلي، ولا قلقلة للمتحرك', () => {
  // أ) قلقلة كبرى عند الوقف: الإخلاص 112:1 (أَحَدٌ)، الإخلاص 112:3 (يُولَدْ)، الإخلاص 112:4 (أَحَدٌۢ)، الفلق 113:1 (ٱلْفَلَقِ)، الشرح 94:7 (فَٱنصَبْ)، ص 38:24 (وَأَنَابَ ۩)، العلق 96:19 (وَٱقْتَرِب ۩)
  const kubraExamples: Array<{ surah: number; ayah: number; expectedWordSubstr: string; expectedLetter: string }> = [
    { surah: 112, ayah: 1, expectedWordSubstr: 'أَحَدٌ', expectedLetter: 'د' },
    { surah: 112, ayah: 3, expectedWordSubstr: 'يُولَدْ', expectedLetter: 'د' },
    { surah: 112, ayah: 4, expectedWordSubstr: 'أَحَدٌ', expectedLetter: 'د' },
    { surah: 113, ayah: 1, expectedWordSubstr: 'ٱلْفَلَقِ', expectedLetter: 'ق' },
    { surah: 94, ayah: 7, expectedWordSubstr: 'فَٱنصَبْ', expectedLetter: 'ب' },
    { surah: 38, ayah: 24, expectedWordSubstr: 'وَأَنَابَ', expectedLetter: 'ب' },
    { surah: 96, ayah: 19, expectedWordSubstr: 'وَٱقْتَرِب', expectedLetter: 'ب' }
  ];

  for (const ex of kubraExamples) {
    const text = getAyahText(HAFS_CORPUS, ex.surah, ex.ayah);
    const res = analyzeSurahTajweed([{ numberInSurah: ex.ayah, textUthmani: text }], ex.surah, {
      pauseMode: 'verse_endings',
      riwayah: 'hafs'
    });
    const kubra = res.qalqalah.kubra.examples.filter(
      e => e.word.includes(ex.expectedWordSubstr) && e.letter === ex.expectedLetter
    );
    assert.equal(kubra.length, 1, `الموضع ${ex.surah}:${ex.ayah} (${ex.expectedWordSubstr}) يجب أن يثبت قلقلة كبرى للحرف ${ex.expectedLetter}`);
  }

  // ب) قلقلة صغرى (سكون أصلي في وسط الكلمة أو وصلها): الإخلاص 112:3 (يَلِدْ)، الشرح 94:1 (صَدْرَكَ)، العصر 103:3 (بِٱلصَّبْرِ)، العلق 96:19 (وَٱقْتَرِب -> القاف)
  const sughraExamples: Array<{ surah: number; ayah: number; wordSubstr: string; letter: string }> = [
    { surah: 112, ayah: 3, wordSubstr: 'يَلِدْ', letter: 'د' },
    { surah: 94, ayah: 1, wordSubstr: 'صَدْرَكَ', letter: 'د' },
    { surah: 103, ayah: 3, wordSubstr: 'بِٱلصَّبْرِ', letter: 'ب' },
    { surah: 96, ayah: 19, wordSubstr: 'وَٱقْتَرِب', letter: 'ق' }
  ];

  for (const ex of sughraExamples) {
    const text = getAyahText(HAFS_CORPUS, ex.surah, ex.ayah);
    const res = analyzeSurahTajweed([{ numberInSurah: ex.ayah, textUthmani: text }], ex.surah, {
      pauseMode: 'verse_endings',
      riwayah: 'hafs'
    });
    const sughra = res.allEvents.filter(
      e => e.ruleType === 'qalqalah_sughra' && e.word.includes(ex.wordSubstr) && e.letter === ex.letter
    );
    assert.equal(sughra.length, 1, `الموضع ${ex.surah}:${ex.ayah} (${ex.wordSubstr}) يجب أن يحافظ على القلقلة الصغرى لحرف ${ex.letter}`);
  }

  // ج) حرف متحرك من حروف القلقلة لا يقع عليه الوقف: «وَخَلَقَ» وسط آية النساء 4:1، و«أَحَدٌ» 112:1 عند الوصل (continuous)
  const nisa1 = analyzeSurahTajweed([{ numberInSurah: 1, textUthmani: getAyahText(HAFS_CORPUS, 4, 1) }], 4, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs'
  });
  assert.equal(
    nisa1.allEvents.filter(e => e.category === 'qalqalah' && e.word === 'وَخَلَقَ').length,
    0,
    '«وَخَلَقَ» وسط الآية 4:1 متحركة ولا تُصنف قلقلة'
  );

  const ikhlas1Cont = analyzeSurahTajweed(
    [{ numberInSurah: 1, textUthmani: getAyahText(HAFS_CORPUS, 112, 1) }],
    112,
    { pauseMode: 'continuous', riwayah: 'hafs' }
  );
  assert.equal(ikhlas1Cont.qalqalah.total, 0, '«أَحَدٌ» 112:1 في وضع الوصل (continuous) متحركة بالتنوين ولا تُقلقل');

  // د) التمييز بين القلقلة الكبرى والأكبر عند الشدة في الوقف (المسد 111:1 «تَبَّتْ ... وَتَبَّ»، والعصر 103:3 «بِٱلْحَقِّ» في الدرج مقابل الوقف)
  const masad1 = getAyahText(HAFS_CORPUS, 111, 1);
  const masadPause = analyzeSurahTajweed([{ numberInSurah: 1, textUthmani: masad1 }], 111, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs'
  });
  assert.equal(masadPause.qalqalah.akbar.count, 1, '«وَتَبَّ» (111:1) موقوف عليه مشدد -> قلقلة أكبر');
  assert.equal(masadPause.qalqalah.akbar.examples[0].word, 'وَتَبَّ');
  assert.equal(masadPause.qalqalah.kubra.count, 0, 'لا تُسجَّل «وَتَبَّ» كبرى ولا تُسجَّل «تَبَّتْ» قلقلة');

  const masadCont = analyzeSurahTajweed([{ numberInSurah: 1, textUthmani: masad1 }], 111, {
    pauseMode: 'continuous',
    riwayah: 'hafs'
  });
  assert.equal(masadCont.qalqalah.akbar.count, 0, '«وَتَبَّ» في وضع الوصل لا تُصنَّف قلقلة أكبر');

  // «بِٱلْحَقِّ» في وسط العصر 103:3 لا تقلقل، بينما إذا وُقِف عليها رأس آية تصبح أكبر لا كبرى
  const asr3 = analyzeSurahTajweed([{ numberInSurah: 3, textUthmani: getAyahText(HAFS_CORPUS, 103, 3) }], 103, {
    pauseMode: 'verse_endings',
    riwayah: 'hafs'
  });
  assert.equal(
    asr3.allEvents.filter(e => e.category === 'qalqalah' && e.word.includes('بِٱلْحَقِّ')).length,
    0,
    '«بِٱلْحَقِّ» في وسط آية 103:3 متحركة ولا يقع عليها الوقف'
  );
  const haqqAtPause = parseWordUnits('بِٱلْحَقِّ');
  const qafIdx = haqqAtPause.length - 1;
  assert.equal(
    detectQalqalahType(haqqAtPause[qafIdx], qafIdx, haqqAtPause, true, 'verse_endings')?.ruleType,
    'qalqalah_akbar'
  );
});

test('1.3 مسح شامل لمصحف حفص (114 سورة): صفر أحداث قلقلة كاذبة على حروف متحركة قبل ألف/ألف مقصورة/ياء', () => {
  let falsePositives = 0;
  for (const surah of HAFS_CORPUS) {
    const analysis = analyzeSurahTajweed(surah.ayahs, surah.number, {
      pauseMode: 'verse_endings',
      riwayah: 'hafs'
    });
    for (const ev of analysis.allEvents) {
      if (ev.category !== 'qalqalah') continue;
      if (ev.ruleType === 'qalqalah_kubra' || ev.ruleType === 'qalqalah_akbar') {
        const units = parseWordUnits(ev.word);
        const last = units[units.length - 1];
        const pen = units.length >= 2 ? units[units.length - 2] : null;
        if (
          pen &&
          QALQALAH_LETTERS.has(pen.base) &&
          (pen.hasVowel || pen.hasTanween) &&
          (last.base === 'ا' || last.base === 'ى' || last.base === 'ي')
        ) {
          falsePositives++;
        }
      }
    }
  }
  assert.equal(falsePositives, 0, 'يجب ألا ينتج أي إيجاب كاذب للقلقلة الكبرى/الأكبر قبل ا/ى/ي في كامل المصحف');
});

// ============================================================================
// 2. اختبارات توافق الرواية ومنع تطبيق حفص على ورش (Riwayah Compatibility)
// ============================================================================

test('2.1 المحرك يقبل حفص صراحةً ويرفض ورش وأي رواية مفقودة أو غير محددة دون افتراض صامت لحفص', () => {
  const hafs112 = HAFS_CORPUS.find(s => s.number === 112)!;
  const warsh112 = WARSH_CORPUS.find(s => s.number === 112)!;

  // أ) حفص يعمل طبيعياً
  const hafsRes = analyzeSurahTajweed(hafs112.ayahs, 112, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  assert.equal(hafsRes.isSupported, true);
  assert.equal(hafsRes.riwayah, 'hafs');
  assert.ok(hafsRes.allEvents.length > 0);
  assert.ok(hafsRes.qalqalah.total > 0);

  // تمرير mushaf: 'kufi' كمعرف صريح لحفص مقبول أيضاً
  const kufiRes = analyzeSurahTajweed(hafs112.ayahs, 112, { pauseMode: 'verse_endings', mushaf: 'kufi' });
  assert.equal(kufiRes.isSupported, true);
  assert.equal(kufiRes.allEvents.length, hafsRes.allEvents.length);

  // ب) ورش (warsh أو madani) لا يشغّل قواعد حفص إطلاقاً ويرجع نتيجة غير مدعومة فارغة
  for (const warshOpts of [{ riwayah: 'warsh' }, { mushaf: 'madani' as const }]) {
    const warshRes = analyzeSurahTajweed(warsh112.ayahs, 112, { pauseMode: 'verse_endings', ...warshOpts });
    assert.equal(warshRes.isSupported, false);
    assert.equal(warshRes.riwayah, 'warsh');
    assert.equal(warshRes.allEvents.length, 0);
    assert.equal(warshRes.qalqalah.total, 0);
    assert.equal(warshRes.madd.total, 0);
    assert.equal(warshRes.noonTanween.total, 0);
    assert.ok(warshRes.unsupportedReason && warshRes.unsupportedReason.includes('ورش'));
  }

  // ج) غياب هوية الرواية أو تمرير undefined / '' / 'unspecified' / رواية غير مدعومة لا يعود صامتاً إلى حفص
  for (const missingCall of [
    () => analyzeSurahTajweed(hafs112.ayahs, 112),
    () => analyzeSurahTajweed(hafs112.ayahs, 112, { pauseMode: 'verse_endings' }),
    () => analyzeSurahTajweed(hafs112.ayahs, 112, { riwayah: undefined }),
    () => analyzeSurahTajweed(hafs112.ayahs, 112, { riwayah: '' }),
    () => analyzeSurahTajweed(hafs112.ayahs, 112, { riwayah: 'unspecified' }),
    () => analyzeSurahTajweed(hafs112.ayahs, 112, { riwayah: 'qalun' })
  ]) {
    const res = missingCall();
    assert.equal(res.isSupported, false, 'يجب رفض التحليل التجويدي عند غياب هوية الرواية');
    assert.equal(res.allEvents.length, 0, 'لا يجوز توليد أي أحداث تجويدية عند غياب هوية الرواية');
    assert.ok(res.unsupportedReason);
  }

  assert.equal(checkTajweedRiwayahCompatibility('hafs').supported, true);
  assert.equal(checkTajweedRiwayahCompatibility('warsh').supported, false);
  assert.equal(checkTajweedRiwayahCompatibility(undefined).supported, false);
});

// ============================================================================
// 3. اختبارات الـ Cache في analyzeSurahTajweed
// ============================================================================

test('3.1 سلامة الـ Cache: نفس مصفوفة ayahs مع surahNumber مختلف (1 مقابل 2) ومع pauseMode/riwayah/تعديل المحتوى', () => {
  clearTajweedAnalysisCache();

  // نفس المصفوفة تحتوي على «الٓمٓ»: في السورة 1 ليست فواتح معترفاً بها، وفي السورة 2 (البقرة) فواتح بمد لازم حرفي
  const sharedAyahs = [{ numberInSurah: 1, textUthmani: 'الٓمٓ' }];

  const asSurah1 = analyzeSurahTajweed(sharedAyahs, 1, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  const asSurah2 = analyzeSurahTajweed(sharedAyahs, 2, { pauseMode: 'verse_endings', riwayah: 'hafs' });

  assert.equal(
    asSurah1.madd.maddLazim.count,
    0,
    'السورة 1 مع نفس مصفوفة ayahs لا تُحسب فواتح مقطعات'
  );
  assert.ok(
    asSurah2.madd.maddLazim.count > 0,
    'السورة 2 مع نفس مرجع مصفوفة ayahs يجب ألا تقرأ نتيجة السورة 1 من الكاش بل تكتشف المد اللازم الحرفي'
  );
  assert.equal(asSurah2.surahNumber, 2);

  // اختلاف riwayah على نفس المرجع لا يُعيد نتيجة حفص لورش
  const sameRefAsWarsh = analyzeSurahTajweed(sharedAyahs, 2, { pauseMode: 'verse_endings', riwayah: 'warsh' });
  assert.equal(sameRefAsWarsh.isSupported, false);
  assert.equal(sameRefAsWarsh.allEvents.length, 0);

  // اختلاف pauseMode على نفس المرجع لا يعيد نتيجة قديمة
  const pauseAyahs = [{ numberInSurah: 1, textUthmani: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ' }];
  const verseEndRes = analyzeSurahTajweed(pauseAyahs, 112, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  const contRes = analyzeSurahTajweed(pauseAyahs, 112, { pauseMode: 'continuous', riwayah: 'hafs' });
  assert.equal(verseEndRes.qalqalah.kubra.count, 1);
  assert.equal(contRes.qalqalah.kubra.count, 0);

  // تعديل محتوى المصفوفة في مكانها (in-place mutation) يُبطل الكاش القديم ويعيد التحليل الصحيح
  pauseAyahs[0].textUthmani = 'تَبَّتْ يَدَآ أَبِى لَهَبٍۢ وَتَبَّ';
  const mutatedRes = analyzeSurahTajweed(pauseAyahs, 112, { pauseMode: 'verse_endings', riwayah: 'hafs' });
  assert.equal(mutatedRes.qalqalah.akbar.count, 1);
  assert.equal(mutatedRes.qalqalah.kubra.count, 0);
});

// ============================================================================
// 4. اختبارات التفاعل الفعلي في واجهة PhoneticRadarAnalysis (حفص <-> ورش + الرادار)
// ============================================================================

function installMiniDom() {
  const saved: Record<string, any> = {};
  for (const key of [
    'window', 'document', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement',
    'HTMLTextAreaElement', 'HTMLIFrameElement', 'HTMLButtonElement', 'HTMLDivElement',
    'HTMLSpanElement', 'SVGElement', 'Element', 'Node', 'NodeFilter', 'getComputedStyle',
    'ResizeObserver', 'MutationObserver', 'localStorage', 'requestAnimationFrame',
    'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'
  ]) {
    saved[key] = (globalThis as any)[key];
  }

  class MockNode {
    nodeType: number;
    nodeName: string;
    nodeValue: string | null = null;
    parentNode: MockNode | null = null;
    childNodes: MockNode[] = [];
    ownerDocument: any = null;
    constructor(t: number, n: string) { this.nodeType = t; this.nodeName = n; }
    appendChild(c: MockNode) {
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      this.childNodes.push(c);
      return c;
    }
    insertBefore(n: MockNode, ref: MockNode | null) {
      if (!ref) return this.appendChild(n);
      if (n.parentNode) n.parentNode.removeChild(n);
      const i = this.childNodes.indexOf(ref);
      n.parentNode = this;
      if (i === -1) this.childNodes.push(n);
      else this.childNodes.splice(i, 0, n);
      return n;
    }
    removeChild(c: MockNode) {
      const i = this.childNodes.indexOf(c);
      if (i >= 0) { this.childNodes.splice(i, 1); c.parentNode = null; }
      return c;
    }
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() {
      if (!this.parentNode) return null;
      const i = this.parentNode.childNodes.indexOf(this);
      return i >= 0 && i + 1 < this.parentNode.childNodes.length ? this.parentNode.childNodes[i + 1] : null;
    }
    get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue || '';
      return this.childNodes.map(c => c.textContent).join('');
    }
    set textContent(v: string) {
      this.childNodes = [];
      if (v) {
        const t = new MockNode(3, '#text');
        t.nodeValue = String(v);
        t.ownerDocument = this.ownerDocument;
        this.appendChild(t);
      }
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {};
    listeners = new Map<string, Set<Function>>();
    _classes = new Set<string>();
    clientWidth = 1000;
    clientHeight = 700;
    value = '';
    selected = false;
    constructor(tag: string, doc: any) { super(1, tag.toUpperCase()); this.tagName = tag.toUpperCase(); this.ownerDocument = doc; }
    get options(): MockElement[] {
      const result: MockElement[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c instanceof MockElement) {
            if (c.tagName === 'OPTION') result.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return result;
    }
    get classList() {
      const self = this;
      return {
        add(...n: string[]) { n.forEach(x => self._classes.add(x)); },
        remove(...n: string[]) { n.forEach(x => self._classes.delete(x)); },
        contains(x: string) { return self._classes.has(x); },
      };
    }
    get className() { return Array.from(this._classes).join(' '); }
    set className(v: string) { this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    setAttribute(k: string, v: string) {
      this.attributes.set(k, String(v));
      if (k === 'class') this.className = v;
      if (k === 'value') this.value = String(v);
    }
    getAttribute(k: string) { return this.attributes.get(k) ?? null; }
    removeAttribute(k: string) { this.attributes.delete(k); }
    addEventListener(t: string, fn: Function) {
      if (!this.listeners.has(t)) this.listeners.set(t, new Set());
      this.listeners.get(t)!.add(fn);
    }
    removeEventListener(t: string, fn: Function) { this.listeners.get(t)?.delete(fn); }
    dispatchEvent(event: any): boolean {
      const evt = event || {};
      if (!evt.target) evt.target = this;
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) {
          evt.currentTarget = cur;
          const s = cur.listeners.get(evt.type);
          if (s) for (const fn of Array.from(s)) fn.call(cur, evt);
        }
        if (evt.cancelBubble) break;
        cur = evt.bubbles ? cur.parentNode : null;
      }
      return !evt.defaultPrevented;
    }
    getBoundingClientRect() { return { top: 0, left: 0, bottom: 700, right: 1000, width: 1000, height: 700, x: 0, y: 0, toJSON: () => ({}) }; }
    getClientRects() { return [this.getBoundingClientRect()]; }
    get offsetWidth() { return this.clientWidth; }
    get offsetHeight() { return this.clientHeight; }
    scrollBy() {}
    scrollTo() {}
    scrollIntoView() {}
    focus() {}
    querySelectorAll() { return []; }
    querySelector() { return null; }
    getElementsByClassName() { return []; }
    getElementsByTagName() { return []; }
  }

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    createElement: (t: string) => new MockElement(t, doc),
    createElementNS: (_ns: string, t: string) => new MockElement(t, doc),
    createTextNode: (txt: string) => { const n = new MockNode(3, '#text'); n.nodeValue = String(txt); n.ownerDocument = doc; return n; },
    createComment: (txt: string) => { const n = new MockNode(8, '#comment'); n.nodeValue = String(txt); n.ownerDocument = doc; return n; },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);

  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => { storage.set(k, String(v)); },
    removeItem: (k: string) => { storage.delete(k); },
    clear: () => { storage.clear(); },
  };

  const mockWindow: any = {
    document: doc,
    localStorage: mockLocalStorage,
    HTMLElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLIFrameElement: MockElement,
    HTMLButtonElement: MockElement,
    HTMLDivElement: MockElement,
    HTMLSpanElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    matchMedia: () => ({ matches: true, media: '', addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({
      direction: 'rtl',
      display: 'block',
      width: '1000px',
      height: '700px',
      boxSizing: 'border-box',
      paddingLeft: '0px',
      paddingRight: '0px',
      paddingTop: '0px',
      paddingBottom: '0px',
      borderLeftWidth: '0px',
      borderRightWidth: '0px',
      borderTopWidth: '0px',
      borderBottomWidth: '0px',
      getPropertyValue: () => '0px'
    }),
  };
  doc.defaultView = mockWindow;

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).HTMLButtonElement = MockElement;
  (globalThis as any).HTMLDivElement = MockElement;
  (globalThis as any).HTMLSpanElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_TEXT: 4 };
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  (globalThis as any).MutationObserver = class { observe() {} disconnect() {} };
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).requestAnimationFrame = (cb: Function) => { cb(0); return 1; };
  (globalThis as any).cancelAnimationFrame = () => {};
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  const findAll = (root: MockNode, pred: (el: MockElement) => boolean): MockElement[] => {
    const out: MockElement[] = [];
    const walk = (n: MockNode) => {
      if (n instanceof MockElement && pred(n)) out.push(n);
      for (const c of n.childNodes) walk(c);
    };
    walk(root);
    return out;
  };

  return {
    doc,
    findAll,
    click: (el: MockElement) => el.dispatchEvent({ type: 'click', bubbles: true, cancelable: true, preventDefault() {}, stopPropagation() {} }),
    restore: () => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      }
    },
  };
}

test('4.1 الانتقال في الواجهة من حفص إلى ورش ثم العودة لحفص يزيل نتائج حفص القديمة ويبقي العزل صارماً في التبويبين', async () => {
  const dom = installMiniDom();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);
  let corpusApi!: ReturnType<typeof useQuranCorpus>;

  const Harness: React.FC = () => {
    corpusApi = useQuranCorpus();
    const isMadani = corpusApi.activeMushaf === 'madani';
    return React.createElement(PhoneticRadarAnalysis, {
      surahs: isMadani ? WARSH_SURAHS : HAFS_SURAHS,
      letterStats: isMadani ? WARSH_LETTER_STATS : HAFS_LETTER_STATS,
      selectedSurahNumber: 112,
      riwayah: isMadani ? 'warsh' : 'hafs',
    });
  };

  try {
    await act(async () => {
      flushSync(() => {
        root.render(
          React.createElement(
            ThemeProvider,
            null,
            React.createElement(
              QuranCorpusProvider,
              null,
              React.createElement(StatisticalStandardsProvider, null, React.createElement(Harness))
            )
          )
        );
      });
    });

    // 1) في حفص: التبويب الأول (الصفات الذاتية والرادار) يعمل عبر المحول الجديد
    assert.ok(container.textContent.includes('رادار صفات ومخارج الحروف الذاتية'));
    assert.equal(dom.findAll(container, el => el.getAttribute('data-testid') === 'traits-supported-content').length, 1);

    // الضغط على تبويب "مختبر الأحداث التجويدية السياقية"
    const tajweedTabBtn = dom.findAll(container, el => el.tagName === 'BUTTON' && el.textContent.includes('مختبر الأحداث التجويدية السياقية'))[0];
    assert.ok(tajweedTabBtn, 'زر تبويب الأحداث التجويدية يجب أن يكون موجوداً');
    await act(async () => { dom.click(tajweedTabBtn); });

    // التحقق من ظهور نتائج حفص السياقية واختفاء إشعار عدم التوافق
    assert.equal(dom.findAll(container, el => el.getAttribute('data-testid') === 'tajweed-unsupported-riwayah-notice').length, 0);
    assert.ok(container.textContent.includes('أحداث القلقلة الفعلية'));
    assert.ok(container.textContent.includes('مستكشف شواهد وأمثلة الأحداث التجويدية بالسورة'));

    // 2) الانتقال من حفص إلى ورش (kufi -> madani): يجب مسح/إخفاء كافة نتائج حفص السابقة وعرض الرسالة الواضحة
    await act(async () => {
      corpusApi.setActiveMushaf('madani');
    });
    assert.equal(corpusApi.activeMushaf, 'madani');
    const noticeEls = dom.findAll(container, el => el.getAttribute('data-testid') === 'tajweed-unsupported-riwayah-notice');
    assert.equal(noticeEls.length, 1, 'يجب ظهور رسالة عدم دعم التحليل التجويدي السياقي لورش');
    assert.ok(noticeEls[0].textContent.includes('حفص'));
    assert.ok(noticeEls[0].textContent.includes('ورش'));
    assert.equal(container.textContent.includes('مستكشف شواهد وأمثلة الأحداث التجويدية بالسورة'), false, 'يجب عدم بقاء جدول شواهد حفص ظاهراً عند اختيار ورش');
    assert.equal(container.textContent.includes('أحداث القلقلة الفعلية'), false, 'يجب عدم بقاء بطاقات قلقلة حفص ظاهرة عند اختيار ورش');

    // التبويب الأول (الصفات والمخارج الذاتية) يجب أن يحجب التحليل أيضاً في ورش ولا يعرض نتائج حفص أو الأرقام القديمة
    const traitsTabBtn = dom.findAll(container, el => el.tagName === 'BUTTON' && el.textContent.includes('الصفات والمخارج الذاتية للحروف'))[0];
    await act(async () => { dom.click(traitsTabBtn); });
    const traitsNoticeEls = dom.findAll(container, el => el.getAttribute('data-testid') === 'traits-unsupported-riwayah-notice');
    assert.equal(traitsNoticeEls.length, 1, 'يجب ظهور رسالة عدم دعم تحليل الصفات والمخارج الذاتية لورش');
    assert.equal(dom.findAll(container, el => el.getAttribute('data-testid') === 'traits-supported-content').length, 0);
    assert.equal(container.textContent.includes('رادار صفات ومخارج الحروف الذاتية'), false);

    // 3) العودة من ورش إلى حفص (madani -> kufi): يستأنف التحليل في التبويب الأول والثاني طبيعياً
    await act(async () => {
      corpusApi.setActiveMushaf('kufi');
    });
    assert.equal(corpusApi.activeMushaf, 'kufi');
    assert.equal(dom.findAll(container, el => el.getAttribute('data-testid') === 'traits-unsupported-riwayah-notice').length, 0);
    assert.equal(dom.findAll(container, el => el.getAttribute('data-testid') === 'traits-supported-content').length, 1);
    assert.ok(container.textContent.includes('رادار صفات ومخارج الحروف الذاتية'));

    const tajweedTabBtnAfter = dom.findAll(container, el => el.tagName === 'BUTTON' && el.textContent.includes('مختبر الأحداث التجويدية السياقية'))[0];
    await act(async () => {
      dom.click(tajweedTabBtnAfter);
    });
    assert.equal(dom.findAll(container, el => el.getAttribute('data-testid') === 'tajweed-unsupported-riwayah-notice').length, 0);
    assert.ok(container.textContent.includes('أحداث القلقلة الفعلية'));
    assert.ok(container.textContent.includes('مستكشف شواهد وأمثلة الأحداث التجويدية بالسورة'));
  } finally {
    await act(async () => { root.unmount(); });
    dom.restore();
  }
});
