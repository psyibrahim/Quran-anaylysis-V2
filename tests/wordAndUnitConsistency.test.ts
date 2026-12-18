import test from 'node:test';
import assert from 'node:assert/strict';
import kufiCorpusData from '../src/data/quranCorpus.json';
import kufiSurahsData from '../src/data/surahs_fatihah.json';
import kufiStatsData from '../src/data/letterStats_fatihah.json';
import kufiMacroData from '../src/data/macroStats_fatihah.json';
import pureSurahsData from '../src/data/surahs_pure.json';
import pureStatsData from '../src/data/letterStats_pure.json';
import pureMacroData from '../src/data/macroStats_pure.json';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import madaniSurahsData from '../src/data/madani/surahs_madani.json';
import madaniStatsData from '../src/data/madani/letterStats_madani.json';
import madaniMacroData from '../src/data/madani/macroStats_madani.json';
import {
  LetterStatsData,
  MacroStatsData,
  SurahData
} from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  QuranSurahCorpus,
  StatisticalStandardProfile,
  computeStatisticalProfileHash,
  isGenuineArabicWordToken,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnits,
  tokenizeStatisticalUnitsDetailed,
  tokenizeWordsWithStandard
} from '../src/utils/statisticalStandardsEngine';
import {
  clearStandardsIntegrationCache,
  getEffectiveSurahsAndStats
} from '../src/utils/statisticalStandardsIntegration';
import { analyzeSurahVerseHeatmap } from '../src/utils/verseHeatmapAnalysis';

const kufiCorpus = kufiCorpusData as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsData as SurahData[];
const kufiStats = kufiStatsData as LetterStatsData;
const kufiMacro = kufiMacroData as MacroStatsData;

const pureSurahs = pureSurahsData as SurahData[];
const pureStats = pureStatsData as LetterStatsData;
const pureMacro = pureMacroData as MacroStatsData;

const madaniCorpus = madaniCorpusData as QuranSurahCorpus[];
const madaniSurahs = madaniSurahsData as SurahData[];
const madaniStats = madaniStatsData as LetterStatsData;
const madaniMacro = madaniMacroData as MacroStatsData;

const CLITIC_PROFILE: StatisticalStandardProfile = (() => {
  const base: Omit<StatisticalStandardProfile, 'hash'> = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_morphological_clitics_consistency',
    name: 'معيار فصل السوابق الاختباري',
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics'
    }
  };
  return { ...base, hash: computeStatisticalProfileHash(base) };
})();

test('1. Standalone waqf exclusion vs genuine words in Hafs and Warsh', () => {
  assert.equal(isGenuineArabicWordToken('ۚ'), false);
  assert.equal(isGenuineArabicWordToken('ۖ'), false);
  assert.equal(isGenuineArabicWordToken('۞'), false);
  assert.equal(isGenuineArabicWordToken('۩'), false);
  assert.equal(isGenuineArabicWordToken('بِالْغَيْبِۖ'), true);

  let kufiOriginal = 0;
  let kufiUnitsWs = 0;
  let kufiUnitsClitics = 0;
  for (const s of kufiCorpus) {
    for (const a of s.ayahs) {
      kufiOriginal += tokenizeOriginalQuranWords(a.textUthmani).length;
      kufiUnitsWs += tokenizeStatisticalUnits(a.textUthmani, BASELINE_STANDARD_PROFILE).length;
      kufiUnitsClitics += tokenizeStatisticalUnits(a.textUthmani, CLITIC_PROFILE).length;
    }
  }
  assert.equal(kufiOriginal, 77430);
  assert.equal(kufiUnitsWs, 77430);
  assert.equal(kufiUnitsClitics, 80044);

  let madaniOriginal = 0;
  let madaniUnitsWs = 0;
  let madaniUnitsClitics = 0;
  for (const s of madaniCorpus) {
    for (const a of s.ayahs) {
      madaniOriginal += tokenizeOriginalQuranWords(a.textUthmani).length;
      madaniUnitsWs += tokenizeStatisticalUnits(a.textUthmani, BASELINE_STANDARD_PROFILE).length;
      madaniUnitsClitics += tokenizeStatisticalUnits(a.textUthmani, CLITIC_PROFILE).length;
    }
  }
  assert.equal(madaniOriginal, 77425);
  assert.equal(madaniUnitsWs, 77425);
  assert.equal(madaniUnitsClitics, 80039);
});

test('2. Attached waqf marks in Warsh are preserved and never counted as extra units', () => {
  const attachedSample = 'يُومِنُونَ بِالْغَيْبِۖ وَيُقِيمُونَ';
  const original = tokenizeOriginalQuranWords(attachedSample);
  const units = tokenizeStatisticalUnitsDetailed(attachedSample, CLITIC_PROFILE);

  assert.deepEqual(original, ['يُومِنُونَ', 'بِالْغَيْبِۖ', 'وَيُقِيمُونَ']);
  assert.deepEqual(
    units.map(u => [u.text, u.isDetachedPrefix]),
    [
      ['يُومِنُونَ', false],
      ['بِ', true],
      ['الْغَيْبِۖ', false],
      ['وَيُقِيمُونَ', false]
    ]
  );

  // Al-Baqarah verse 2:2-like phrase with standalone waqf + attached waqf mix (5 original words -> 6 analytical units)
  const phraseWithStandalone = 'لَا رَيْبَۛ فِيهِۛ هُدٗى ۚ لِّلْمُتَّقِينَ';
  assert.equal(tokenizeOriginalQuranWords(phraseWithStandalone).length, 5);
  assert.equal(tokenizeStatisticalUnits(phraseWithStandalone, CLITIC_PROFILE).length, 6);
});

test('3. Detailed provenance separates وَبِٱلْوَٰلِدَيْنِ into 3 units, 2 prefixes, 1 lexical item', () => {
  const tokens = tokenizeStatisticalUnitsDetailed('وَبِٱلْوَٰلِدَيْنِ إِحْسَٰنًا ۚ', CLITIC_PROFILE);
  assert.deepEqual(tokens, [
    { text: 'وَ', isDetachedPrefix: true, splitKind: 'morphological_clitic' },
    { text: 'بِ', isDetachedPrefix: true, splitKind: 'morphological_clitic' },
    { text: 'ٱلْوَٰلِدَيْنِ', isDetachedPrefix: false, splitKind: undefined },
    { text: 'إِحْسَٰنًا', isDetachedPrefix: false, splitKind: undefined }
  ]);
});

test('4. getEffectiveSurahsAndStats preserves original totalWords and shortest/longest wordCount across Hafs & Warsh', () => {
  clearStandardsIntegrationCache();

  // Hafs under INDEPENDENT_HAMZA_PROFILE (whitespace)
  const kufiHamza = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    INDEPENDENT_HAMZA_PROFILE,
    'kufi',
    kufiMacro
  );
  assert.equal(kufiHamza.isDynamic, true);
  assert.equal(kufiHamza.macroStats.totalQuranWords, 77430);
  assert.equal(kufiHamza.macroStats.totalQuranAnalyticalUnits, 77430);
  assert.equal(kufiHamza.surahs[1].totalWords, 6116);
  assert.equal(kufiHamza.surahs[1].totalAnalyticalUnits, 6116);
  assert.equal(kufiHamza.surahs[1].ayahs.shortestAyah.wordCount, 1);
  assert.equal(kufiHamza.surahs[1].ayahs.longestAyah.wordCount, 128);

  // Hafs under morphological_clitics
  const kufiClitics = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    CLITIC_PROFILE,
    'kufi',
    kufiMacro
  );
  assert.equal(kufiClitics.isDynamic, true);
  assert.equal(kufiClitics.macroStats.totalQuranWords, 77430);
  assert.equal(kufiClitics.macroStats.totalQuranAnalyticalUnits, 80044);
  assert.equal(kufiClitics.macroStats.totalQuranChars, 325754);

  const baqarah = kufiClitics.surahs[1];
  assert.equal(baqarah.totalWords, 6116);
  assert.equal(baqarah.totalAnalyticalUnits, 6383);
  assert.equal(baqarah.avgAyahLengthWords, kufiSurahs[1].avgAyahLengthWords);
  assert.equal(baqarah.avgAyahLengthAnalyticalUnits, Number((6383 / 286).toFixed(2)));
  assert.equal(baqarah.avgWordLength, kufiSurahs[1].avgWordLength);
  assert.equal(baqarah.avgAnalyticalUnitLength, Number((baqarah.totalChars / 6383).toFixed(2)));
  assert.equal(baqarah.ayahs.shortestAyah.wordCount, 1);
  assert.equal(baqarah.ayahs.shortestAyah.analyticalUnitCount, 1);
  assert.equal(baqarah.ayahs.longestAyah.wordCount, 128);
  assert.equal(baqarah.ayahs.longestAyah.analyticalUnitCount, 132);

  // Every surah across Hafs retains exact original totalWords
  for (let i = 0; i < 114; i++) {
    assert.equal(kufiClitics.surahs[i].totalWords, kufiSurahs[i].totalWords, `Hafs Surah ${i + 1} totalWords altered`);
  }

  // Hafs Pure keeps 77,426 original words
  const pureClitics = getEffectiveSurahsAndStats(
    kufiCorpus,
    pureSurahs,
    pureStats,
    CLITIC_PROFILE,
    'kufi',
    pureMacro
  );
  assert.equal(pureClitics.macroStats.totalQuranWords, 77426);
  assert.equal(pureClitics.surahs[0].totalWords, 25);

  // Warsh under morphological_clitics
  const madaniClitics = getEffectiveSurahsAndStats(
    madaniCorpus,
    madaniSurahs,
    madaniStats,
    CLITIC_PROFILE,
    'madani',
    madaniMacro
  );
  assert.equal(madaniClitics.macroStats.totalQuranWords, 77425);
  assert.equal(madaniClitics.macroStats.totalQuranAnalyticalUnits, 80039);
  assert.equal(madaniClitics.macroStats.totalQuranChars, 325242);
  for (let i = 0; i < 114; i++) {
    assert.equal(madaniClitics.surahs[i].totalWords, madaniSurahs[i].totalWords, `Warsh Surah ${i + 1} totalWords altered`);
  }
});

test('5. Qiraat comparison: Surah 9 and Surah 61 word/unit accounting in Hafs vs Warsh', () => {
  clearStandardsIntegrationCache();
  const kufiClitics = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahs, kufiStats, CLITIC_PROFILE, 'kufi', kufiMacro);
  const madaniClitics = getEffectiveSurahsAndStats(madaniCorpus, madaniSurahs, madaniStats, CLITIC_PROFILE, 'madani', madaniMacro);

  // Surah 9 At-Tawbah & Surah 61 As-Saff preserve Mushaf word difference (+5 overall: 77,430 vs 77,425)
  assert.equal(
    kufiClitics.macroStats.totalQuranWords - madaniClitics.macroStats.totalQuranWords,
    5
  );
  assert.equal(kufiClitics.surahs[8].totalWords, kufiSurahs[8].totalWords);
  assert.equal(madaniClitics.surahs[8].totalWords, madaniSurahs[8].totalWords);
  assert.equal(kufiClitics.surahs[60].totalWords, kufiSurahs[60].totalWords);
  assert.equal(madaniClitics.surahs[60].totalWords, madaniSurahs[60].totalWords);
});

test('6. Cache isolation: mutating tokenizationStrategy on baseline-id profile does not collide with baseline cache', () => {
  clearStandardsIntegrationCache();

  const baselineEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    BASELINE_STANDARD_PROFILE,
    'kufi',
    kufiMacro
  );
  assert.equal(baselineEff.isDynamic, false);

  const mutatedIdClone: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics'
    }
  };
  const cliticEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    mutatedIdClone,
    'kufi',
    kufiMacro
  );
  assert.equal(cliticEff.isDynamic, true);
  assert.equal(cliticEff.macroStats.totalQuranAnalyticalUnits, 80044);

  // Re-check baseline untouched
  const baselineAgain = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    BASELINE_STANDARD_PROFILE,
    'kufi',
    kufiMacro
  );
  assert.equal(baselineAgain.isDynamic, false);
});

test('7. VerseHeatmap separates analytical units from lexical vocabulary and excludes waqf marks', () => {
  const baqarahAyahs = kufiCorpus[1].ayahs;

  const hmWs = analyzeSurahVerseHeatmap(baqarahAyahs, 'wordCount', BASELINE_STANDARD_PROFILE);
  assert.equal(hmWs.totalWords, 6116);
  assert.equal(hmWs.totalAnalyticalUnits, 6116);
  assert.equal(hmWs.detachedPrefixesCount, 0);
  assert.equal(hmWs.uniqueVocabularyCount, 2281);

  const ayah282Ws = hmWs.items.find(i => i.verseNumber === 282)!;
  assert.equal(ayah282Ws.wordCount, 128);
  assert.equal(ayah282Ws.analyticalUnitCount, 128);
  assert.equal(ayah282Ws.metricValue, 128);

  // Under morphological_clitics
  const hmClitics = analyzeSurahVerseHeatmap(baqarahAyahs, 'wordCount', CLITIC_PROFILE);
  assert.equal(hmClitics.totalWords, 6116);
  assert.equal(hmClitics.totalAnalyticalUnits, 6383);
  assert.equal(hmClitics.detachedPrefixesCount, 267);
  assert.equal(hmClitics.uniqueVocabularyCount, 2228);

  const ayah282Cl = hmClitics.items.find(i => i.verseNumber === 282)!;
  assert.equal(ayah282Cl.wordCount, 128);
  assert.equal(ayah282Cl.analyticalUnitCount, 132);
  assert.equal(ayah282Cl.detachedPrefixesCount, 4);
  assert.equal(ayah282Cl.metricValue, 132);

  // Detached clitic prefixes must NEVER enter topKeywords across any of the 114 surahs
  const singlePrefixChars = new Set(['و', 'ف', 'ب', 'ل', 'ك']);
  for (const surah of kufiCorpus) {
    const res = analyzeSurahVerseHeatmap(surah.ayahs, 'wordCount', CLITIC_PROFILE);
    for (const kw of res.topKeywords) {
      assert.ok(kw.clean.length > 0, `Empty keyword in surah ${surah.number}`);
      assert.equal(
        singlePrefixChars.has(kw.clean),
        false,
        `Detached functional prefix "${kw.clean}" leaked into topKeywords of surah ${surah.number}`
      );
    }
  }

  // Standalone waqf marks must NOT inflate uniqueWordsCount, frequencyScore, or rareWordsCount
  const syntheticAyahs = [
    {
      numberInSurah: 1,
      numberInQuran: 1,
      textUthmani: 'وَبِٱلْوَٰلِدَيْنِ ۚ إِحْسَٰنًا ۖ',
      textSimple: 'وبالوالدين احسانا',
      juz: 1,
      page: 1
    }
  ];
  const synRes = analyzeSurahVerseHeatmap(syntheticAyahs, 'wordCount', CLITIC_PROFILE);
  assert.equal(synRes.totalWords, 2);
  assert.equal(synRes.totalAnalyticalUnits, 4);
  assert.equal(synRes.detachedPrefixesCount, 2);
  assert.equal(synRes.uniqueVocabularyCount, 2);
  assert.equal(synRes.items[0].uniqueWordsCount, 2);
  assert.equal(synRes.items[0].frequencyScore, 2);
  assert.equal(synRes.items[0].rareWordsCount, 2);
  assert.equal(synRes.items[0].avgFrequencyScore, 1);
  assert.deepEqual(
    synRes.items[0].words.map(w => ({
      raw: w.raw,
      isDetachedPrefix: w.isDetachedPrefix,
      countInSurah: w.countInSurah,
      isHapax: w.isHapax
    })),
    [
      { raw: 'وَ', isDetachedPrefix: true, countInSurah: 0, isHapax: false },
      { raw: 'بِ', isDetachedPrefix: true, countInSurah: 0, isHapax: false },
      { raw: 'ٱلْوَٰلِدَيْنِ', isDetachedPrefix: false, countInSurah: 1, isHapax: true },
      { raw: 'إِحْسَٰنًا', isDetachedPrefix: false, countInSurah: 1, isHapax: true }
    ]
  );
});

test('8. Existing tokenizeWordsWithStandard contract remains untouched', () => {
  assert.deepEqual(
    tokenizeWordsWithStandard('وَبِٱلْوَٰلِدَيْنِ ۚ', CLITIC_PROFILE),
    ['وَ', 'بِ', 'ٱلْوَٰلِدَيْنِ', 'ۚ']
  );
});
