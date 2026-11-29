import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { buildHighlightSegments, getSharedSearchEngine, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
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
  assert.ok(readerSource.includes('<HighlightedQuranText text={displayText} spans={displaySpans} />'));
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
