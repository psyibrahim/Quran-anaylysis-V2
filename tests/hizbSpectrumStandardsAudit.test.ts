import { describe, it } from 'node:test';
import assert from 'node:assert';
import quranCorpusKufi from '../src/data/quranCorpus.json';
import {
  computeAhzabLetterStats,
  clearAhzabLetterStatsCache
} from '../src/utils/hizbLetterStatsEngine';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  getTerminalCategories
} from '../src/utils/statisticalStandardsEngine';
import { QuranSurahCorpus } from '../src/types';

describe('60 Ahzab Letter & Category Statistical Engine Audit', () => {
  const corpus = quranCorpusKufi as QuranSurahCorpus[];

  it('1. Baseline standard (28 letters): processes all 60 Ahzab and matches exact canonical total 325,754', () => {
    clearAhzabLetterStatsCache();
    const result = computeAhzabLetterStats(corpus, BASELINE_STANDARD_PROFILE, 'kufi');

    assert.strictEqual(result.ahzab.length, 60, 'Must have exactly 60 Ahzab');
    assert.strictEqual(result.totalQuranUnits, 325754, 'Total units must equal 325,754 canonical units');

    // Sum of ahzab units
    const sumAhzabUnits = result.ahzab.reduce((acc, h) => acc + h.totalUnits, 0);
    assert.strictEqual(sumAhzabUnits, 325754, 'Sum of all 60 Ahzab units must match 325,754');

    // Check terminal categories count
    const termCats = getTerminalCategories(BASELINE_STANDARD_PROFILE);
    assert.strictEqual(termCats.length, 28);
    assert.strictEqual(Object.keys(result.categoryStats).length, 28);

    // Verify peaks across Ahzab are NOT restricted to Surah Al-Baqarah (Ahzab 1-5)
    // For example, Alif peaks in Hizb 54, Raa in Hizb 58, Thaa in Hizb 30
    const alifStat = result.categoryStats['ا'];
    assert.ok(alifStat);
    assert.strictEqual(alifStat.totalOccurrences, 55714);
    assert.strictEqual(alifStat.peakCountHizb.hizbNumber, 54, 'Alif peak count is in Hizb 54');
    assert.strictEqual(alifStat.presenceCount, 60, 'Alif is present in all 60 Ahzab');

    const raaStat = result.categoryStats['ر'];
    assert.ok(raaStat);
    assert.strictEqual(raaStat.peakCountHizb.hizbNumber, 58, 'Raa peak count is in Hizb 58');

    const thaaStat = result.categoryStats['ث'];
    assert.ok(thaaStat);
    assert.strictEqual(thaaStat.peakCountHizb.hizbNumber, 30, 'Thaa peak count is in Hizb 30');

    // Verify statistical variance fields exist and are valid numbers
    assert.ok(alifStat.stdDevCount > 0);
    assert.ok(alifStat.cvCount > 0);
    assert.strictEqual(alifStat.hizbCounts.length, 60);
    assert.strictEqual(alifStat.hizbPercentages.length, 60);
  });

  it('2. Dotless standard (18 categories): dynamically adapts to 18 categories and 321,373 units', () => {
    const result = computeAhzabLetterStats(corpus, DOTLESS_CATEGORIES_PROFILE, 'kufi');

    assert.strictEqual(result.ahzab.length, 60);
    assert.strictEqual(result.totalQuranUnits, 321373, 'Must match 321,373 dotless total units');

    const termCats = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    assert.strictEqual(termCats.length, 18, 'Must have exactly 18 terminal categories');
    assert.strictEqual(Object.keys(result.categoryStats).length, 18);

    // Verify dotless Baa shape 'ٮ' is present
    const dotlessBaa = result.categoryStats['ٮ'];
    assert.ok(dotlessBaa, 'Dotless baa ٮ must exist');
    assert.ok(dotlessBaa.totalOccurrences > 0);
    assert.strictEqual(dotlessBaa.presenceCount, 60);
  });

  it('3. Hamza by seat standard (29 categories): properly resolves independent hamza and seat categories across 60 Ahzab', () => {
    const result = computeAhzabLetterStats(corpus, HAMZA_BY_SEAT_PROFILE, 'kufi');

    assert.strictEqual(result.ahzab.length, 60);
    const termCats = getTerminalCategories(HAMZA_BY_SEAT_PROFILE);
    assert.strictEqual(termCats.length, 29);
    assert.strictEqual(Object.keys(result.categoryStats).length, 29);

    const hamzaStat = result.categoryStats['ء'];
    assert.ok(hamzaStat, 'Independent hamza ء must exist');
    assert.ok(hamzaStat.totalOccurrences > 0);
    assert.ok(hamzaStat.peakCountHizb.hizbNumber >= 1 && hamzaStat.peakCountHizb.hizbNumber <= 60);
  });

  it('4. Independent special categories (31 categories): includes dagger alif and taa marbuta across 60 Ahzab', () => {
    const result = computeAhzabLetterStats(corpus, INDEPENDENT_SPECIAL_CATEGORIES_PROFILE, 'kufi');

    assert.strictEqual(result.ahzab.length, 60);
    const termCats = getTerminalCategories(INDEPENDENT_SPECIAL_CATEGORIES_PROFILE);
    assert.strictEqual(termCats.length, 31);
    assert.strictEqual(Object.keys(result.categoryStats).length, 31);

    const alifMaqsuraStat = result.categoryStats['ى'];
    assert.ok(alifMaqsuraStat, 'Alif maqsura ى must exist');
    assert.ok(alifMaqsuraStat.totalOccurrences > 0);

    const taaMarbutaStat = result.categoryStats['ة'];
    assert.ok(taaMarbutaStat, 'Taa marbuta ة must exist');
    assert.ok(taaMarbutaStat.totalOccurrences > 0);
  });

  it('5. Compound Laam-Alif standard (29 categories): includes compound laam-alif symbol لا across 60 Ahzab', () => {
    const result = computeAhzabLetterStats(corpus, COMPOUND_LAAM_ALIF_PROFILE, 'kufi');

    assert.strictEqual(result.ahzab.length, 60);
    const termCats = getTerminalCategories(COMPOUND_LAAM_ALIF_PROFILE);
    assert.strictEqual(termCats.length, 29);
    assert.strictEqual(Object.keys(result.categoryStats).length, 29);

    const lamAlifStat = result.categoryStats['لا'];
    assert.ok(lamAlifStat, 'Compound Laam-Alif must exist');
    assert.ok(lamAlifStat.totalOccurrences > 0);
  });

  it('6. Caching and memoization: repeated calls with same profile return identical cached reference instantly', () => {
    const res1 = computeAhzabLetterStats(corpus, BASELINE_STANDARD_PROFILE, 'kufi');
    const res2 = computeAhzabLetterStats(corpus, BASELINE_STANDARD_PROFILE, 'kufi');
    assert.strictEqual(res1, res2, 'Must return same reference from memory cache');
  });

  it('7. Column top labels: verify exact total occurrences across the entire Quran for categories under active standards', () => {
    // Baseline Standard
    const baselineResult = computeAhzabLetterStats(corpus, BASELINE_STANDARD_PROFILE, 'kufi');
    assert.strictEqual(baselineResult.categoryStats['ا'].totalOccurrences, 55714, 'Alif total in Quran must be 55,714');
    assert.strictEqual(baselineResult.categoryStats['ب'].totalOccurrences, 11491, 'Baa total in Quran must be 11,491');
    assert.strictEqual(baselineResult.categoryStats['ت'].totalOccurrences, 12864, 'Taa total in Quran must be 12,864');
    assert.strictEqual(baselineResult.categoryStats['ث'].totalOccurrences, 1414, 'Thaa total in Quran must be 1,414');
    assert.strictEqual(baselineResult.categoryStats['ظ'].totalOccurrences, 853, 'Zaa total in Quran must be 853');

    // Dotless Standard (18 categories)
    const dotlessResult = computeAhzabLetterStats(corpus, DOTLESS_CATEGORIES_PROFILE, 'kufi');
    assert.strictEqual(dotlessResult.categoryStats['ٮ'].totalOccurrences, 23425, 'Dotless baa shape ٮ total must be 23,425');
    const dotlessSum = Object.values(dotlessResult.categoryStats).reduce((acc, c) => acc + c.totalOccurrences, 0);
    assert.strictEqual(dotlessSum, 321373, 'Sum of all category totals in dotless must match 321,373');
  });
});
