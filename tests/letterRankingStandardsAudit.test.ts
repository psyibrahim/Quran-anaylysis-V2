/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Verification Test Suite for Letter Frequency Ranking under Statistical Standards
 * قسم: القيم القصوى للحروف — دليل الـ28 حرفاً وأعلى وأدنى السور
 * العنصر: ترتيب الحروف الأكثر شيوعاً في القرآن
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  getTerminalCategories,
  StatisticalStandardProfile
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  computeRankedCategoriesByStandard
} from '../src/utils/statisticalStandardsIntegration';
import quranCorpusKufiRaw from '../src/data/quranCorpus.json';
import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import letterStatsFatihahRaw from '../src/data/letterStats_fatihah.json';
import { SurahData, LetterStatsData, QuranSurahCorpus } from '../src/types';

describe('Letter Frequency Ranking by Active Statistical Standard Audit', () => {

  const corpus = quranCorpusKufiRaw as unknown as QuranSurahCorpus[];
  const surahs = surahsFatihahRaw as unknown as SurahData[];
  const letterStats = letterStatsFatihahRaw as unknown as LetterStatsData;

  test('1. Canonical Standard (المعيار الكانوني): strictly descending, 28 categories, sum = 325,754', () => {
    const profile = BASELINE_STANDARD_PROFILE;
    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, profile, 'kufi');
    const ranking = computeRankedCategoriesByStandard(profile, effective.letterStats, effective.surahs);

    assert.equal(ranking.items.length, 28, 'Must have exactly 28 terminal categories');
    assert.equal(ranking.totalUnits, 325754, 'Total units must equal 325,754 in canonical standard');

    // Verify descending order
    for (let i = 0; i < ranking.items.length - 1; i++) {
      const current = ranking.items[i];
      const next = ranking.items[i + 1];
      assert.ok(
        current.count >= next.count,
        `Item at index ${i} (${current.symbol}: ${current.count}) must be >= index ${i + 1} (${next.symbol}: ${next.count})`
      );
    }

    // Top letter must be Alif ('ا')
    assert.equal(ranking.items[0].symbol, 'ا');
    assert.equal(ranking.items[0].count, 55714);
    assert.equal(ranking.items[1].symbol, 'ل');
    assert.equal(ranking.items[1].count, 38102);

    // Sum of occurrences must equal totalUnits
    const sum = ranking.items.reduce((acc, item) => acc + item.count, 0);
    assert.equal(sum, 325754);
  });

  test('2. Archaic Dotless Standard (معيار الفئات غير المنقوطة): 18 categories, sum = 321,687, non-canonical symbols', () => {
    const profile = DOTLESS_CATEGORIES_PROFILE;
    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, profile, 'kufi');
    const ranking = computeRankedCategoriesByStandard(profile, effective.letterStats, effective.surahs);

    assert.equal(ranking.items.length, 18, 'Must have exactly 18 terminal categories');
    assert.equal(ranking.totalUnits, 321687, 'Total units must equal 321,687 (325,754 - 4,067 composite laam-alif units)');

    // Verify descending order
    for (let i = 0; i < ranking.items.length - 1; i++) {
      const current = ranking.items[i];
      const next = ranking.items[i + 1];
      assert.ok(
        current.count >= next.count,
        `Item at index ${i} (${current.symbol}: ${current.count}) must be >= index ${i + 1} (${next.symbol}: ${next.count})`
      );
    }

    // Must include dotless symbols like 'ٮ', 'ڡ', 'لا', 'ى'
    const symbols = ranking.items.map(i => i.symbol);
    assert.ok(symbols.includes('ٮ'), 'Must include dotless baa (ٮ)');
    assert.ok(symbols.includes('ڡ'), 'Must include dotless faa (ڡ)');
    assert.ok(symbols.includes('لا'), 'Must include composite laam-alif (لا)');
    assert.ok(symbols.includes('ى'), 'Must include dotless yaa (ى)');

    // Check labels reflect dotless names
    const baaDotless = ranking.items.find(i => i.symbol === 'ٮ');
    assert.ok(baaDotless, 'Baa dotless must exist');
    assert.ok(baaDotless.label.includes('بلا نقطة') || baaDotless.label.includes('غير المنقوطة') || baaDotless.label.includes('ٮ'));

    // Sum must match
    const sum = ranking.items.reduce((acc, item) => acc + item.count, 0);
    assert.equal(sum, 321687);
  });

  test('3. Hamza by Seat Standard (معيار الهمزة بحسب المقعد): 29 categories, standalone hamza isolated, sum = 325,754', () => {
    const profile = HAMZA_BY_SEAT_PROFILE;
    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, profile, 'kufi');
    const ranking = computeRankedCategoriesByStandard(profile, effective.letterStats, effective.surahs);

    assert.equal(ranking.items.length, 29, 'Must have exactly 29 terminal categories');
    assert.equal(ranking.totalUnits, 325754, 'Total units must equal 325,754');

    // Verify descending order
    for (let i = 0; i < ranking.items.length - 1; i++) {
      const current = ranking.items[i];
      const next = ranking.items[i + 1];
      assert.ok(
        current.count >= next.count,
        `Item at index ${i} (${current.symbol}: ${current.count}) must be >= index ${i + 1} (${next.symbol}: ${next.count})`
      );
    }

    // Standalone hamza 'ء' must be present
    const hamza = ranking.items.find(i => i.symbol === 'ء');
    assert.ok(hamza, 'Must include standalone hamza');
    assert.ok(hamza.count > 0, 'Standalone hamza must have non-zero count');

    const sum = ranking.items.reduce((acc, item) => acc + item.count, 0);
    assert.equal(sum, 325754);
  });

  test('4. Independent Special Categories Standard (معيار استقلال الفئات الخاصة): 31 categories, sum = 325,754', () => {
    const profile = INDEPENDENT_SPECIAL_CATEGORIES_PROFILE;
    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, profile, 'kufi');
    const ranking = computeRankedCategoriesByStandard(profile, effective.letterStats, effective.surahs);

    assert.equal(ranking.items.length, 31, 'Must have exactly 31 terminal categories');
    assert.equal(ranking.totalUnits, 325754, 'Total units must equal 325,754');

    // Verify descending order
    for (let i = 0; i < ranking.items.length - 1; i++) {
      const current = ranking.items[i];
      const next = ranking.items[i + 1];
      assert.ok(current.count >= next.count);
    }

    const symbols = ranking.items.map(i => i.symbol);
    assert.ok(symbols.includes('ء'), 'Must include hamza (ء)');
    assert.ok(symbols.includes('ة'), 'Must include taa marbuta (ة)');
    assert.ok(symbols.includes('ى'), 'Must include alif maqsura (ى)');

    const sum = ranking.items.reduce((acc, item) => acc + item.count, 0);
    assert.equal(sum, 325754);
  });

  test('5. Compound Laam-Alif Standard (معيار اللام ألف): 29 categories, sum = 321,687', () => {
    const profile = COMPOUND_LAAM_ALIF_PROFILE;
    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, profile, 'kufi');
    const ranking = computeRankedCategoriesByStandard(profile, effective.letterStats, effective.surahs);

    assert.equal(ranking.items.length, 29, 'Must have exactly 29 terminal categories');
    assert.equal(ranking.totalUnits, 321687, 'Total units must equal 321,687');

    // Verify descending order
    for (let i = 0; i < ranking.items.length - 1; i++) {
      const current = ranking.items[i];
      const next = ranking.items[i + 1];
      assert.ok(current.count >= next.count);
    }

    const laamAlif = ranking.items.find(i => i.symbol === 'لا');
    assert.ok(laamAlif, 'Must include composite Laam-Alif (لا)');
    assert.equal(laamAlif.count, 4067, 'Composite Laam-Alif must have 4,067 occurrences');

    const sum = ranking.items.reduce((acc, item) => acc + item.count, 0);
    assert.equal(sum, 321687);
  });

  test('6. Zero-frequency categories handling: placed strictly at the end of ranking', () => {
    // Construct a custom profile that defines a zero-occurrence category
    const customWithZero: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      id: 'custom_zero_cat_profile',
      categories: [
        ...BASELINE_STANDARD_PROFILE.categories,
        { id: 'zero_cat', label: 'فئة منعدمة', symbol: 'ظّ', orderIndex: 100, isCustom: true }
      ]
    };

    const effective = getEffectiveSurahsAndStats(corpus, surahs, letterStats, BASELINE_STANDARD_PROFILE, 'kufi');
    const ranking = computeRankedCategoriesByStandard(customWithZero, effective.letterStats, effective.surahs);

    assert.equal(ranking.items.length, 29, 'Must have 29 categories including zero cat');

    // The zero category must be at the very end
    const lastItem = ranking.items[ranking.items.length - 1];
    assert.equal(lastItem.symbol, 'ظّ');
    assert.equal(lastItem.count, 0);
    assert.equal(lastItem.isZero, true);
    assert.equal(lastItem.rank, 29);
  });

  test('7. Deterministic tie-breaking: equal frequencies resolved stably and consistently', () => {
    // Construct a mock profile with two categories with the exact same count
    const customTied: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      id: 'custom_tied_profile',
      categories: [
        { id: 'cat_alpha', label: 'فئة ألفا', symbol: 'α', orderIndex: 1, isCustom: true },
        { id: 'cat_beta', label: 'فئة بيتا', symbol: 'β', orderIndex: 2, isCustom: true }
      ]
    };

    const mockStats: LetterStatsData = {
      letters: ['α', 'β'],
      letterNames: { 'α': 'فئة ألفا', 'β': 'فئة بيتا' },
      globalStats: {
        'α': { letter: 'α', name: 'فئة ألفا', totalOccurrences: 50, percentage: 50, maxSurah: {} as any, minSurah: {} as any, surahsWithZero: [], surahsWithZeroCount: 0 },
        'β': { letter: 'β', name: 'فئة بيتا', totalOccurrences: 50, percentage: 50, maxSurah: {} as any, minSurah: {} as any, surahsWithZero: [], surahsWithZeroCount: 0 }
      }
    };

    const ranking1 = computeRankedCategoriesByStandard(customTied, mockStats);
    const ranking2 = computeRankedCategoriesByStandard(customTied, mockStats);

    assert.deepEqual(
      ranking1.symbolsDescending,
      ranking2.symbolsDescending,
      'Tie breaking must be 100% deterministic and reproducible across calls'
    );
    assert.equal(ranking1.symbolsDescending[0], 'α', 'orderIndex: 1 must come before orderIndex: 2');
    assert.equal(ranking1.symbolsDescending[1], 'β');
  });

  test('8. Dynamic responsiveness: counts and symbols change immediately on standard switch', () => {
    // Switch between Baseline -> Dotless -> Compound Laam-Alif
    const resBaseline = computeRankedCategoriesByStandard(
      BASELINE_STANDARD_PROFILE,
      getEffectiveSurahsAndStats(corpus, surahs, letterStats, BASELINE_STANDARD_PROFILE, 'kufi').letterStats
    );

    const resDotless = computeRankedCategoriesByStandard(
      DOTLESS_CATEGORIES_PROFILE,
      getEffectiveSurahsAndStats(corpus, surahs, letterStats, DOTLESS_CATEGORIES_PROFILE, 'kufi').letterStats
    );

    // Verify lengths differ
    assert.equal(resBaseline.items.length, 28);
    assert.equal(resDotless.items.length, 18);

    // Verify total units differ
    assert.notEqual(resBaseline.totalUnits, resDotless.totalUnits);

    // Verify symbols change
    assert.ok(!resBaseline.symbolsDescending.includes('ٮ'));
    assert.ok(resDotless.symbolsDescending.includes('ٮ'));
  });

});
