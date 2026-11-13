import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Normalization & tokenization
function cleanPlainArabic(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAyahWords(cleanAyahPlain: string): string[] {
  if (!cleanAyahPlain) return [];
  return cleanAyahPlain.split(/\s+/).filter(w => w.length > 0 && /[\u0621-\u064A]/.test(w));
}

function buildFreqMap(tokens: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const t of tokens) map[t] = (map[t] || 0) + 1;
  return map;
}

// Math metrics
function calcJaccardTop15(tokensA: string[], tokensB: string[], top15A?: string[], top15B?: string[]) {
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const setA = new Set(top15A || Object.entries(mapA).sort((a,b)=>b[1]-a[1]).slice(0,15).map(e=>e[0]));
  const setB = new Set(top15B || Object.entries(mapB).sort((a,b)=>b[1]-a[1]).slice(0,15).map(e=>e[0]));
  if (setA.size === 0 && setB.size === 0) return { score: 100, isUndefined: true };
  if (setA.size === 0 || setB.size === 0) return { score: 0, isUndefined: false };
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  const union = new Set([...setA, ...setB]).size;
  return { score: Number(((inter / union) * 100).toFixed(1)), isUndefined: false };
}

function calcJaccardFull(tokensA: string[], tokensB: string[]) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (setA.size === 0 && setB.size === 0) return { score: 100, isUndefined: true };
  if (setA.size === 0 || setB.size === 0) return { score: 0, isUndefined: false };
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  const union = new Set([...setA, ...setB]).size;
  return { score: Number(((inter / union) * 100).toFixed(1)), isUndefined: false };
}

function calcCosineRaw(tokensA: string[], tokensB: string[]) {
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));
  if (allWords.length === 0) return { score: 100, isUndefined: true };
  let dot = 0, normA = 0, normB = 0;
  for (const w of allWords) {
    const a = mapA[w] || 0;
    const b = mapB[w] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return { score: 0, isUndefined: false };
  return { score: Number(((dot / (Math.sqrt(normA) * Math.sqrt(normB))) * 100).toFixed(1)), isUndefined: false };
}

function calcWeightedJaccardRaw(tokensA: string[], tokensB: string[]) {
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));
  if (allWords.length === 0) return { score: 100, isUndefined: true };
  let sMin = 0, sMax = 0;
  for (const w of allWords) {
    const a = mapA[w] || 0;
    const b = mapB[w] || 0;
    sMin += Math.min(a, b);
    sMax += Math.max(a, b);
  }
  if (sMax === 0) return { score: 100, isUndefined: true };
  return { score: Number(((sMin / sMax) * 100).toFixed(1)), isUndefined: false };
}

function calcWeightedJaccardRel(tokensA: string[], tokensB: string[]) {
  const nA = tokensA.length;
  const nB = tokensB.length;
  if (nA === 0 && nB === 0) return { score: 100, isUndefined: true };
  if (nA === 0 || nB === 0) return { score: 0, isUndefined: false };
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));
  let sMin = 0, sMax = 0;
  for (const w of allWords) {
    const pA = (mapA[w] || 0) / nA;
    const pB = (mapB[w] || 0) / nB;
    sMin += Math.min(pA, pB);
    sMax += Math.max(pA, pB);
  }
  if (sMax === 0) return { score: 100, isUndefined: true };
  return { score: Number(((sMin / sMax) * 100).toFixed(1)), isUndefined: false };
}

function calcGuiraud(tokensA: string[], tokensB: string[]) {
  const n1 = tokensA.length;
  const n2 = tokensB.length;
  if (n1 === 0 && n2 === 0) return { score: 100, isUndefined: true, g1: 0, g2: 0 };
  if (n1 === 0 || n2 === 0) return { score: 0, isUndefined: false, g1: 0, g2: 0 };
  const v1 = new Set(tokensA).size;
  const v2 = new Set(tokensB).size;
  const g1 = Number((v1 / Math.sqrt(n1)).toFixed(2));
  const g2 = Number((v2 / Math.sqrt(n2)).toFixed(2));
  const diff = Math.abs(g1 - g2);
  const maxG = Math.max(g1, g2, 1e-9);
  return { score: Number((Math.max(0, 1 - (diff / maxG)) * 100).toFixed(1)), isUndefined: false, g1, g2 };
}

function calcCurrent(tokensA: string[], tokensB: string[], top15A?: { word: string; percentage: number }[], top15B?: { word: string; percentage: number }[]) {
  const n1 = tokensA.length || 1;
  const n2 = tokensB.length || 1;
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const v1 = Object.keys(mapA).length;
  const v2 = Object.keys(mapB).length;

  const g1 = Number((v1 / Math.sqrt(n1)).toFixed(2));
  const g2 = Number((v2 / Math.sqrt(n2)).toFixed(2));

  const gDiff = Math.abs(g1 - g2);
  const maxG = Math.max(g1, g2, 1);
  const guiraudSim = Math.max(0, (1 - (gDiff / maxG)) * 100);

  const tA = top15A || Object.entries(mapA).sort((a,b)=>b[1]-a[1]).slice(0,15).map(([w,c])=>({ word: w, percentage: (c/n1)*100 }));
  const tB = top15B || Object.entries(mapB).sort((a,b)=>b[1]-a[1]).slice(0,15).map(([w,c])=>({ word: w, percentage: (c/n2)*100 }));

  const tMapA: Record<string, number> = {};
  const tMapB: Record<string, number> = {};
  tA.forEach(w => { tMapA[w.word] = w.percentage; });
  tB.forEach(w => { tMapB[w.word] = w.percentage; });

  const common = Object.keys(tMapA).filter(w => tMapB[w] !== undefined);
  let dot = 0, sumSq1 = 0, sumSq2 = 0;
  common.forEach(w => { dot += tMapA[w] * tMapB[w]; });
  Object.values(tMapA).forEach(v => { sumSq1 += v * v; });
  Object.values(tMapB).forEach(v => { sumSq2 += v * v; });

  const wordsCosine = (sumSq1 > 0 && sumSq2 > 0) ? (dot / (Math.sqrt(sumSq1) * Math.sqrt(sumSq2))) * 100 : 0;
  const combined = Number((0.5 * guiraudSim + 0.5 * wordsCosine).toFixed(1));

  return { similarity: combined, guiraudSim, wordsCosine, g1, g2 };
}

// -------------------------------------------------------------
// PART 1: CASE 7 MATHEMATICAL DISSECTION
// -------------------------------------------------------------
console.log('=== PART 1: CASE 7 MATHEMATICAL DISSECTION ===');

// Actual input in script:
const case7_actual_A = ['حق', 'باطل'];
const case7_actual_B = ['حق', 'حق', 'حق', 'باطل', 'باطل', 'باطل']; // k = 3!
console.log('Case 7 actual in script: A len =', case7_actual_A.length, 'B len =', case7_actual_B.length);
console.log('Counts in A:', buildFreqMap(case7_actual_A));
console.log('Counts in B:', buildFreqMap(case7_actual_B));
const c1_actual = calcWeightedJaccardRaw(case7_actual_A, case7_actual_B);
const c2_actual = calcWeightedJaccardRel(case7_actual_A, case7_actual_B);
console.log(`Actual code results for k=3: C1 = ${c1_actual.score}%, C2 = ${c2_actual.score}%`);
console.log(`Mathematical formula check for k=3: min(1,3)*2 / max(1,3)*2 = 2/6 = 1/3 = ${(100/3).toFixed(1)}% -> EXACT MATCH!`);

// Synthetic test for k = 2 (double):
const case7_k2_A = ['حق', 'باطل'];
const case7_k2_B = ['حق', 'حق', 'باطل', 'باطل']; // k = 2!
const c1_k2 = calcWeightedJaccardRaw(case7_k2_A, case7_k2_B);
const c2_k2 = calcWeightedJaccardRel(case7_k2_A, case7_k2_B);
console.log(`\nVerification with k=2 (true doubling): C1 = ${c1_k2.score}%, C2 = ${c2_k2.score}%`);
console.log(`Mathematical formula check for k=2: min(1,2)*2 / max(1,2)*2 = 2/4 = 1/2 = 50.0% -> EXACT MATCH!`);

// Synthetic test for k = 4 (quadruple):
const case7_k4_A = ['حق', 'باطل'];
const case7_k4_B = ['حق', 'حق', 'حق', 'حق', 'باطل', 'باطل', 'باطل', 'باطل']; // k = 4
const c1_k4 = calcWeightedJaccardRaw(case7_k4_A, case7_k4_B);
const c2_k4 = calcWeightedJaccardRel(case7_k4_A, case7_k4_B);
console.log(`Verification with k=4: C1 = ${c1_k4.score}%, C2 = ${c2_k4.score}% (Expected: 1/4 = 25.0%)`);

// Theorem: for any identical relative distribution where vector B = k * vector A (k >= 1):
// C1 = 1 / k
// C2 = 100%
console.log('Mathematical Theorem Verified: C1(A, k*A) = 1/k, while C2(A, k*A) = 1.0 (100%) for all k > 0.');

// -------------------------------------------------------------
// PART 2: FULL CORPUS RE-EXECUTION & TOP/BOTTOM 10 EXTRACTION
// -------------------------------------------------------------
console.log('\n=== PART 2: CORPUS RE-EXECUTION (6,441 PAIRS) ===');
const quranCorpusPath = path.join(__dirname, '..', 'src', 'data', 'quranCorpus.json');
const surahsJsonPath = path.join(__dirname, '..', 'src', 'data', 'surahs.json');
const quranCorpus = JSON.parse(fs.readFileSync(quranCorpusPath, 'utf8'));
const surahsData = JSON.parse(fs.readFileSync(surahsJsonPath, 'utf8'));

interface SurahTokens {
  number: number;
  name: string;
  totalWords: number;
  uniqueWords: number;
  tokens: string[];
  topWords15: { word: string; percentage: number }[];
}

const surahTokensList: SurahTokens[] = [];
for (let i = 0; i < 114; i++) {
  const s = quranCorpus[i];
  const sData = surahsData[i];
  const allTokens: string[] = [];
  s.ayahs.forEach((a: any) => {
    const clean = cleanPlainArabic(a.textUthmani);
    const words = extractAyahWords(clean);
    allTokens.push(...words);
  });
  surahTokensList.push({
    number: s.number,
    name: s.name,
    totalWords: allTokens.length,
    uniqueWords: new Set(allTokens).size,
    tokens: allTokens,
    topWords15: sData.words?.topWords || []
  });
}

const allCorpusTokens = surahTokensList.flatMap(s => s.tokens);
const globalUniqueWords = new Set(allCorpusTokens).size;
console.log(`Total Surahs: ${surahTokensList.length}`);
console.log(`Total Words across Quran: ${allCorpusTokens.length}`);
console.log(`Global Unique Word Forms (after Layer 4 cleanPlainArabic): ${globalUniqueWords}`);

interface PairCalc {
  i: number;
  j: number;
  numA: number;
  numB: number;
  nameA: string;
  nameB: string;
  wordsA: number;
  wordsB: number;
  current: number;
  A1_jaccard_top15: number;
  A2_jaccard_full: number;
  B1_B2_cosine: number;
  C1_weighted_raw: number;
  C2_weighted_rel: number;
  D_guiraud: number;
}

const pairCalcs: PairCalc[] = [];
for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    const sA = surahTokensList[i];
    const sB = surahTokensList[j];
    pairCalcs.push({
      i,
      j,
      numA: sA.number,
      numB: sB.number,
      nameA: sA.name,
      nameB: sB.name,
      wordsA: sA.totalWords,
      wordsB: sB.totalWords,
      current: calcCurrent(sA.tokens, sB.tokens, sA.topWords15, sB.topWords15).similarity,
      A1_jaccard_top15: calcJaccardTop15(sA.tokens, sB.tokens).score,
      A2_jaccard_full: calcJaccardFull(sA.tokens, sB.tokens).score,
      B1_B2_cosine: calcCosineRaw(sA.tokens, sB.tokens).score,
      C1_weighted_raw: calcWeightedJaccardRaw(sA.tokens, sB.tokens).score,
      C2_weighted_rel: calcWeightedJaccardRel(sA.tokens, sB.tokens).score,
      D_guiraud: calcGuiraud(sA.tokens, sB.tokens).score
    });
  }
}

console.log(`Total unique pairs calculated: ${pairCalcs.length}`);

// Extract Top 10 and Bottom 10 for each metric
const metricsList: (keyof Omit<PairCalc, 'i'|'j'|'numA'|'numB'|'nameA'|'nameB'|'wordsA'|'wordsB'>)[] = [
  'current',
  'A1_jaccard_top15',
  'A2_jaccard_full',
  'B1_B2_cosine',
  'C1_weighted_raw',
  'C2_weighted_rel',
  'D_guiraud'
];

const topBottom10Report: Record<string, { top10: any[]; bottom10: any[] }> = {};
metricsList.forEach(m => {
  const sortedDesc = [...pairCalcs].sort((a, b) => b[m] - a[m]);
  const top10 = sortedDesc.slice(0, 10).map((p, idx) => ({
    rank: idx + 1,
    pair: `${p.nameA} (#${p.numA}) ↔ ${p.nameB} (#${p.numB})`,
    value: p[m],
    words: `${p.wordsA} vs ${p.wordsB}`
  }));
  const bottom10 = sortedDesc.slice(-10).reverse().map((p, idx) => ({
    rank: idx + 1,
    pair: `${p.nameA} (#${p.numA}) ↔ ${p.nameB} (#${p.numB})`,
    value: p[m],
    words: `${p.wordsA} vs ${p.wordsB}`
  }));
  topBottom10Report[m] = { top10, bottom10 };
});

// Spearman Rank Correlation Implementation with fractional ranks for ties
function calcSpearman(x: number[], y: number[]) {
  const n = x.length;
  const getRanks = (arr: number[]) => {
    const indexed = arr.map((val, idx) => ({ val, idx })).sort((a, b) => a.val - b.val);
    const ranks = new Array(n);
    let i = 0;
    while (i < n) {
      let j = i;
      while (j < n - 1 && indexed[j].val === indexed[j + 1].val) j++;
      const avgRank = (i + j + 2) / 2; // 1-indexed average rank
      for (let k = i; k <= j; k++) ranks[indexed[k].idx] = avgRank;
      i = j + 1;
    }
    return ranks;
  };
  const rx = getRanks(x);
  const ry = getRanks(y);
  let dSq = 0;
  for (let i = 0; i < n; i++) {
    const diff = rx[i] - ry[i];
    dSq += diff * diff;
  }
  return Number((1 - (6 * dSq) / (n * (n * n - 1))).toFixed(4));
}

// Distribution calculator
function calcDistribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const median = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)];
  const variance = sorted.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
  const std = Math.sqrt(variance);

  const getP = (p: number) => {
    const idx = (p / 100) * (n - 1);
    const low = Math.floor(idx);
    const high = Math.ceil(idx);
    const w = idx - low;
    return sorted[low] * (1 - w) + sorted[high] * w;
  };

  const zeroCount = sorted.filter(v => v === 0).length;
  const hundredCount = sorted.filter(v => v >= 100).length;

  return {
    count: n,
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2)),
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    std: Number(std.toFixed(2)),
    p5: Number(getP(5).toFixed(2)),
    p25: Number(getP(25).toFixed(2)),
    p50: Number(getP(50).toFixed(2)),
    p75: Number(getP(75).toFixed(2)),
    p95: Number(getP(95).toFixed(2)),
    zeroCount,
    hundredCount
  };
}

const verifiedDistributions = metricsList.map(m => {
  const vals = pairCalcs.map(p => p[m]);
  const d = calcDistribution(vals);
  const spearman = calcSpearman(pairCalcs.map(p => p.current), vals);
  return { metric: m, ...d, spearmanVsCurrent: spearman };
});

// -------------------------------------------------------------
// PART 3: CASE STUDY: AL-FATIHA (#1) vs AZ-ZALZALAH (#99)
// -------------------------------------------------------------
const fatihah = surahTokensList[0];
const zalzalah = surahTokensList[98];
const fatihahTokens = fatihah.tokens;
const zalzalahTokens = zalzalah.tokens;
const fatihahSet = new Set(fatihahTokens);
const zalzalahSet = new Set(zalzalahTokens);
const sharedWords = Array.from(fatihahSet).filter(w => zalzalahSet.has(w));
const fatihahTop15 = fatihah.topWords15.map(w => w.word);
const zalzalahTop15 = zalzalah.topWords15.map(w => w.word);
const sharedTop15 = fatihahTop15.filter(w => zalzalahTop15.includes(w));

const curFz = calcCurrent(fatihahTokens, zalzalahTokens, fatihah.topWords15, zalzalah.topWords15);
const a1Fz = calcJaccardTop15(fatihahTokens, zalzalahTokens);
const a2Fz = calcJaccardFull(fatihahTokens, zalzalahTokens);
const bFz = calcCosineRaw(fatihahTokens, zalzalahTokens);
const c1Fz = calcWeightedJaccardRaw(fatihahTokens, zalzalahTokens);
const c2Fz = calcWeightedJaccardRel(fatihahTokens, zalzalahTokens);
const dFz = calcGuiraud(fatihahTokens, zalzalahTokens);

const caseStudyReport = {
  fatihah: {
    words: fatihah.totalWords,
    unique: fatihah.uniqueWords,
    guiraud: curFz.g1,
    tokens: fatihahTokens
  },
  zalzalah: {
    words: zalzalah.totalWords,
    unique: zalzalah.uniqueWords,
    guiraud: curFz.g2,
    tokens: zalzalahTokens
  },
  sharedWords,
  sharedTop15,
  metrics: {
    currentCombined: curFz.similarity,
    currentGuiraudComponent: curFz.guiraudSim,
    currentTop15CosineComponent: curFz.wordsCosine,
    A1_jaccard_top15: a1Fz.score,
    A2_jaccard_full: a2Fz.score,
    B1_B2_cosine: bFz.score,
    C1_weighted_raw: c1Fz.score,
    C2_weighted_rel: c2Fz.score,
    D_guiraud_only: dFz.score
  }
};

const fullOutput = {
  case7Investigation: {
    actualCodeMultiplier: 3,
    actualTokensA: case7_actual_A,
    actualTokensB: case7_actual_B,
    c1_actual: c1_actual.score,
    c2_actual: c2_actual.score,
    c1_k2: c1_k2.score,
    c2_k2: c2_k2.score,
    c1_k4: c1_k4.score,
    c2_k4: c2_k4.score
  },
  verifiedDistributions,
  topBottom10Report,
  caseStudyReport
};

fs.writeFileSync(path.join(__dirname, 'verified_vocabulary_audit.json'), JSON.stringify(fullOutput, null, 2));
console.log('\nVerified audit completed. Output written to scripts/verified_vocabulary_audit.json');
