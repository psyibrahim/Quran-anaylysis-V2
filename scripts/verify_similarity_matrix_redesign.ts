import surahsData from '../src/data/surahs.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import { SIMILARITY_CRITERIA } from '../src/utils/similarityMetrics';
import { normalizeArabicText } from '../src/utils/arabic';

console.log('===============================================================');
console.log('Test Suite: 114x114 Surah Similarity Matrix & Redesign Verification');
console.log('===============================================================');

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (condition) {
    console.log(`  ✓ ${message}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    process.exitCode = 1;
  }
}

// 1. Data Integrity: 114 Surahs and Matrix Dimensions
console.log('\n--- 1. Data Integrity: 114 Surahs and Matrix Dimensions ---');
assert(surahsData.length === 114, 'Corpus contains exactly 114 surahs');
assert(similarityMatrixData.length === 114, 'Similarity matrix has exactly 114 rows');
assert(similarityMatrixData.every((row: number[]) => row.length === 114), 'Every row in similarity matrix has 114 columns (12,996 cells)');

// 2. Diagonal Identity & Symmetry
console.log('\n--- 2. Diagonal Identity & Matrix Symmetry ---');
let diagonalValid = true;
let symmetryValid = true;
for (let i = 0; i < 114; i++) {
  const diagVal = similarityMatrixData[i][i];
  if (diagVal !== 100 && diagVal !== 1.0) {
    diagonalValid = false;
  }
  for (let j = i + 1; j < 114; j++) {
    const v1 = similarityMatrixData[i][j];
    const v2 = similarityMatrixData[j][i];
    if (Math.abs(v1 - v2) > 0.0001) {
      symmetryValid = false;
    }
  }
}
assert(diagonalValid, 'All diagonal elements represent exact self-identity (100% or 1.0)');
assert(symmetryValid, 'Similarity matrix is symmetric across all pairs (M[i][j] == M[j][i])');

// 3. Supported Similarity Dimensions
console.log('\n--- 3. Supported Scientific Criteria Dimensions ---');
assert(SIMILARITY_CRITERIA.length === 6, 'Contains exactly 6 scholarly similarity criteria');
const criterionIds = SIMILARITY_CRITERIA.map(c => c.id);
assert(criterionIds.includes('letters'), 'Supports "letters" (28 Letters Frequency)');
assert(criterionIds.includes('phonetics'), 'Supports "phonetics" (Phonetic Articulations & Qualities)');
assert(criterionIds.includes('verse_endings'), 'Supports "verse_endings" (Rhyme & Verse Endings)');
assert(criterionIds.includes('diacritics'), 'Supports "diacritics" (Diacritics & Vocalization)');
assert(criterionIds.includes('cadence'), 'Supports "cadence" (Verse Length & Geometric Cadence)');
assert(criterionIds.includes('vocabulary'), 'Supports "vocabulary" (Modified Guiraud & Vocabulary Overlap)');

// 4. Macro Statistical Invariants
console.log('\n--- 4. Macro Statistical Invariants ---');
let sum = 0;
let count = 0;
let maxPairScore = -1;
let minPairScore = 2;
for (let i = 0; i < 114; i++) {
  for (let j = i + 1; j < 114; j++) {
    const raw = similarityMatrixData[i][j];
    const s = raw > 1 ? raw / 100 : raw;
    sum += s;
    count++;
    if (s > maxPairScore) maxPairScore = s;
    if (s < minPairScore) minPairScore = s;
  }
}
const average = sum / count;
assert(count === (114 * 113) / 2, `Evaluated exactly ${count} off-diagonal unique pairs`);
assert(maxPairScore > 0.98, `Maximum off-diagonal similarity is high: ${(maxPairScore * 100).toFixed(1)}%`);
assert(minPairScore > 0.40, `Minimum similarity is bounded: ${(minPairScore * 100).toFixed(1)}%`);
assert(average > 0.85 && average <= 1.0, `Overall mean similarity reflects high Arabic language baseline agreement: ${(average * 100).toFixed(1)}%`);

// 5. Search & Surah Normalization
console.log('\n--- 5. Surah Search & Filtering Logic ---');
const meccanCount = surahsData.filter((s: any) => s.isMeccan).length;
const medinanCount = surahsData.filter((s: any) => !s.isMeccan).length;
assert(meccanCount === 86, `Meccan surahs count is exactly 86 (got ${meccanCount})`);
assert(medinanCount === 28, `Medinan surahs count is exactly 28 (got ${medinanCount})`);
assert(meccanCount + medinanCount === 114, 'Total surahs count matches 114');

const searchKahf = surahsData.find((s: any) => normalizeArabicText(s.name).includes(normalizeArabicText('الكهف')));
assert(searchKahf?.number === 18, 'Normalized search finds Surah Al-Kahf as #18');

const searchBaqarah = surahsData.find((s: any) => s.number === 2);
assert(normalizeArabicText(searchBaqarah?.name ?? '').includes(normalizeArabicText('البقرة')), `Number lookup finds Surah #2 as Al-Baqarah (got "${searchBaqarah?.name}")`);

console.log('===============================================================');
console.log(`Verification Complete: ${passedTests}/${totalTests} Passed.`);
console.log('===============================================================');
