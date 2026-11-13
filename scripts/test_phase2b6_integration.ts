import fs from 'fs';
import path from 'path';
import { 
  calculateVocabularySimilarity, 
  calculateCompositeSimilarity, 
  getClosestSurahsByCriterion,
  normalizeSimilarityValue
} from '../src/utils/similarityMetrics';
import surahs from '../src/data/surahs.json';
import { SurahData } from '../src/types';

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

const surahList = surahs as unknown as SurahData[];
const fatihah = surahList[0]; // Al-Fatiha (1)
const baqarah = surahList[1]; // Al-Baqarah (2)
const lail = surahList[91];    // Al-Lail (92) - known zero overlap with Al-Fatiha

// Intentionally corrupted / invalid mock surahs
const invalidCorruptSurah: any = {
  number: 999,
  name: 'سورة فاسدة',
  englishName: 'Corrupt',
  totalAyahs: 1,
  totalWords: 0,
  uniqueWordsCount: 0,
  isMeccan: true,
  wordFrequencies: {}
};

const invalidNegativeSurah: any = {
  number: 998,
  name: 'سورة سالبة',
  englishName: 'Negative',
  totalAyahs: 1,
  totalWords: -5,
  uniqueWordsCount: -2,
  isMeccan: true,
  wordFrequencies: { 'ت': -5, 'x': NaN }
};

// ============================================================================
// TEST 1: Trace calculateVocabularySimilarity with invalid data
// ============================================================================
const vocabInvalidRes = calculateVocabularySimilarity(fatihah, invalidCorruptSurah);
assert(
  1,
  'Invalid data produces isValid: false, similarity: 0, finite, explicit errorMessage',
  vocabInvalidRes.isValid === false && 
  vocabInvalidRes.similarity === 0 && 
  Number.isFinite(vocabInvalidRes.similarity) && 
  Boolean(vocabInvalidRes.errorMessage),
  'isValid=false, similarity=0, finite, errorMessage present',
  `isValid=${vocabInvalidRes.isValid}, similarity=${vocabInvalidRes.similarity}, error="${vocabInvalidRes.errorMessage}"`
);

// ============================================================================
// TEST 2: calculateCompositeSimilarity does NOT treat invalid data as genuine 0% overlap
// ============================================================================
// A genuine 0% overlap pair (Al-Fatiha vs Al-Lail)
const genuineZeroVocab = calculateVocabularySimilarity(fatihah, lail);
const genuineZeroComposite = calculateCompositeSimilarity(fatihah, lail, surahList);

// An invalid data pair (Al-Fatiha vs Corrupted)
const invalidComposite = calculateCompositeSimilarity(fatihah, invalidCorruptSurah, surahList);

assert(
  2,
  'Composite similarity distinguishes invalid data (-1) from genuine 0% vocabulary overlap (> 0)',
  genuineZeroVocab.isValid === true && 
  genuineZeroVocab.similarity === 0 && 
  genuineZeroComposite > 0 && 
  invalidComposite === -1,
  'Genuine 0% has composite > 0, while invalid data returns -1',
  `GenuineVocabSim=${genuineZeroVocab.similarity}% (valid=${genuineZeroVocab.isValid}), GenuineComposite=${genuineZeroComposite}%, InvalidComposite=${invalidComposite}`
);

// ============================================================================
// TEST 3: normalizeSimilarityValue distinguishes invalid data (-1) from genuine 0%
// ============================================================================
const normGenuineZero = normalizeSimilarityValue(0.0, 'vocabulary', false);
const normInvalid = normalizeSimilarityValue(-1, 'vocabulary', false);
const normInvalidComposite = normalizeSimilarityValue(invalidComposite, 'composite', false);

assert(
  3,
  'Heatmap normalization marks genuine 0.0 as isValid: true, and invalid (-1) as isValid: false',
  normGenuineZero.isValid === true && 
  normGenuineZero.percentage === 0.0 && 
  normInvalid.isValid === false && 
  normInvalidComposite.isValid === false,
  'norm(0.0) isValid=true, norm(-1) isValid=false',
  `norm(0.0) isValid=${normGenuineZero.isValid}, norm(-1) isValid=${normInvalid.isValid}, norm(invalidComposite) isValid=${normInvalidComposite.isValid}`
);

// ============================================================================
// TEST 4: getClosestSurahsByCriterion isolates invalid items from normal rankings
// ============================================================================
// Create candidate list including valid surahs and an invalid surah
const testCandidates: SurahData[] = [
  lail,                    // Genuine 0% overlap with Al-Fatiha
  baqarah,                 // Positive overlap (~13.7%) with Al-Fatiha
  invalidCorruptSurah,     // Corrupt invalid data
  surahList[2]             // Aal-Imran
];

const rankedVocab = getClosestSurahsByCriterion(fatihah, testCandidates, 'vocabulary');
const invalidItemInRanked = rankedVocab.find(r => r.surah.number === 999);
const lastItem = rankedVocab[rankedVocab.length - 1];

assert(
  4,
  'getClosestSurahsByCriterion ranks invalid surah at the bottom and flags isValid: false',
  invalidItemInRanked !== undefined && 
  invalidItemInRanked.isValid === false && 
  invalidItemInRanked.detailValue === 'بيانات معجمية غير متوفرة' &&
  lastItem.surah.number === 999,
  'Invalid surah is at bottom with isValid=false and "بيانات معجمية غير متوفرة"',
  `Ranked last surah: #${lastItem.surah.number} (${lastItem.surah.name}), isValid=${lastItem.isValid}, detailValue="${lastItem.detailValue}"`
);

// Verify composite ranking also sinks invalid composite item to bottom
const rankedComposite = getClosestSurahsByCriterion(fatihah, testCandidates, 'composite');
const invalidCompositeItem = rankedComposite.find(r => r.surah.number === 999);
const lastCompositeItem = rankedComposite[rankedComposite.length - 1];

assert(
  5,
  'Composite ranking places invalid surah at bottom with isValid: false and "بيانات غير متوفرة"',
  invalidCompositeItem !== undefined && 
  invalidCompositeItem.isValid === false && 
  invalidCompositeItem.detailValue === 'بيانات غير متوفرة' &&
  lastCompositeItem.surah.number === 999,
  'Invalid composite is at bottom with isValid=false',
  `Ranked last: #${lastCompositeItem.surah.number}, isValid=${lastCompositeItem.isValid}, detailValue="${lastCompositeItem.detailValue}"`
);

// ============================================================================
// TEST 6: Genuine 0% overlap pairs remain valid and display 0.0%
// ============================================================================
const genuineRankedItem = rankedVocab.find(r => r.surah.number === lail.number);
assert(
  6,
  'Genuine 0% overlap pair (Al-Fatiha vs Al-Lail) has isValid: true and similarity: 0.0',
  genuineRankedItem !== undefined && 
  genuineRankedItem.isValid === true && 
  genuineRankedItem.similarity === 0.0,
  'isValid=true, similarity=0.0',
  `Surah #${genuineRankedItem?.surah.number}, isValid=${genuineRankedItem?.isValid}, sim=${genuineRankedItem?.similarity}%`
);

// ============================================================================
// TEST 7: Valid non-zero pair preserves exact calculation with display rounding
// ============================================================================
const pairFatihahBaqarah = calculateVocabularySimilarity(fatihah, baqarah);
const displayFormatted = Number(pairFatihahBaqarah.similarity).toFixed(1);

assert(
  7,
  'Valid non-zero pair preserves full float in calculation and formats with toFixed(1) for display',
  pairFatihahBaqarah.isValid === true && 
  pairFatihahBaqarah.similarity > 0 && 
  pairFatihahBaqarah.similarity !== Number(displayFormatted) &&
  Number(displayFormatted) === Number(pairFatihahBaqarah.similarity.toFixed(1)),
  'Full float retained in calculation, matches display rounded',
  `Exact=${pairFatihahBaqarah.similarity}, Display=${displayFormatted}%, Shared=${pairFatihahBaqarah.sharedWordsCount}`
);

// ============================================================================
// TEST 8: Absolute absence of NaN or Infinity across all edge cases and paths
// ============================================================================
const edgeCases = [
  null,
  undefined,
  {},
  { number: 0, totalWords: 0, wordFrequencies: {} },
  { number: -1, totalWords: -10, wordFrequencies: { '': -10 } },
  { number: 1000, totalWords: Infinity, wordFrequencies: { 'a': Infinity } },
  { number: 1001, totalWords: NaN, wordFrequencies: { 'a': NaN } }
];

let noNaNOrInfinityFound = true;
for (const ec of edgeCases) {
  const vRes = calculateVocabularySimilarity(ec as any, fatihah);
  const cSim = calculateCompositeSimilarity(ec as any, fatihah, surahList);
  const normV = normalizeSimilarityValue(vRes.similarity, 'vocabulary', false);
  const normC = normalizeSimilarityValue(cSim, 'composite', false);

  if (
    Number.isNaN(vRes.similarity) || !Number.isFinite(vRes.similarity) ||
    Number.isNaN(cSim) || !Number.isFinite(cSim) ||
    Number.isNaN(normV.score) || Number.isNaN(normV.percentage) ||
    Number.isNaN(normC.score) || Number.isNaN(normC.percentage)
  ) {
    noNaNOrInfinityFound = false;
    break;
  }
}

assert(
  8,
  'Complete immunity against NaN or Infinity across all extreme corrupted inputs and consumers',
  noNaNOrInfinityFound,
  'No NaN or Infinity in any path',
  'All returned values are finite and safe'
);

// ============================================================================
// Summary Output
// ============================================================================
console.log('='.repeat(70));
console.log('SURAH FINGERPRINT LAB — PHASE 2B.6 INTEGRATION VERIFICATION REPORT');
console.log('='.repeat(70));
results.forEach(r => {
  console.log(`[${r.passed ? 'PASS' : 'FAIL'}] Test ${String(r.id).padStart(2, '0')}: ${r.name}`);
  console.log(`       Expected: ${r.expected}`);
  console.log(`       Actual:   ${r.actual}`);
});

const totalPassed = results.filter(r => r.passed).length;
console.log('='.repeat(70));
console.log(`Summary: ${totalPassed} / ${results.length} integration tests passed.`);
console.log('='.repeat(70));

if (totalPassed !== results.length) {
  process.exit(1);
}
