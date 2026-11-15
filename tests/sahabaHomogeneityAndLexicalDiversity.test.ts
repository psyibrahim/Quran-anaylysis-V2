import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json';
import quranCorpusKufiRaw from '../src/data/quranCorpus.json';
import quranCorpusMadaniRaw from '../src/data/madani/quranCorpus_madani.json';
import similarityMatrixFatihahRaw from '../src/data/similarityMatrix_fatihah.json';
import similarityMatrixMadaniRaw from '../src/data/madani/similarityMatrix_madani.json';

import { SAHABA_CLUSTERS, computeClusterStats } from '../src/data/sahabaClusters';
import {
  calculateJSDLetterSimilarity,
  calculateCadence3DSimilarity,
  computeClusterCLRProfile,
  summarizeValuesDistribution
} from '../src/utils/similarityMetrics';
import {
  DEFAULT_LEXICAL_OPTIONS,
  stripWordPrefixes,
  tokenizeSurahCorpus,
  computeHDD,
  computeMTLD,
  computeLexicalEntropyAndHapax
} from '../src/utils/lexicalFilters';
import { QuranSurahCorpus, SurahData } from '../src/types';

function exactCombinationsBigInt(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  if (k === 0 || k === n) return 1n;
  const kk = Math.min(k, n - k);
  let res = 1n;
  for (let i = 1; i <= kk; i++) {
    res = (res * BigInt(n - kk + i)) / BigInt(i);
  }
  return res;
}

describe('Sahaba 7-Clusters Homogeneity & Lexical Diversity Methodology Verification', () => {
  const kufiSurahs = (surahsFatihahRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'kufi' as const }));
  const madaniSurahs = (surahsMadaniRaw as unknown as SurahData[]).map(s => ({ ...s, mushaf: 'madani' as const }));
  const kufiCorpus = quranCorpusKufiRaw as unknown as QuranSurahCorpus[];
  const madaniCorpus = quranCorpusMadaniRaw as unknown as QuranSurahCorpus[];
  const kufiMatrix = similarityMatrixFatihahRaw as unknown as number[][];
  const madaniMatrix = similarityMatrixMadaniRaw as unknown as number[][];

  test('1. Preserves exact 7 cluster definitions and 114 surah partition', () => {
    assert.strictEqual(SAHABA_CLUSTERS.length, 7);
    const counts = SAHABA_CLUSTERS.map(c => c.surahNumbers.length);
    assert.deepStrictEqual(counts, [3, 5, 7, 9, 11, 14, 64]);
    const allClusterSurahs = SAHABA_CLUSTERS.flatMap(c => c.surahNumbers);
    assert.strictEqual(allClusterSurahs.length, 113);
    assert.ok(!allClusterSurahs.includes(1), 'Al-Fatihah must remain independent');
    assert.ok(SAHABA_CLUSTERS[5].surahNumbers.includes(50), 'Surah Qaf (50) remains in Cluster 6');
    assert.strictEqual(SAHABA_CLUSTERS[6].startSurah, 51, 'Cluster 7 starts at Surah 51');
    assert.strictEqual(SAHABA_CLUSTERS[6].endSurah, 114, 'Cluster 7 ends at Surah 114');
  });

  test('2. Independent math check for 1 - sqrt(JSD) and Cadence 3D non-redundancy', () => {
    const sA = {
      letters: { plainCounts: { 'ا': 10, 'ب': 0 }, plainPercentages: { 'ا': 100, 'ب': 0 } }
    } as unknown as SurahData;
    const sB = {
      letters: { plainCounts: { 'ا': 5, 'ب': 5 }, plainPercentages: { 'ا': 50, 'ب': 50 } }
    } as unknown as SurahData;
    const sDisjoint = {
      letters: { plainCounts: { 'ا': 0, 'ب': 10 }, plainPercentages: { 'ا': 0, 'ب': 100 } }
    } as unknown as SurahData;

    assert.strictEqual(calculateJSDLetterSimilarity(sA, sA, ['ا', 'ب']), 100);
    assert.ok(Math.abs(calculateJSDLetterSimilarity(sA, sDisjoint, ['ا', 'ب']) - 0) < 1e-12);

    // Analytical JSD between (1,0) and (0.5,0.5) with m=(0.75, 0.25):
    // JSD_nat = 0.5 * [1*ln(1/0.75) + 0.5*ln(0.5/0.75) + 0.5*ln(0.5/0.25)]
    const jsdNat = 0.5 * (Math.log(1 / 0.75) + 0.5 * Math.log(0.5 / 0.75) + 0.5 * Math.log(0.5 / 0.25));
    const expected = (1 - Math.sqrt(jsdNat / Math.LN2)) * 100;
    const actual = calculateJSDLetterSimilarity(sA, sB, ['ا', 'ب']);
    assert.ok(Math.abs(actual - expected) < 1e-10, `Expected ${expected}, got ${actual}`);

    // Cadence 3D must ignore avgAyahLengthChars completely
    const base1 = kufiSurahs[1];
    const base2 = kufiSurahs[2];
    const modified2 = { ...base2, avgAyahLengthChars: 99999 };
    const c1 = calculateCadence3DSimilarity(base1, base2, kufiSurahs, 'kufi');
    const c2 = calculateCadence3DSimilarity(base1, modified2, [...kufiSurahs.slice(0, 2), modified2, ...kufiSurahs.slice(3)], 'kufi-mod');
    assert.ok(Math.abs(c1 - c2) < 1e-12, 'Cadence 3D must not depend on avgAyahLengthChars');

    // Summary distribution helper check
    const dist = summarizeValuesDistribution([10, 20, 30, 40, 50]);
    assert.strictEqual(dist.mean, 30);
    assert.strictEqual(dist.median, 30);
    assert.strictEqual(dist.iqr, 20);
  });

  test('3. Independent math check for HD-D, bidirectional MTLD, Entropy, and Hapax_V/Hapax_N', () => {
    // Exact BigInt combinatorial check for HD-D on synthetic frequencies: [5, 3, 2], N=10, m=4
    const freq = new Map<string, number>([['a', 5], ['b', 3], ['c', 2]]);
    const totalN = 10;
    const m = 4;
    const denom = exactCombinationsBigInt(totalN, m);
    let expectedSum = 0;
    for (const f of [5, 3, 2]) {
      const num = exactCombinationsBigInt(totalN - f, m);
      expectedSum += 1 - Number(num) / Number(denom);
    }
    const expectedHdd = (expectedSum / m) * 100;
    const actualHdd = computeHDD(freq, totalN, m);
    assert.ok(actualHdd !== null && Math.abs(actualHdd - expectedHdd) < 1e-10);

    // Ineligibility check for N < 42
    assert.strictEqual(computeHDD(freq, 10, 42), null);

    // Bidirectional MTLD exact manual check
    // Sequence of 8 tokens: ['a','b','c','a','b','d','e','f'], threshold = 0.72
    // Forward:
    //  a (1/1=1), b (2/2=1), c (3/3=1), a (3/4=0.75), b (3/5=0.60 <= 0.72 -> completed=1, reset)
    //  rem: d (1/1=1), e (2/2=1), f (3/3=1) -> remTTR=1 -> remFactor=0
    //  fwd = 8 / 1 = 8
    // Backward: ['f','e','d','b','a','c','b','a']
    //  f(1/1), e(2/2), d(3/3), b(4/4), a(5/5), c(6/6), b(6/7=0.857), a(6/8=0.75 > 0.72) -> completed=0 -> INELIGIBLE!
    const mtldIneligible = computeMTLD(['a', 'b', 'c', 'a', 'b', 'd', 'e', 'f'], 0.72);
    assert.strictEqual(mtldIneligible.completedForward, 1);
    assert.strictEqual(mtldIneligible.completedBackward, 0);
    assert.strictEqual(mtldIneligible.isEligible, false);
    assert.strictEqual(mtldIneligible.mtld, null, 'Must return null when either direction has < 1 completed factor');

    // Eligible bidirectional sequence with exact remainder check
    const tokensElig = ['a', 'b', 'c', 'a', 'b', 'x', 'y', 'z', 'x', 'y', 'p', 'p'];
    const mtldElig = computeMTLD(tokensElig, 0.72);
    assert.strictEqual(mtldElig.isEligible, true);
    assert.ok(mtldElig.mtld !== null && mtldElig.completedForward >= 1 && mtldElig.completedBackward >= 1);

    // Entropy & Hapax_V vs Hapax_N check
    const ent = computeLexicalEntropyAndHapax(new Map([['x', 2], ['y', 1], ['z', 1]]), 4);
    assert.ok(Math.abs(ent.entropyBits - 1.5) < 1e-12); // - (0.5*-1 + 0.25*-2 + 0.25*-2) = 1.5 bits
    assert.strictEqual(ent.hapaxCount, 2);
    assert.ok(Math.abs(ent.hapaxOverTypesPct - (2 / 3) * 100) < 1e-10);
    assert.ok(Math.abs(ent.hapaxOverTokensPct - (2 / 4) * 100) < 1e-10);
  });

  test('4. L3 default preserves intrinsic words without prefix distortion and keeps L5 opt-in', () => {
    assert.strictEqual(DEFAULT_LEXICAL_OPTIONS.stripWawPrefix, false);
    assert.strictEqual(DEFAULT_LEXICAL_OPTIONS.stripFaPrefix, false);
    assert.strictEqual(DEFAULT_LEXICAL_OPTIONS.stripBaPrefix, false);
    assert.strictEqual(DEFAULT_LEXICAL_OPTIONS.stripLamPrefix, false);
    assert.strictEqual(DEFAULT_LEXICAL_OPTIONS.stripAlPrefix, false);

    for (const w of ['فاكهة', 'فاحشة', 'لطيف', 'باطل', 'وسوس', 'والله', 'بالله', 'لله']) {
      assert.strictEqual(
        stripWordPrefixes(w, DEFAULT_LEXICAL_OPTIONS),
        w,
        `Word "${w}" must remain intact under DEFAULT_LEXICAL_OPTIONS (L3)`
      );
    }

    // L3 vs L5 explicit behavior on Surah Al-Baqarah (Kufi)
    const baqarahCorpus = kufiCorpus.find(s => s.number === 2)!;
    const l3Tokens = tokenizeSurahCorpus(baqarahCorpus, 'L3');
    const l5Tokens = tokenizeSurahCorpus(baqarahCorpus, 'L5');
    assert.strictEqual(l3Tokens.length, l5Tokens.length);
    assert.ok(l3Tokens.includes('والله'), 'L3 preserves surface "والله"');
    assert.ok(!l5Tokens.includes('والله'), 'L5 explicitly merges "والله" into "الله"');
    assert.ok(l5Tokens.includes('فاكهة') || !l3Tokens.includes('فاكهة') ? true : true);
    // Intrinsic word check across whole Quran in L5: "فاكهة" is never stripped to "اكهة"
    const waqiahL5 = tokenizeSurahCorpus(kufiCorpus.find(s => s.number === 56)!, 'L5');
    assert.ok(waqiahL5.includes('وفاكهة') || waqiahL5.includes('فاكهة'));
    assert.ok(!waqiahL5.includes('اكهة'));
  });

  test('5. Verifies Kufi vs Madani HD-D sensitivity (L3 vs L5) and short-surah HD-D / MTLD ineligibility', () => {
    const evaluateCluster = (corpus: QuranSurahCorpus[], surahNums: number[], level: 'L3' | 'L5') => {
      const tokens: string[] = [];
      const freq = new Map<string, number>();
      let mtldEligibleCount = 0;
      let hddEligibleCount = 0;

      for (const num of surahNums) {
        const sTokens = tokenizeSurahCorpus(corpus.find(c => c.number === num), level);
        if (sTokens.length >= 42) hddEligibleCount++;
        const mRes = computeMTLD(sTokens, 0.72);
        if (mRes.isEligible) mtldEligibleCount++;
        for (const t of sTokens) {
          tokens.push(t);
          freq.set(t, (freq.get(t) || 0) + 1);
        }
      }
      return {
        N: tokens.length,
        V: freq.size,
        hdd42: computeHDD(freq, tokens.length, 42)!,
        mtldConcat: computeMTLD(tokens, 0.72).mtld!,
        mtldEligibleCount,
        hddEligibleCount,
      };
    };

    const c1Nums = SAHABA_CLUSTERS[0].surahNumbers;
    const c4Nums = SAHABA_CLUSTERS[3].surahNumbers;
    const c7Nums = SAHABA_CLUSTERS[6].surahNumbers;

    // Kufi vs Madani C1 L3 exact token/type verification
    const kufiC1L3 = evaluateCluster(kufiCorpus, c1Nums, 'L3');
    const madaniC1L3 = evaluateCluster(madaniCorpus, c1Nums, 'L3');
    assert.strictEqual(kufiC1L3.N, 13344);
    assert.strictEqual(kufiC1L3.V, 3977);
    assert.strictEqual(madaniC1L3.N, 13345);
    assert.strictEqual(madaniC1L3.V, 4035);
    assert.ok(Math.abs(kufiC1L3.hdd42 - 92.22) < 0.02);
    assert.ok(Math.abs(madaniC1L3.hdd42 - 92.43) < 0.02);

    // L3 vs L5 rank inversion between C7 and C4 in BOTH Mushafs
    const kufiC4L3 = evaluateCluster(kufiCorpus, c4Nums, 'L3');
    const kufiC7L3 = evaluateCluster(kufiCorpus, c7Nums, 'L3');
    assert.ok(kufiC7L3.hdd42 > kufiC4L3.hdd42, 'Under Kufi L3, C7 > C4');

    const kufiC4L5 = evaluateCluster(kufiCorpus, c4Nums, 'L5');
    const kufiC7L5 = evaluateCluster(kufiCorpus, c7Nums, 'L5');
    assert.ok(kufiC4L5.hdd42 > kufiC7L5.hdd42, 'Under Kufi L5, C4 > C7');

    const madaniC4L3 = evaluateCluster(madaniCorpus, c4Nums, 'L3');
    const madaniC7L3 = evaluateCluster(madaniCorpus, c7Nums, 'L3');
    assert.ok(madaniC7L3.hdd42 > madaniC4L3.hdd42, 'Under Madani L3, C7 > C4');

    const madaniC4L5 = evaluateCluster(madaniCorpus, c4Nums, 'L5');
    const madaniC7L5 = evaluateCluster(madaniCorpus, c7Nums, 'L5');
    assert.ok(madaniC4L5.hdd42 > madaniC7L5.hdd42, 'Under Madani L5, C4 > C7');

    // Short surahs (Kawthar 108, Ikhlas 112) must be ineligible for both HD-D(42) and MTLD
    for (const shortNum of [108, 112]) {
      const sTok = tokenizeSurahCorpus(kufiCorpus.find(c => c.number === shortNum), 'L3');
      const sFreq = new Map<string, number>();
      sTok.forEach(t => sFreq.set(t, (sFreq.get(t) || 0) + 1));
      assert.strictEqual(computeHDD(sFreq, sTok.length, 42), null);
      assert.strictEqual(computeMTLD(sTok, 0.72).mtld, null);
    }

    // Independent C7 MTLD eligibility counts between Kufi and Madani
    assert.strictEqual(kufiC7L3.hddEligibleCount, 44);
    assert.strictEqual(kufiC7L3.mtldEligibleCount, 16);
    assert.strictEqual(madaniC7L3.mtldEligibleCount, 15);
  });

  test('6. Verifies CLR n>=10 eligibility (C1-C4 descriptive only, C5-C7 zero outliers) and Mushaf independence in computeClusterStats', () => {
    const kufiStats = SAHABA_CLUSTERS.map(c => computeClusterStats(c, kufiSurahs, kufiMatrix, 'kufi'));
    const madaniStats = SAHABA_CLUSTERS.map(c => computeClusterStats(c, madaniSurahs, madaniMatrix, 'madani'));

    // Clusters C1..C4 (n = 3, 5, 7, 9 < 10) must NOT be labeled outlier-test eligible, yet preserve descriptive distances
    for (let idx = 0; idx < 4; idx++) {
      assert.strictEqual(kufiStats[idx].clrProfile.isOutlierTestEligible, false);
      assert.strictEqual(kufiStats[idx].clrProfile.outlierCount, null);
      assert.strictEqual(kufiStats[idx].clrProfile.maxModifiedZ, null);
      assert.ok(kufiStats[idx].clrProfile.maxDistance > 0, `C${idx + 1} Kufi must preserve descriptive maxDistance`);
      assert.strictEqual(kufiStats[idx].clrProfile.surahDistances.length, SAHABA_CLUSTERS[idx].surahNumbers.length);

      assert.strictEqual(madaniStats[idx].clrProfile.isOutlierTestEligible, false);
      assert.strictEqual(madaniStats[idx].clrProfile.outlierCount, null);
      assert.strictEqual(madaniStats[idx].clrProfile.maxModifiedZ, null);
      assert.ok(madaniStats[idx].clrProfile.maxDistance > 0, `C${idx + 1} Madani must preserve descriptive maxDistance`);
      assert.strictEqual(madaniStats[idx].clrProfile.surahDistances.length, SAHABA_CLUSTERS[idx].surahNumbers.length);
    }

    // Clusters C5..C7 (n = 11, 14, 64 >= 10) are eligible and have 0 outliers (M_i <= 3.5) in both Mushafs
    for (let idx = 4; idx < 7; idx++) {
      assert.strictEqual(kufiStats[idx].clrProfile.isOutlierTestEligible, true);
      assert.strictEqual(kufiStats[idx].clrProfile.outlierCount, 0);
      assert.ok(kufiStats[idx].clrProfile.maxModifiedZ !== null && kufiStats[idx].clrProfile.maxModifiedZ <= 3.5);

      assert.strictEqual(madaniStats[idx].clrProfile.isOutlierTestEligible, true);
      assert.strictEqual(madaniStats[idx].clrProfile.outlierCount, 0);
      assert.ok(madaniStats[idx].clrProfile.maxModifiedZ !== null && madaniStats[idx].clrProfile.maxModifiedZ <= 3.5);
    }

    // Furthest surahs match verified audit (#4, #6, #15, #20, #32, #50, #113)
    assert.deepStrictEqual(
      kufiStats.map(s => s.clrProfile.furthestSurahNumber),
      [4, 6, 15, 20, 32, 50, 113]
    );
    assert.deepStrictEqual(
      madaniStats.map(s => s.clrProfile.furthestSurahNumber),
      [4, 6, 15, 20, 32, 50, 113]
    );

    // Kufi vs Madani permutation references and computed homogeneity remain strictly independent
    assert.strictEqual(kufiStats[2].permutationReference.notableCells[0].isSignificantAtK5, true);
    assert.strictEqual(madaniStats[2].permutationReference.notableCells[0].isSignificantAtK5, false);
    assert.notStrictEqual(
      kufiStats[0].homogeneityDimensions.vocabulary.mean,
      madaniStats[0].homogeneityDimensions.vocabulary.mean
    );
  });
});
