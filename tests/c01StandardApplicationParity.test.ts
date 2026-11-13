/**
 * C-01: Standard Application Parity Suite
 *
 * Principle under test:
 *   The researcher's freedom to reassign letters is preserved (custom profiles),
 *   but the *stored* baseline datasets of BOTH mushafs (Hafs/Kufi and Warsh/Madani)
 *   must be generated with the SAME statistical convention the runtime engine applies,
 *   and comparisons must not mix results computed under different assignments.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  getTerminalCategories,
  StatisticalStandardProfile
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  getEffectiveSimilarityMatrix,
  clearStandardsIntegrationCache,
  clearSimilarityMatrixCache
} from '../src/utils/statisticalStandardsIntegration';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, '..', 'src', 'data');

const corpusKufi = JSON.parse(fs.readFileSync(path.join(dataDir, 'quranCorpus.json'), 'utf8'));
const surahsKufi = JSON.parse(fs.readFileSync(path.join(dataDir, 'surahs_fatihah.json'), 'utf8'));
const statsKufi = JSON.parse(fs.readFileSync(path.join(dataDir, 'letterStats_fatihah.json'), 'utf8'));
const macroKufi = JSON.parse(fs.readFileSync(path.join(dataDir, 'macroStats_fatihah.json'), 'utf8'));

const madaniDir = path.join(dataDir, 'madani');
const corpusMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'quranCorpus_madani.json'), 'utf8'));
const surahsMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'surahs_madani.json'), 'utf8'));
const statsMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'letterStats_madani.json'), 'utf8'));
const macroMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'macroStats_madani.json'), 'utf8'));

const terminalSymbols = getTerminalCategories(BASELINE_STANDARD_PROFILE).map(c => c.symbol);
const categoryIdBySymbol: Record<string, string> = {};
getTerminalCategories(BASELINE_STANDARD_PROFILE).forEach(c => { categoryIdBySymbol[c.symbol] = c.id; });

function engineTotals(corpus: any[], profile: StatisticalStandardProfile) {
  const counts: Record<string, number> = {};
  terminalSymbols.forEach(s => { counts[s] = 0; });
  let total = 0;
  const perSurah = new Map<number, { counts: Record<string, number>; total: number }>();

  for (const surah of corpus) {
    const surahCounts: Record<string, number> = {};
    terminalSymbols.forEach(s => { surahCounts[s] = 0; });
    let surahTotal = 0;
    for (const ayah of surah.ayahs || []) {
      const raw = ayah.textUthmani || ayah.textSimple || '';
      const analysis = analyzeTextWithStandard(raw, profile);
      surahTotal += analysis.totalUnits;
      for (const unit of analysis.units) {
        const sym = terminalSymbols.find(s => categoryIdBySymbol[s] === unit.categoryId);
        if (sym) surahCounts[sym] = (surahCounts[sym] || 0) + 1;
      }
    }
    perSurah.set(surah.number, { counts: surahCounts, total: surahTotal });
    total += surahTotal;
    terminalSymbols.forEach(s => { counts[s] += surahCounts[s]; });
  }
  return { counts, total, perSurah };
}

function storedTotals(stats: any) {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const sym of terminalSymbols) {
    const c = stats.globalStats?.[sym]?.totalOccurrences || 0;
    counts[sym] = c;
    total += c;
  }
  return { counts, total };
}

// A custom profile that keeps the canonical baseline id but changes letter assignment
// (all hamza seats -> alif). This proves the fast path cannot be taken by a look-alike id.
const unifiedAlifCustom: StatisticalStandardProfile = (() => {
  const clone: Omit<StatisticalStandardProfile, 'hash'> = {
    ...BASELINE_STANDARD_PROFILE,
    id: BASELINE_STANDARD_PROFILE.id,
    name: 'اختبار إسناد مخصص (همزات إلى الألف)',
    mappingRules: JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE.mappingRules))
  };
  clone.mappingRules['\u0624'] = { ...clone.mappingRules['\u0624'], sourceGrapheme: '\u0624', action: 'map_single', targetCategoryId: 'alif' };
  clone.mappingRules['\u0626'] = { ...clone.mappingRules['\u0626'], sourceGrapheme: '\u0626', action: 'map_single', targetCategoryId: 'alif' };
  return { ...clone, hash: computeStatisticalProfileHash(clone) };
})();

describe('C-01 Standard Application Parity (Hafs & Warsh)', () => {

  it('1. Stored Hafs (Kufi) letter totals match the engine baseline exactly', () => {
    const engine = engineTotals(corpusKufi, BASELINE_STANDARD_PROFILE);
    const stored = storedTotals(statsKufi);
    assert.strictEqual(stored.total, 325754);
    assert.strictEqual(engine.total, 325754);
    for (const sym of terminalSymbols) {
      assert.strictEqual(stored.counts[sym], engine.counts[sym], `Hafs mismatch for ${sym}`);
    }
  });

  it('2. Stored Warsh (Madani) letter totals match the engine baseline exactly', () => {
    const engine = engineTotals(corpusMadani, BASELINE_STANDARD_PROFILE);
    const stored = storedTotals(statsMadani);
    assert.strictEqual(stored.total, 325242);
    assert.strictEqual(engine.total, 325242);
    for (const sym of terminalSymbols) {
      assert.strictEqual(stored.counts[sym], engine.counts[sym], `Warsh mismatch for ${sym}`);
    }
    assert.strictEqual(stored.counts['ا'], 55177);
    assert.strictEqual(stored.counts['ي'], 25821);
    assert.strictEqual(stored.counts['و'], 25699);
  });

  it('3. Per-surah stored counts match the engine for both mushafs', () => {
    const engineKufi = engineTotals(corpusKufi, BASELINE_STANDARD_PROFILE);
    const engineMadani = engineTotals(corpusMadani, BASELINE_STANDARD_PROFILE);

    for (const surah of surahsKufi) {
      const e = engineKufi.perSurah.get(surah.number)!;
      assert.strictEqual(surah.letters.totalLettersPlain, e.total, `Hafs s${surah.number} total`);
      for (const sym of terminalSymbols) {
        assert.strictEqual(surah.letters.plainCounts[sym] || 0, e.counts[sym] || 0, `Hafs s${surah.number} ${sym}`);
      }
    }

    for (const surah of surahsMadani) {
      const e = engineMadani.perSurah.get(surah.number)!;
      assert.strictEqual(surah.letters.totalLettersPlain, e.total, `Warsh s${surah.number} total`);
      for (const sym of terminalSymbols) {
        assert.strictEqual(surah.letters.plainCounts[sym] || 0, e.counts[sym] || 0, `Warsh s${surah.number} ${sym}`);
      }
    }
  });

  it('4. Baseline fast path is taken for both mushafs (no needless recomputation)', () => {
    clearStandardsIntegrationCache();

    const kufi = getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, BASELINE_STANDARD_PROFILE, 'kufi', macroKufi);
    assert.strictEqual(kufi.isDynamic, false);
    assert.strictEqual(kufi.letterStats.globalStats['ا'].totalOccurrences, 55714);

    const madani = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, BASELINE_STANDARD_PROFILE, 'madani', macroMadani);
    assert.strictEqual(madani.isDynamic, false);
    assert.strictEqual(madani.letterStats.globalStats['ا'].totalOccurrences, 55177);
    assert.strictEqual(madani.macroStats.totalQuranChars, 325242);
  });

  it('5. A custom letter assignment applies symmetrically to BOTH mushafs', () => {
    clearStandardsIntegrationCache();

    // ئ -> alif and ؤ -> alif adds 921 + 706 = 1,627 to Hafs alif
    const kufiCustom = getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, unifiedAlifCustom, 'kufi', macroKufi);
    assert.strictEqual(kufiCustom.isDynamic, true);
    assert.strictEqual(kufiCustom.letterStats.globalStats['ا'].totalOccurrences, 57341);
    assert.strictEqual(kufiCustom.letterStats.globalStats['ي'].totalOccurrences, 25808 - 921);
    assert.strictEqual(kufiCustom.letterStats.globalStats['و'].totalOccurrences, 25705 - 706);

    // Same custom assignment adds 678 + 185 = 863 to Warsh alif
    const madaniCustom = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, unifiedAlifCustom, 'madani', macroMadani);
    assert.strictEqual(madaniCustom.isDynamic, true);
    assert.strictEqual(madaniCustom.letterStats.globalStats['ا'].totalOccurrences, 56040);
    assert.strictEqual(madaniCustom.letterStats.globalStats['ي'].totalOccurrences, 25821 - 678);
    assert.strictEqual(madaniCustom.letterStats.globalStats['و'].totalOccurrences, 25699 - 185);

    // The underlying corpora and stored datasets must never be mutated
    assert.strictEqual(statsKufi.globalStats['ا'].totalOccurrences, 55714);
    assert.strictEqual(statsMadani.globalStats['ا'].totalOccurrences, 55177);
    assert.strictEqual(surahsKufi[1].letters.plainCounts['ا'], 4465);
    assert.strictEqual(surahsMadani[1].letters.plainCounts['ا'], 4425);
  });

  it('6. No cache collision between baseline and look-alike custom profile', () => {
    clearStandardsIntegrationCache();

    const kufiBaseline = getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, BASELINE_STANDARD_PROFILE, 'kufi', macroKufi);
    const kufiCustom = getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, unifiedAlifCustom, 'kufi', macroKufi);
    const madaniBaseline = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, BASELINE_STANDARD_PROFILE, 'madani', macroMadani);
    const madaniCustom = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, unifiedAlifCustom, 'madani', macroMadani);

    assert.strictEqual(kufiBaseline.letterStats.globalStats['ا'].totalOccurrences, 55714);
    assert.strictEqual(kufiCustom.letterStats.globalStats['ا'].totalOccurrences, 57341);
    assert.strictEqual(madaniBaseline.letterStats.globalStats['ا'].totalOccurrences, 55177);
    assert.strictEqual(madaniCustom.letterStats.globalStats['ا'].totalOccurrences, 56040);

    // Re-fetch in mixed order; every result must be identical to its first computation
    assert.strictEqual(
      getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, unifiedAlifCustom, 'madani', macroMadani)
        .letterStats.globalStats['ا'].totalOccurrences,
      56040
    );
    assert.strictEqual(
      getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, BASELINE_STANDARD_PROFILE, 'kufi', macroKufi)
        .letterStats.globalStats['ا'].totalOccurrences,
      55714
    );
    assert.strictEqual(
      getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, unifiedAlifCustom, 'kufi', macroKufi)
        .letterStats.globalStats['ا'].totalOccurrences,
      57341
    );
    assert.strictEqual(
      getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, BASELINE_STANDARD_PROFILE, 'madani', macroMadani)
        .letterStats.globalStats['ا'].totalOccurrences,
      55177
    );
  });

  it('7. Restoring the baseline assignment restores canonical numbers on both mushafs', () => {
    clearStandardsIntegrationCache();

    // Use the custom assignment first, then go back to the canonical baseline
    getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, unifiedAlifCustom, 'kufi', macroKufi);
    getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, unifiedAlifCustom, 'madani', macroMadani);

    const backKufi = getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, BASELINE_STANDARD_PROFILE, 'kufi', macroKufi);
    const backMadani = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, BASELINE_STANDARD_PROFILE, 'madani', macroMadani);

    assert.strictEqual(backKufi.isDynamic, false);
    assert.strictEqual(backMadani.isDynamic, false);
    assert.strictEqual(backKufi.letterStats.globalStats['ا'].totalOccurrences, 55714);
    assert.strictEqual(backMadani.letterStats.globalStats['ا'].totalOccurrences, 55177);
    assert.strictEqual(backKufi.letterStats.globalStats['ي'].totalOccurrences, 25808);
    assert.strictEqual(backMadani.letterStats.globalStats['ي'].totalOccurrences, 25821);
  });

  it('8. A non-baseline assignment changes BOTH mushafs consistently (not only one)', () => {
    const engineKufi = engineTotals(corpusKufi, unifiedAlifCustom);
    const engineMadani = engineTotals(corpusMadani, unifiedAlifCustom);

    const kufi = getEffectiveSurahsAndStats(corpusKufi, surahsKufi, statsKufi, unifiedAlifCustom, 'kufi', macroKufi);
    const madani = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, unifiedAlifCustom, 'madani', macroMadani);

    assert.strictEqual(kufi.letterStats.globalStats['ا'].totalOccurrences, engineKufi.counts['ا']);
    assert.strictEqual(madani.letterStats.globalStats['ا'].totalOccurrences, engineMadani.counts['ا']);
    assert.strictEqual(kufi.macroStats.totalQuranChars, macroKufi.totalQuranChars);
    assert.strictEqual(madani.macroStats.totalQuranChars, macroMadani.totalQuranChars);
  });

  it('9. Similarity matrix fast path rejects a look-alike custom profile (id+e hash, not OR)', () => {
    clearSimilarityMatrixCache();

    const fakeSurahs: any[] = [
      {
        number: 1,
        name: 'سورة اختبار 1',
        totalAyahs: 7,
        totalChars: 100,
        letters: { plainPercentages: { 'ا': 20, 'ي': 10 } }
      },
      {
        number: 2,
        name: 'سورة اختبار 2',
        totalAyahs: 10,
        totalChars: 200,
        letters: { plainPercentages: { 'ا': 10, 'ي': 20 } }
      }
    ];
    const storedMatrix = [[1, 0.5], [0.5, 1]];

    const baseline = getEffectiveSimilarityMatrix(fakeSurahs, storedMatrix, BASELINE_STANDARD_PROFILE, 'kufi');
    assert.strictEqual(baseline, storedMatrix, 'Baseline must reuse the stored matrix');

    const custom = getEffectiveSimilarityMatrix(fakeSurahs, storedMatrix, unifiedAlifCustom, 'kufi');
    assert.notStrictEqual(custom, storedMatrix, 'A look-alike id with a different hash must not reuse the stored matrix');
    assert.strictEqual(custom.length, 2);
    assert.strictEqual(custom[0][0], 1);
    assert.strictEqual(custom[0][1], custom[1][0]);
  });
});
