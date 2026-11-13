import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { performance } from 'perf_hooks';
import { QuranSurahCorpus } from '../src/types';
import {
  alignAndDiffVerseWords,
  analyzeSurahDivergence
} from '../src/utils/mushafVerseDiff';

const rootDir = process.cwd();
const kufi: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8'));
const madani: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8'));
const baselineFile = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'scripts/phase2_detailed_baseline.json'), 'utf8'));
const perfBaseline = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'scripts/phase2_performance_baseline.json'), 'utf8'));

console.log('=== PHASE 2: VERIFYING ZERO-DRIFT & BENCHMARKING OPTIMIZED IMPLEMENTATION ===');

// 1. Detailed Zero-Drift Verification
let differencesFound = 0;
const diffReport: string[] = [];

const fullDetailedDataPost: any[] = [];

for (let sIdx = 0; sIdx < 114; sIdx++) {
  const kSurah = kufi[sIdx];
  const mSurah = madani[sIdx];
  const analysis = analyzeSurahDivergence(kSurah.number, kSurah.ayahs, mSurah.ayahs);

  const kufiWordDiffsObj: Record<number, any> = {};
  analysis.kufiWordDiffs.forEach((val, key) => {
    kufiWordDiffsObj[key] = val;
  });

  const madaniWordDiffsObj: Record<number, any> = {};
  analysis.madaniWordDiffs.forEach((val, key) => {
    madaniWordDiffsObj[key] = val;
  });

  const kufiShiftMapObj: Record<number, any> = {};
  analysis.kufiShiftMap.forEach((val, key) => {
    kufiShiftMapObj[key] = val;
  });

  const madaniShiftMapObj: Record<number, any> = {};
  analysis.madaniShiftMap.forEach((val, key) => {
    madaniShiftMapObj[key] = val;
  });

  const surahSnapshot = {
    surahNumber: analysis.surahNumber,
    kufiAyahsCount: analysis.kufiAyahsCount,
    madaniAyahsCount: analysis.madaniAyahsCount,
    ayahDifference: analysis.ayahDifference,
    exactMatchesCount: analysis.exactMatchesCount,
    shiftedVersesCount: analysis.shiftedVersesCount,
    splitVersesCount: analysis.splitVersesCount,
    mergedVersesCount: analysis.mergedVersesCount,
    totalWordDifferences: analysis.totalWordDifferences,
    totalLexicalDifferences: analysis.totalLexicalDifferences,
    totalReadingDifferences: analysis.totalReadingDifferences,
    divergentAyahNumbers: analysis.divergentAyahNumbers,
    kufiWordDiffs: kufiWordDiffsObj,
    madaniWordDiffs: madaniWordDiffsObj,
    kufiShiftMap: kufiShiftMapObj,
    madaniShiftMap: madaniShiftMapObj
  };

  fullDetailedDataPost.push(surahSnapshot);

  // Compare with baseline
  const baselineSurah = baselineFile.data[sIdx];
  if (JSON.stringify(surahSnapshot) !== JSON.stringify(baselineSurah)) {
    differencesFound++;
    diffReport.push(`Surah ${kSurah.number} divergence detected between baseline and optimized`);
  }
}

const detailedSerializedPost = JSON.stringify(fullDetailedDataPost);
const postHash = crypto.createHash('sha256').update(detailedSerializedPost).digest('hex');

console.log(`Baseline Hash: ${baselineFile.hash}`);
console.log(`Post-Opt Hash: ${postHash}`);
console.log(`Zero-Drift Status: ${postHash === baselineFile.hash ? 'SUCCESS (100% EXACT MATCH)' : 'FAILED'}`);
console.log(`Surah-level differences: ${differencesFound}`);

if (differencesFound > 0) {
  console.error('DIFFERENCES REPORT:');
  console.error(diffReport);
  process.exit(1);
}

// 2. Performance Benchmarks
function getMedian(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const s2K = kufi.find(s => s.number === 2)!;
const s2M = madani.find(s => s.number === 2)!;
const a282K = s2K.ayahs.find(a => a.numberInSurah === 282)!;
const a282M = s2M.ayahs.find(a => a.numberInSurah === 282)!;

const NUM_RUNS = 5;

// A) Ayat al-Dayn benchmark (100 iterations per run)
const daynTimes: number[] = [];
for (let r = 0; r < NUM_RUNS; r++) {
  const t0 = performance.now();
  for (let iter = 0; iter < 100; iter++) {
    alignAndDiffVerseWords(a282K.textUthmani, a282M.textUthmani);
  }
  const t1 = performance.now();
  daynTimes.push((t1 - t0) / 100);
}

// B) Surah Al-Baqarah
const baqarahTimes: number[] = [];
for (let r = 0; r < NUM_RUNS; r++) {
  const t0 = performance.now();
  analyzeSurahDivergence(2, s2K.ayahs, s2M.ayahs);
  const t1 = performance.now();
  baqarahTimes.push(t1 - t0);
}

// C) Full Quran 114 Surahs
const fullQuranTimes: number[] = [];
for (let r = 0; r < NUM_RUNS; r++) {
  const t0 = performance.now();
  for (let sIdx = 0; sIdx < 114; sIdx++) {
    analyzeSurahDivergence(kufi[sIdx].number, kufi[sIdx].ayahs, madani[sIdx].ayahs);
  }
  const t1 = performance.now();
  fullQuranTimes.push(t1 - t0);
}

const postPerf = {
  numRuns: NUM_RUNS,
  postHash,
  daynPerCallMs: {
    runs: daynTimes.map(t => Number(t.toFixed(3))),
    median: Number(getMedian(daynTimes).toFixed(3))
  },
  baqarahMs: {
    runs: baqarahTimes.map(t => Number(t.toFixed(2))),
    median: Number(getMedian(baqarahTimes).toFixed(2))
  },
  fullQuranMs: {
    runs: fullQuranTimes.map(t => Number(t.toFixed(2))),
    median: Number(getMedian(fullQuranTimes).toFixed(2))
  }
};

const comparison = {
  baseline: perfBaseline,
  optimized: postPerf,
  speedup: {
    dayn: {
      baselineMedian: perfBaseline.daynPerCallMs.median,
      optimizedMedian: postPerf.daynPerCallMs.median,
      ratio: Number((perfBaseline.daynPerCallMs.median / postPerf.daynPerCallMs.median).toFixed(2)),
      reductionPercent: Number(((1 - postPerf.daynPerCallMs.median / perfBaseline.daynPerCallMs.median) * 100).toFixed(1))
    },
    baqarah: {
      baselineMedian: perfBaseline.baqarahMs.median,
      optimizedMedian: postPerf.baqarahMs.median,
      ratio: Number((perfBaseline.baqarahMs.median / postPerf.baqarahMs.median).toFixed(2)),
      reductionPercent: Number(((1 - postPerf.baqarahMs.median / perfBaseline.baqarahMs.median) * 100).toFixed(1))
    },
    fullQuran: {
      baselineMedian: perfBaseline.fullQuranMs.median,
      optimizedMedian: postPerf.fullQuranMs.median,
      ratio: Number((perfBaseline.fullQuranMs.median / postPerf.fullQuranMs.median).toFixed(2)),
      reductionPercent: Number(((1 - postPerf.fullQuranMs.median / perfBaseline.fullQuranMs.median) * 100).toFixed(1))
    }
  }
};

fs.writeFileSync(
  path.resolve(rootDir, 'scripts/phase2_comparison_report.json'),
  JSON.stringify(comparison, null, 2)
);

console.log('=== COMPARISON & SPEEDUP SUMMARY ===');
console.log(JSON.stringify(comparison, null, 2));
