import fs from 'fs';
import path from 'path';
import { calculateVocabularySimilarity, calculateCompositeSimilarity, getClosestSurahsByCriterion } from '../src/utils/similarityMetrics';
import surahs from '../src/data/surahs.json';
import { SurahData } from '../src/types';
import { cleanPlainArabic, extractAyahWords } from '../src/utils/similarityMetrics';

interface TestResult {
  id: number;
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
  details?: any;
}

const results: TestResult[] = [];

function assert(id: number, name: string, condition: boolean, expected: string, actual: string, details?: any) {
  results.push({
    id,
    name,
    passed: condition,
    expected,
    actual,
    details
  });
}

// ============================================================================
// TEST 1: Distinguish Empty/Invalid Vector vs Valid 0-Overlap
// ============================================================================
// 1a. Invalid/Empty data returns isValid: false, safe similarity: 0.0, no NaN
const mockEmpty1: any = { number: 901, name: 'فارغ1', totalWords: 0, uniqueWordsCount: 0, wordFrequencies: {} };
const mockEmpty2: any = { number: 902, name: 'فارغ2', totalWords: 0, uniqueWordsCount: 0, wordFrequencies: {} };
const resEmpty = calculateVocabularySimilarity(mockEmpty1, mockEmpty2);
assert(
  1,
  'Invalid/empty vector explicitly returns isValid: false without NaN/Infinity',
  resEmpty.isValid === false && resEmpty.similarity === 0 && Number.isFinite(resEmpty.similarity) && !!resEmpty.errorMessage,
  'isValid=false, similarity=0.0, finite, errorMessage present',
  `isValid=${resEmpty.isValid}, similarity=${resEmpty.similarity}, finite=${Number.isFinite(resEmpty.similarity)}, error="${resEmpty.errorMessage}"`
);

// 1b. Corrupted/negative totals return isValid: false
const mockCorrupt: any = { number: 903, name: 'فاسد', totalWords: -10, uniqueWordsCount: -5, wordFrequencies: { 'س': -5 } };
const resCorrupt = calculateVocabularySimilarity(mockCorrupt, mockEmpty1);
assert(
  2,
  'Corrupted/negative input safely returns isValid: false',
  resCorrupt.isValid === false && resCorrupt.similarity === 0 && Number.isFinite(resCorrupt.similarity),
  'isValid=false, similarity=0.0',
  `isValid=${resCorrupt.isValid}, similarity=${resCorrupt.similarity}`
);

// 1c. Valid surahs with ZERO shared words return isValid: true and similarity: 0.0%
const mockDisjoint1: any = { number: 904, name: 'صحيحة1', totalWords: 4, uniqueWordsCount: 2, wordFrequencies: { 'شمس': 2, 'ضحى': 2 } };
const mockDisjoint2: any = { number: 905, name: 'صحيحة2', totalWords: 4, uniqueWordsCount: 2, wordFrequencies: { 'ليل': 2, 'قمر': 2 } };
const resDisjoint = calculateVocabularySimilarity(mockDisjoint1, mockDisjoint2);
assert(
  3,
  'Valid surahs with zero lexical overlap return isValid: true and similarity: 0.0%',
  resDisjoint.isValid === true && resDisjoint.similarity === 0.0 && resDisjoint.sharedWordsCount === 0 && !resDisjoint.errorMessage,
  'isValid=true, similarity=0.0%, sharedWords=0',
  `isValid=${resDisjoint.isValid}, similarity=${resDisjoint.similarity}%, sharedWords=${resDisjoint.sharedWordsCount}`
);

// ============================================================================
// TEST 2: Preservation of Full Precision in Internal Arithmetic and Sorting
// ============================================================================
// Create target surah and two candidates whose similarities differ at 2nd decimal place:
// Target: { a: 10, b: 10 } (N=20, pa: a=0.5, b=0.5)
// Cand A: { a: 2, b: 8, c: 10 } -> minSum = 0.1 + 0.4 = 0.5. maxSum = 0.5 + 0.5 + 0.5 = 1.5 -> 33.333333%
// Cand B: { a: 2, b: 7, c: 11 } -> minSum = 0.1 + 0.35 = 0.45. maxSum = 0.5 + 0.5 + 0.55 = 1.55 -> 29.032258%
// Test with two very close candidates that would tie if rounded to 1 decimal:
// C1: minSum / maxSum = 0.2312 / 1.521 = 15.199868% -> rounds to 15.2%
// C2: minSum / maxSum = 0.2320 / 1.521 = 15.253123% -> rounds to 15.3%
// Or even closer: 15.24% vs 15.16%
const mockTarget: any = { number: 800, name: 'هدف', totalWords: 1000, uniqueWordsCount: 2, wordFrequencies: { 'ك1': 500, 'ك2': 500 } };
// Cand1: k1: 152, k2: 0, k3: 848 -> min: 0.152, max: 0.5 + 0.848 = 1.348 -> WJ = 0.152 / 1.348 * 100 = 11.275964...% -> rounded 11.3%
// Cand2: k1: 153, k2: 0, k3: 847 -> min: 0.153, max: 0.5 + 0.847 = 1.347 -> WJ = 0.153 / 1.347 * 100 = 11.358574...% -> rounded 11.4%
// Cand3: k1: 152.4, but using integers:
// Cand High: k1: 1524, k3: 8476 (total 10000) -> min=0.1524, max=0.5+0.8476=1.3476 -> WJ = (0.1524 / 1.3476) * 100 = 11.3089937%
// Cand Low:  k1: 1520, k3: 8480 (total 10000) -> min=0.1520, max=0.5+0.8480=1.3480 -> WJ = (0.1520 / 1.3480) * 100 = 11.2759643%
const mockCandHigh: any = { number: 801, name: 'أعلى_دقة', totalWords: 10000, uniqueWordsCount: 2, wordFrequencies: { 'ك1': 1524, 'ك3': 8476 } };
const mockCandLow: any = { number: 802, name: 'أدنى_دقة', totalWords: 10000, uniqueWordsCount: 2, wordFrequencies: { 'ك1': 1520, 'ك3': 8480 } };

const resHigh = calculateVocabularySimilarity(mockTarget, mockCandHigh);
const resLow = calculateVocabularySimilarity(mockTarget, mockCandLow);

const fullPrecisionDifference = resHigh.similarity - resLow.similarity;

assert(
  4,
  'Full unrounded floating point precision preserved (breaks artificial 1-decimal ties)',
  resHigh.similarity.toFixed(1) === resLow.similarity.toFixed(1) && resHigh.similarity !== Number(resHigh.similarity.toFixed(1)) && fullPrecisionDifference > 0,
  'Both round to 8.2% but full precision diff > 0 breaks tie',
  `resHigh=${resHigh.similarity.toFixed(6)}%, resLow=${resLow.similarity.toFixed(6)}%, roundedBoth=${resHigh.similarity.toFixed(1)}%, diff=${fullPrecisionDifference.toFixed(6)}%`
);

// Verify sorting uses unrounded float precision
const candidatesList = [mockCandLow, mockCandHigh];
candidatesList.sort((a, b) => {
  const sA = calculateVocabularySimilarity(mockTarget, a).similarity;
  const sB = calculateVocabularySimilarity(mockTarget, b).similarity;
  return sB - sA;
});
assert(
  5,
  'Sorting orders correctly by unrounded float precision',
  candidatesList[0].number === 801 && candidatesList[1].number === 802,
  'Top candidate is 801',
  `Top candidate is ${candidatesList[0].number}`
);

// ============================================================================
// TEST 3: Proof of Data Source Validity (All 114 Quran Surahs)
// ============================================================================
const corpusPath = path.resolve('src/data/quranCorpus.json');
const rawCorpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));

let allSurahsValidInCorpus = true;
let minWordsInCorpus = Infinity;
let minSurahNum = 0;
const allUniqueWordsAcrossQuran = new Set<string>();

for (let i = 0; i < rawCorpus.length; i++) {
  const s = rawCorpus[i];
  if (!s || !Array.isArray(s.ayahs) || s.ayahs.length === 0) {
    allSurahsValidInCorpus = false;
    break;
  }
  let sWordCount = 0;
  for (let j = 0; j < s.ayahs.length; j++) {
    const a = s.ayahs[j];
    const text = cleanPlainArabic(a.textUthmani || a.textSimple || '');
    const words = extractAyahWords(text);
    sWordCount += words.length;
    words.forEach(w => allUniqueWordsAcrossQuran.add(w));
  }
  if (sWordCount < minWordsInCorpus) {
    minWordsInCorpus = sWordCount;
    minSurahNum = s.number;
  }
  if (sWordCount <= 0) {
    allSurahsValidInCorpus = false;
  }
}

assert(
  6,
  'Corpus validity proof: All 114 surahs have non-empty text, min words >= 10 (Al-Kawthar = 10)',
  allSurahsValidInCorpus && rawCorpus.length === 114 && minWordsInCorpus === 10 && minSurahNum === 108,
  '114 surahs valid, min words = 10 in surah 108',
  `${rawCorpus.length} surahs, min words = ${minWordsInCorpus} (surah ${minSurahNum})`
);

assert(
  7,
  'Corpus vocabulary proof: Exactly 14,811 unique surface word types across entire Quran',
  allUniqueWordsAcrossQuran.size === 14811,
  '14,811 unique words',
  `${allUniqueWordsAcrossQuran.size} unique words`
);

// ============================================================================
// TEST 4: Dynamic Calculation of All 6,441 Pairs (Zero Hardcoding)
// ============================================================================
const surahList = surahs as unknown as SurahData[];
let totalPairsChecked = 0;
let zeroOverlapPairsCount = 0;
let validPairsCount = 0;
let minPairSim = Infinity;
let maxPairSim = -Infinity;
let maxPairName = '';
let minPairName = '';

for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    totalPairsChecked++;
    const s1 = surahList[i];
    const s2 = surahList[j];
    const res = calculateVocabularySimilarity(s1, s2);

    if (res.isValid) validPairsCount++;
    if (res.similarity === 0 && res.sharedWordsCount === 0) {
      zeroOverlapPairsCount++;
    }
    if (res.similarity < minPairSim) {
      minPairSim = res.similarity;
      minPairName = `${s1.name} و ${s2.name}`;
    }
    if (res.similarity > maxPairSim) {
      maxPairSim = res.similarity;
      maxPairName = `${s1.name} و ${s2.name}`;
    }
  }
}

assert(
  8,
  'Total pair count dynamically equals exactly 6,441 [114 * 113 / 2]',
  totalPairsChecked === 6441 && validPairsCount === 6441,
  '6,441 valid pairs',
  `${totalPairsChecked} pairs (${validPairsCount} valid)`
);

assert(
  9,
  'Dynamic verification of zero-overlap pairs: Exactly 95 pairs with 0% overlap',
  zeroOverlapPairsCount === 95,
  '95 zero-overlap pairs',
  `${zeroOverlapPairsCount} zero-overlap pairs`
);

// ============================================================================
// TEST 5: Full Dynamic Symmetry Verification Across All 6,441 Pairs
// ============================================================================
let allPairsSymmetric = true;
let maxSymmetryDelta = 0;

for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    const s1 = surahList[i];
    const s2 = surahList[j];
    const r1 = calculateVocabularySimilarity(s1, s2).similarity;
    const r2 = calculateVocabularySimilarity(s2, s1).similarity;
    const delta = Math.abs(r1 - r2);
    if (delta > maxSymmetryDelta) maxSymmetryDelta = delta;
    if (delta > 1e-12) {
      allPairsSymmetric = false;
    }
  }
}

assert(
  10,
  'Full dynamic symmetry verified across all 6,441 pairs (|WJ(A, B) - WJ(B, A)| < 1e-12)',
  allPairsSymmetric,
  'max delta < 1e-12',
  `max delta = ${maxSymmetryDelta}`
);

// ============================================================================
// TEST 6: Diagonal Verification for All 114 Surahs (Self-Similarity = 100.0%)
// ============================================================================
let diagonalMatches = 0;
for (let i = 0; i < 114; i++) {
  const s = surahList[i];
  const diagRes = calculateVocabularySimilarity(s, s);
  if (diagRes.similarity === 100.0 && diagRes.isValid === true) {
    diagonalMatches++;
  }
}

assert(
  11,
  'Diagonal self-similarity = 100.0% and isValid = true across all 114 surahs',
  diagonalMatches === 114,
  '114 / 114',
  `${diagonalMatches} / 114`
);

// ============================================================================
// TEST 7: Strict Boundedness [0.0, 100.0] and Non-NaN/Infinity
// ============================================================================
assert(
  12,
  'Strict boundedness [0.0, 100.0] with no NaN/Infinity across all pairs',
  minPairSim >= 0 && maxPairSim <= 100 && Number.isFinite(minPairSim) && Number.isFinite(maxPairSim),
  'min >= 0, max <= 100, finite',
  `min = ${minPairSim}% (${minPairName}), max = ${maxPairSim.toFixed(2)}% (${maxPairName})`
);

// ============================================================================
// TEST 8: Documented Synthetic Test Case (Exact Mathematics)
// ============================================================================
// Text A: { w1: 10, w2: 5, w3: 5 } (N_A = 20)
//   pA(w1) = 0.50, pA(w2) = 0.25, pA(w3) = 0.25, pA(w4) = 0.00
// Text B: { w1: 2, w2: 8, w4: 10 } (N_B = 20)
//   pB(w1) = 0.10, pB(w2) = 0.40, pB(w3) = 0.00, pB(w4) = 0.50
//
// Intersection Sum = min(0.5, 0.1) + min(0.25, 0.40) + min(0.25, 0) + min(0, 0.5)
//                  = 0.10 + 0.25 = 0.35
// Union Sum        = max(0.5, 0.1) + max(0.25, 0.40) + max(0.25, 0) + max(0, 0.5)
//                  = 0.50 + 0.40 + 0.25 + 0.50 = 1.65
//
// Exact Fraction: 0.35 / 1.65 = 35 / 165 = 7 / 33 = 0.2121212121212121...
// In Percent: 21.21212121212121...%
// Display Rounded (1 decimal): 21.2%
const synthA: any = { number: 777, name: 'س_اصطناعية_أ', totalWords: 20, uniqueWordsCount: 3, wordFrequencies: { 'w1': 10, 'w2': 5, 'w3': 5 } };
const synthB: any = { number: 778, name: 'س_اصطناعية_ب', totalWords: 20, uniqueWordsCount: 3, wordFrequencies: { 'w1': 2, 'w2': 8, 'w4': 10 } };
const resSynth = calculateVocabularySimilarity(synthA, synthB);

const expectedExact = (7 / 33) * 100; // 21.21212121212121...
const diffFromExact = Math.abs(resSynth.similarity - expectedExact);
const displayRounded = Number(resSynth.similarity.toFixed(1));

assert(
  13,
  'Documented synthetic test case matches exact fraction 7/33 (21.2121...%) and rounded display (21.2%)',
  diffFromExact < 1e-12 && displayRounded === 21.2 && resSynth.sharedWordsCount === 2,
  'exact = 21.212121..., rounded = 21.2%, shared = 2',
  `exact = ${resSynth.similarity}, rounded = ${displayRounded}%, shared = ${resSynth.sharedWordsCount}, delta = ${diffFromExact}`
);

// ============================================================================
// TEST 9: Proportional Invariance (Doubling word counts retains exact 100.0%)
// ============================================================================
const propA: any = { number: 781, name: 'س_نسبية_أ', totalWords: 2, uniqueWordsCount: 2, wordFrequencies: { 'نور': 1, 'هدى': 1 } };
const propB: any = { number: 782, name: 'س_نسبية_ب', totalWords: 200, uniqueWordsCount: 2, wordFrequencies: { 'نور': 100, 'هدى': 100 } };
const resProp = calculateVocabularySimilarity(propA, propB);
assert(
  14,
  'Scale invariance: Identical relative frequencies across 100x size difference yields exact 100.0%',
  resProp.similarity === 100.0 && resProp.isValid === true,
  '100.0%',
  `${resProp.similarity}%`
);

// Save results to file
fs.writeFileSync(path.resolve('scripts/test_vocabulary_results.json'), JSON.stringify(results, null, 2));

console.log('='.repeat(70));
console.log('SURAH FINGERPRINT LAB — VOCABULARY AUDIT & POST-IMPLEMENTATION VERIFICATION');
console.log('='.repeat(70));
results.forEach(r => {
  console.log(`[${r.passed ? 'PASS' : 'FAIL'}] Test ${String(r.id).padStart(2, '0')}: ${r.name}`);
  console.log(`       Expected: ${r.expected}`);
  console.log(`       Actual:   ${r.actual}`);
});

const totalPassed = results.filter(r => r.passed).length;
console.log('='.repeat(70));
console.log(`Summary: ${totalPassed} / ${results.length} tests passed successfully.`);
console.log('='.repeat(70));

if (totalPassed !== results.length) {
  process.exit(1);
}
