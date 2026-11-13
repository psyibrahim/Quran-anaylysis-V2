import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { performance } from 'perf_hooks';
import { QuranSurahCorpus } from '../src/types';
import {
  alignAndDiffVerseWords,
  analyzeSurahDivergence,
  stripAllDiacriticsAndStops,
  classifyWordDifference
} from '../src/utils/mushafVerseDiff';

const rootDir = process.cwd();
const kufi: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8'));
const madani: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8'));

console.log('=== PHASE 2: GENERATING DETAILED BASELINE & BENCHMARKING ORIGINAL IMPLEMENTATION ===');

// 1. Ayat al-Dayn (Surah 2, Ayah 282)
const s2K = kufi.find(s => s.number === 2)!;
const s2M = madani.find(s => s.number === 2)!;
const a282K = s2K.ayahs.find(a => a.numberInSurah === 282)!;
const a282M = s2M.ayahs.find(a => a.numberInSurah === 282)!;

console.log(`Ayat al-Dayn word count: Kufi = ${a282K.textUthmani.trim().split(/\s+/).length}, Madani = ${a282M.textUthmani.trim().split(/\s+/).length}`);

// Generate full detailed snapshot for all 114 surahs
const fullDetailedData: any[] = [];

for (let sIdx = 0; sIdx < 114; sIdx++) {
  const kSurah = kufi[sIdx];
  const mSurah = madani[sIdx];
  const analysis = analyzeSurahDivergence(kSurah.number, kSurah.ayahs, mSurah.ayahs);

  // Convert Maps to plain serializable objects for complete snapshotting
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

  fullDetailedData.push({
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
  });
}

const detailedSerialized = JSON.stringify(fullDetailedData);
const detailedHash = crypto.createHash('sha256').update(detailedSerialized).digest('hex');
console.log(`Detailed Baseline 114-Surahs Hash: ${detailedHash}`);

fs.writeFileSync(
  path.resolve(rootDir, 'scripts/phase2_detailed_baseline.json'),
  JSON.stringify({ hash: detailedHash, data: fullDetailedData }, null, 2)
);

// 2. Benchmarks (5 repetitions each)
function getMedian(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const NUM_RUNS = 5;

// A) Ayat al-Dayn benchmark (alignAndDiffVerseWords)
const daynTimes: number[] = [];
for (let r = 0; r < NUM_RUNS; r++) {
  const t0 = performance.now();
  for (let iter = 0; iter < 100; iter++) {
    alignAndDiffVerseWords(a282K.textUthmani, a282M.textUthmani);
  }
  const t1 = performance.now();
  daynTimes.push((t1 - t0) / 100); // ms per single call
}

// B) Surah Al-Baqarah full divergence analysis benchmark
const baqarahTimes: number[] = [];
for (let r = 0; r < NUM_RUNS; r++) {
  const t0 = performance.now();
  analyzeSurahDivergence(2, s2K.ayahs, s2M.ayahs);
  const t1 = performance.now();
  baqarahTimes.push(t1 - t0);
}

// C) Full 114-Surahs divergence analysis benchmark
const fullQuranTimes: number[] = [];
for (let r = 0; r < NUM_RUNS; r++) {
  const t0 = performance.now();
  for (let sIdx = 0; sIdx < 114; sIdx++) {
    analyzeSurahDivergence(kufi[sIdx].number, kufi[sIdx].ayahs, madani[sIdx].ayahs);
  }
  const t1 = performance.now();
  fullQuranTimes.push(t1 - t0);
}

const results = {
  numRuns: NUM_RUNS,
  detailedHash,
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

fs.writeFileSync(
  path.resolve(rootDir, 'scripts/phase2_performance_baseline.json'),
  JSON.stringify(results, null, 2)
);

console.log('Original Performance Baseline Results:');
console.log(JSON.stringify(results, null, 2));
