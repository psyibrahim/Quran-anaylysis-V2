import test from 'node:test';
import assert from 'node:assert/strict';

import kufiSurahsData from '../src/data/surahs_fatihah.json';
import madaniSurahsData from '../src/data/madani/surahs_madani.json';
import kufiLetterStats from '../src/data/letterStats.json';
import madaniLetterStats from '../src/data/madani/letterStats_madani.json';
import kufiCorpus from '../src/data/quranCorpus.json';
import madaniCorpus from '../src/data/madani/quranCorpus_madani.json';

import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  analyzeTextWithStandard,
  getTerminalCategories,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  getEffectiveSimilarityMatrix
} from '../src/utils/statisticalStandardsIntegration';
import {
  calculateVocabularySimilarity,
  getSurahWordFrequencyMap
} from '../src/utils/similarityMetrics';
import {
  SAHABA_CLUSTERS,
  computeClusterStats
} from '../src/data/sahabaClusters';
import type { SurahData, LetterStatsData, QuranSurahCorpus, MushafType } from '../src/types';

function loadCorpus(mushaf: MushafType) {
  return mushaf === 'madani'
    ? {
        surahs: (madaniSurahsData as SurahData[]).map(s => ({ ...s, mushaf: 'madani' as const })),
        letterStats: madaniLetterStats as unknown as LetterStatsData,
        corpus: madaniCorpus as unknown as QuranSurahCorpus[]
      }
    : {
        surahs: (kufiSurahsData as SurahData[]).map(s => ({ ...s, mushaf: 'kufi' as const })),
        letterStats: kufiLetterStats as unknown as LetterStatsData,
        corpus: kufiCorpus as unknown as QuranSurahCorpus[]
      };
}

test('Sahaba Seven Clusters align dynamically with Dotless standard (18 terminal categories, CLR dimensions, dominant categories, and zero phantom keys) across Hafs & Warsh', () => {
  const dotlessSymbols = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE).map(c => c.symbol);
  assert.equal(dotlessSymbols.length, 18, 'Dotless standard must expose exactly 18 terminal categories');
  const dotlessSet = new Set(dotlessSymbols);

  for (const mushaf of ['kufi', 'madani'] as MushafType[]) {
    const { surahs, letterStats, corpus } = loadCorpus(mushaf);

    // 1. Baseline canonical computation
    const baseRes = getEffectiveSurahsAndStats(corpus, surahs, letterStats, BASELINE_STANDARD_PROFILE, mushaf);
    const baseMatrix = getEffectiveSimilarityMatrix(baseRes.surahs, undefined, BASELINE_STANDARD_PROFILE, mushaf);
    assert.equal(baseRes.letterStats.letters.length, 28, `${mushaf} baseline should have 28 categories`);

    const baseStats = SAHABA_CLUSTERS.map(cDef =>
      computeClusterStats(cDef, baseRes.surahs, baseMatrix, mushaf, BASELINE_STANDARD_PROFILE)
    );

    // Verify cluster sizes & structural invariants (7 clusters, Qaf in C6, Al-Fatihah excluded)
    assert.deepEqual(baseStats.map(s => s.totalSurahs), [3, 5, 7, 9, 11, 14, 64]);
    assert.ok(baseStats[5].surahs.some(s => s.number === 50), `${mushaf}: Qaf (50) must be in C6`);
    assert.ok(!baseStats.some(c => c.surahs.some(s => s.number === 1)), `${mushaf}: Al-Fatihah must remain independent`);

    // 2. Switch to Dotless (رسم المصحف العتيق - العد بلا تنقيط)
    const dotlessRes = getEffectiveSurahsAndStats(corpus, surahs, letterStats, DOTLESS_CATEGORIES_PROFILE, mushaf);
    const dotlessMatrix = getEffectiveSimilarityMatrix(dotlessRes.surahs, undefined, DOTLESS_CATEGORIES_PROFILE, mushaf);

    assert.equal(dotlessRes.letterStats.letters.length, 18, `${mushaf} dotless letterStats must have 18 symbols`);
    for (const s of dotlessRes.surahs) {
      const keys = Object.keys(s.letters.plainCounts);
      assert.equal(keys.length, 18, `${mushaf} surah #${s.number} plainCounts must only contain 18 terminal keys, got ${keys.length}`);
      keys.forEach(k => assert.ok(dotlessSet.has(k), `Unexpected non-terminal key '${k}' in ${mushaf} surah #${s.number}`));
    }

    const dotlessStats = SAHABA_CLUSTERS.map(cDef =>
      computeClusterStats(cDef, dotlessRes.surahs, dotlessMatrix, mushaf, DOTLESS_CATEGORIES_PROFILE)
    );

    assert.deepEqual(dotlessStats.map(s => s.totalSurahs), [3, 5, 7, 9, 11, 14, 64]);

    let cohesionChangedCount = 0;
    dotlessStats.forEach((dStat, idx) => {
      const bStat = baseStats[idx];
      assert.equal(dStat.mushaf, mushaf);
      assert.equal(dStat.clrProfile.dimensions, 18, `${mushaf} C${idx + 1} CLR dimensions must equal 18 under Dotless`);
      assert.equal(bStat.clrProfile.dimensions, 28, `${mushaf} C${idx + 1} CLR dimensions must equal 28 under Baseline`);

      // Outlier eligibility rule n >= 10 must remain untouched
      const expectedEligible = dStat.totalSurahs >= 10;
      assert.equal(dStat.clrProfile.isOutlierTestEligible, expectedEligible);

      // Dominant letters must strictly be Dotless terminal symbols (no ب/ت/ث/ق/ي leaks)
      assert.ok(dStat.dominantLetters.length > 0);
      dStat.dominantLetters.forEach(dl => {
        assert.ok(dotlessSet.has(dl.letter), `${mushaf} C${idx + 1} dominant symbol '${dl.letter}' is not a valid Dotless terminal symbol`);
      });

      if (Math.abs(dStat.intraClusterCohesion - bStat.intraClusterCohesion) > 0.001) {
        cohesionChangedCount++;
      }
      assert.notEqual(dStat.clrProfile.maxDistance, bStat.clrProfile.maxDistance, `${mushaf} C${idx + 1} CLR maxDistance must change between 28D and 18D`);
    });
    assert.equal(cohesionChangedCount, 7, `${mushaf}: 1-√JSD cohesion must update across all 7 clusters under Dotless`);

    // Verify exact arithmetic parity of C1 dominant letters against central analyzeTextWithStandard engine
    const c1SurahNums = new Set(SAHABA_CLUSTERS[0].surahNumbers);
    const dotlessCats = getTerminalCategories(DOTLESS_CATEGORIES_PROFILE);
    const directEngineTotals: Record<string, number> = {};
    dotlessCats.forEach(c => { directEngineTotals[c.symbol] = 0; });
    for (const cSurah of corpus) {
      if (!c1SurahNums.has(cSurah.number)) continue;
      for (const ay of cSurah.ayahs) {
        const res = analyzeTextWithStandard(ay.textUthmani || ay.textSimple || '', DOTLESS_CATEGORIES_PROFILE);
        for (const cat of dotlessCats) {
          directEngineTotals[cat.symbol] += res.categoryCounts[cat.id] || 0;
        }
      }
    }
    for (const dl of dotlessStats[0].dominantLetters) {
      assert.equal(
        dl.count,
        directEngineTotals[dl.letter],
        `${mushaf} C1 '${dl.letter}' count (${dl.count}) must exactly equal direct engine sum (${directEngineTotals[dl.letter]})`
      );
    }

    // 3. Roundtrip back to Baseline must yield exact zero-drift numbers (no stale cache pollution)
    const roundtripRes = getEffectiveSurahsAndStats(corpus, surahs, letterStats, BASELINE_STANDARD_PROFILE, mushaf);
    const roundtripMatrix = getEffectiveSimilarityMatrix(roundtripRes.surahs, undefined, BASELINE_STANDARD_PROFILE, mushaf);
    const roundtripStats = SAHABA_CLUSTERS.map(cDef =>
      computeClusterStats(cDef, roundtripRes.surahs, roundtripMatrix, mushaf, BASELINE_STANDARD_PROFILE)
    );
    roundtripStats.forEach((rt, idx) => {
      assert.equal(rt.clrProfile.dimensions, 28);
      assert.equal(rt.intraClusterCohesion, baseStats[idx].intraClusterCohesion);
      assert.equal(rt.clrProfile.maxDistance, baseStats[idx].clrProfile.maxDistance);
      assert.deepEqual(rt.dominantLetters, baseStats[idx].dominantLetters);
    });
  }
});

test('Sahaba cluster stats and similarityMetrics preserve Kufi/Madani separation under Dotless and support Compound Laam-Alif (29D)', () => {
  const kufi = loadCorpus('kufi');
  const madani = loadCorpus('madani');

  const kDot = getEffectiveSurahsAndStats(kufi.corpus, kufi.surahs, kufi.letterStats, DOTLESS_CATEGORIES_PROFILE, 'kufi');
  const mDot = getEffectiveSurahsAndStats(madani.corpus, madani.surahs, madani.letterStats, DOTLESS_CATEGORIES_PROFILE, 'madani');

  const kC7 = computeClusterStats(SAHABA_CLUSTERS[6], kDot.surahs, undefined, 'kufi', DOTLESS_CATEGORIES_PROFILE);
  const mC7 = computeClusterStats(SAHABA_CLUSTERS[6], mDot.surahs, undefined, 'madani', DOTLESS_CATEGORIES_PROFILE);

  assert.equal(kC7.mushaf, 'kufi');
  assert.equal(mC7.mushaf, 'madani');
  // Kufi vs Madani preserve distinct counts / ayahs and distinct JSD/vocabulary results
  assert.notEqual(kC7.totalAyahs, mC7.totalAyahs);
  assert.notEqual(kC7.homogeneityDimensions.letters_jsd.mean, mC7.homogeneityDimensions.letters_jsd.mean);

  // Also test Compound Laam-Alif (29 categories)
  const kLa = getEffectiveSurahsAndStats(kufi.corpus, kufi.surahs, kufi.letterStats, COMPOUND_LAAM_ALIF_PROFILE, 'kufi');
  const kLaC1 = computeClusterStats(SAHABA_CLUSTERS[0], kLa.surahs, undefined, 'kufi', COMPOUND_LAAM_ALIF_PROFILE);
  assert.equal(kLaC1.clrProfile.dimensions, 29);
});

test('Morphological clitic wordRules in activeProfile dynamically update vocabulary Jaccard similarity without detached prefix leakage', () => {
  const kufi = loadCorpus('kufi');
  const cliticProfileBase = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'custom_clitic_test',
    name: 'معيار اختبار فصل اللواصق',
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics' as const
    }
  };
  const cliticProfile = {
    ...cliticProfileBase,
    hash: computeStatisticalProfileHash(cliticProfileBase)
  };

  // Surah 2 Al-Baqarah contains "بِالْغَيْبِ" -> clitic splits off "بِ", retaining stem "الغيب"
  const wsFreq = getSurahWordFrequencyMap(2, 'kufi', undefined, BASELINE_STANDARD_PROFILE);
  const cliticFreq = getSurahWordFrequencyMap(2, 'kufi', undefined, cliticProfile);

  assert.ok((cliticFreq['الغيب'] || 0) > (wsFreq['الغيب'] || 0), 'Clitic splitting should separate prefixed "الغيب" tokens');
  assert.equal(cliticFreq['ب'] || 0, 0, 'Detached prefix "ب" must NOT leak into lexical frequency map');

  const s2 = kufi.surahs.find(s => s.number === 2)!;
  const s3 = kufi.surahs.find(s => s.number === 3)!;

  const baseVocab = calculateVocabularySimilarity(s2, s3, { mushaf: 'kufi', profile: BASELINE_STANDARD_PROFILE });
  const cliticVocab = calculateVocabularySimilarity(s2, s3, { mushaf: 'kufi', profile: cliticProfile });
  assert.ok(baseVocab.isValid && cliticVocab.isValid);
  assert.notEqual(baseVocab.similarity, cliticVocab.similarity, 'Vocabulary similarity must recompute under clitic splitting');

  // Verify cluster homogeneity vocabulary dimension updates and roundtrips cleanly
  const c1Base = computeClusterStats(SAHABA_CLUSTERS[0], kufi.surahs, undefined, 'kufi', BASELINE_STANDARD_PROFILE);
  const c1Clitic = computeClusterStats(SAHABA_CLUSTERS[0], kufi.surahs, undefined, 'kufi', cliticProfile);
  const c1Roundtrip = computeClusterStats(SAHABA_CLUSTERS[0], kufi.surahs, undefined, 'kufi', BASELINE_STANDARD_PROFILE);

  assert.notEqual(c1Base.homogeneityDimensions.vocabulary.mean, c1Clitic.homogeneityDimensions.vocabulary.mean);
  assert.equal(c1Roundtrip.homogeneityDimensions.vocabulary.mean, c1Base.homogeneityDimensions.vocabulary.mean);
});
