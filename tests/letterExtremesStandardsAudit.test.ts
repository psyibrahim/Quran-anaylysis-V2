/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Verification Test Suite for Letter Extremes (القيم القصوى للحروف)
 * Standard-Dynamic Category Count Audit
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

describe('Letter Extremes Dynamic Category Counts Audit', () => {

  test('1. Canonical Standard (المعيار الكانوني) has exactly 28 terminal categories', () => {
    const categories = getTerminalCategories(BASELINE_STANDARD_PROFILE);
    assert.equal(categories.length, 28, 'Canonical baseline must have exactly 28 terminal categories');
    
    // Symbols check
    const symbols = categories.map(c => c.symbol);
    assert.deepEqual(symbols, [
      'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر',
      'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف',
      'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
    ]);
  });

  test('2. Archaic Dotless Standard (معيار الفئات غير المنقوطة) has exactly 18 terminal categories', () => {
    const categories = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    assert.equal(categories.length, 18, 'Dotless standard must have exactly 18 terminal categories');
    
    const symbols = categories.map(c => c.symbol);
    assert.deepEqual(symbols, [
      'ا', 'ٮ', 'ح', 'د', 'ر', 'س', 'ص', 'ط', 'ع', 'ڡ',
      'ك', 'ل', 'لا', 'م', 'ن', 'ه', 'و', 'ى'
    ]);
  });

  test('3. Hamza by Seat Standard (معيار الهمزة بحسب المقعد) has exactly 29 terminal categories', () => {
    const categories = getTerminalCategories(HAMZA_BY_SEAT_PROFILE);
    assert.equal(categories.length, 29, 'Hamza by seat must have exactly 29 terminal categories');
    
    const symbols = categories.map(c => c.symbol);
    assert.ok(symbols.includes('ء'), 'Hamza by seat must include standalone hamza as category 29');
    assert.equal(symbols.length, 29);
  });

  test('4. Independent Special Categories Standard (معيار استقلال الفئات الخاصة) has exactly 31 terminal categories', () => {
    const categories = getTerminalCategories(INDEPENDENT_SPECIAL_CATEGORIES_PROFILE);
    assert.equal(categories.length, 31, 'Independent special categories must have exactly 31 terminal categories');
    
    const symbols = categories.map(c => c.symbol);
    assert.ok(symbols.includes('ء'), 'Must include hamza');
    assert.ok(symbols.includes('ة'), 'Must include taa marbuta');
    assert.ok(symbols.includes('ى'), 'Must include alif maqsura');
    assert.equal(symbols.length, 31);
  });

  test('5. Compound Laam-Alif Standard (معيار اللام ألف المستقلة) has exactly 29 terminal categories', () => {
    const categories = getTerminalCategories(COMPOUND_LAAM_ALIF_PROFILE);
    assert.equal(categories.length, 29, 'Compound Laam-Alif standard must have exactly 29 terminal categories');
    
    const symbols = categories.map(c => c.symbol);
    assert.ok(symbols.includes('لا'), 'Must include composite Laam-Alif');
    assert.equal(symbols.length, 29);
  });

  test('6. Invariance under Surah Selection (counts reflect standard, not surah occurrences)', () => {
    // Al-Kawthar (Surah 108) only has 10 distinct letters present in text,
    // but the terminal category count of the standard must remain unchanged.
    const profiles: Array<{ profile: StatisticalStandardProfile; expected: number }> = [
      { profile: BASELINE_STANDARD_PROFILE, expected: 28 },
      { profile: DOTLESS_CATEGORIES_PROFILE, expected: 18 },
      { profile: HAMZA_BY_SEAT_PROFILE, expected: 29 },
      { profile: INDEPENDENT_SPECIAL_CATEGORIES_PROFILE, expected: 31 },
      { profile: COMPOUND_LAAM_ALIF_PROFILE, expected: 29 },
    ];

    for (const { profile, expected } of profiles) {
      const cats = getTerminalCategories(profile);
      assert.equal(cats.length, expected, `Category count for ${profile.id} must strictly be ${expected} regardless of surah`);
    }
  });

  test('7. Clean switching between standards and round-trips without cross-contamination', () => {
    // Switch Canonical -> Dotless -> Hamza -> Dotless -> Canonical
    let cats = getTerminalCategories(BASELINE_STANDARD_PROFILE);
    assert.equal(cats.length, 28);

    cats = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    assert.equal(cats.length, 18);

    cats = getTerminalCategories(HAMZA_BY_SEAT_PROFILE);
    assert.equal(cats.length, 29);

    cats = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    assert.equal(cats.length, 18);

    cats = getTerminalCategories(BASELINE_STANDARD_PROFILE);
    assert.equal(cats.length, 28);
  });

  test('8. Zero-frequency categories are retained in terminal categories structure', () => {
    // Even if a category has 0 occurrences in some short surah or context,
    // getTerminalCategories preserves all defined terminal categories.
    const customWithZeroCat: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      id: 'custom_with_zero_cat',
      categories: [
        ...BASELINE_STANDARD_PROFILE.categories,
        { id: 'rare_archaic_category', label: 'فئة نادرة', symbol: 'ظّ', orderIndex: 100, isCustom: true }
      ]
    };
    const cats = getTerminalCategories(customWithZeroCat);
    assert.equal(cats.length, 29, 'New terminal category with zero occurrences is fully preserved');
    assert.ok(cats.some(c => c.id === 'rare_archaic_category'));
  });

});
