/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Central 60 Ahzab Letter & Category Statistical Engine
 * 
 * Computes, aggregates, and caches comprehensive letter/category distributions
 * across all 60 Quranic Ahzab (الأحزاب الستين) for the entire Quran (Al-Fatihah to An-Nas)
 * dynamically bound to the active StatisticalStandardProfile.
 * 
 * Invariants:
 * 1. Exactly 60 Ahzab (indices 1 to 60), zero omission, zero duplicate counting.
 * 2. Sum of totalUnits across all 60 Ahzab strictly matches the total units of the active standard.
 * 3. Sum of category counts across all 60 Ahzab strictly matches the global Quran total for that category.
 * 4. Memoization keyed by `${mushafType}_${profile.hash}` guarantees O(1) instantaneous access after first compute.
 */

import { QuranSurahCorpus, MushafType } from '../types';
import {
  StatisticalStandardProfile,
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  getTerminalCategories
} from './statisticalStandardsEngine';
import {
  getHizbForVerse,
  getHizbMetadata,
  HizbDefinition,
  QURAN_60_AHZAB
} from '../data/quranHizbBoundaries';

export interface HizbLetterDataPoint {
  hizbNumber: number; // 1 to 60
  juzNumber: number;  // 1 to 30
  definition: HizbDefinition;
  totalUnits: number;
  categoryCounts: Record<string, number>;      // category symbol -> count in this Hizb
  categoryPercentages: Record<string, number>; // category symbol -> percentage (0 - 100)
  surahNumbers: number[];
}

export interface CategoryHizbStat {
  symbol: string;
  name: string;
  totalOccurrences: number;
  percentageOfQuran: number;
  
  // Peak Hizb by Count (الذروة بالتعداد)
  peakCountHizb: {
    hizbNumber: number;
    count: number;
    percentage: number;
    definition: HizbDefinition;
  };
  
  // Peak Hizb by Percentage (الذروة بالنسبة المئوية)
  peakPctHizb: {
    hizbNumber: number;
    count: number;
    percentage: number;
    definition: HizbDefinition;
  };
  
  // Min Hizb (among non-zero Ahzab)
  minCountHizb: {
    hizbNumber: number;
    count: number;
    percentage: number;
    definition: HizbDefinition;
  };
  minPctHizb: {
    hizbNumber: number;
    count: number;
    percentage: number;
    definition: HizbDefinition;
  };

  // Presence across 60 Ahzab (الحضور عبر الأحزاب الستين)
  presenceCount: number; // e.g. 60/60
  presencePct: number;   // (presenceCount / 60) * 100
  zeroAhzab: number[];   // list of Hizb numbers where count === 0

  // Variance & Dispersion (التباين والانتشار عبر الأحزاب)
  meanCountPerHizb: number;
  stdDevCount: number; // standard deviation of counts across 60 Ahzab
  cvCount: number;     // coefficient of variation = stdDev / mean (0 = completely uniform)
  rangeCount: number;  // peakCount - minCount

  meanPctPerHizb: number;
  stdDevPct: number;   // standard deviation of percentage across 60 Ahzab
  cvPct: number;       // coefficient of variation of percentage

  // 60 data points arrays for sparklines and cross-hizb tracking
  hizbCounts: number[];       // length 60: counts from Hizb 1 to 60
  hizbPercentages: number[];  // length 60: percentages from Hizb 1 to 60
}

export interface AhzabLetterStatsResult {
  mushafType: MushafType;
  profileHash: string;
  totalQuranUnits: number;
  ahzab: HizbLetterDataPoint[]; // length 60
  categoryStats: Record<string, CategoryHizbStat>; // symbol -> CategoryHizbStat
  globalPeakCount: number; // maximum single-category count in any single Hizb
  globalPeakPct: number;   // maximum single-category percentage in any single Hizb
}

// In-memory cache keyed by `${mushafType}_${profileHash}`
const ahzabStatsCache = new Map<string, AhzabLetterStatsResult>();

/**
 * Clears the 60 Ahzab letter stats cache
 */
export function clearAhzabLetterStatsCache(): void {
  ahzabStatsCache.clear();
}

/**
 * Computes or retrieves from cache the verified 60 Ahzab letter statistics
 * for the entire Quran according to the given active StatisticalStandardProfile.
 */
export function computeAhzabLetterStats(
  corpus: QuranSurahCorpus[],
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE,
  explicitMushaf?: MushafType
): AhzabLetterStatsResult {
  const mushafType: MushafType = explicitMushaf || (corpus?.[0]?.mushaf === 'madani' ? 'madani' : 'kufi');
  const cacheKey = `${mushafType}_${profile.hash}`;

  const cached = ahzabStatsCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const terminalCategories = getTerminalCategories(profile);
  const categorySymbols = terminalCategories.map(c => c.symbol);
  const categoryMap = new Map<string, { id: string; label: string }>();
  terminalCategories.forEach(c => categoryMap.set(c.symbol, { id: c.id, label: c.label }));

  // 1. Initialize 60 Ahzab data buckets
  const ahzab: HizbLetterDataPoint[] = Array.from({ length: 60 }, (_, idx) => {
    const hizbNumber = idx + 1;
    const definition = getHizbMetadata(hizbNumber);
    const categoryCounts: Record<string, number> = {};
    const categoryPercentages: Record<string, number> = {};
    categorySymbols.forEach(sym => {
      categoryCounts[sym] = 0;
      categoryPercentages[sym] = 0;
    });

    return {
      hizbNumber,
      juzNumber: definition.juz,
      definition,
      totalUnits: 0,
      categoryCounts,
      categoryPercentages,
      surahNumbers: []
    };
  });

  // Track surah numbers per Hizb via Set
  const hizbSurahSets = Array.from({ length: 60 }, () => new Set<number>());

  let totalQuranUnits = 0;

  // 2. Iterate through all 114 Surahs and their verses
  for (let sIdx = 0; sIdx < corpus.length; sIdx++) {
    const surah = corpus[sIdx];
    const ayahs = surah.ayahs || [];
    const surahNumber = surah.number;

    for (let aIdx = 0; aIdx < ayahs.length; aIdx++) {
      const ayah = ayahs[aIdx];
      const rawText = ayah.textUthmani || ayah.textSimple || '';
      if (!rawText) continue;

      const analysis = analyzeTextWithStandard(rawText, profile);
      const ayahUnits = analysis.totalUnits;
      totalQuranUnits += ayahUnits;

      const hizbNumber = getHizbForVerse(surahNumber, ayah.numberInSurah, ayah.numberInHafs);
      const hizbIdx = Math.max(0, Math.min(59, hizbNumber - 1));
      const hizbPoint = ahzab[hizbIdx];

      hizbPoint.totalUnits += ayahUnits;
      hizbSurahSets[hizbIdx].add(surahNumber);

      // Accumulate counts for terminal categories
      for (let cIdx = 0; cIdx < terminalCategories.length; cIdx++) {
        const cat = terminalCategories[cIdx];
        const count = analysis.categoryCounts[cat.id] || 0;
        if (count > 0) {
          hizbPoint.categoryCounts[cat.symbol] = (hizbPoint.categoryCounts[cat.symbol] || 0) + count;
        }
      }
    }
  }

  // 3. Finalize percentages and surah lists for each Hizb
  for (let hIdx = 0; hIdx < 60; hIdx++) {
    const pt = ahzab[hIdx];
    pt.surahNumbers = Array.from(hizbSurahSets[hIdx]).sort((a, b) => a - b);
    const hzTotal = pt.totalUnits;

    for (let cIdx = 0; cIdx < categorySymbols.length; cIdx++) {
      const sym = categorySymbols[cIdx];
      const cnt = pt.categoryCounts[sym] || 0;
      pt.categoryPercentages[sym] = hzTotal > 0
        ? Number(((cnt / hzTotal) * 100).toFixed(3))
        : 0;
    }
  }

  // 4. Compute per-category comprehensive metrics across all 60 Ahzab
  const categoryStats: Record<string, CategoryHizbStat> = {};
  let globalPeakCount = 0;
  let globalPeakPct = 0;

  for (let cIdx = 0; cIdx < terminalCategories.length; cIdx++) {
    const cat = terminalCategories[cIdx];
    const sym = cat.symbol;
    const name = cat.label;

    let totalOccurrences = 0;
    const hizbCounts: number[] = new Array(60);
    const hizbPercentages: number[] = new Array(60);

    let peakCount = -1;
    let peakCountHizbNum = 1;
    let peakCountPct = 0;

    let peakPct = -1;
    let peakPctHizbNum = 1;
    let peakPctCount = 0;

    let minCount = Infinity;
    let minCountHizbNum = 1;
    let minCountPct = 0;

    let minPct = Infinity;
    let minPctHizbNum = 1;
    let minPctCount = 0;

    let presenceCount = 0;
    const zeroAhzab: number[] = [];

    for (let hIdx = 0; hIdx < 60; hIdx++) {
      const pt = ahzab[hIdx];
      const cnt = pt.categoryCounts[sym] || 0;
      const pct = pt.categoryPercentages[sym] || 0;

      hizbCounts[hIdx] = cnt;
      hizbPercentages[hIdx] = pct;
      totalOccurrences += cnt;

      if (cnt > 0) {
        presenceCount += 1;
        if (cnt < minCount) {
          minCount = cnt;
          minCountHizbNum = pt.hizbNumber;
          minCountPct = pct;
        }
        if (pct < minPct) {
          minPct = pct;
          minPctHizbNum = pt.hizbNumber;
          minPctCount = cnt;
        }
      } else {
        zeroAhzab.push(pt.hizbNumber);
      }

      if (cnt > peakCount) {
        peakCount = cnt;
        peakCountHizbNum = pt.hizbNumber;
        peakCountPct = pct;
      }
      if (pct > peakPct) {
        peakPct = pct;
        peakPctHizbNum = pt.hizbNumber;
        peakPctCount = cnt;
      }
    }

    if (peakCount > globalPeakCount) {
      globalPeakCount = peakCount;
    }
    if (peakPct > globalPeakPct) {
      globalPeakPct = peakPct;
    }

    if (minCount === Infinity) {
      minCount = 0;
      minCountPct = 0;
    }
    if (minPct === Infinity) {
      minPct = 0;
      minPctCount = 0;
    }

    // Mean, Standard Deviation, and CV for count
    const meanCount = totalOccurrences / 60;
    let countVarianceSum = 0;
    let pctVarianceSum = 0;
    const meanPct = totalQuranUnits > 0 ? (totalOccurrences / totalQuranUnits) * 100 : 0;

    for (let h = 0; h < 60; h++) {
      const cDiff = hizbCounts[h] - meanCount;
      countVarianceSum += cDiff * cDiff;

      const pDiff = hizbPercentages[h] - meanPct;
      pctVarianceSum += pDiff * pDiff;
    }

    const stdDevCount = Math.sqrt(countVarianceSum / 60);
    const cvCount = meanCount > 0 ? Number((stdDevCount / meanCount).toFixed(4)) : 0;
    const rangeCount = Math.max(0, peakCount - (minCount === Infinity ? 0 : minCount));

    const stdDevPct = Math.sqrt(pctVarianceSum / 60);
    const cvPct = meanPct > 0 ? Number((stdDevPct / meanPct).toFixed(4)) : 0;

    categoryStats[sym] = {
      symbol: sym,
      name,
      totalOccurrences,
      percentageOfQuran: Number(meanPct.toFixed(3)),
      peakCountHizb: {
        hizbNumber: peakCountHizbNum,
        count: Math.max(0, peakCount),
        percentage: peakCountPct,
        definition: getHizbMetadata(peakCountHizbNum)
      },
      peakPctHizb: {
        hizbNumber: peakPctHizbNum,
        count: peakPctCount,
        percentage: Math.max(0, peakPct),
        definition: getHizbMetadata(peakPctHizbNum)
      },
      minCountHizb: {
        hizbNumber: minCountHizbNum,
        count: minCount,
        percentage: minCountPct,
        definition: getHizbMetadata(minCountHizbNum)
      },
      minPctHizb: {
        hizbNumber: minPctHizbNum,
        count: minPctCount,
        percentage: minPct,
        definition: getHizbMetadata(minPctHizbNum)
      },
      presenceCount,
      presencePct: Number(((presenceCount / 60) * 100).toFixed(1)),
      zeroAhzab,
      meanCountPerHizb: Number(meanCount.toFixed(2)),
      stdDevCount: Number(stdDevCount.toFixed(2)),
      cvCount,
      rangeCount,
      meanPctPerHizb: Number(meanPct.toFixed(3)),
      stdDevPct: Number(stdDevPct.toFixed(3)),
      cvPct,
      hizbCounts,
      hizbPercentages
    };
  }

  const result: AhzabLetterStatsResult = {
    mushafType,
    profileHash: profile.hash,
    totalQuranUnits,
    ahzab,
    categoryStats,
    globalPeakCount,
    globalPeakPct
  };

  ahzabStatsCache.set(cacheKey, result);
  return result;
}
