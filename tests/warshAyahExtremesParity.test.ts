import test from 'node:test';
import assert from 'node:assert/strict';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import madaniSurahsData from '../src/data/madani/surahs_madani.json';
import madaniStatsData from '../src/data/madani/letterStats_madani.json';
import madaniMacroData from '../src/data/madani/macroStats_madani.json';
import kufiCorpusData from '../src/data/quranCorpus.json';
import kufiSurahsData from '../src/data/surahs_fatihah.json';
import kufiStatsData from '../src/data/letterStats_fatihah.json';
import kufiMacroData from '../src/data/macroStats_fatihah.json';
import {
  LetterStatsData,
  MacroStatsData,
  SurahData
} from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  QuranSurahCorpus,
  tokenizeOriginalQuranWords
} from '../src/utils/statisticalStandardsEngine';
import {
  clearStandardsIntegrationCache,
  getEffectiveSurahsAndStats
} from '../src/utils/statisticalStandardsIntegration';

const madaniCorpus = madaniCorpusData as QuranSurahCorpus[];
const madaniSurahs = madaniSurahsData as SurahData[];
const madaniStats = madaniStatsData as LetterStatsData;
const madaniMacro = madaniMacroData as MacroStatsData;

const kufiCorpus = kufiCorpusData as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsData as SurahData[];
const kufiStats = kufiStatsData as LetterStatsData;
const kufiMacro = kufiMacroData as MacroStatsData;

test('Warsh canonical path matches dynamic shortestAyah and longestAyah across all 114 surahs', () => {
  clearStandardsIntegrationCache();

  const madaniCanon = getEffectiveSurahsAndStats(
    madaniCorpus,
    madaniSurahs,
    madaniStats,
    BASELINE_STANDARD_PROFILE,
    'madani',
    madaniMacro
  );
  const madaniDyn = getEffectiveSurahsAndStats(
    madaniCorpus,
    madaniSurahs,
    madaniStats,
    INDEPENDENT_HAMZA_PROFILE,
    'madani',
    madaniMacro
  );

  assert.equal(madaniCanon.isDynamic, false);
  assert.equal(madaniDyn.isDynamic, true);

  let selectionChangedCount = 0;
  for (let i = 0; i < 114; i++) {
    const canon = madaniCanon.surahs[i].ayahs;
    const dyn = madaniDyn.surahs[i].ayahs;
    const raw = madaniSurahs[i].ayahs;

    assert.equal(
      canon.shortestAyah.numberInSurah,
      dyn.shortestAyah.numberInSurah,
      `Surah ${i + 1} shortestAyah numberInSurah mismatch`
    );
    assert.equal(
      canon.shortestAyah.wordCount,
      dyn.shortestAyah.wordCount,
      `Surah ${i + 1} shortestAyah wordCount mismatch`
    );
    assert.equal(
      canon.longestAyah.numberInSurah,
      dyn.longestAyah.numberInSurah,
      `Surah ${i + 1} longestAyah numberInSurah mismatch`
    );
    assert.equal(
      canon.longestAyah.wordCount,
      dyn.longestAyah.wordCount,
      `Surah ${i + 1} longestAyah wordCount mismatch`
    );

    if (
      canon.shortestAyah.numberInSurah !== raw.shortestAyah.numberInSurah ||
      canon.longestAyah.numberInSurah !== raw.longestAyah.numberInSurah
    ) {
      selectionChangedCount++;
    }
  }

  assert.equal(selectionChangedCount, 34);

  // Al-Fatihah (1), Al-Ma'idah (5), Al-Isra (17)
  assert.equal(madaniCanon.surahs[0].ayahs.shortestAyah.numberInSurah, 2);
  assert.equal(madaniCanon.surahs[0].ayahs.shortestAyah.wordCount, 2);
  assert.equal(madaniCanon.surahs[0].ayahs.longestAyah.numberInSurah, 7);
  assert.equal(madaniCanon.surahs[0].ayahs.longestAyah.wordCount, 5);

  assert.equal(madaniCanon.surahs[4].ayahs.shortestAyah.numberInSurah, 1);
  assert.equal(madaniCanon.surahs[4].ayahs.shortestAyah.wordCount, 5);
  assert.equal(madaniCanon.surahs[4].ayahs.longestAyah.numberInSurah, 43);
  assert.equal(madaniCanon.surahs[4].ayahs.longestAyah.wordCount, 67);

  assert.equal(madaniCanon.surahs[16].ayahs.shortestAyah.numberInSurah, 50);
  assert.equal(madaniCanon.surahs[16].ayahs.shortestAyah.wordCount, 5);
  assert.equal(madaniCanon.surahs[16].ayahs.longestAyah.numberInSurah, 97);
  assert.equal(madaniCanon.surahs[16].ayahs.longestAyah.wordCount, 27);

  // All 14 surahs that had ۞ in stored shortest/longest exclude ۞ from wordCount
  const rubSurahNumbers = [5, 17, 30, 31, 33, 42, 46, 59, 66, 72, 73, 74, 88, 100];
  for (const sNum of rubSurahNumbers) {
    const s = madaniCanon.surahs[sNum - 1].ayahs;
    assert.equal(s.shortestAyah.wordCount, tokenizeOriginalQuranWords(s.shortestAyah.textUthmani).length);
    assert.equal(s.longestAyah.wordCount, tokenizeOriginalQuranWords(s.longestAyah.textUthmani).length);
  }
});

test('Hafs canonical results remain completely unchanged', () => {
  clearStandardsIntegrationCache();

  const kufiCanon = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    BASELINE_STANDARD_PROFILE,
    'kufi',
    kufiMacro
  );

  assert.equal(kufiCanon.isDynamic, false);
  for (let i = 0; i < 114; i++) {
    assert.deepEqual(kufiCanon.surahs[i], kufiSurahs[i]);
  }
});
