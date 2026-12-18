/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Test suite for Statistical Standards Library Reorganization & Presets
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  BUILT_IN_PROFILES,
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  getTerminalCategories,
  analyzeTextWithStandard
} from '../src/utils/statisticalStandardsEngine';

describe('Statistical Standards Library Reorganization', () => {

  it('1. Built-in profiles list contains all 8 standards (6 curated + 2 advanced)', () => {
    assert.strictEqual(BUILT_IN_PROFILES.length, 8);
    const ids = BUILT_IN_PROFILES.map(p => p.id);
    assert.ok(ids.includes('preset_baseline_28'));
    assert.ok(ids.includes('preset_dotless_categories'));
    assert.ok(ids.includes('preset_independent_hamza_29'));
    assert.ok(ids.includes('preset_hamza_by_seat'));
    assert.ok(ids.includes('preset_independent_special_categories'));
    assert.ok(ids.includes('preset_compound_laam_alif'));
    assert.ok(ids.includes('preset_unified_alif_family'));
    assert.ok(ids.includes('preset_advanced_phonetic'));
  });

  it('2. Terminal category counts match the scholarly specifications', () => {
    // 1. Baseline
    const baselineTerminals = getTerminalCategories(BASELINE_STANDARD_PROFILE);
    assert.strictEqual(baselineTerminals.length, 28, 'Baseline must have exactly 28 terminal categories');

    // 2. Dotless archaic rasm
    const dotlessTerminals = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    assert.strictEqual(dotlessTerminals.length, 18, 'Dotless rasm with Laam-Alif must have exactly 18 terminal categories');

    // 3. Independent Hamza
    const hamzaTerminals = getTerminalCategories(INDEPENDENT_HAMZA_PROFILE);
    assert.strictEqual(hamzaTerminals.length, 29, 'Independent Hamza must have 29 terminal categories');

    // 4. Hamza by Seat
    const seatTerminals = getTerminalCategories(HAMZA_BY_SEAT_PROFILE);
    assert.strictEqual(seatTerminals.length, 29, 'Hamza by seat must have 29 terminal categories');

    // 5. Independent Special Categories (Taa Marbuta + Alif Maqsura + Hamza)
    const specialTerminals = getTerminalCategories(INDEPENDENT_SPECIAL_CATEGORIES_PROFILE);
    assert.strictEqual(specialTerminals.length, 31, 'Independent special categories must have exactly 31 terminal categories');

    // 6. Compound Laam-Alif
    const laamAlifTerminals = getTerminalCategories(COMPOUND_LAAM_ALIF_PROFILE);
    assert.strictEqual(laamAlifTerminals.length, 29, 'Compound Laam-Alif must have 29 terminal categories');
  });

  it('3. Functional test: preset_independent_special_categories separates ة, ى, ء', () => {
    const text = 'مَٰلِكِ يَؤُودُهُ قُرْءَانٌ هَدَىٰ رَحْمَةٌ';
    const analysis = analyzeTextWithStandard(text, INDEPENDENT_SPECIAL_CATEGORIES_PROFILE);

    // Hamza on line
    assert.ok(analysis.categoryCounts['hamza'] >= 1, 'ء should be counted in hamza category');
    // Alif Maqsura
    assert.ok(analysis.categoryCounts['alif_maqsura'] >= 1, 'ى should be counted in alif_maqsura category');
    // Taa Marbuta
    assert.ok(analysis.categoryCounts['taa_marbuta'] >= 1, 'ة should be counted in taa_marbuta category');

    // In baseline, these would be mapped to alif, yaa, taa
    const baselineAnalysis = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
    assert.strictEqual(baselineAnalysis.categoryCounts['hamza'], undefined);
    assert.strictEqual(baselineAnalysis.categoryCounts['alif_maqsura'], undefined);
    assert.strictEqual(baselineAnalysis.categoryCounts['taa_marbuta'], undefined);
  });

  it('4. Functional test: preset_compound_laam_alif activates laam_alif unit without double-counting', () => {
    const text = 'لَا إِلَٰهَ إِلَّا ٱللَّهُ';
    const analysis = analyzeTextWithStandard(text, COMPOUND_LAAM_ALIF_PROFILE);

    // Must have counted laam_alif units
    assert.ok((analysis.categoryCounts['laam_alif'] || 0) >= 2, 'Should count at least two laam_alif units (لَا and إِلَّا)');

    // Ensure total count is reasonable and does not merge across word boundaries
    const baselineAnalysis = analyzeTextWithStandard(text, BASELINE_STANDARD_PROFILE);
    // Each laam_alif unit replaces 1 laam + 1 alif (2 letters) with 1 compound unit (1 unit)
    const laamAlifCount = analysis.categoryCounts['laam_alif'] || 0;
    assert.strictEqual(analysis.totalUnits + laamAlifCount, baselineAnalysis.totalUnits, 'Units reduction should equal number of compound laam_alif pairs');
  });

  it('5. Zero regression: Baseline standard produces canonical counts without changes', () => {
    const basmalah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const analysis = analyzeTextWithStandard(basmalah, BASELINE_STANDARD_PROFILE);
    assert.strictEqual(analysis.totalUnits, 19, 'Basmalah in canonical baseline must have exactly 19 letters');
  });

});
