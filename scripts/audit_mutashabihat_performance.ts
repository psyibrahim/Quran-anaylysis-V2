import { performance } from 'node:perf_hooks';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { QuranSurahCorpus } from '../src/types';
import { 
  getCuratedMutashabihatGroups, 
  discoverCorpusMutashabihat,
  createQuranLocation 
} from '../src/utils/mutashabihatEngine';
import { 
  comparePairLocations, 
  analyzeAllGroupLocations 
} from '../src/utils/mutashabihatDiff';

async function runBenchmark() {
  console.log('====================================================');
  console.log('   M U T A S H A B I H A T   A U D I T   S U I T E  ');
  console.log('====================================================\n');

  // 1. Environment Details
  const envInfo = {
    platform: `${os.platform()} (${os.type()} ${os.release()})`,
    arch: os.arch(),
    nodeVersion: process.version,
    cpus: `${os.cpus().length} cores - ${os.cpus()[0]?.model || 'Generic CPU'}`,
    totalMemoryMB: Math.round(os.totalmem() / 1024 / 1024),
    freeMemoryMB: Math.round(os.freemem() / 1024 / 1024)
  };

  console.log('--- 1. Environment Details ---');
  console.log(JSON.stringify(envInfo, null, 2));

  // 2. Corpus Load Time & Data Size
  const corpusPath = path.resolve(process.cwd(), 'src/data/quranCorpus.json');
  const fileStat = fs.statSync(corpusPath);
  const corpusFileSizeBytes = fileStat.size;
  const corpusFileSizeMB = (corpusFileSizeBytes / 1024 / 1024).toFixed(3);

  const t0 = performance.now();
  const rawData = fs.readFileSync(corpusPath, 'utf8');
  const corpus: QuranSurahCorpus[] = JSON.parse(rawData);
  const t1 = performance.now();
  const corpusLoadTimeMs = +(t1 - t0).toFixed(2);

  // Count total tokens and verses
  let totalVerses = 0;
  let totalTokens = 0;
  for (const surah of corpus) {
    for (const ayah of surah.ayahs) {
      totalVerses++;
      const words = (ayah.textUthmani || '').trim().split(/\s+/).filter(Boolean);
      totalTokens += words.length;
    }
  }

  console.log('\n--- 2. Corpus Metrics & Load Time ---');
  console.log({
    fileSizeBytes: corpusFileSizeBytes,
    fileSizeMB: `${corpusFileSizeMB} MB`,
    totalSurahs: corpus.length,
    totalVerses,
    totalWords: totalTokens,
    corpusLoadTimeMs: `${corpusLoadTimeMs} ms`
  });

  // 3. Discovery Engine & Indexing Time
  const t2 = performance.now();
  const discovery = discoverCorpusMutashabihat(corpus, 4, 6, 25);
  const t3 = performance.now();
  const discoveryTimeMs = +(t3 - t2).toFixed(2);

  console.log('\n--- 3. Discovery Engine Performance ---');
  console.log({
    totalIndexedVerses: discovery.totalIndexedVerses,
    totalCandidatesFound: discovery.totalCandidatesFound,
    discoveredGroupsCount: discovery.groups.length,
    statsByCategory: discovery.statsByCategory,
    discoveryExecutionTimeMs: `${discoveryTimeMs} ms`
  });

  // 4. Comparison Engine Performance
  const locA = createQuranLocation(corpus, 2, 61)!;
  const locB = createQuranLocation(corpus, 3, 112)!;
  const locC = createQuranLocation(corpus, 3, 21)!;

  // Pairwise benchmark (1,000 iterations to get statistical microsecond precision)
  const pairIterations = 1000;
  const t4 = performance.now();
  for (let i = 0; i < pairIterations; i++) {
    comparePairLocations(locA, locB);
  }
  const t5 = performance.now();
  const pairwiseAvgMs = +((t5 - t4) / pairIterations).toFixed(4);

  // Multi-location benchmark (3 locations, 500 iterations)
  const multiIterations = 500;
  const t6 = performance.now();
  for (let i = 0; i < multiIterations; i++) {
    analyzeAllGroupLocations([locA, locB, locC], 'وَيَقْتُلُونَ النَّبِيِّينَ بِغَيْرِ');
  }
  const t7 = performance.now();
  const multiAvgMs = +((t7 - t6) / multiIterations).toFixed(4);

  console.log('\n--- 4. Comparison Engine Benchmark ---');
  console.log({
    pairwiseLCSAverageMs: `${pairwiseAvgMs} ms per comparison`,
    multiLocationAverageMs: `${multiAvgMs} ms per 3-verse analysis`,
    pairwiseIterationsTested: pairIterations,
    multiIterationsTested: multiIterations
  });

  // 5. Curated Groups Verification
  const curated = getCuratedMutashabihatGroups(corpus);
  console.log('\n--- 5. Curated 10 Groups Verification ---');
  console.log(`Loaded ${curated.length} baseline curated groups with classical references.`);
  curated.forEach((g, idx) => {
    console.log(`  [${idx + 1}] ${g.title} (${g.occurrences.length} مواضع) - تصنيف: ${g.category}`);
  });

  console.log('\n====================================================');
  console.log('             A U D I T   C O M P L E T E            ');
  console.log('====================================================');
}

runBenchmark().catch(err => {
  console.error('Audit failed:', err);
  process.exit(1);
});
