import fs from 'fs';
import path from 'path';

const corpus = JSON.parse(fs.readFileSync(path.resolve('src/data/quranCorpus.json'), 'utf8'));
const surahs = JSON.parse(fs.readFileSync(path.resolve('src/data/surahs.json'), 'utf8'));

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

// Extract tokens for all 114 surahs
interface SurahInfo {
  number: number;
  name: string;
  totalWords: number;
  uniqueWords: number;
  tokens: string[];
  freqMap: Record<string, number>;
  top15: { word: string; percentage: number }[];
}

const surahList: SurahInfo[] = [];
for (let i = 0; i < 114; i++) {
  const c = corpus[i];
  const s = surahs[i];
  const tokens: string[] = [];
  c.ayahs.forEach((a: any) => {
    tokens.push(...extractAyahWords(cleanPlainArabic(a.textUthmani)));
  });
  surahList.push({
    number: c.number,
    name: s.name,
    totalWords: tokens.length,
    uniqueWords: new Set(tokens).size,
    tokens,
    freqMap: buildFreqMap(tokens),
    top15: s.words?.topWords || []
  });
}

// 1. EXACT GUIRAUD AUDIT FOR ALL 114 SURAHS
interface GuiraudAuditItem {
  id: number;
  name: string;
  totalWords: number;
  actualV: number;
  ttrReported: number;
  reconstructedV: number;
  vDiff: number;
  actualGuiraud: number;
  reconstructedGuiraud: number;
  guiraudDiff: number;
  guiraudRelErrorPct: number;
}

const guiraudAudit: GuiraudAuditItem[] = [];
for (let i = 0; i < 114; i++) {
  const s = surahs[i];
  const n = s.totalWords;
  const actualV = s.uniqueWordsCount;
  const ttr = s.vocabularyDiversity; // rounded to 2 decimals
  const reconstructedV = Math.round((ttr / 100) * n);
  const vDiff = Math.abs(actualV - reconstructedV);

  const actualGuiraud = actualV / Math.sqrt(n);
  const reconstructedGuiraud = reconstructedV / Math.sqrt(n);
  const guiraudDiff = Math.abs(actualGuiraud - reconstructedGuiraud);
  const guiraudRelErrorPct = (guiraudDiff / actualGuiraud) * 100;

  guiraudAudit.push({
    id: s.id,
    name: s.name,
    totalWords: n,
    actualV,
    ttrReported: ttr,
    reconstructedV,
    vDiff,
    actualGuiraud: Number(actualGuiraud.toFixed(4)),
    reconstructedGuiraud: Number(reconstructedGuiraud.toFixed(4)),
    guiraudDiff: Number(guiraudDiff.toFixed(4)),
    guiraudRelErrorPct: Number(guiraudRelErrorPct.toFixed(3))
  });
}

const surahsWithVDiff = guiraudAudit.filter(g => g.vDiff > 0);
const maxVDiffItem = [...guiraudAudit].sort((a, b) => b.vDiff - a.vDiff)[0];
const maxGDiffItem = [...guiraudAudit].sort((a, b) => b.guiraudDiff - a.guiraudDiff)[0];

// Pairwise impact on Guiraud score:
// In calculateVocabularySimilarity:
// const g1 = Math.round((v1 / Math.sqrt(n1Words)) * 100) / 100;
// const g2 = Math.round((v2 / Math.sqrt(n2Words)) * 100) / 100;
// const guiraudDiff = Math.abs(g1 - g2);
// const maxGuiraud = Math.max(g1, g2, 1);
// const guiraudSim = Math.max(0, (1 - guiraudDiff / maxGuiraud) * 100);

let maxGuiraudPairDiff = 0;
let maxGuiraudPair: any = null;

for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    const s1 = surahs[i];
    const s2 = surahs[j];

    // Reconstructed (current production code)
    const n1 = s1.totalWords;
    const n2 = s2.totalWords;
    const recV1 = Math.round((s1.vocabularyDiversity / 100) * n1);
    const recV2 = Math.round((s2.vocabularyDiversity / 100) * n2);
    const recG1 = Math.round((recV1 / Math.sqrt(n1)) * 100) / 100;
    const recG2 = Math.round((recV2 / Math.sqrt(n2)) * 100) / 100;
    const recGDiff = Math.abs(recG1 - recG2);
    const recMaxG = Math.max(recG1, recG2, 1);
    const recSim = Math.max(0, (1 - recGDiff / recMaxG) * 100);

    // Exact using actual uniqueWordsCount
    const actV1 = s1.uniqueWordsCount;
    const actV2 = s2.uniqueWordsCount;
    const actG1 = Math.round((actV1 / Math.sqrt(n1)) * 100) / 100;
    const actG2 = Math.round((actV2 / Math.sqrt(n2)) * 100) / 100;
    const actGDiff = Math.abs(actG1 - actG2);
    const actMaxG = Math.max(actG1, actG2, 1);
    const actSim = Math.max(0, (1 - actGDiff / actMaxG) * 100);

    const pairDiff = Math.abs(recSim - actSim);
    if (pairDiff > maxGuiraudPairDiff) {
      maxGuiraudPairDiff = pairDiff;
      maxGuiraudPair = {
        surahA: s1.name,
        surahB: s2.name,
        recSim: Number(recSim.toFixed(2)),
        actSim: Number(actSim.toFixed(2)),
        diff: Number(pairDiff.toFixed(2))
      };
    }
  }
}

// 2. PAIRWISE METRICS CALCULATION (6,441 pairs)
interface PairMetricData {
  pairId: string;
  numA: number;
  nameA: string;
  wordsA: number;
  numB: number;
  nameB: number;
  wordsB: number;
  current: number;
  A2_jaccard_full: number;
  B_cosine: number;
  C2_weighted_rel: number;
  sharedWordsCount: number;
}

const pairRecords: any[] = [];

for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    const sA = surahList[i];
    const sB = surahList[j];

    // Current
    const n1 = sA.totalWords;
    const n2 = sB.totalWords;
    const v1 = Math.round((surahs[i].vocabularyDiversity / 100) * n1);
    const v2 = Math.round((surahs[j].vocabularyDiversity / 100) * n2);
    const g1 = Math.round((v1 / Math.sqrt(n1)) * 100) / 100;
    const g2 = Math.round((v2 / Math.sqrt(n2)) * 100) / 100;
    const gDiff = Math.abs(g1 - g2);
    const maxG = Math.max(g1, g2, 1);
    const guiraudSim = Math.max(0, (1 - gDiff / maxG) * 100);

    // Current Cosine Top15
    const topMapA: Record<string, number> = {};
    const topMapB: Record<string, number> = {};
    sA.top15.forEach(tw => { topMapA[tw.word] = tw.percentage; });
    sB.top15.forEach(tw => { topMapB[tw.word] = tw.percentage; });
    const topWords = Array.from(new Set([...Object.keys(topMapA), ...Object.keys(topMapB)]));
    let dot15 = 0, nA15 = 0, nB15 = 0;
    for (const w of topWords) {
      const a = topMapA[w] || 0;
      const b = topMapB[w] || 0;
      dot15 += a * b;
      nA15 += a * a;
      nB15 += b * b;
    }
    const wordsSim = (nA15 > 0 && nB15 > 0) ? (dot15 / (Math.sqrt(nA15) * Math.sqrt(nB15))) * 100 : 0;
    const current = Number((0.5 * guiraudSim + 0.5 * wordsSim).toFixed(1));

    // A2: Jaccard Full
    const setA = new Set(sA.tokens);
    const setB = new Set(sB.tokens);
    let shared = 0;
    for (const w of setA) if (setB.has(w)) shared++;
    const unionSize = new Set([...setA, ...setB]).size;
    const a2 = Number(((shared / unionSize) * 100).toFixed(1));

    // B: Cosine (B1 == B2 identically)
    const allVocab = Array.from(new Set([...Object.keys(sA.freqMap), ...Object.keys(sB.freqMap)]));
    let dot = 0, nSqA = 0, nSqB = 0;
    for (const w of allVocab) {
      const a = sA.freqMap[w] || 0;
      const b = sB.freqMap[w] || 0;
      dot += a * b;
      nSqA += a * a;
      nSqB += b * b;
    }
    const bCos = (nSqA > 0 && nSqB > 0) ? Number(((dot / (Math.sqrt(nSqA) * Math.sqrt(nSqB))) * 100).toFixed(1)) : 0;

    // C2: Weighted Jaccard Relative
    let sumMin = 0, sumMax = 0;
    for (const w of allVocab) {
      const pA = (sA.freqMap[w] || 0) / n1;
      const pB = (sB.freqMap[w] || 0) / n2;
      sumMin += Math.min(pA, pB);
      sumMax += Math.max(pA, pB);
    }
    const c2 = sumMax > 0 ? Number(((sumMin / sumMax) * 100).toFixed(1)) : 0;

    pairRecords.push({
      numA: sA.number,
      nameA: sA.name,
      wordsA: sA.totalWords,
      numB: sB.number,
      nameB: sB.name,
      wordsB: sB.totalWords,
      current,
      A2_jaccard_full: a2,
      B_cosine: bCos,
      C2_weighted_rel: c2,
      sharedWordsCount: shared
    });
  }
}

// 3. TOP 10 and BOTTOM 10 WITH TIE-BREAKING
// Deterministic tie-breaker:
// Primary: value descending (for top) or ascending (for bottom)
// Secondary: sharedWordsCount desc
// Tertiary: (wordsA + wordsB) desc
// Quaternary: numA asc, numB asc

function getTop10(key: string) {
  return [...pairRecords]
    .sort((a, b) => {
      if (b[key] !== a[key]) return b[key] - a[key];
      if (b.sharedWordsCount !== a.sharedWordsCount) return b.sharedWordsCount - a.sharedWordsCount;
      if ((b.wordsA + b.wordsB) !== (a.wordsA + a.wordsB)) return (b.wordsA + b.wordsB) - (a.wordsA + a.wordsB);
      if (a.numA !== b.numA) return a.numA - b.numA;
      return a.numB - b.numB;
    })
    .slice(0, 10);
}

function getBottom10(key: string) {
  return [...pairRecords]
    .sort((a, b) => {
      if (a[key] !== b[key]) return a[key] - b[key];
      if (a.sharedWordsCount !== b.sharedWordsCount) return a.sharedWordsCount - b.sharedWordsCount;
      if ((a.wordsA + a.wordsB) !== (b.wordsA + b.wordsB)) return (a.wordsA + a.wordsB) - (b.wordsA + b.wordsB);
      if (a.numA !== b.numA) return a.numA - b.numA;
      return a.numB - b.numB;
    })
    .slice(0, 10);
}

const top10Current = getTop10('current');
const bottom10Current = getBottom10('current');

const top10A2 = getTop10('A2_jaccard_full');
const bottom10A2 = getBottom10('A2_jaccard_full');

const top10Cosine = getTop10('B_cosine');
const bottom10Cosine = getBottom10('B_cosine');

const top10C2 = getTop10('C2_weighted_rel');
const bottom10C2 = getBottom10('C2_weighted_rel');

// 4. SPEARMAN & RANK SHIFTS BETWEEN C2 (Weighted Jaccard Rel) and B (Cosine)
function rankArray(arr: number[]): number[] {
  const indexed = arr.map((val, idx) => ({ val, idx }));
  indexed.sort((a, b) => a.val - b.val);
  const ranks = new Array(arr.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j < indexed.length && indexed[j].val === indexed[i].val) j++;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j;
  }
  return ranks;
}

const c2Vals = pairRecords.map(p => p.C2_weighted_rel);
const bVals = pairRecords.map(p => p.B_cosine);

const ranksC2 = rankArray(c2Vals);
const ranksB = rankArray(bVals);

const n = pairRecords.length;
let sumD2 = 0;
const rankDiffs: any[] = [];

for (let i = 0; i < n; i++) {
  const d = ranksC2[i] - ranksB[i];
  sumD2 += d * d;
  rankDiffs.push({
    pair: `${pairRecords[i].numA}. ${pairRecords[i].nameA} (${pairRecords[i].wordsA} ك) - ${pairRecords[i].numB}. ${pairRecords[i].nameB} (${pairRecords[i].wordsB} ك)`,
    c2: pairRecords[i].C2_weighted_rel,
    rankC2: ranksC2[i],
    b: pairRecords[i].B_cosine,
    rankB: ranksB[i],
    diffRank: d,
    absDiffRank: Math.abs(d),
    sharedWords: pairRecords[i].sharedWordsCount,
    lengthRatio: Math.max(pairRecords[i].wordsA, pairRecords[i].wordsB) / Math.min(pairRecords[i].wordsA, pairRecords[i].wordsB)
  });
}

const spearmanC2vsB = 1 - (6 * sumD2) / (n * (n * n - 1));

// Sort by largest rank shift (absDiffRank)
const largestShifts = [...rankDiffs].sort((a, b) => b.absDiffRank - a.absDiffRank).slice(0, 10);

// Save comprehensive results
fs.writeFileSync(
  path.resolve('scripts/vocab_phase2b2_results.json'),
  JSON.stringify({
    guiraudAudit: {
      surahsWithVDiffCount: surahsWithVDiff.length,
      maxVDiffItem,
      maxGDiffItem,
      maxGuiraudPair,
      surahsWithVDiff
    },
    topBottom10: {
      current: { top: top10Current, bottom: bottom10Current },
      A2: { top: top10A2, bottom: bottom10A2 },
      Cosine: { top: top10Cosine, bottom: bottom10Cosine },
      C2: { top: top10C2, bottom: bottom10C2 }
    },
    c2VsB: {
      spearman: Number(spearmanC2vsB.toFixed(4)),
      largestShifts
    }
  }, null, 2)
);

console.log('Results computed and saved to scripts/vocab_phase2b2_results.json');
console.log(`Spearman rank correlation C2 vs Cosine: ${spearmanC2vsB.toFixed(4)}`);
console.log(`Surahs with V discrepancy in Guiraud: ${surahsWithVDiff.length} / 114`);
console.log(`Max V discrepancy: ${maxVDiffItem.vDiff} in ${maxVDiffItem.name}`);
if (maxGuiraudPair) {
  console.log(`Max Pairwise Guiraud Sim Error: ${maxGuiraudPair.diff}% between ${maxGuiraudPair.surahA} and ${maxGuiraudPair.surahB}`);
} else {
  console.log('Max Pairwise Guiraud Sim Error: 0% (Exact match for all pairs)');
}
