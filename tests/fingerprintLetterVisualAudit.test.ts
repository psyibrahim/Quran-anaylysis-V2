import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { QuranCorpusProvider, useQuranCorpus } from '../src/context/QuranCorpusContext';
import { StatisticalStandardsProvider, useStatisticalStandards } from '../src/context/StatisticalStandardsContext';
import { QuranReader } from '../src/components/QuranReader';
import { HighlightedQuranText } from '../src/components/search/HighlightedQuranText';

import {
  buildHighlightSegments,
  buildLayeredHighlightSpans,
  coalesceOverlappingSameColorRects,
  computeFallbackClientRects,
  DEFAULT_ORTHOGRAPHIC_RULES,
  FINGERPRINT_HIGHLIGHT_CLASS,
  getSharedSearchEngine,
  NARROW_HIGHLIGHT_MAX_CSS_WIDTH,
  resolveHighlightBucket,
  resolveNarrowHighlightBg,
} from '../src/search';
import {
  ADVANCED_PHONETIC_PROFILE,
  BASELINE_STANDARD_PROFILE,
  BUILT_IN_PROFILES,
  COMPOUND_LAAM_ALIF_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  analyzeTextWithStandard,
  getTerminalCategories,
} from '../src/utils/statisticalStandardsEngine';
import {
  computeSurahLetterStatsDynamic,
  getEffectiveSurahsAndStats,
} from '../src/utils/statisticalStandardsIntegration';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';
import {
  buildSurahCategoryHighlightSpansMap,
  extractCategoryHighlightSpans,
  toggleSelectedFingerprintCategory,
} from '../src/utils/fingerprintLetterHighlight';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

function loadJson<T>(relPath: string): T {
  const fullPath = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const raw = loadJson<QuranSurahCorpus[] | { surahs: QuranSurahCorpus[] }>(relPath);
  return Array.isArray(raw) ? raw : raw.surahs;
}

function loadSurahsData(relPath: string): SurahData[] {
  const raw = loadJson<SurahData[] | { surahs: SurahData[] }>(relPath);
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const WARSH_CORPUS = loadCorpus('src/data/madani/quranCorpus_madani.json');
const HAFS_BASE_SURAHS = loadSurahsData('src/data/surahs_fatihah.json');
const WARSH_BASE_SURAHS = loadSurahsData('src/data/madani/surahs_madani.json');
const HAFS_BASE_LETTER_STATS = loadJson<LetterStatsData>('src/data/letterStats.json');
const WARSH_BASE_LETTER_STATS = loadJson<LetterStatsData>('src/data/madani/letterStats_madani.json');

function getSurahCorpus(corpus: QuranSurahCorpus[], surahNumber: number): QuranSurahCorpus {
  const found = corpus.find(s => s.number === surahNumber);
  assert.ok(found, `Surah ${surahNumber} must exist in corpus`);
  return found;
}

function countPhysicalUnitsForCategory(
  ayahs: QuranSurahCorpus['ayahs'],
  categoryId: string,
  profile: StatisticalStandardProfile
): number {
  let count = 0;
  for (const ayah of ayahs) {
    const raw = ayah.textUthmani || ayah.textSimple || '';
    const analysis = analyzeTextWithStandard(raw, profile);
    const seenIndices = new Set<number>();
    for (const unit of analysis.units) {
      if (unit.categoryId !== categoryId) continue;
      if (unit.unitIndexInChar > 0) continue;
      if (unit.sourceGrapheme === '\u0651' && unit.isContextual) continue;
      if (seenIndices.has(unit.sourceCharIndex)) continue;
      seenIndices.add(unit.sourceCharIndex);
      count++;
    }
  }
  return count;
}

test('1. تظليل جميع مرات ظهور حرف محدد في السورة ومطابقة العدد الإحصائي وإعادة بناء النص كاملة', () => {
  const fatihah = getSurahCorpus(HAFS_CORPUS, 1);
  const letterStats = computeSurahLetterStatsDynamic(
    fatihah,
    BASELINE_STANDARD_PROFILE
  );

  const meemCount = letterStats.plainCounts['م'] ?? 0;
  assert.ok(meemCount > 0, 'يجب أن تحتوي الفاتحة على حرف الميم');

  const spansMap = buildSurahCategoryHighlightSpansMap(
    fatihah.ayahs,
    'meem',
    BASELINE_STANDARD_PROFILE,
    'م'
  );

  let totalHighlightedSpans = 0;
  for (const ayah of fatihah.ayahs) {
    const rawText = ayah.textUthmani || ayah.textSimple || '';
    const spans = spansMap.get(ayah.numberInSurah) || [];
    totalHighlightedSpans += spans.length;

    const segments = buildHighlightSegments(rawText, spans);
    assert.equal(
      segments.map(s => s.text).join(''),
      rawText,
      `إعادة بناء نص الآية ${ayah.numberInSurah} يجب أن تطابق النص الأصلي تماماً`
    );

    const highlightedSlices = segments.filter(s => s.isMatch).map(s => s.text);
    for (const slice of highlightedSlices) {
      assert.ok(
        slice.includes('\u0645'),
        `الجزء المظلل "${slice}" يجب أن يحتوي على حرف الميم فقط`
      );
    }
  }

  assert.equal(
    totalHighlightedSpans,
    meemCount,
    'عدد مواضع تظليل الميم في الفاتحة يجب أن يساوي إحصاء البصمة اللغوية بدقة'
  );
});

test('2. إلغاء التحديد والتظليل تماماً عند الضغط مجدداً على الحرف نفسه', () => {
  const ikhlas = getSurahCorpus(HAFS_CORPUS, 112);

  // الضغط الأول يفعّل تحديد الميم
  const selected1 = toggleSelectedFingerprintCategory(null, 'meem');
  assert.equal(selected1, 'meem');

  const activeSpansMap = buildSurahCategoryHighlightSpansMap(
    ikhlas.ayahs,
    selected1,
    BASELINE_STANDARD_PROFILE,
    'م'
  );
  assert.ok(activeSpansMap.size > 0);

  // الضغط الثاني على الحرف نفسه يلغي التحديد
  const selected2 = toggleSelectedFingerprintCategory(selected1, 'meem');
  assert.equal(selected2, null);

  const clearedSpansMap = buildSurahCategoryHighlightSpansMap(
    ikhlas.ayahs,
    selected2,
    BASELINE_STANDARD_PROFILE,
    'م'
  );
  assert.equal(clearedSpansMap.size, 0);

  const rawText = ikhlas.ayahs[0].textUthmani;
  const segments = buildHighlightSegments(rawText, clearedSpansMap.get(1) || []);
  assert.equal(segments.some(s => s.isMatch), false);
  assert.equal(segments.map(s => s.text).join(''), rawText);
});

test('3. الانتقال من حرف إلى آخر يلغي تظليل الحرف السابق ويفعّل تظليل الحرف الجديد فقط', () => {
  const ikhlas = getSurahCorpus(HAFS_CORPUS, 112);

  const selectedMeem = toggleSelectedFingerprintCategory(null, 'meem');
  assert.equal(selectedMeem, 'meem');
  const meemSpansMap = buildSurahCategoryHighlightSpansMap(
    ikhlas.ayahs,
    selectedMeem,
    BASELINE_STANDARD_PROFILE,
    'م'
  );

  // الانتقال إلى حرف اللام مباشرة
  const selectedLaam = toggleSelectedFingerprintCategory(selectedMeem, 'laam');
  assert.equal(selectedLaam, 'laam');
  const laamSpansMap = buildSurahCategoryHighlightSpansMap(
    ikhlas.ayahs,
    selectedLaam,
    BASELINE_STANDARD_PROFILE,
    'ل'
  );

  assert.notDeepEqual(laamSpansMap, meemSpansMap);

  const letterStats = computeSurahLetterStatsDynamic(
    ikhlas,
    BASELINE_STANDARD_PROFILE
  );
  let laamTotalSpans = 0;
  for (const ayah of ikhlas.ayahs) {
    const spans = laamSpansMap.get(ayah.numberInSurah) || [];
    laamTotalSpans += spans.length;
    const segments = buildHighlightSegments(ayah.textUthmani, spans);
    for (const seg of segments.filter(s => s.isMatch)) {
      assert.ok(
        seg.text.includes('\u0644') && !seg.text.includes('\u0645'),
        `بعد الانتقال لحرف اللام لا يجوز بقاء أي تظليل للميم: "${seg.text}"`
      );
    }
  }
  assert.equal(laamTotalSpans, letterStats.plainCounts['ل']);
});

test('4. التعامل الصحيح مع التشكيل وعلامات الوقف وخيارات العرض وعدم إظهارها كحروف مستقلة', () => {
  const fatihah = getSurahCorpus(HAFS_CORPUS, 1);
  const baqarah = getSurahCorpus(HAFS_CORPUS, 2);

  // الآية 2:2 من البقرة تحتوي على علامات وقف (ۛ) وخنجرية (ٰ) وميم إقلاب/صغيرة وتشكيل كامل
  const baqarah2 = baqarah.ayahs[1].textUthmani;
  const originalSnapshot = String(baqarah2);

  const lamSpans = extractCategoryHighlightSpans(baqarah2, 'laam', BASELINE_STANDARD_PROFILE, 'ل');
  const lamSegments = buildHighlightSegments(baqarah2, lamSpans);
  assert.equal(lamSegments.map(s => s.text).join(''), originalSnapshot);
  for (const seg of lamSegments.filter(s => s.isMatch)) {
    // كل جزء مظلل يحوي حرف اللام دون أي علامات وقف مستقلّة
    assert.ok(seg.text.includes('\u0644'));
    assert.equal(/[\u06D6-\u06DC\u06DE\u06E9\uFEFF]/.test(seg.text), false);
  }

  // التحقق من بقاء الحركات ملتصقة بالحرف وعدم احتساب الخنجرية (ٰ) ضمن حرف الميم في «مَٰلِكِ»
  const fatihah4 = fatihah.ayahs[3].textUthmani; // مَٰلِكِ يَوْمِ ٱلدِّينِ
  const meemFatihah4Spans = extractCategoryHighlightSpans(fatihah4, 'meem', BASELINE_STANDARD_PROFILE, 'م');
  const meemSlices = buildHighlightSegments(fatihah4, meemFatihah4Spans)
    .filter(s => s.isMatch)
    .map(s => s.text);
  assert.equal(meemSlices.length, 2);
  assert.equal(meemSlices[0].includes('\u0670'), false, 'الألف الخنجرية لا تُدمج في تظليل الميم');
  assert.ok(meemSlices[0].includes('\u064E'), 'الفتحة تبقى ملتصقة بحرف الميم');

  // التحقق من سلامة mapSpan عند تفعيل خيارات العرض (بدون تشكيل / غير منقوط / نون غير منقوطة)
  const displayModes = [
    { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: true },
    { removeDots: true, noonMode: 'dotted' as const, stripTashkeel: false },
    { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: true },
  ];

  const rawMatched = lamSegments.filter(s => s.isMatch);
  for (const opts of displayModes) {
    const transformed = transformQuranTextForDisplay(baqarah2, opts);
    const mapped = lamSpans.map(transformed.mapSpan);
    const segments = buildHighlightSegments(transformed.text, mapped);
    assert.equal(segments.map(s => s.text).join(''), transformed.text);
    const matched = segments.filter(s => s.isMatch);
    assert.equal(matched.length, rawMatched.length);
  }

  // النص الأصلي لم يتبدل
  assert.equal(baqarah.ayahs[1].textUthmani, originalSnapshot);
});

test('5. تطابق مواضع التظليل مع قواعد كل معيار إحصائي نشط (دمج الألف، الهمزة، لا، غير المنقوط، الخنجرية، الشدة)', () => {
  const sampleAlifHamza = 'ءَأَنذَرْتَهُمْ أَمْ لَمْ تُنذِرْهُمْ لَا يُؤْمِنُونَ ٱلْمَاءِ';

  // أ) المعيار الأساسي: يدمج ا أ إ آ ٱ ء تحت فئة الألف
  const baselineAlifSpans = extractCategoryHighlightSpans(
    sampleAlifHamza,
    'alif',
    BASELINE_STANDARD_PROFILE,
    'ا'
  );
  const baselineAlifSlices = buildHighlightSegments(sampleAlifHamza, baselineAlifSpans)
    .filter(s => s.isMatch)
    .map(s => s.text);
  assert.equal(
    baselineAlifSpans.length,
    countPhysicalUnitsForCategory([{ numberInSurah: 1, textUthmani: sampleAlifHamza }], 'alif', BASELINE_STANDARD_PROFILE)
  );
  assert.ok(baselineAlifSlices.some(s => s.includes('\u0621')));
  assert.ok(baselineAlifSlices.some(s => s.includes('\u0671')));

  // ب) معيار الهمزة المستقلة: يفصل ء تحت فئة 'hamza' عن ا
  const indepHamzaSpans = extractCategoryHighlightSpans(
    sampleAlifHamza,
    'hamza',
    INDEPENDENT_HAMZA_PROFILE,
    'ء'
  );
  const indepHamzaSlices = buildHighlightSegments(sampleAlifHamza, indepHamzaSpans)
    .filter(s => s.isMatch)
    .map(s => s.text);
  assert.equal(indepHamzaSlices.length, 2);
  assert.ok(indepHamzaSlices.every(s => s.includes('\u0621')));

  const indepAlifSpans = extractCategoryHighlightSpans(
    sampleAlifHamza,
    'alif',
    INDEPENDENT_HAMZA_PROFILE,
    'ا'
  );
  assert.equal(
    indepAlifSpans.length,
    countPhysicalUnitsForCategory([{ numberInSurah: 1, textUthmani: sampleAlifHamza }], 'alif', INDEPENDENT_HAMZA_PROFILE)
  );

  // ج) معيار التاء المربوطة والألف المقصورة والهمزة المستقلة
  const specialSample = 'هُدًى لِّلْمُتَّقِينَ رَحْمَةٌ سَمَاءٌ';
  const taaMarbutaSpans = extractCategoryHighlightSpans(
    specialSample,
    'taa_marbuta',
    INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
    'ة'
  );
  assert.equal(taaMarbutaSpans.length, 1);
  assert.ok(specialSample.slice(taaMarbutaSpans[0].rawStart, taaMarbutaSpans[0].rawEnd).startsWith('ة'));

  const alifMaqsuraSpans = extractCategoryHighlightSpans(
    specialSample,
    'alif_maqsura',
    INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
    'ى'
  );
  assert.equal(alifMaqsuraSpans.length, 1);
  assert.ok(specialSample.slice(alifMaqsuraSpans[0].rawStart, alifMaqsuraSpans[0].rawEnd).startsWith('ى'));

  // د) معيار «لا» المركبة: يظلل وحدة «لا» كاملة (بما فيها التشكيل بين اللام والألف) ولا يدرجها ضمن ل أو ا
  const laamAlifSample = 'لَا إِلَٰهَ إِلَّا ٱللَّهُ لِأَحَدٍ لِإِيلَٰفِ';
  const laSpans = extractCategoryHighlightSpans(
    laamAlifSample,
    'laam_alif',
    COMPOUND_LAAM_ALIF_PROFILE,
    'لا'
  );
  const laSlices = buildHighlightSegments(laamAlifSample, laSpans)
    .filter(s => s.isMatch)
    .map(s => s.text);
  assert.equal(laSlices.length, 4);
  for (const slice of laSlices) {
    assert.ok(slice.includes('\u0644'), `يجب أن يبدأ مقطع لا المركبة باللام: "${slice}"`);
    assert.ok(/[\u0627\u0623\u0625\u0622\u0671]/.test(slice), `يجب أن يشمل مقطع لا الألف المقترنة: "${slice}"`);
  }
  assert.equal(
    extractCategoryHighlightSpans(laamAlifSample, 'laam', COMPOUND_LAAM_ALIF_PROFILE, 'ل').length,
    countPhysicalUnitsForCategory([{ numberInSurah: 1, textUthmani: laamAlifSample }], 'laam', COMPOUND_LAAM_ALIF_PROFILE)
  );

  // هـ) معيار الفئات غير المنقوطة: ب/ت/ث -> baa_dotless (ٮ)، ف/ق -> faa_dotless (ڡ)، ج/ح/خ -> haa
  const dotlessSample = 'بِتَثْبِيتٍ فَقَدْ جَحَدَ خَبَرَ نُورٍ';
  const dotlessBaaSpans = extractCategoryHighlightSpans(
    dotlessSample,
    'baa_dotless',
    DOTLESS_CATEGORIES_PROFILE,
    'ٮ'
  );
  const dotlessBaaMatched = buildHighlightSegments(dotlessSample, dotlessBaaSpans)
    .filter(s => s.isMatch)
    .map(s => s.text)
    .join('');
  assert.ok(dotlessBaaMatched.includes('ب'));
  assert.ok(dotlessBaaMatched.includes('ت'));
  assert.ok(dotlessBaaMatched.includes('ث'));
  assert.equal(dotlessBaaMatched.includes('ن'), false, 'النون فئة مستقلة في معيار الفئات غير المنقوطة');

  const dotlessFaaSpans = extractCategoryHighlightSpans(
    dotlessSample,
    'faa_dotless',
    DOTLESS_CATEGORIES_PROFILE,
    'ڡ'
  );
  assert.equal(dotlessFaaSpans.length, 2); // ف و ق

  // و) المعيار الصوتي المتقدم: الألف الخنجرية تُحسب وتُظلَّل، و آ (map_multi) لا تكرر التظليل البصري
  const advSample = 'مَٰلِكِ ءَامَنَ دَاوُۥدَ';
  const advAlifSpans = extractCategoryHighlightSpans(
    advSample,
    'alif',
    ADVANCED_PHONETIC_PROFILE,
    'ا'
  );
  const advAnalysis = analyzeTextWithStandard(advSample, ADVANCED_PHONETIC_PROFILE);
  const advAlifUnits = advAnalysis.units.filter(u => u.categoryId === 'alif');
  assert.equal(advAlifSpans.length, advAlifUnits.length);
  assert.ok(
    advAlifSpans.some(sp => advSample.slice(sp.rawStart, sp.rawEnd) === '\u0670'),
    'الألف الخنجرية تُظلَّل عندما يحتسبها المعيار الصوتي ضمن الألف'
  );

  const maddaSample = 'آتَىٰكُمُ';
  const maddaStats = analyzeTextWithStandard(maddaSample, ADVANCED_PHONETIC_PROFILE);
  const maddaAlifCount = maddaStats.categoryCounts['alif'] ?? 0;
  const maddaAlifSpans = extractCategoryHighlightSpans(maddaSample, 'alif', ADVANCED_PHONETIC_PROFILE, 'ا');
  assert.equal(maddaAlifCount, 3); // 2 من آ + 1 من خنجرية
  assert.equal(maddaAlifSpans.length, 2); // موضع بصري واحد لـ آ + موضع للخنجرية

  // ز) قاعدة تضعيف الشدة (custom profile) لا تكرر التظليل ولا تظلل الشدة كحرف مستقل
  const shaddahProfile: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_shaddah',
    contextualRules: BASELINE_STANDARD_PROFILE.contextualRules.map(r =>
      r.type === 'shaddah_gemination' ? { ...r, enabled: true } : r
    ),
  };
  const shaddahText = 'إِنَّ';
  const shaddahNoonSpans = extractCategoryHighlightSpans(shaddahText, 'noon', shaddahProfile, 'ن');
  assert.equal(shaddahNoonSpans.length, 1);
  const shaddahNoonSlices = buildHighlightSegments(shaddahText, shaddahNoonSpans)
    .filter(s => s.isMatch)
    .map(s => s.text);
  assert.deepEqual(shaddahNoonSlices, ['نَّ']);
});

test('6. عدم تأثر البحث النصي الحالي وتكامل QuranReader مع آلية التظليل الموحدة', () => {
  const engine = getSharedSearchEngine();
  const fatihah = getSurahCorpus(HAFS_CORPUS, 1);

  // البحث النصي قبل وبعد استدعاء تظليل البصمة اللغوية يعطي النتائج والإحداثيات ذاتها تماماً
  const searchBefore = engine.search('الرحمن', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  buildSurahCategoryHighlightSpansMap(fatihah.ayahs, 'meem', BASELINE_STANDARD_PROFILE, 'م');

  const searchAfter = engine.search('الرحمن', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(searchAfter.totalMatches, searchBefore.totalMatches);
  assert.deepEqual(searchAfter.matches, searchBefore.matches);

  // فحص شيفرة QuranReader.tsx للتحقق من قواعد الربط والعزل وعدم إضافة نظام تظليل موازٍ
  const readerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  assert.ok(readerSource.includes('selectedFingerprintCategoryId'));
  assert.ok(readerSource.includes('setSelectedFingerprintCategoryId(null)'), 'تنفيذ البحث النصي يلغي تحديد حرف البصمة اللغوية');
  assert.ok(readerSource.includes('fingerprintLetterSpansMap'));
  assert.ok(
    readerSource.includes('hasActiveTextSearch\n      ? ayahMatchSpansMap.get(ayahNumber)\n      : fingerprintLetterSpansMap.get(ayahNumber)') ||
    readerSource.includes('hasActiveTextSearch ? ayahMatchSpansMap.get(ayahNumber) : fingerprintLetterSpansMap.get(ayahNumber)')
  );
  assert.ok(readerSource.includes('<HighlightedQuranText'));
  assert.ok(readerSource.includes('text={displayText}'));
  assert.ok(readerSource.includes('spans={displaySpans}'));
  assert.ok(readerSource.includes('markClassName={!hasActiveTextSearch ? FINGERPRINT_HIGHLIGHT_CLASS : undefined}'));
  assert.ok(readerSource.includes('aria-pressed={isSelected}'));
  assert.ok(readerSource.includes('data-testid={`fingerprint-letter-${item.id}`}'));
});

test('7. صحة السلوك مع حفص وورش وعبر جميع المعايير الإحصائية المدمجة', () => {
  const testSurahs = [1, 68, 112]; // الفاتحة، القلم، الإخلاص
  const readings: Array<{
    name: 'hafs' | 'warsh';
    mushafType: 'kufi' | 'madani';
    corpus: QuranSurahCorpus[];
    baseSurahs: SurahData[];
    baseLetterStats: LetterStatsData;
  }> = [
    {
      name: 'hafs',
      mushafType: 'kufi',
      corpus: HAFS_CORPUS,
      baseSurahs: HAFS_BASE_SURAHS,
      baseLetterStats: HAFS_BASE_LETTER_STATS,
    },
    {
      name: 'warsh',
      mushafType: 'madani',
      corpus: WARSH_CORPUS,
      baseSurahs: WARSH_BASE_SURAHS,
      baseLetterStats: WARSH_BASE_LETTER_STATS,
    },
  ];

  // فحص شامل عبر جميع المعايير الإحصائية المدمجة في حفص وورش
  for (const reading of readings) {
    for (const profile of BUILT_IN_PROFILES) {
      const effective = getEffectiveSurahsAndStats(
        reading.corpus,
        reading.baseSurahs,
        reading.baseLetterStats,
        profile,
        reading.mushafType
      );
      const categories = getTerminalCategories(profile);

      for (const surahNum of testSurahs) {
        const surahCorpus = getSurahCorpus(reading.corpus, surahNum);
        const surahStats = effective.surahs.find(s => s.number === surahNum);
        assert.ok(surahStats, `Surah ${surahNum} stats must exist in ${reading.name}`);
        const plainCounts = surahStats.letters.plainCounts || {};

        for (const cat of categories) {
          const sym = cat.symbol || cat.id;
          const expectedStatCount = plainCounts[sym] ?? 0;
          const expectedPhysicalCount = countPhysicalUnitsForCategory(surahCorpus.ayahs, cat.id, profile);

          const spansMap = buildSurahCategoryHighlightSpansMap(
            surahCorpus.ayahs,
            cat.id,
            profile,
            sym
          );

          let highlightedCount = 0;
          for (const ayah of surahCorpus.ayahs) {
            const rawText = ayah.textUthmani || ayah.textSimple || '';
            const spans = spansMap.get(ayah.numberInSurah) || [];
            highlightedCount += spans.length;

            // بناء المقاطع يحفظ النص القرآني كاملاً في حفص وورش
            const segments = buildHighlightSegments(rawText, spans);
            assert.equal(segments.map(s => s.text).join(''), rawText);
          }

          if (expectedStatCount === 0) {
            assert.equal(spansMap.size, 0, `${reading.name}/${profile.id}/S${surahNum}/${cat.id}: حرف غائب يجب ألا ينتج تظليلاً`);
          } else {
            assert.equal(
              highlightedCount,
              expectedPhysicalCount,
              `${reading.name}/${profile.id}/S${surahNum}/${cat.id}: تطابق عدد المواضع المظللة مع الوحدات الفعلية`
            );

            // في المعايير التي لا تستخدم map_multi ولا shaddah_gemination يجب أن يطابق عدد التظليل العدد الإحصائي تماماً
            const hasMultiOrShaddah =
              profile.contextualRules.some(r => r.enabled && r.type === 'shaddah_gemination') ||
              Object.values(profile.mappingRules).some(r => r.action === 'map_multi');
            if (!hasMultiOrShaddah) {
              assert.equal(
                highlightedCount,
                expectedStatCount,
                `${reading.name}/${profile.id}/S${surahNum}/${cat.id}: تطابق تام مع إحصاء السورة (${expectedStatCount})`
              );
            }
          }
        }
      }
    }
  }

  // التحقق الخاص من اختلاف العد بين حفص وورش في الفاتحة (7 آيات تبدأ بالبسملة في حفص vs بدون البسملة كآية أولى في ورش)
  const fatihahHafs = getSurahCorpus(HAFS_CORPUS, 1);
  const fatihahWarsh = getSurahCorpus(WARSH_CORPUS, 1);
  const hafsMeemSpans = buildSurahCategoryHighlightSpansMap(fatihahHafs.ayahs, 'meem', BASELINE_STANDARD_PROFILE, 'م');
  const warshMeemSpans = buildSurahCategoryHighlightSpansMap(fatihahWarsh.ayahs, 'meem', BASELINE_STANDARD_PROFILE, 'م');

  const countMapSpans = (m: Map<number, unknown[]>) =>
    Array.from(m.values()).reduce((acc, arr) => acc + arr.length, 0);

  const hafsStat = computeSurahLetterStatsDynamic(fatihahHafs, BASELINE_STANDARD_PROFILE).plainCounts['م'];
  const warshStat = computeSurahLetterStatsDynamic(fatihahWarsh, BASELINE_STANDARD_PROFILE).plainCounts['م'];
  assert.notEqual(hafsStat, warshStat, 'إحصاء الميم في الفاتحة يختلف بين حفص (مع البسملة) وورش');
  assert.equal(countMapSpans(hafsMeemSpans), hafsStat);
  assert.equal(countMapSpans(warshMeemSpans), warshStat);

  // تحقق إضافي عبر سورة البقرة مع عدة معايير في حفص وورش
  for (const profile of [BASELINE_STANDARD_PROFILE, COMPOUND_LAAM_ALIF_PROFILE, HAMZA_BY_SEAT_PROFILE, UNIFIED_ALIF_FAMILY_PROFILE]) {
    for (const reading of readings) {
      const baqarah = getSurahCorpus(reading.corpus, 2);
      const effective = getEffectiveSurahsAndStats(
        reading.corpus,
        reading.baseSurahs,
        reading.baseLetterStats,
        profile,
        reading.mushafType
      );
      const baqarahStats = effective.surahs.find(s => s.number === 2)!;
      const baqarahLamSpans = buildSurahCategoryHighlightSpansMap(baqarah.ayahs, 'laam', profile, 'ل');
      assert.equal(countMapSpans(baqarahLamSpans), baqarahStats.letters.plainCounts['ل']);
    }
  }
});

function installReaderDomShim() {
  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    HTMLElement: (globalThis as any).HTMLElement,
    HTMLInputElement: (globalThis as any).HTMLInputElement,
    HTMLSelectElement: (globalThis as any).HTMLSelectElement,
    HTMLTextAreaElement: (globalThis as any).HTMLTextAreaElement,
    HTMLIFrameElement: (globalThis as any).HTMLIFrameElement,
    HTMLButtonElement: (globalThis as any).HTMLButtonElement,
    HTMLDivElement: (globalThis as any).HTMLDivElement,
    HTMLSpanElement: (globalThis as any).HTMLSpanElement,
    SVGElement: (globalThis as any).SVGElement,
    Element: (globalThis as any).Element,
    Node: (globalThis as any).Node,
    NodeFilter: (globalThis as any).NodeFilter,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    MutationObserver: (globalThis as any).MutationObserver,
    localStorage: (globalThis as any).localStorage,
    requestAnimationFrame: (globalThis as any).requestAnimationFrame,
    cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT,
  };

  class MockNode {
    nodeType: number;
    nodeName: string;
    childNodes: MockNode[] = [];
    parentNode: MockNode | null = null;
    ownerDocument: any = null;
    nodeValue: string | null = null;

    constructor(nodeType: number, nodeName: string) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
    }

    get parentElement(): any {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }

    appendChild(child: MockNode) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }

    insertBefore(newNode: MockNode, refNode: MockNode | null) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      newNode.parentNode = this;
      if (idx === -1) this.childNodes.push(newNode);
      else this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }

    removeChild(child: MockNode) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    get firstChild() {
      return this.childNodes[0] || null;
    }

    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.childNodes.length ? this.parentNode.childNodes[idx + 1] : null;
    }

    contains(other: MockNode | null): boolean {
      let cur: MockNode | null = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue || '';
      return this.childNodes.map(c => c.textContent).join('');
    }

    set textContent(val: string) {
      this.childNodes = [];
      if (val) {
        const txt = new MockNode(3, '#text');
        txt.nodeValue = String(val);
        txt.ownerDocument = this.ownerDocument;
        this.appendChild(txt);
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
    scrollWidth = 1000;
    scrollHeight = 700;
    scrollTop = 0;
    value = '';
    selected = false;

    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }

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
        add(...names: string[]) { names.forEach(n => self._classes.add(n)); },
        remove(...names: string[]) { names.forEach(n => self._classes.delete(n)); },
        contains(n: string) { return self._classes.has(n); },
      };
    }

    get className() { return Array.from(this._classes).join(' '); }
    set className(val: string) { this._classes = new Set(String(val || '').split(/\s+/).filter(Boolean)); }

    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'class') this.className = value;
      if (name === 'value') this.value = String(value);
    }

    getAttribute(name: string) { return this.attributes.get(name) ?? null; }
    removeAttribute(name: string) { this.attributes.delete(name); }

    addEventListener(type: string, fn: Function) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(fn);
    }

    removeEventListener(type: string, fn: Function) {
      this.listeners.get(type)?.delete(fn);
    }

    dispatchEvent(event: any): boolean {
      const evt = event || {};
      if (!evt.target) evt.target = this;
      let cur: MockNode | null = this;
      while (cur) {
        if (cur instanceof MockElement) {
          evt.currentTarget = cur;
          const set = cur.listeners.get(evt.type);
          if (set) {
            for (const fn of Array.from(set)) {
              fn.call(cur, evt);
            }
          }
        }
        if (evt.cancelBubble) break;
        cur = evt.bubbles ? cur.parentNode : null;
      }
      return !evt.defaultPrevented;
    }

    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 10, right: 10, width: 10, height: 10, x: 0, y: 0, toJSON: () => ({}) };
    }

    scrollBy() {}
    scrollTo() {}
    scrollIntoView() {}
    focus() {}
    querySelectorAll() { return []; }
    querySelector() { return null; }
  }

  class MockInputElement extends MockElement {}
  class MockSelectElement extends MockElement {}
  class MockTextAreaElement extends MockElement {}

  const windowListeners = new Map<string, Set<Function>>();
  const docListeners = new Map<string, Set<Function>>();

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    createElement(tag: string) {
      const t = tag.toLowerCase();
      if (t === 'input') return new MockInputElement(tag, doc);
      if (t === 'select') return new MockSelectElement(tag, doc);
      if (t === 'textarea') return new MockTextAreaElement(tag, doc);
      return new MockElement(tag, doc);
    },
    createElementNS(_ns: string, tag: string) { return new MockElement(tag, doc); },
    createTextNode(text: string) {
      const node = new MockNode(3, '#text');
      node.nodeValue = String(text);
      node.ownerDocument = doc;
      return node;
    },
    createComment(text: string) {
      const node = new MockNode(8, '#comment');
      node.nodeValue = String(text);
      node.ownerDocument = doc;
      return node;
    },
    createRange() {
      return {
        setStart() {},
        setEnd() {},
        getClientRects: () => [
          { left: 12, top: 12, right: 24, bottom: 28, width: 12, height: 16, x: 12, y: 12 },
        ],
      };
    },
    createTreeWalker(root: MockNode) {
      const texts: MockNode[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 3) texts.push(c);
          else walk(c);
        }
      };
      walk(root);
      let idx = -1;
      return {
        nextNode() {
          idx++;
          return texts[idx] || null;
        },
      };
    },
    getElementById(id: string) {
      const findId = (n: MockNode): MockElement | null => {
        if (n instanceof MockElement && n.getAttribute('id') === id) return n;
        for (const c of n.childNodes) {
          const r = findId(c);
          if (r) return r;
        }
        return null;
      };
      return findId(doc.body);
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener(type: string, fn: Function) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function) { docListeners.get(type)?.delete(fn); },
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
    HTMLInputElement: MockInputElement,
    HTMLSelectElement: MockSelectElement,
    HTMLTextAreaElement: MockTextAreaElement,
    HTMLIFrameElement: MockElement,
    HTMLButtonElement: MockElement,
    HTMLDivElement: MockElement,
    HTMLSpanElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    scrollY: 0,
    scrollTo() {},
    matchMedia: (q: string) => ({
      matches: q.includes('1280'),
      media: q,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }),
    addEventListener(type: string, fn: Function) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Function) { windowListeners.get(type)?.delete(fn); },
    getComputedStyle: () => ({ direction: 'rtl', display: 'block', overflowX: 'visible', getPropertyValue: () => '' }),
  };
  doc.defaultView = mockWindow;

  class MockResizeObserver { observe() {} unobserve() {} disconnect() {} }
  class MockMutationObserver { observe() {} disconnect() {} }

  (globalThis as any).window = mockWindow;
  (globalThis as any).document = doc;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLInputElement = MockInputElement;
  (globalThis as any).HTMLSelectElement = MockSelectElement;
  (globalThis as any).HTMLTextAreaElement = MockTextAreaElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).HTMLButtonElement = MockElement;
  (globalThis as any).HTMLDivElement = MockElement;
  (globalThis as any).HTMLSpanElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).Element = MockElement;
  (globalThis as any).Node = MockNode;
  (globalThis as any).NodeFilter = { SHOW_TEXT: 4 };
  (globalThis as any).getComputedStyle = mockWindow.getComputedStyle;
  (globalThis as any).ResizeObserver = MockResizeObserver;
  (globalThis as any).MutationObserver = MockMutationObserver;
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
    findByTestId: (root: MockNode, id: string) => findAll(root, el => el.getAttribute('data-testid') === id)[0] ?? null,
    findAllByTestId: (root: MockNode, id: string) => findAll(root, el => el.getAttribute('data-testid') === id),
    findAllByPredicate: (root: MockNode, pred: (el: MockElement) => boolean) => findAll(root, pred),
    clickElement: (el: MockElement) => {
      el.dispatchEvent({
        type: 'click',
        bubbles: true,
        cancelable: true,
        defaultPrevented: false,
        cancelBubble: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { this.cancelBubble = true; },
      });
    },
    restore: () => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      }
    },
  };
}

test('8. الاختبار السلوكي الفعلي لتصفير وحفظ تحديد الحرف في QuranReader عند تغيير السياق وإعادة render', async () => {
  const dom = installReaderDomShim();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container);

  let corpusApi!: ReturnType<typeof useQuranCorpus>;
  let standardsApi!: ReturnType<typeof useStatisticalStandards>;
  let forceUnrelatedRerender!: () => void;

  const Harness: React.FC = () => {
    const [tick, setTick] = React.useState(0);
    corpusApi = useQuranCorpus();
    standardsApi = useStatisticalStandards();
    forceUnrelatedRerender = () => setTick(t => t + 1);
    return React.createElement(
      'div',
      { 'data-tick': String(tick) },
      React.createElement(QuranReader, {})
    );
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
              React.createElement(
                StatisticalStandardsProvider,
                null,
                React.createElement(Harness)
              )
            )
          )
        );
      });
    });

    const getLetterBtn = (catId: string) => {
      const btn = dom.findByTestId(container, `fingerprint-letter-${catId}`);
      assert.ok(btn, `يجب وجود زر الحرف fingerprint-letter-${catId}`);
      return btn;
    };

    const getHighlights = () => dom.findAllByTestId(container, 'exact-search-highlight');

    // أ) تحديد حرف «م» ثم التحقق من تفعيله وتظليله، ثم الانتقال إلى سورة أخرى (الفاتحة 1 ← البقرة 2)
    await act(async () => {
      dom.clickElement(getLetterBtn('meem'));
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
    assert.ok(getHighlights().length > 0, 'يجب ظهور تظليل حرف الميم في الفاتحة');

    await act(async () => {
      corpusApi.setSelectedReaderSurah(2);
    });
    assert.equal(corpusApi.selectedReaderSurah, 2);
    assert.equal(
      getLetterBtn('meem').getAttribute('aria-pressed'),
      'false',
      'الانتقال إلى سورة البقرة يجب أن يصفّر تحديد الميم رغم وجود الميم في البقرة'
    );
    assert.equal(getHighlights().length, 0, 'لا يجوز بقاء أي تظليل قديم بعد تغيير السورة');

    // ب) تحديد حرف «م» في البقرة ثم تغيير الرواية (حفص ← ورش)
    await act(async () => {
      dom.clickElement(getLetterBtn('meem'));
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
    assert.ok(getHighlights().length > 0);

    await act(async () => {
      corpusApi.setActiveMushaf('madani');
    });
    assert.equal(corpusApi.activeMushaf, 'madani');
    assert.equal(
      getLetterBtn('meem').getAttribute('aria-pressed'),
      'false',
      'تغيير الرواية إلى ورش يجب أن يصفّر تحديد الحرف'
    );
    assert.equal(getHighlights().length, 0, 'لا يجوز بقاء أي تظليل قديم بعد تغيير الرواية');

    // ج) تحديد فئة مشتركة الهوية (haa_pure) ثم تغيير activeProfile.id إلى معيار الفئات غير المنقوطة
    await act(async () => {
      corpusApi.setSelectedReaderSurah(1);
      corpusApi.setActiveMushaf('kufi');
    });
    await act(async () => {
      dom.clickElement(getLetterBtn('haa_pure'));
    });
    assert.equal(getLetterBtn('haa_pure').getAttribute('aria-pressed'), 'true');
    assert.ok(getHighlights().length > 0);

    await act(async () => {
      standardsApi.setActiveProfileId('preset_dotless_categories');
    });
    assert.equal(standardsApi.activeProfile.id, 'preset_dotless_categories');
    assert.equal(
      getLetterBtn('haa_pure').getAttribute('aria-pressed'),
      'false',
      'تغيير activeProfile.id يجب أن يصفّر التحديد حتى لو وُجد المعرّف نفسه (haa_pure) في المعيار الجديد'
    );
    assert.equal(getHighlights().length, 0, 'لا يجوز بقاء أي تظليل قديم بعد تغيير activeProfile.id');

    // د) نسخ معيار مخصّص ثم تغيير activeProfile.hash مع بقاء activeProfile.id نفسه
    let customId = '';
    await act(async () => {
      const cloned = standardsApi.cloneProfileAsCustom('preset_baseline_28', 'معيار اختبار التجزئة');
      customId = cloned.id;
      standardsApi.setActiveProfileId(customId);
    });
    assert.equal(standardsApi.activeProfile.id, customId);
    const hashBefore = standardsApi.activeProfile.hash;

    await act(async () => {
      dom.clickElement(getLetterBtn('alif'));
    });
    assert.equal(getLetterBtn('alif').getAttribute('aria-pressed'), 'true');
    assert.ok(getHighlights().length > 0);

    await act(async () => {
      standardsApi.updateActiveProfileRules(prev => ({
        ...prev,
        contextualRules: prev.contextualRules.map(r =>
          r.type === 'shaddah_gemination' ? { ...r, enabled: !r.enabled } : r
        ),
      }));
    });
    assert.equal(standardsApi.activeProfile.id, customId, 'يجب أن يبقى activeProfile.id نفسه');
    assert.notEqual(standardsApi.activeProfile.hash, hashBefore, 'يجب أن يتغير activeProfile.hash');
    assert.equal(
      getLetterBtn('alif').getAttribute('aria-pressed'),
      'false',
      'تغيير activeProfile.hash مع بقاء id نفسه يجب أن يصفّر التحديد'
    );
    assert.equal(getHighlights().length, 0, 'لا يجوز بقاء أي تظليل قديم بعد تغيير activeProfile.hash');

    // هـ) تغييرات غير متعلقة بالسياق وإعادة render عادية لا تلغي التحديد
    await act(async () => {
      standardsApi.setActiveProfileId('preset_baseline_28');
    });
    await act(async () => {
      dom.clickElement(getLetterBtn('meem'));
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
    const highlightsBeforeUnrelated = getHighlights().length;
    assert.ok(highlightsBeforeUnrelated > 0);

    // 1. إعادة render أبوية عادية
    await act(async () => {
      forceUnrelatedRerender();
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
    assert.equal(getHighlights().length, highlightsBeforeUnrelated);

    // 2. تغيير خيار التشكيل («بدون تشكيل») وحجم الخط وطريقة العرض («المصحف المتصل»)
    const noTashkeelBtn = dom.findAllByPredicate(
      container,
      el => el.tagName === 'BUTTON' && el.textContent.trim() === 'بدون تشكيل'
    )[0];
    assert.ok(noTashkeelBtn);
    await act(async () => {
      dom.clickElement(noTashkeelBtn);
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
    assert.equal(getHighlights().length, highlightsBeforeUnrelated);

    const mushafModeBtn = dom.findAllByPredicate(
      container,
      el => el.tagName === 'BUTTON' && el.textContent.includes('المصحف المتصل')
    )[0];
    assert.ok(mushafModeBtn);
    await act(async () => {
      dom.clickElement(mushafModeBtn);
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
    assert.equal(getHighlights().length, highlightsBeforeUnrelated);

    // 3. تحديث activeProfile بكائن جديد مطابق تماماً (نفس id ونفس hash) لا يلغي التحديد
    await act(async () => {
      const cloned2 = standardsApi.cloneProfileAsCustom('preset_baseline_28', 'ثبات الهوية');
      standardsApi.setActiveProfileId(cloned2.id);
    });
    await act(async () => {
      dom.clickElement(getLetterBtn('meem'));
    });
    const profileRefBefore = standardsApi.activeProfile;
    await act(async () => {
      standardsApi.updateActiveProfileRules(prev => ({ ...prev }));
    });
    assert.notEqual(standardsApi.activeProfile, profileRefBefore, 'يجب أن يتبدل مرجع الكائن فعلاً');
    assert.equal(standardsApi.activeProfile.id, profileRefBefore.id);
    assert.equal(standardsApi.activeProfile.hash, profileRefBefore.hash);
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');

    // و) آلية التبديل بين حرف وآخر والإلغاء بالضغط مجدداً، وأولوية البحث النصي
    await act(async () => {
      dom.clickElement(getLetterBtn('laam'));
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'false');
    assert.equal(getLetterBtn('laam').getAttribute('aria-pressed'), 'true');

    await act(async () => {
      dom.clickElement(getLetterBtn('laam'));
    });
    assert.equal(getLetterBtn('laam').getAttribute('aria-pressed'), 'false');
    assert.equal(getHighlights().length, 0);

    // تفعيل الميم ثم تنفيذ بحث نصي: يلغي تحديد الميم ويعطي الأولوية لتظليل البحث فقط
    await act(async () => {
      dom.clickElement(getLetterBtn('meem'));
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');

    const searchBtn = dom.findAllByPredicate(
      container,
      el => el.tagName === 'BUTTON' && el.getAttribute('title') === 'تنفيذ البحث (Enter)'
    )[0];
    const searchInputEl = dom.findAllByPredicate(
      container,
      el => el.tagName === 'INPUT' && (el.getAttribute('placeholder') || '').includes('بحث في ألفاظ السورة')
    )[0];
    assert.ok(searchBtn && searchInputEl);

    // تغيير قيمة الحقل بـ React input/submit
    const reactPropsKey = Object.keys(searchInputEl).find(k => k.startsWith('__reactProps$'));
    assert.ok(reactPropsKey);
    await act(async () => {
      searchInputEl.value = 'الرحمن';
      (searchInputEl as any)[reactPropsKey!].onChange({ target: { value: 'الرحمن' } });
    });
    await act(async () => {
      // البحث لم يُنفّذ بعد: يجب ألا يُلغى التحديد أثناء الكتابة قبل الإرسال
      assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'true');
      const formEl = searchInputEl.parentNode?.parentNode;
      const formPropsKey = formEl ? Object.keys(formEl).find(k => k.startsWith('__reactProps$')) : undefined;
      assert.ok(formEl && formPropsKey);
      (formEl as any)[formPropsKey!].onSubmit({ preventDefault() {} });
    });

    const searchHighlights = getHighlights();
    assert.equal(searchHighlights.length, 2, 'البحث عن «الرحمن» في الفاتحة يبرز موضعين فقط لا مواضع الميم');

    const clearFilterBtn = dom.findAllByPredicate(
      container,
      el => el.tagName === 'BUTTON' && el.textContent.trim() === 'إلغاء التصفية'
    )[0];
    assert.ok(clearFilterBtn);
    await act(async () => {
      dom.clickElement(clearFilterBtn);
    });
    assert.equal(getLetterBtn('meem').getAttribute('aria-pressed'), 'false');
    assert.equal(getHighlights().length, 0);
  } finally {
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('9. توحيد لون تظليل البصمة اللغوية بدرجة برتقالية هادئة ومتجانسة لجميع العروض دون التأثير على البحث', () => {
  const fpBucket = resolveHighlightBucket(FINGERPRINT_HIGHLIGHT_CLASS, 0);
  assert.equal(fpBucket.bucketName, 'quran-hl-fingerprint');
  assert.equal(fpBucket.uniform, true);

  // تحقق أن الفئة البرتقالية هادئة وبنفس الشفافية تماماً في الضيق (<= 4px) والعريض (> 4px)
  const parseRgba = (c: string) => {
    const m = c.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i);
    assert.ok(m, `Expected rgba color, got ${c}`);
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: Number(m[4]) };
  };

  const light = parseRgba(fpBucket.lightBg);
  const dark = parseRgba(fpBucket.darkBg);
  // برتقالي دافئ وهادئ (R > G > B وبشفافية واضحة ومعتدلة تحفظ التشكيل والحروف)
  assert.ok(light.r > light.g && light.g > light.b);
  assert.ok(dark.r > dark.g && dark.g > dark.b);
  assert.ok(light.a >= 0.25 && light.a <= 0.38);
  assert.ok(dark.a >= 0.25 && dark.a <= 0.38);

  // محاكاة ما تفعله HighlightedQuranText عند حساب اللون لعروض مختلفة (2px, 4px, 7.5px, 16px)
  const resolveFingerprintColor = (cssWidth: number, isDark: boolean) => {
    const bucket = resolveHighlightBucket(FINGERPRINT_HIGHLIGHT_CLASS, 0);
    if (!bucket.uniform && cssWidth <= NARROW_HIGHLIGHT_MAX_CSS_WIDTH) {
      return resolveNarrowHighlightBg(bucket, isDark);
    }
    return isDark ? bucket.darkBg : bucket.lightBg;
  };

  for (const isDark of [false, true]) {
    const expected = isDark ? fpBucket.darkBg : fpBucket.lightBg;
    assert.equal(resolveFingerprintColor(2, isDark), expected);
    assert.equal(resolveFingerprintColor(4, isDark), expected);
    assert.equal(resolveFingerprintColor(7.5, isDark), expected);
    assert.equal(resolveFingerprintColor(16, isDark), expected);
  }

  // البحث النصي العادي (quran-hl-0) يحتفظ بسلوكه المستقل دون أي تغيير
  const searchBucket = resolveHighlightBucket(undefined, 0);
  assert.equal(searchBucket.bucketName, 'quran-hl-0');
  assert.notEqual(searchBucket.uniform, true);
  assert.notEqual(resolveNarrowHighlightBg(searchBucket, false), searchBucket.lightBg);
});

test('10. عدم تغميق اللون عند تداخل أو تجاور نطاقات التظليل ذات اللون نفسه مع الحفاظ على فصل ألوان البحث المتعدد', () => {
  const fpBg = resolveHighlightBucket(FINGERPRINT_HIGHLIGHT_CLASS, 0).lightBg;
  const searchBg1 = resolveHighlightBucket(undefined, 1).lightBg;
  const dummySeg = { text: 'ل', start: 0, end: 1, isMatch: true, termIndex: 0 };

  // مستطيلان متداخلان على السطر نفسه وبنفس اللون يُدمجان في مستطيل واحد لمنع تراكم الشفافية
  const coalescedOverlap = coalesceOverlappingSameColorRects([
    { left: 100, top: 20, width: 8, height: 30, backgroundColor: fpBg, start: 0, end: 1, termIndex: 0, segment: dummySeg },
    { left: 105, top: 20, width: 9, height: 30, backgroundColor: fpBg, start: 2, end: 3, termIndex: 0, segment: dummySeg },
  ]);
  assert.equal(coalescedOverlap.length, 1);
  assert.equal(coalescedOverlap[0].left, 100);
  assert.equal(coalescedOverlap[0].width, 14);
  assert.equal(coalescedOverlap[0].backgroundColor, fpBg);

  // مستطيلان متجاوران متلامسان على السطر نفسه وبنفس اللون يُدمجان أيضاً
  const coalescedAdjacent = coalesceOverlappingSameColorRects([
    { left: 50, top: 20, width: 7, height: 30, backgroundColor: fpBg, start: 0, end: 1, termIndex: 0, segment: dummySeg },
    { left: 57, top: 20, width: 6, height: 30, backgroundColor: fpBg, start: 1, end: 2, termIndex: 0, segment: dummySeg },
  ]);
  assert.equal(coalescedAdjacent.length, 1);
  assert.equal(coalescedAdjacent[0].left, 50);
  assert.equal(coalescedAdjacent[0].width, 13);

  // مستطيلان متداخلان بلونين مختلفين (بحث متعدد بـ "/") يبقيان منفصلين
  const distinctColors = coalesceOverlappingSameColorRects([
    { left: 10, top: 20, width: 8, height: 30, backgroundColor: fpBg, start: 0, end: 1, termIndex: 0, segment: dummySeg },
    { left: 14, top: 20, width: 8, height: 30, backgroundColor: searchBg1, start: 1, end: 2, termIndex: 1, segment: { ...dummySeg, termIndex: 1 } },
  ]);
  assert.equal(distinctColors.length, 2);
});

test('11. تصحيح إحداثيات تظليل اللام في كلمات «لا» وحفظ استقلالية الألف والوحدة المركبة laam_alif', () => {
  const dom = installReaderDomShim();
  const savedCreateRange = dom.doc.createRange;

  try {
    // محاكاة استجابة HarfBuzz/Blink في خط حفص (تقليص اللام المفردة في «لا» إلى 2px على الحافة اليمنى من أصل 15px)
    // وكذلك خط ورش (تقسيم 7.5px / 7.5px متوازن لا يتطلب تعديلاً)
    let fontMode: 'hafs_collapsed' | 'warsh_balanced' = 'hafs_collapsed';

    const buildRect = (left: number, width: number) => ({
      left,
      top: 20,
      right: left + width,
      bottom: 52,
      width,
      height: 32,
      x: left,
      y: 20,
    });

    const probeEl = dom.doc.createElement('span');
    probeEl.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0, toJSON: () => ({}),
    });

    const measureText = (text: string, spans: ReturnType<typeof extractCategoryHighlightSpans>) => {
      const textHost = dom.doc.createElement('span');
      textHost.textContent = text;
      const layered = buildLayeredHighlightSpans(text, spans);

      dom.doc.createRange = () => {
        let s = 0;
        let e = 0;
        return {
          setStart(_n: any, offset: number) { s = offset; },
          setEnd(_n: any, offset: number) { e = offset; },
          getClientRects() {
            const slice = text.slice(s, e);
            // حالة وحدة «لا» كاملة (laam_alif أو قياس pairRange)
            if (slice.startsWith('\u0644') && /[\u0627\u0623\u0625\u0622\u0671]/.test(slice)) {
              return [buildRect(100, 15)]; // [100..115]
            }
            // حالة اللام فقط قبل الألف (بدون تطويل)
            if (slice.startsWith('\u0644') && !slice.includes('\u0640') && e < text.length && 'اأإآٱٲٳ'.includes(text[e])) {
              if (fontMode === 'hafs_collapsed') {
                return [buildRect(113, 2)]; // [113..115] (منكمشة 2px على الطرف الأيمن!)
              }
              return [buildRect(107.5, 7.5)]; // [107.5..115] (ورش 50/50)
            }
            // حالة الألف فقط بعد اللام
            if (/^[\u0627\u0623\u0625\u0622\u0671]/.test(slice)) {
              return [buildRect(100, fontMode === 'hafs_collapsed' ? 13 : 7.5)];
            }
            // حالة وجود تطويل بين اللام والألف (لـَا): لا يوجد ربط لا
            if (slice.startsWith('\u0644') && text[e] === '\u0640') {
              return [buildRect(109, 6)];
            }
            return [buildRect(80, 6)];
          },
        };
      };

      const fpBg = resolveHighlightBucket(FINGERPRINT_HIGHLIGHT_CLASS, 0).lightBg;
      return computeFallbackClientRects(textHost as any, probeEl as any, layered, () => fpBg);
    };

    const laamWords = ['لا', 'لَا', 'وَلَا', 'إِلَّا', 'لِأَحَدٍ', 'لِإِيلَٰفِ', 'أَلَا', 'لَآ'];
    for (const w of laamWords) {
      // 1) فئة اللام وحدها في حفص: تُصحَّح إلى النصف الأيمن من «لا» [107.5..115] ولا تغطي الألف [100..107.5]
      fontMode = 'hafs_collapsed';
      const lamSpans = extractCategoryHighlightSpans(w, 'laam', BASELINE_STANDARD_PROFILE, 'ل');
      assert.ok(lamSpans.length >= 1);
      // نركز على اللام المقترنة بالألف (في لِإِيلَٰفِ هناك لامان: الأولى مقترنة بإ والثانية قبل ي)
      const firstLamRects = measureText(w, [lamSpans[0]]);
      assert.equal(firstLamRects.length, 1);
      assert.equal(firstLamRects[0].left, 107.5, `${w} (Hafs): Laam left should cover body right half`);
      assert.equal(firstLamRects[0].width, 7.5, `${w} (Hafs): Laam width should be 50% of 15px pair`);
      assert.ok(!w.slice(lamSpans[0].rawStart, lamSpans[0].rawEnd).includes('ا'));

      // 2) فئة اللام في ورش: تحافظ على القياس المتوازن 50/50 دون تغيير
      fontMode = 'warsh_balanced';
      const warshRects = measureText(w, [lamSpans[0]]);
      assert.equal(warshRects.length, 1);
      assert.equal(warshRects[0].left, 107.5);
      assert.equal(warshRects[0].width, 7.5);

      // 3) فئة الألف وحدها لا تتأثر بإصلاح اللام
      fontMode = 'hafs_collapsed';
      const alifSpans = extractCategoryHighlightSpans(w, 'alif', BASELINE_STANDARD_PROFILE, 'ا');
      const alifPairSpan = alifSpans.find(sp => /^[\u0627\u0623\u0625\u0622\u0671]/.test(w.slice(sp.rawStart, sp.rawEnd)));
      if (alifPairSpan) {
        const alifRects = measureText(w, [alifPairSpan]);
        assert.equal(alifRects[0].left, 100);
        assert.equal(alifRects[0].width, 13, 'Alif rect must remain untouched by Laam fix');
      }

      // 4) فئة laam_alif المركبة تغطي وحدة «لا» كاملة [100..115]
      const laamAlifSpans = extractCategoryHighlightSpans(w, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
      assert.equal(laamAlifSpans.length, 1, `${w} must produce one compound laam_alif span`);
      const laamAlifRects = measureText(w, laamAlifSpans);
      assert.equal(laamAlifRects.length, 1);
      assert.equal(laamAlifRects[0].left, 100);
      assert.equal(laamAlifRects[0].width, 15);
    }

    // 5) وجود التطويل «لـَا» أو «لَـٰكِن» يحفظ الإحداثيات الدقيقة ولا يعامل كربط «لا» منكمش
    fontMode = 'hafs_collapsed';
    const tatweelSpans = extractCategoryHighlightSpans('لـَا', 'laam', BASELINE_STANDARD_PROFILE, 'ل');
    assert.equal(tatweelSpans.length, 1);
    assert.equal('لـَا'.slice(tatweelSpans[0].rawStart, tatweelSpans[0].rawEnd), 'ل');
    const tatweelRects = measureText('لـَا', tatweelSpans);
    assert.equal(tatweelRects[0].left, 109);
    assert.equal(tatweelRects[0].width, 6);

    const tatweelCompound = extractCategoryHighlightSpans('لـَا', 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
    assert.equal('لـَا'.slice(tatweelCompound[0].rawStart, tatweelCompound[0].rawEnd), 'لـَا');
  } finally {
    dom.doc.createRange = savedCreateRange;
    dom.restore();
  }
});

test('12. مطابقة تظليل اللام والألف و laam_alif في آيات حقيقية من حفص وورش مع خيارات التشكيل وإزالة النقاط', () => {
  const baqarahHafs = getSurahCorpus(HAFS_CORPUS, 2);
  const baqarahWarsh = getSurahCorpus(WARSH_CORPUS, 2);

  // اختيار آيات حقيقية تحتوي على «لا» / «إِلَّا» / «خَلَا» / «وَلَا» من حفص وورش
  const pickLaamAlifAyahs = (ayahs: QuranSurahCorpus['ayahs']) => {
    const patterns = ['لَا رَيْبَ', 'خَلَا', 'إِلَّا', 'وَلَا'];
    return patterns.map(pat => {
      const found = ayahs.find(a => a.textUthmani.includes(pat));
      assert.ok(found, `Expected ayah containing ${pat}`);
      return found;
    });
  };
  const hafsAyahs = pickLaamAlifAyahs(baqarahHafs.ayahs);
  const warshAyahs = pickLaamAlifAyahs(baqarahWarsh.ayahs);

  const displayCombos = [
    { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: false },
    { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: true },
    { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: true },
  ];

  for (const ayahs of [hafsAyahs, warshAyahs]) {
    for (const ayah of ayahs) {
      const raw = ayah.textUthmani;
      const lamSpans = extractCategoryHighlightSpans(raw, 'laam', BASELINE_STANDARD_PROFILE, 'ل');
      const alifSpans = extractCategoryHighlightSpans(raw, 'alif', BASELINE_STANDARD_PROFILE, 'ا');
      const compoundSpans = extractCategoryHighlightSpans(raw, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');

      assert.ok(lamSpans.length > 0);
      assert.ok(alifSpans.length > 0);
      assert.ok(compoundSpans.length > 0);

      for (const opts of displayCombos) {
        const transformed = transformQuranTextForDisplay(raw, opts);

        const mappedLam = lamSpans.map(transformed.mapSpan);
        const mappedAlif = alifSpans.map(transformed.mapSpan);
        const mappedCompound = compoundSpans.map(transformed.mapSpan);

        for (const sp of mappedLam) {
          assert.equal(transformed.text.slice(sp.rawStart, sp.rawEnd), '\u0644');
        }
        for (const sp of mappedCompound) {
          const slice = transformed.text.slice(sp.rawStart, sp.rawEnd);
          assert.ok(slice.startsWith('\u0644'));
          assert.ok(/[\u0627\u0623\u0625\u0622\u0671]/.test(slice));
        }

        // عدم تداخل أي نطاق للّام مع نطاقات الألف في المعيار الأساسي
        for (const l of mappedLam) {
          for (const a of mappedAlif) {
            assert.ok(l.rawEnd <= a.rawStart || a.rawEnd <= l.rawStart, 'Laam and Alif spans must stay disjoint');
          }
        }
      }
    }
  }
});

test('13. اختبار تكامل HighlightedQuranText الكامل: توحيد لون البصمة في الوضعين النهاري والليلي وعدم تأثر تظليل البحث النصي', async () => {
  const dom = installReaderDomShim();
  const savedCreateRange = dom.doc.createRange;
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  try {
    dom.doc.createRange = () => {
      let s = 0;
      let e = 0;
      return {
        setStart(_n: any, offset: number) { s = offset; },
        setEnd(_n: any, offset: number) { e = offset; },
        getClientRects() {
          // 0..1: ل داخل «لا» منكمشة على اليمين (2px من زوج 16px [100..116])
          if (s === 0 && e <= 2) {
            return [{ left: 114, top: 20, right: 116, bottom: 50, width: 2, height: 30, x: 114, y: 20 }];
          }
          if (s === 0 && e >= 3) {
            return [{ left: 100, top: 20, right: 116, bottom: 50, width: 16, height: 30, x: 100, y: 20 }];
          }
          // 4..5: حرف ضيق (<= 4px) لا يقترن بالألف
          if (s === 4 && e === 5) {
            return [{ left: 70, top: 20, right: 73, bottom: 50, width: 3, height: 30, x: 70, y: 20 }];
          }
          // 6..7 و 7..8: مستطيلان متلامسان/متداخلان
          if (s === 6 && e === 7) {
            return [{ left: 40, top: 20, right: 50, bottom: 50, width: 10, height: 30, x: 40, y: 20 }];
          }
          if (s === 7 && e === 8) {
            return [{ left: 49.8, top: 20, right: 58, bottom: 50, width: 8.2, height: 30, x: 49.8, y: 20 }];
          }
          return [{ left: 20, top: 20, right: 32, bottom: 50, width: 12, height: 30, x: 20, y: 20 }];
        },
      };
    };

    const getRenderedRects = () => {
      const result: Array<{ left: number; width: number; bg: string; start: number; end: number }> = [];
      const walk = (n: any) => {
        if (!n) return;
        if (n.getAttribute && n.getAttribute('data-testid') === 'exact-search-highlight-rect') {
          result.push({
            left: parseFloat(n.style.left),
            width: parseFloat(n.style.width),
            bg: String(n.style.backgroundColor || ''),
            start: Number(n.getAttribute('data-match-start')),
            end: Number(n.getAttribute('data-match-end')),
          });
        }
        if (n.childNodes) {
          for (const c of n.childNodes) walk(c);
        }
      };
      walk(container);
      return result;
    };

    const sampleText = 'لَا كلما';
    const fpSpans = [
      { rawStart: 0, rawEnd: 1, term: 'ل', termIndex: 0 },
      { rawStart: 4, rawEnd: 5, term: 'ل', termIndex: 0 },
      { rawStart: 6, rawEnd: 7, term: 'م', termIndex: 0 },
      { rawStart: 7, rawEnd: 8, term: 'ا', termIndex: 0 },
    ];

    // 1) الوضع النهاري للبصمة: لون برتقالي واحد موحّد ودمج التداخل وإصلاح «لا»
    dom.doc.documentElement.classList.remove('dark');
    dom.doc.documentElement.removeAttribute('data-theme');
    await act(async () => {
      root.render(
        React.createElement(HighlightedQuranText, {
          text: sampleText,
          spans: fpSpans,
          markClassName: FINGERPRINT_HIGHLIGHT_CLASS,
        })
      );
    });

    const lightRects = getRenderedRects();
    const expectedLightBg = resolveHighlightBucket(FINGERPRINT_HIGHLIGHT_CLASS, 0).lightBg;
    assert.equal(lightRects.length, 3, 'المستطيلان المتداخلان يُدمجان في مستطيل واحد');
    for (const r of lightRects) {
      assert.equal(r.bg, expectedLightBg);
    }
    const laamLight = lightRects.find(r => r.start === 0);
    assert.ok(laamLight);
    assert.equal(laamLight!.left, 108);
    assert.equal(laamLight!.width, 8);

    // 2) الوضع الليلي للبصمة: لون برتقالي ليلي واحد موحّد لجميع العروض
    await act(async () => {
      dom.doc.documentElement.classList.add('dark');
      dom.doc.documentElement.setAttribute('data-theme', 'dark');
      root.render(null);
    });
    await act(async () => {
      root.render(
        React.createElement(HighlightedQuranText, {
          text: sampleText,
          spans: fpSpans,
          markClassName: FINGERPRINT_HIGHLIGHT_CLASS,
        })
      );
    });

    const darkRects = getRenderedRects();
    const expectedDarkBg = resolveHighlightBucket(FINGERPRINT_HIGHLIGHT_CLASS, 0).darkBg;
    assert.equal(darkRects.length, 3);
    for (const r of darkRects) {
      assert.equal(r.bg, expectedDarkBg);
    }

    // 3) البحث النصي العادي يحتفظ بتعزيز العرض الضيق وتلوين المصطلحات المتعددة دون أي تأثر
    dom.doc.documentElement.classList.remove('dark');
    dom.doc.documentElement.removeAttribute('data-theme');
    await act(async () => {
      root.render(
        React.createElement(HighlightedQuranText, {
          text: sampleText,
          spans: [
            { rawStart: 4, rawEnd: 5, term: 'ت1', termIndex: 0 }, // ضيق 3px
            { rawStart: 6, rawEnd: 8, term: 'ت2', termIndex: 1 }, // مصطلح ثانٍ بلون مختلف
          ],
        })
      );
    });

    const searchRects = getRenderedRects();
    assert.equal(searchRects.length, 2);
    const narrowSearch = searchRects.find(r => r.start === 4);
    const secondTermSearch = searchRects.find(r => r.start === 6);
    assert.equal(
      narrowSearch?.bg,
      resolveNarrowHighlightBg(resolveHighlightBucket(undefined, 0), false),
      'البحث النصي الضيق يحتفظ بتعزيز التباين الأصلي'
    );
    assert.equal(
      secondTermSearch?.bg,
      resolveHighlightBucket(undefined, 1).lightBg,
      'المصطلح الثاني في البحث النصي يحتفظ بلونه المستقل'
    );
  } finally {
    dom.doc.createRange = savedCreateRange;
    await act(async () => {
      root.unmount();
    });
    dom.restore();
  }
});

test('14. تغطية الحالات القرآنية الدقيقة للّام والألف (ألف الوصل، الصفر المستدير، تنوين الميم، إمالة ورش، تعدد اللامات)', () => {
  const edgeCases: Array<{
    corpus: QuranSurahCorpus[];
    surah: number;
    fragment: string;
    label: string;
  }> = [
    { corpus: HAFS_CORPUS, surah: 3, fragment: 'لَٱنفَضُّوا۟', label: 'حفص 3:159 (ل + ألف وصل)' },
    { corpus: HAFS_CORPUS, surah: 3, fragment: 'لِلْإِيمَٰنِ', label: 'حفص 3:167 (لِلْإِيمَٰنِ)' },
    { corpus: HAFS_CORPUS, surah: 6, fragment: 'ضَلَٰلٍ', label: 'حفص 6:74' },
    { corpus: HAFS_CORPUS, surah: 76, fragment: 'سَلَٰسِلَا۟', label: 'حفص 76:4 (لا + صفر مستدير)' },
    { corpus: HAFS_CORPUS, surah: 16, fragment: 'ذُلُلًۭا', label: 'حفص 16:69 (تعدد اللامات قبل الألف)' },
    { corpus: HAFS_CORPUS, surah: 93, fragment: 'وَلَلْءَاخِرَةُ', label: 'حفص 93:4 (لامان + همزة على السطر)' },
    { corpus: WARSH_CORPUS, surah: 22, fragment: 'تَوَلّ۪اهُ', label: 'ورش 22:4 (علامة إمالة ورش بين اللام والألف)' },
    { corpus: WARSH_CORPUS, surah: 76, fragment: 'سَلَٰسِلاٗ', label: 'ورش 76:4 (سَلَٰسِلاٗ)' },
  ];

  const displayCombos = [
    { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: false },
    { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: true },
    { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: false },
    { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: true },
  ];

  for (const item of edgeCases) {
    const surah = getSurahCorpus(item.corpus, item.surah);
    const ayah = surah.ayahs.find(a => a.textUthmani.includes(item.fragment));
    assert.ok(ayah, `Expected ayah containing ${item.fragment} in ${item.label}`);
    const raw = ayah.textUthmani;

    const lamSpans = extractCategoryHighlightSpans(raw, 'laam', BASELINE_STANDARD_PROFILE, 'ل');
    const alifSpans = extractCategoryHighlightSpans(raw, 'alif', BASELINE_STANDARD_PROFILE, 'ا');
    const compoundLaamAlifSpans = extractCategoryHighlightSpans(raw, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');

    const compoundStats = analyzeTextWithStandard(raw, COMPOUND_LAAM_ALIF_PROFILE);
    assert.equal(
      compoundLaamAlifSpans.length,
      compoundStats.categoryCounts['laam_alif'] ?? 0,
      `${item.label}: عدد نطاقات laam_alif يجب أن يطابق المحرك`
    );

    for (const opts of displayCombos) {
      const transformed = transformQuranTextForDisplay(raw, opts);
      const mappedLam = lamSpans.map(transformed.mapSpan);
      const mappedAlif = alifSpans.map(transformed.mapSpan);

      const layeredLam = buildLayeredHighlightSpans(transformed.text, mappedLam);
      const layeredAlif = buildLayeredHighlightSpans(transformed.text, mappedAlif);

      assert.ok(layeredLam.length >= 1 && layeredLam.length <= lamSpans.length, `${item.label}: دمج اللامات المتجاورة بأمان`);
      const laamCharTotal = layeredLam.reduce(
        (sum, seg) => sum + Array.from(seg.text).filter(ch => ch === '\u0644').length,
        0
      );
      assert.equal(laamCharTotal, lamSpans.length, `${item.label}: حفظ عدد حروف اللام المظللة`);
      for (const seg of layeredLam) {
        assert.ok(seg.text.startsWith('\u0644'), `${item.label}: شريحة اللام تبدأ بحرف اللام`);
        assert.ok(
          !/[\u0627\u0623\u0625\u0622\u0671\u0672\u0673]/.test(seg.text),
          `${item.label}: شريحة اللام لا تبتلع الألف التالية`
        );
      }
      for (const l of layeredLam) {
        for (const a of layeredAlif) {
          assert.ok(l.end <= a.start || a.end <= l.start, `${item.label}: فصل تام بين اللام والألف`);
        }
      }
    }
  }
});

