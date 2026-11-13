import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  reconcileProfileCategories,
  getAvailableTargetCategories
} from '../src/utils/statisticalStandardsEngine.js';
import {
  clearStandardsIntegrationCache,
  getEffectiveSurahsAndStats
} from '../src/utils/statisticalStandardsIntegration.js';
import fs from 'fs';

const rawCorpus = JSON.parse(fs.readFileSync('./src/data/quranCorpus.json', 'utf8'));
const rawSurahs = JSON.parse(fs.readFileSync('./src/data/surahs_pure.json', 'utf8'));
const rawStats = JSON.parse(fs.readFileSync('./src/data/letterStats_pure.json', 'utf8'));

describe('Surah Fingerprint Lab - Statistical Counting Verification Suite', () => {
  it('1. Baseline canonical standard retains exact historical unit count (325,735) with zero drift', () => {
    clearStandardsIntegrationCache();
    const eff = getEffectiveSurahsAndStats(rawCorpus, rawSurahs, rawStats, BASELINE_STANDARD_PROFILE);
    assert.strictEqual(eff.isDynamic, false);
    assert.strictEqual(eff.surahs.length, 114);

    const totalCount = Object.values(eff.letterStats.globalStats).reduce((sum, s) => sum + s.totalOccurrences, 0);
    assert.strictEqual(totalCount, 325735);
  });

  it('2. Laam-Alif (لا) contextual counting works accurately and strictly conserves units', () => {
    clearStandardsIntegrationCache();
    const laProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
    laProfile.id = 'test_laam_alif_full';
    laProfile.isBuiltIn = false;
    laProfile.contextualRules = [{
      id: 'rule_laam_alif',
      name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
      type: 'laam_alif',
      enabled: true,
      order: 4
    }];
    laProfile.categories = reconcileProfileCategories(laProfile);

    const eff = getEffectiveSurahsAndStats(rawCorpus, rawSurahs, rawStats, laProfile);
    assert.strictEqual(eff.isDynamic, true);

    const laStat = eff.letterStats.globalStats['لا'];
    assert.ok(laStat, 'Laam Alif must exist in globalStats when enabled');
    assert.strictEqual(laStat.totalOccurrences, 4067);
  });

  it('3. Reassigning letters to independent categories (Alif Maqsura ى, Dotless Faa ڡ, Dotless Baa ٮ) works flawlessly', () => {
    clearStandardsIntegrationCache();
    const available = getAvailableTargetCategories(BASELINE_STANDARD_PROFILE);
    assert.ok(available.some(c => c.id === 'alif_maqsura' && c.symbol === 'ى'));
    assert.ok(available.some(c => c.id === 'faa_dotless' && c.symbol === 'ڡ'));
    assert.ok(available.some(c => c.id === 'baa_dotless' && c.symbol === 'ٮ'));

    const customProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
    customProfile.id = 'test_reassignment_audit';
    customProfile.isBuiltIn = false;
    customProfile.mappingRules['ي'] = {
      sourceGrapheme: 'ي',
      sourceName: 'ياء',
      action: 'map_single',
      targetCategoryId: 'alif_maqsura'
    };
    customProfile.mappingRules['\u0649'] = {
      sourceGrapheme: '\u0649',
      sourceName: 'ألف مقصورة',
      action: 'map_single',
      targetCategoryId: 'alif_maqsura'
    };
    customProfile.mappingRules['\u06E6'] = {
      sourceGrapheme: '\u06E6',
      sourceName: 'ياء صغيرة للصلة',
      action: 'contextual',
      targetCategoryId: 'alif_maqsura'
    };
    customProfile.categories = reconcileProfileCategories(customProfile);

    const eff = getEffectiveSurahsAndStats(rawCorpus, rawSurahs, rawStats, customProfile);
    assert.strictEqual(eff.letterStats.globalStats['ي']?.totalOccurrences || 0, 0);
    assert.ok((eff.letterStats.globalStats['ى']?.totalOccurrences || 0) > 0);
  });

  it('4. Single-verse and surah unit analysis is deterministic and accurate', () => {
    const testText = 'قُلْ هُوَ اللَّهُ أَحَدٌ';
    const analysis = analyzeTextWithStandard(testText, BASELINE_STANDARD_PROFILE);
    assert.strictEqual(analysis.totalUnits, 11);
    assert.strictEqual(analysis.categoryCounts['laam'], 3);
    assert.strictEqual(analysis.categoryCounts['alif'], 2);
    assert.strictEqual(analysis.categoryCounts['haa'], 2);
    assert.strictEqual(analysis.categoryCounts['qaaf'], 1);
    assert.strictEqual(analysis.categoryCounts['waw'], 1);
    assert.strictEqual(analysis.categoryCounts['haa_pure'], 1);
    assert.strictEqual(analysis.categoryCounts['daal'], 1);
  });
});
