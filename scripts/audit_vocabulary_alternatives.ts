import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Normalization and tokenization functions from quran_normalization.cjs
function cleanPlainArabic(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا') // Hamzat Wasl -> Alif
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '') // Tatweel
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAyahWords(cleanAyahPlain: string): string[] {
  if (!cleanAyahPlain) return [];
  return cleanAyahPlain.split(/\s+/).filter(w => w.length > 0 && /[\u0621-\u064A]/.test(w));
}

// 2. Synthetic Test Runner
interface SyntheticCase {
  id: number;
  name: string;
  desc: string;
  tokensA: string[];
  tokensB: string[];
}

const SYNTHETIC_CASES: SyntheticCase[] = [
  {
    id: 1,
    name: 'مجموعتان فارغتان',
    desc: 'سورتان بلا كلمات إطلاقاً',
    tokensA: [],
    tokensB: []
  },
  {
    id: 2,
    name: 'فارغة وأخرى غير فارغة',
    desc: 'سورة فارغة مقارنة بسورة بها كلمات',
    tokensA: [],
    tokensB: ['كتاب', 'هدى', 'متقين']
  },
  {
    id: 3,
    name: 'مجموعتان متطابقتان تماماً',
    desc: 'نفس النص والتكرار تماماً',
    tokensA: ['الحمد', 'لله', 'رب', 'العالمين', 'الرحمن', 'الرحيم'],
    tokensB: ['الحمد', 'لله', 'رب', 'العالمين', 'الرحمن', 'الرحيم']
  },
  {
    id: 4,
    name: 'مجموعتان منفصلتان بلا كلمات مشتركة',
    desc: 'صفر تقاطع في المفردات',
    tokensA: ['شمس', 'قمر', 'سماء', 'نجم'],
    tokensB: ['أرض', 'جبل', 'شجر', 'بحر']
  },
  {
    id: 5,
    name: 'مجموعتان تتشاركان نصف مفرداتهما',
    desc: 'مفردات متداخلة جزئياً بتكرار أحادي',
    tokensA: ['إيمان', 'إسلام', 'صلاة', 'زكاة'],
    tokensB: ['صلاة', 'زكاة', 'صوم', 'حج']
  },
  {
    id: 6,
    name: 'نفس المفردات مع اختلاف كبير في التكرارات',
    desc: 'نفس الكلمات ولكن سورة تركز على كلمة واحدة بكثافة',
    tokensA: ['صبر', 'شكر'],
    tokensB: ['صبر', 'صبر', 'صبر', 'صبر', 'صبر', 'صبر', 'صبر', 'صبر', 'صبر', 'شكر']
  },
  {
    id: 7,
    name: 'نفس النسب مع اختلاف طول النص (تكرار مضاعف)',
    desc: 'سورة قصيرة وسورة أطول تمثل تكراراً متماثل النسب',
    tokensA: ['حق', 'باطل'],
    tokensB: ['حق', 'حق', 'حق', 'باطل', 'باطل', 'باطل']
  },
  {
    id: 8,
    name: 'سورتان تتشاركان كلمات شائعة فقط (أدوات/حروف/شائعات)',
    desc: 'اشتراك في حروف وأدوات وظيفية دون مفردات مميزة',
    tokensA: ['في', 'من', 'على', 'الله', 'سماء', 'نور'],
    tokensB: ['في', 'من', 'على', 'الله', 'أرض', 'ظلمات']
  },
  {
    id: 9,
    name: 'سورتان تتشاركان كلمات قليلة نادرة فقط',
    desc: 'كلمة معجمية نادرة فريدة مشتركة وباقي المفردات متباعدة',
    tokensA: ['أبابيل', 'سجيل', 'فيل', 'كَيْد'],
    tokensB: ['أبابيل', 'طارق', 'ثاقب', 'نجم', 'حافظ']
  },
  {
    id: 10,
    name: 'سورة قصيرة جداً مقارنة بسورة طويلة جداً',
    desc: 'سورة من 3 كلمات تشترك كلها في سورة من 100 كلمة',
    tokensA: ['الله', 'أحد', 'صمد'],
    tokensB: [
      'الله', 'أحد', 'صمد',
      ...Array(97).fill(0).map((_, i) => `كلمة_${i}`)
    ]
  }
];

// Helper to build word map from tokens
function buildFreqMap(tokens: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const t of tokens) {
    map[t] = (map[t] || 0) + 1;
  }
  return map;
}

// 3. Definitions of Alternatives

// Baseline Current: 50% Guiraud + 50% Top-15 Cosine
function calcCurrent(
  tokensA: string[], 
  tokensB: string[], 
  top15A?: { word: string; percentage: number }[],
  top15B?: { word: string; percentage: number }[]
): { similarity: number; guiraudSim: number; wordsCosine: number } {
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

  // Top 15 words
  const tA = top15A || Object.entries(mapA)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([w, c]) => ({ word: w, percentage: (c / n1) * 100 }));
  const tB = top15B || Object.entries(mapB)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([w, c]) => ({ word: w, percentage: (c / n2) * 100 }));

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

  return { similarity: combined, guiraudSim, wordsCosine };
}

// Alternative A1: Jaccard on Top 15 words
function calcJaccardTop15(tokensA: string[], tokensB: string[]): number {
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const setA = new Set(Object.entries(mapA).sort((a, b) => b[1] - a[1]).slice(0, 15).map(e => e[0]));
  const setB = new Set(Object.entries(mapB).sort((a, b) => b[1] - a[1]).slice(0, 15).map(e => e[0]));

  if (setA.size === 0 && setB.size === 0) return 100.0;
  if (setA.size === 0 || setB.size === 0) return 0.0;

  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return Number(((intersection / union) * 100).toFixed(1));
}

// Alternative A2: Jaccard on Full Surface Vocabulary
function calcJaccardFull(tokensA: string[], tokensB: string[]): number {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (setA.size === 0 && setB.size === 0) return 100.0;
  if (setA.size === 0 || setB.size === 0) return 0.0;

  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return Number(((intersection / union) * 100).toFixed(1));
}

// Alternative B1: Cosine Similarity on Raw Frequencies (Full Vocab)
function calcCosineRaw(tokensA: string[], tokensB: string[]): number {
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));
  if (allWords.length === 0) return 100.0;

  let dot = 0, normA = 0, normB = 0;
  for (const w of allWords) {
    const a = mapA[w] || 0;
    const b = mapB[w] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0.0;
  return Number(((dot / (Math.sqrt(normA) * Math.sqrt(normB))) * 100).toFixed(1));
}

// Alternative B2: Cosine Similarity on Relative Frequencies (Full Vocab: p_w = count / N)
function calcCosineRelative(tokensA: string[], tokensB: string[]): number {
  const nA = tokensA.length;
  const nB = tokensB.length;
  if (nA === 0 && nB === 0) return 100.0;
  if (nA === 0 || nB === 0) return 0.0;

  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));

  let dot = 0, normA = 0, normB = 0;
  for (const w of allWords) {
    const pA = (mapA[w] || 0) / nA;
    const pB = (mapB[w] || 0) / nB;
    dot += pA * pB;
    normA += pA * pA;
    normB += pB * pB;
  }
  if (normA === 0 || normB === 0) return 0.0;
  return Number(((dot / (Math.sqrt(normA) * Math.sqrt(normB))) * 100).toFixed(1));
}

// Alternative C1: Weighted Jaccard on Raw Frequencies: sum(min(a,b)) / sum(max(a,b))
function calcWeightedJaccardRaw(tokensA: string[], tokensB: string[]): number {
  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));
  if (allWords.length === 0) return 100.0;

  let sumMin = 0, sumMax = 0;
  for (const w of allWords) {
    const a = mapA[w] || 0;
    const b = mapB[w] || 0;
    sumMin += Math.min(a, b);
    sumMax += Math.max(a, b);
  }
  if (sumMax === 0) return 100.0;
  return Number(((sumMin / sumMax) * 100).toFixed(1));
}

// Alternative C2: Weighted Jaccard on Relative Frequencies: sum(min(pA,pB)) / sum(max(pA,pB))
function calcWeightedJaccardRel(tokensA: string[], tokensB: string[]): number {
  const nA = tokensA.length;
  const nB = tokensB.length;
  if (nA === 0 && nB === 0) return 100.0;
  if (nA === 0 || nB === 0) return 0.0;

  const mapA = buildFreqMap(tokensA);
  const mapB = buildFreqMap(tokensB);
  const allWords = Array.from(new Set([...Object.keys(mapA), ...Object.keys(mapB)]));

  let sumMin = 0, sumMax = 0;
  for (const w of allWords) {
    const pA = (mapA[w] || 0) / nA;
    const pB = (mapB[w] || 0) / nB;
    sumMin += Math.min(pA, pB);
    sumMax += Math.max(pA, pB);
  }
  if (sumMax === 0) return 100.0;
  return Number(((sumMin / sumMax) * 100).toFixed(1));
}

// Alternative D: Guiraud Richness Proximity isolated
function calcGuiraudProximity(tokensA: string[], tokensB: string[]): number {
  const n1 = tokensA.length || 1;
  const n2 = tokensB.length || 1;
  const v1 = new Set(tokensA).size;
  const v2 = new Set(tokensB).size;
  const g1 = Number((v1 / Math.sqrt(n1)).toFixed(2));
  const g2 = Number((v2 / Math.sqrt(n2)).toFixed(2));
  const diff = Math.abs(g1 - g2);
  const maxG = Math.max(g1, g2, 1);
  return Number((Math.max(0, 1 - (diff / maxG)) * 100).toFixed(1));
}

// 4. Execution of Synthetic Tests
console.log('===================================================================');
console.log('       SYNTHETIC BENCHMARK: 10 CONTROLLED TEST CASES              ');
console.log('===================================================================');

const synthResults = SYNTHETIC_CASES.map(c => {
  const cur = calcCurrent(c.tokensA, c.tokensB);
  const a1 = calcJaccardTop15(c.tokensA, c.tokensB);
  const a2 = calcJaccardFull(c.tokensA, c.tokensB);
  const b1 = calcCosineRaw(c.tokensA, c.tokensB);
  const b2 = calcCosineRelative(c.tokensA, c.tokensB);
  const c1 = calcWeightedJaccardRaw(c.tokensA, c.tokensB);
  const c2 = calcWeightedJaccardRel(c.tokensA, c.tokensB);
  const d_guiraud = calcGuiraudProximity(c.tokensA, c.tokensB);

  return {
    id: c.id,
    name: c.name,
    tokensA_len: c.tokensA.length,
    tokensB_len: c.tokensB.length,
    current: cur.similarity,
    current_guiraud: Number(cur.guiraudSim.toFixed(1)),
    current_cosine_top15: Number(cur.wordsCosine.toFixed(1)),
    A1_jaccard_top15: a1,
    A2_jaccard_full: a2,
    B1_cosine_raw: b1,
    B2_cosine_rel: b2,
    C1_weighted_jaccard_raw: c1,
    C2_weighted_jaccard_rel: c2,
    D_guiraud_only: d_guiraud
  };
});

console.table(synthResults);

// 5. Corpus Benchmark on All 6,441 Surah Pairs
const quranCorpusPath = path.join(__dirname, '..', 'src', 'data', 'quranCorpus.json');
const surahsJsonPath = path.join(__dirname, '..', 'src', 'data', 'surahs.json');

const quranCorpus = JSON.parse(fs.readFileSync(quranCorpusPath, 'utf8'));
const surahsData = JSON.parse(fs.readFileSync(surahsJsonPath, 'utf8'));

console.log(`\nLoaded ${quranCorpus.length} surahs from quranCorpus.json.`);

// Precompute tokens for each surah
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

console.log('Surah tokens extracted. Total words across Quran:', surahTokensList.reduce((acc, s) => acc + s.totalWords, 0));

// Compute metrics across all 6,441 pairs
interface PairRecord {
  i: number;
  j: number;
  surahA: string;
  surahB: string;
  numA: number;
  numB: number;
  wordsA: number;
  wordsB: number;
  current: number;
  A1_jaccard_top15: number;
  A2_jaccard_full: number;
  B1_cosine_raw: number;
  B2_cosine_rel: number;
  C1_weighted_raw: number;
  C2_weighted_rel: number;
  D_guiraud: number;
}

const pairs: PairRecord[] = [];
for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    const sA = surahTokensList[i];
    const sB = surahTokensList[j];

    const cur = calcCurrent(sA.tokens, sB.tokens, sA.topWords15, sB.topWords15).similarity;
    const a1 = calcJaccardTop15(sA.tokens, sB.tokens);
    const a2 = calcJaccardFull(sA.tokens, sB.tokens);
    const b1 = calcCosineRaw(sA.tokens, sB.tokens);
    const b2 = calcCosineRelative(sA.tokens, sB.tokens);
    const c1 = calcWeightedJaccardRaw(sA.tokens, sB.tokens);
    const c2 = calcWeightedJaccardRel(sA.tokens, sB.tokens);
    const d_g = calcGuiraudProximity(sA.tokens, sB.tokens);

    pairs.push({
      i,
      j,
      surahA: sA.name,
      surahB: sB.name,
      numA: sA.number,
      numB: sB.number,
      wordsA: sA.totalWords,
      wordsB: sB.totalWords,
      current: cur,
      A1_jaccard_top15: a1,
      A2_jaccard_full: a2,
      B1_cosine_raw: b1,
      B2_cosine_rel: b2,
      C1_weighted_raw: c1,
      C2_weighted_rel: c2,
      D_guiraud: d_g
    });
  }
}

console.log(`\nComputed all ${pairs.length} unique surah pairs.`);

// Statistical distribution calculator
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

  const getPercentile = (p: number) => {
    const idx = (p / 100) * (n - 1);
    const lower = Math.floor(idx);
    const upper = Math.ceil(idx);
    const weight = idx - lower;
    return sorted[lower] * (1 - weight) + sorted[upper] * weight;
  };

  const zeros = sorted.filter(v => v === 0).length;
  const hundreds = sorted.filter(v => v >= 100).length;

  return {
    count: n,
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2)),
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    std: Number(std.toFixed(2)),
    p5: Number(getPercentile(5).toFixed(2)),
    p25: Number(getPercentile(25).toFixed(2)),
    p50: Number(getPercentile(50).toFixed(2)),
    p75: Number(getPercentile(75).toFixed(2)),
    p95: Number(getPercentile(95).toFixed(2)),
    zeroCount: zeros,
    zeroPct: Number(((zeros / n) * 100).toFixed(2)),
    hundredCount: hundreds
  };
}

// Spearman Rank Correlation
function calcSpearman(x: number[], y: number[]): number {
  const n = x.length;
  const rank = (arr: number[]) => {
    const sorted = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const ranks = new Array(n);
    let i = 0;
    while (i < n) {
      let j = i;
      while (j < n - 1 && sorted[j].v === sorted[j + 1].v) j++;
      const avgRank = (i + j + 2) / 2;
      for (let k = i; k <= j; k++) {
        ranks[sorted[k].i] = avgRank;
      }
      i = j + 1;
    }
    return ranks;
  };

  const rx = rank(x);
  const ry = rank(y);
  let dSq = 0;
  for (let i = 0; i < n; i++) {
    const diff = rx[i] - ry[i];
    dSq += diff * diff;
  }
  return Number((1 - (6 * dSq) / (n * (n * n - 1))).toFixed(4));
}

const metricKeys: (keyof Omit<PairRecord, 'i'|'j'|'surahA'|'surahB'|'numA'|'numB'|'wordsA'|'wordsB'>)[] = [
  'current',
  'A1_jaccard_top15',
  'A2_jaccard_full',
  'B1_cosine_raw',
  'B2_cosine_rel',
  'C1_weighted_raw',
  'C2_weighted_rel',
  'D_guiraud'
];

console.log('\n===================================================================');
console.log('       CORPUS DISTRIBUTION STATISTICS (6,441 PAIRS)               ');
console.log('===================================================================');

const distSummary = metricKeys.map(k => {
  const vals = pairs.map(p => p[k]);
  const d = calcDistribution(vals);
  const spearman = calcSpearman(pairs.map(p => p.current), vals);
  return {
    metric: k,
    min: d.min,
    max: d.max,
    mean: d.mean,
    median: d.median,
    std: d.std,
    p5: d.p5,
    p25: d.p25,
    p50: d.p50,
    p75: d.p75,
    p95: d.p95,
    zeroCount: d.zeroCount,
    zeroPct: `${d.zeroPct}%`,
    hundredCount: d.hundredCount,
    spearmanVsCurrent: spearman
  };
});

console.table(distSummary);

// 6. Case Study: Al-Fatiha (#1) and Az-Zalzalah (#99)
const fatihah = surahTokensList[0];
const zalzalah = surahTokensList[98];

const fatihahTokens = fatihah.tokens;
const zalzalahTokens = zalzalah.tokens;

const fatihahSet = new Set(fatihahTokens);
const zalzalahSet = new Set(zalzalahTokens);

const sharedFullWords = Array.from(fatihahSet).filter(w => zalzalahSet.has(w));
const fatihahTop15Words = fatihah.topWords15.map(w => w.word);
const zalzalahTop15Words = zalzalah.topWords15.map(w => w.word);
const sharedTop15Words = fatihahTop15Words.filter(w => zalzalahTop15Words.includes(w));

const pairFatihahZalzalah = pairs.find(p => (p.numA === 1 && p.numB === 99) || (p.numA === 99 && p.numB === 1));

console.log('\n===================================================================');
console.log('   CASE STUDY: AL-FATIHA (#1) vs AZ-ZALZALAH (#99)                ');
console.log('===================================================================');
console.log('Al-Fatiha Total Words:', fatihah.totalWords, '| Unique:', fatihah.uniqueWords);
console.log('Az-Zalzalah Total Words:', zalzalah.totalWords, '| Unique:', zalzalah.uniqueWords);
console.log('Shared Full Words:', sharedFullWords.length, sharedFullWords);
console.log('Shared Top 15 Words:', sharedTop15Words.length, sharedTop15Words);
console.log('\nCalculated Metrics for Fatihah ↔ Zalzalah:');
console.log('  Current Combined Similarity:', pairFatihahZalzalah?.current + '%');
console.log('    -> Guiraud Proximity component:', calcGuiraudProximity(fatihahTokens, zalzalahTokens) + '%');
console.log('    -> Top-15 Words Cosine component:', calcCurrent(fatihahTokens, zalzalahTokens).wordsCosine + '%');
console.log('  Alternative A1 (Jaccard Top 15):', pairFatihahZalzalah?.A1_jaccard_top15 + '%');
console.log('  Alternative A2 (Jaccard Full):', pairFatihahZalzalah?.A2_jaccard_full + '%');
console.log('  Alternative B1 (Cosine Raw Freq):', pairFatihahZalzalah?.B1_cosine_raw + '%');
console.log('  Alternative B2 (Cosine Relative Freq):', pairFatihahZalzalah?.B2_cosine_rel + '%');
console.log('  Alternative C1 (Weighted Jaccard Raw):', pairFatihahZalzalah?.C1_weighted_raw + '%');
console.log('  Alternative C2 (Weighted Jaccard Rel):', pairFatihahZalzalah?.C2_weighted_rel + '%');
console.log('  Alternative D (Guiraud Proximity Only):', pairFatihahZalzalah?.D_guiraud + '%');

// 7. Top 10 and Bottom 10 Pairs for Each Alternative
console.log('\n===================================================================');
console.log('   TOP 10 AND BOTTOM 10 PAIRS PER METRIC                          ');
console.log('===================================================================');

metricKeys.forEach(k => {
  const sortedDesc = [...pairs].sort((a, b) => (b[k] as number) - (a[k] as number));
  console.log(`\n--- Metric: ${k} ---`);
  console.log('TOP 5 PAIRS:');
  sortedDesc.slice(0, 5).forEach((p, idx) => {
    console.log(`  ${idx + 1}. [${p.surahA} (#${p.numA}) ↔ ${p.surahB} (#${p.numB})]: ${p[k]}% (words: ${p.wordsA} vs ${p.wordsB})`);
  });
  console.log('BOTTOM 5 PAIRS:');
  sortedDesc.slice(-5).reverse().forEach((p, idx) => {
    console.log(`  ${idx + 1}. [${p.surahA} (#${p.numA}) ↔ ${p.surahB} (#${p.numB})]: ${p[k]}% (words: ${p.wordsA} vs ${p.wordsB})`);
  });
});

// 8. Investigation into Zero Shared Top 15 vs Non-Zero Full Vocabulary
let zeroTop15Count = 0;
let zeroTop15ButSharedFullCount = 0;
let zeroFullCount = 0;

pairs.forEach(p => {
  if (p.A1_jaccard_top15 === 0) {
    zeroTop15Count++;
    if (p.A2_jaccard_full > 0) {
      zeroTop15ButSharedFullCount++;
    }
  }
  if (p.A2_jaccard_full === 0) {
    zeroFullCount++;
  }
});

console.log('\n===================================================================');
console.log('   ZERO-OVERLAP ANALYSIS (TOP 15 vs FULL VOCABULARY)              ');
console.log('===================================================================');
console.log(`Pairs with 0 shared words in Top 15: ${zeroTop15Count} / 6,441 (${((zeroTop15Count / 6441) * 100).toFixed(1)}%)`);
console.log(`Pairs with 0 in Top 15 BUT >0 shared in Full Vocab: ${zeroTop15ButSharedFullCount} / ${zeroTop15Count} (${((zeroTop15ButSharedFullCount / zeroTop15Count) * 100).toFixed(1)}%)`);
console.log(`Pairs with strictly 0 shared words in Full Vocab: ${zeroFullCount} / 6,441 (${((zeroFullCount / 6441) * 100).toFixed(1)}%)`);

// Save benchmark summary to json for safe reporting
const outReport = {
  distSummary,
  synthResults,
  fatihahZalzalah: {
    sharedFullWords,
    sharedTop15Words,
    metrics: pairFatihahZalzalah
  },
  zeroOverlapAnalysis: {
    zeroTop15Count,
    zeroTop15ButSharedFullCount,
    zeroFullCount
  }
};

fs.writeFileSync(path.join(__dirname, 'vocabulary_audit_report.json'), JSON.stringify(outReport, null, 2));
console.log('\nReport written to scripts/vocabulary_audit_report.json');
